import crypto from 'crypto';
import { User } from '../models/User';
import { PaymentOrder, IPaymentOrder, ORDER_PENDING_TTL_MS } from '../models/PaymentOrder';
import { getPackage } from '../config/packages.config';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';

export type SettleResult = 'awarded' | 'already-settled' | 'not-found' | 'amount-mismatch' | 'not-pending';

// orderCode (orderId gửi sang VietQR): number, phải là safe integer và unique.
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
 * Chuyển đơn pending → paid và cộng credits. IDEMPOTENT:
 * findOneAndUpdate với điều kiện status:'pending' đảm bảo chỉ một caller
 * (callback hoặc sync) "thắng" và cộng credits đúng một lần.
 */
export async function settlePaidOrder(
  orderCode: number,
  payment: { amount: number; reference?: string }
): Promise<SettleResult> {
  const order = await PaymentOrder.findOne({ orderCode });
  if (!order) return 'not-found';
  if (order.status === 'paid') return 'already-settled';
  if (order.status === 'cancelled' || order.status === 'expired') {
    logger.warn(
      { orderCode, status: order.status },
      'Webhook settle nhận đơn đã cancelled/expired — có thể là thanh toán thật cần đối soát tay'
    );
    return 'not-pending';
  }

  // Số tiền webhook phải khớp đơn — lệch thì giữ pending để đối soát tay.
  if (payment.amount !== order.amount) {
    logger.error(
      { orderCode, expectedAmount: order.amount, receivedAmount: payment.amount },
      'Số tiền thanh toán không khớp đơn hàng'
    );
    return 'amount-mismatch';
  }

  const updated = await PaymentOrder.findOneAndUpdate(
    { orderCode, status: 'pending' },
    {
      $set: {
        status: 'paid',
        paidAt: new Date(),
        ...(payment.reference ? { gatewayTransactionId: payment.reference } : {}),
      },
    },
    { new: true }
  );
  if (!updated) {
    // Thua race với webhook/sync song song, hoặc đơn đã chuyển sang cancelled/expired.
    const current = await PaymentOrder.findOne({ orderCode });
    if (current?.status === 'paid') return 'already-settled';
    logger.warn(
      { orderCode, status: current?.status },
      'Webhook settle thua race và đơn không ở trạng thái paid — cần đối soát tay'
    );
    return 'not-pending';
  }

  // Rủi ro đã biết: nếu process crash giữa lúc claim đơn (pending→paid) và bước
  // $inc credits dưới đây, credits sẽ bị mất và lần retry sau sẽ trả về
  // 'already-settled' (vì đơn đã paid) mà không cộng lại credits.
  // Không dùng transaction vì môi trường dev local chạy mongod standalone (không có replica set).
  // Log 'awarded' bên dưới + dashboard VietQR giúp đối soát tay trường hợp này.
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
