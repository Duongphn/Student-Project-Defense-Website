import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';
import { Sentry } from '../config/sentry';
import { PaymentOrder, IPaymentOrder, ORDER_PENDING_TTL_MS } from '../models/PaymentOrder';
import { createPendingOrder, settlePaidOrder, expireStaleOrder } from '../services/payment.service';
import * as payosService from '../services/payos.service';

function orderResponse(order: {
  orderCode: number; packageId: string; amount: number; credits: number;
  status: string; paidAt?: Date; createdAt: Date;
}) {
  return {
    orderCode: order.orderCode,
    packageId: order.packageId,
    amount: order.amount,
    credits: order.credits,
    status: order.status,
    paidAt: order.paidAt ?? null,
    createdAt: order.createdAt,
    expiredAt: new Date(order.createdAt.getTime() + ORDER_PENDING_TTL_MS),
  };
}

// POST /api/payments/checkout — tạo đơn + link/QR PayOS
export const checkout = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!payosService.isPayosConfigured()) {
    throw new ApiError(503, 'Thanh toán chưa được cấu hình. Liên hệ quản trị viên.');
  }
  const { packageId } = req.body;
  const order = await createPendingOrder(String(req.user!._id), packageId);

  let link;
  try {
    link = await payosService.createPaymentLink({
      orderCode: order.orderCode,
      amount: order.amount,
      description: `NAP CREDIT ${order.packageId}`,
      expiredAt: Math.floor((order.createdAt.getTime() + ORDER_PENDING_TTL_MS) / 1000),
    });
  } catch (err) {
    // PayOS lỗi → huỷ đơn vừa tạo để không rác pending
    await PaymentOrder.updateOne({ _id: order._id, status: 'pending' }, { $set: { status: 'cancelled' } });
    logger.error({ err, orderCode: order.orderCode }, 'PayOS createPaymentLink failed');
    throw new ApiError(502, 'Không kết nối được cổng thanh toán, vui lòng thử lại');
  }

  res.status(201).json({
    success: true,
    data: { ...orderResponse(order), checkoutUrl: link.checkoutUrl, qrCode: link.qrCode },
  });
});

// GET /api/payments/orders/:orderCode — poll trạng thái (chỉ chủ đơn)
export const getOrder = asyncHandler(async (req: AuthRequest, res: Response) => {
  const orderCode = Number(req.params.orderCode);
  if (!Number.isSafeInteger(orderCode)) throw ApiError.badRequest('Mã đơn không hợp lệ');

  let order: IPaymentOrder | null = await PaymentOrder.findOne({ orderCode, userId: req.user!._id });
  if (!order) throw ApiError.notFound('Không tìm thấy đơn hàng');
  order = await expireStaleOrder(order);

  res.json({ success: true, data: orderResponse(order) });
});

// POST /api/payments/orders/:orderCode/sync — đối soát chủ động với PayOS
// (fallback khi webhook không tới, ví dụ dev local không có URL public)
export const syncOrder = asyncHandler(async (req: AuthRequest, res: Response) => {
  const orderCode = Number(req.params.orderCode);
  if (!Number.isSafeInteger(orderCode)) throw ApiError.badRequest('Mã đơn không hợp lệ');

  let order: IPaymentOrder | null = await PaymentOrder.findOne({ orderCode, userId: req.user!._id });
  if (!order) throw ApiError.notFound('Không tìm thấy đơn hàng');

  if (order.status === 'pending') {
    const info = await payosService.getPaymentStatus(orderCode);
    if (info.status === 'PAID') {
      // Cùng code path cộng credits với webhook → idempotent.
      await settlePaidOrder(orderCode, { amount: info.amount });
    } else if (info.status === 'CANCELLED' || info.status === 'EXPIRED') {
      await PaymentOrder.updateOne(
        { orderCode, status: 'pending' },
        { $set: { status: info.status === 'CANCELLED' ? 'cancelled' : 'expired' } }
      );
    }
    const refreshed: IPaymentOrder | null = await PaymentOrder.findOne({ orderCode });
    order = await expireStaleOrder(refreshed!);
  }

  res.json({ success: true, data: orderResponse(order) });
});

// GET /api/payments/orders — lịch sử giao dịch của user
export const listOrders = asyncHandler(async (req: AuthRequest, res: Response) => {
  const limit = Math.min(parseInt(String(req.query.limit)) || 20, 50);
  const orders = await PaymentOrder.find({ userId: req.user!._id })
    .sort({ createdAt: -1 })
    .limit(limit);
  res.json({ success: true, data: orders.map(orderResponse) });
});

// POST /api/payments/webhook — PayOS gọi khi có thanh toán.
// Public route. LUÔN trả 200 cho payload hợp lệ (kể cả đơn không tồn tại)
// để PayOS không retry vô hạn; chỉ 400 khi chữ ký sai.
export const webhook = asyncHandler(async (req: Request, res: Response) => {
  if (!payosService.isPayosConfigured()) {
    throw ApiError.badRequest('Thanh toán chưa được cấu hình');
  }

  let data: { orderCode: number; amount: number; reference?: string };
  try {
    data = payosService.verifyWebhook(req.body);
  } catch {
    logger.warn(
      { orderCode: (req.body as any)?.data?.orderCode, hasSignature: !!(req.body as any)?.signature },
      'PayOS webhook signature verification failed'
    );
    throw ApiError.badRequest('Chữ ký không hợp lệ');
  }

  const result = await settlePaidOrder(data.orderCode, {
    amount: data.amount,
    reference: data.reference,
  });

  if (result === 'not-found') {
    // PayOS gửi webhook test (orderCode 123) khi xác nhận URL — trả 200 bình thường.
    logger.warn({ orderCode: data.orderCode }, 'Webhook cho orderCode không tồn tại');
  } else if (result === 'not-pending') {
    logger.warn({ orderCode: data.orderCode }, 'Webhook cho đơn đã hết hạn/huỷ — cần đối soát tay');
  } else if (result === 'amount-mismatch') {
    // Số tiền webhook lệch đơn → KHÔNG cộng credits, đơn giữ pending.
    // Retry không sửa được số tiền sai nên vẫn trả 200 cho PayOS, NHƯNG phải
    // loud để đối soát tay (tiền đã vào nhưng user chưa được credit).
    logger.error(
      { orderCode: data.orderCode, receivedAmount: data.amount },
      'Webhook amount-mismatch — đơn giữ pending, cần đối soát tay (tiền có thể đã vào)'
    );
    Sentry.captureMessage(
      `PayOS webhook amount-mismatch for order ${data.orderCode} (received ${data.amount})`,
      'error'
    );
  }

  res.json({ success: true });
});
