import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';
import { PaymentOrder, IPaymentOrder, ORDER_PENDING_TTL_MS } from '../models/PaymentOrder';
import { createPendingOrder, settlePaidOrder, expireStaleOrder } from '../services/payment.service';
import * as vietqrService from '../services/vietqr.service';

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

// POST /api/payments/checkout — tạo đơn + QR động VietQR
export const checkout = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!vietqrService.isVietqrConfigured()) {
    throw new ApiError(503, 'Thanh toán chưa được cấu hình. Liên hệ quản trị viên.');
  }
  const { packageId } = req.body;
  const order = await createPendingOrder(String(req.user!._id), packageId);

  let qr;
  try {
    qr = await vietqrService.generateQr({ orderCode: order.orderCode, amount: order.amount });
  } catch (err) {
    // VietQR lỗi → huỷ đơn vừa tạo để không rác pending
    await PaymentOrder.updateOne({ _id: order._id, status: 'pending' }, { $set: { status: 'cancelled' } });
    logger.error({ err, orderCode: order.orderCode }, 'VietQR generateQr failed');
    if (err instanceof ApiError) throw err;
    throw new ApiError(502, 'Không kết nối được cổng thanh toán, vui lòng thử lại');
  }

  res.status(201).json({
    success: true,
    data: { ...orderResponse(order), qrCode: qr.qrCode, qrLink: qr.qrLink ?? null },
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

// POST /api/payments/orders/:orderCode/sync — đối soát chủ động với VietQR
// (fallback khi callback không tới, ví dụ dev local không có URL public)
export const syncOrder = asyncHandler(async (req: AuthRequest, res: Response) => {
  const orderCode = Number(req.params.orderCode);
  if (!Number.isSafeInteger(orderCode)) throw ApiError.badRequest('Mã đơn không hợp lệ');

  let order: IPaymentOrder | null = await PaymentOrder.findOne({ orderCode, userId: req.user!._id });
  if (!order) throw ApiError.notFound('Không tìm thấy đơn hàng');

  if (order.status === 'pending') {
    const info = await vietqrService.checkOrder(orderCode);
    if (info.status === 'PAID') {
      // Cùng code path cộng credits với callback → idempotent.
      await settlePaidOrder(orderCode, { amount: info.amount, reference: info.reference });
    } else if (info.status === 'CANCELLED') {
      await PaymentOrder.updateOne({ orderCode, status: 'pending' }, { $set: { status: 'cancelled' } });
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

// ── Callback VietQR.vn gọi vào (public routes) ──────────────────────────────
// Flow theo spec api.vietqr.vn: VietQR xin Bearer token qua Basic auth, rồi gọi
// transaction-sync kèm token đó khi có biến động số dư.

// POST /api/payments/vietqr/token
export const vietqrToken = asyncHandler(async (req: Request, res: Response) => {
  if (!vietqrService.isCallbackConfigured()) {
    throw new ApiError(503, 'Thanh toán chưa được cấu hình');
  }
  if (!vietqrService.verifyCallbackBasicAuth(req.headers.authorization)) {
    logger.warn('VietQR callback token: Basic auth không hợp lệ');
    throw new ApiError(401, 'Unauthorized');
  }
  res.json(vietqrService.signCallbackToken());
});

// Format response theo spec transaction-sync của VietQR.
function syncResponse(error: boolean, reason: string | null, reftransactionid: string | null) {
  return {
    error,
    errorReason: reason,
    toastMessage: reason ?? '',
    object: reftransactionid ? { reftransactionid } : null,
  };
}

// POST /api/payments/vietqr/bank/api/transaction-sync
export const vietqrTransactionSync = asyncHandler(async (req: Request, res: Response) => {
  if (!vietqrService.isCallbackConfigured()) {
    throw new ApiError(503, 'Thanh toán chưa được cấu hình');
  }
  if (!vietqrService.verifyCallbackToken(req.headers.authorization)) {
    logger.warn('VietQR transaction-sync: Bearer token không hợp lệ');
    return res.status(401).json(syncResponse(true, 'INVALID_TOKEN', null));
  }

  const body = req.body as {
    transactionid?: string;
    transType?: string;
    amount?: number;
    orderId?: string;
    content?: string;
  };
  const reference = body.transactionid ?? null;

  // Chỉ xử lý giao dịch ghi có (tiền vào); ghi nợ xác nhận luôn để VietQR không retry.
  if (body.transType && body.transType !== 'C') {
    return res.json(syncResponse(false, null, reference));
  }

  const orderCode = Number(body.orderId);
  if (!Number.isSafeInteger(orderCode)) {
    logger.warn({ orderId: body.orderId, content: body.content }, 'VietQR sync: orderId không hợp lệ');
    return res.json(syncResponse(false, null, reference));
  }

  const result = await settlePaidOrder(orderCode, {
    amount: Number(body.amount),
    reference: reference ?? undefined,
  });

  if (result === 'amount-mismatch') {
    // Không cộng credits — báo lỗi để hiện trên dashboard VietQR, đối soát tay.
    return res.status(400).json(syncResponse(true, 'AMOUNT_MISMATCH', reference));
  }
  if (result === 'not-found') {
    logger.warn({ orderCode }, 'VietQR sync cho orderCode không tồn tại');
  } else if (result === 'not-pending') {
    logger.warn({ orderCode }, 'VietQR sync cho đơn đã hết hạn/huỷ — cần đối soát tay');
  }
  // 'awarded' | 'already-settled' | 'not-found' | 'not-pending' → xác nhận để không retry vô hạn.
  res.json(syncResponse(false, null, reference));
});
