import crypto from 'crypto';
import { User } from '../models/User';
import { PaymentOrder, IPaymentOrder, ORDER_PENDING_TTL_MS } from '../models/PaymentOrder';
import { getPackage } from '../config/packages.config';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';

export type SettleResult = 'awarded' | 'already-settled' | 'not-found' | 'amount-mismatch' | 'not-pending';

// orderCode PayOS: number, phải là safe integer và unique.
// epoch-seconds (10 chữ số) * 1000 + random 3 chữ số = 13 chữ số, an toàn.
function generateOrderCode(): number {
  return Math.floor(Date.now() / 1000) * 1000 + crypto.randomInt(1000);
}

export async function createPendingOrder(userId: string, packageId: string): Promise<IPaymentOrder> {
  const pkg = getPackage(packageId);
  if (!pkg) throw ApiError.badRequest('Gói không hợp lệ');

  // Retry vài lần nếu trùng orderCode (duplicate key) — xác suất cực thấp.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await PaymentOrder.create({
        userId,
        orderCode: generateOrderCode(),
        packageId: pkg.id,
        amount: pkg.amount,
        credits: pkg.credits,
        status: 'pending',
      });
    } catch (err: any) {
      if (err?.code !== 11000) throw err; // không phải duplicate key → ném tiếp
    }
  }
  logger.error({ userId, packageId }, 'Không tạo được mã đơn hàng sau khi retry');
  throw ApiError.internal('Không tạo được mã đơn hàng');
}

/**
 * Chuyển đơn pending → paid và cộng credits. IDEMPOTENT + crash-recoverable
 * KHÔNG dùng transaction (mongod standalone, không replica set).
 *
 * Cơ chế: một `findOneAndUpdate` nguyên tử claim đơn với guard
 * `creditsAwarded: { $ne: true }`. Đúng MỘT caller (webhook/sync song song hoặc
 * retry sau crash) "thắng" claim đó, đồng thời set `status:'paid'` +
 * `creditsAwarded:true`; người thắng có NGHĨA VỤ chạy `$inc credits` ngay sau đó.
 *
 * Vì claim được guard bằng `creditsAwarded` (không phải bằng `status`), một đơn
 * đã `paid` nhưng `creditsAwarded:false` (do crash ở lần trước) VẪN claim được ở
 * lần retry → credits được cộng bù. Đây là điểm khác biệt so với bản cũ
 * (guard bằng status:'pending' → mất credits vĩnh viễn nếu crash sau khi paid).
 *
 * Cửa sổ rủi ro còn lại (residual window): nếu process crash SAU khi claim
 * (đã set creditsAwarded:true) nhưng TRƯỚC khi `$inc credits` hoàn tất, thì lần
 * retry sẽ trả 'already-settled' (vì creditsAwarded đã true) và KHÔNG cộng bù.
 * Cửa sổ này nhỏ (một network round-trip $inc) và được làm loud bằng log
 * 'awarded'/'already-settled' + dashboard PayOS để đối soát tay. Đổi lại,
 * không bao giờ cộng đôi credits dù webhook/sync gọi lặp.
 */
export async function settlePaidOrder(
  orderCode: number,
  payment: { amount: number; reference?: string }
): Promise<SettleResult> {
  const order = await PaymentOrder.findOne({ orderCode });
  if (!order) return 'not-found';
  if (order.status === 'cancelled' || order.status === 'expired') {
    logger.warn(
      { orderCode, status: order.status },
      'Webhook settle nhận đơn đã cancelled/expired — có thể là thanh toán thật cần đối soát tay'
    );
    return 'not-pending';
  }
  // Đơn đã paid VÀ đã cộng credits xong → idempotent no-op.
  if (order.status === 'paid' && order.creditsAwarded) return 'already-settled';

  // Số tiền webhook phải khớp đơn — lệch thì giữ pending để đối soát tay.
  if (payment.amount !== order.amount) {
    logger.error(
      { orderCode, expectedAmount: order.amount, receivedAmount: payment.amount },
      'Số tiền thanh toán không khớp đơn hàng'
    );
    return 'amount-mismatch';
  }

  // Claim nguyên tử guard bằng creditsAwarded (KHÔNG phải status) để retry sau
  // crash vẫn claim lại được đơn đã paid-nhưng-chưa-cộng-credits.
  const updated = await PaymentOrder.findOneAndUpdate(
    { orderCode, creditsAwarded: { $ne: true }, status: { $in: ['pending', 'paid'] } },
    {
      $set: {
        status: 'paid',
        creditsAwarded: true,
        paidAt: order.paidAt ?? new Date(),
        ...(payment.reference ? { payosTransactionId: payment.reference } : {}),
      },
    },
    { new: true }
  );
  if (!updated) {
    // Thua claim: hoặc caller song song đã thắng (đơn paid + creditsAwarded),
    // hoặc đơn vừa chuyển sang cancelled/expired bởi path khác.
    const current = await PaymentOrder.findOne({ orderCode });
    if (current?.status === 'paid' && current.creditsAwarded) return 'already-settled';
    logger.warn(
      { orderCode, status: current?.status },
      'Webhook settle thua race và đơn không ở trạng thái paid — cần đối soát tay'
    );
    return 'not-pending';
  }

  // Người thắng claim PHẢI cộng credits. (Residual window: crash ngay tại đây
  // làm mất credits của đúng đơn này — xem doc-comment ở trên.)
  await User.updateOne({ _id: updated.userId }, { $inc: { credits: updated.credits } });
  logger.info(
    { orderCode, userId: String(updated.userId), credits: updated.credits },
    'Đã cộng credits cho đơn hàng'
  );
  return 'awarded';
}

/** Lazy expiry: đơn pending quá TTL bị đánh dấu expired khi được đọc (poll/sync). */
export async function expireStaleOrder(order: IPaymentOrder): Promise<IPaymentOrder> {
  if (order.status !== 'pending') return order;
  if (Date.now() - order.createdAt.getTime() <= ORDER_PENDING_TTL_MS) return order;
  const updated = await PaymentOrder.findOneAndUpdate(
    { _id: order._id, status: 'pending' }, // không ghi đè nếu vừa được settle
    { $set: { status: 'expired' } },
    { new: true }
  );
  return updated ?? (await PaymentOrder.findById(order._id))!;
}
