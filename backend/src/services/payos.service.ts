import PayOS from '@payos/node';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

// Bọc SDK PayOS sau một interface mỏng để:
// 1. Controller không phụ thuộc trực tiếp SDK (mock được khi test).
// 2. Khởi tạo lazy — server vẫn chạy bình thường khi chưa có PayOS key.

let client: PayOS | null = null;

export function isPayosConfigured(): boolean {
  return !!(env.PAYOS_CLIENT_ID && env.PAYOS_API_KEY && env.PAYOS_CHECKSUM_KEY);
}

function getClient(): PayOS {
  if (!isPayosConfigured()) {
    throw new ApiError(503, 'Thanh toán chưa được cấu hình. Liên hệ quản trị viên.');
  }
  if (!client) {
    client = new PayOS(env.PAYOS_CLIENT_ID!, env.PAYOS_API_KEY!, env.PAYOS_CHECKSUM_KEY!);
  }
  return client;
}

export interface PayosCheckout {
  checkoutUrl: string;
  qrCode: string; // chuỗi EMV VietQR — frontend render thành ảnh QR
}

export async function createPaymentLink(params: {
  orderCode: number;
  amount: number;
  description: string; // PayOS giới hạn 25 ký tự
  expiredAt: number; // unix seconds
}): Promise<PayosCheckout> {
  const res = await getClient().createPaymentLink({
    orderCode: params.orderCode,
    amount: params.amount,
    description: params.description,
    returnUrl: `${env.FRONTEND_URL}/?payment=success&orderCode=${params.orderCode}`,
    cancelUrl: `${env.FRONTEND_URL}/?payment=cancelled&orderCode=${params.orderCode}`,
    expiredAt: params.expiredAt,
  });
  return { checkoutUrl: res.checkoutUrl, qrCode: res.qrCode };
}

/** Verify chữ ký webhook bằng Checksum Key. Throw nếu chữ ký sai. */
export function verifyWebhook(body: unknown): { orderCode: number; amount: number; reference?: string } {
  const data = getClient().verifyPaymentWebhookData(body as any);
  return { orderCode: data.orderCode, amount: data.amount, reference: data.reference };
}

/** Đối soát chủ động trạng thái đơn với PayOS (fallback khi webhook không tới). */
export async function getPaymentStatus(
  orderCode: number
): Promise<{ status: 'PAID' | 'PENDING' | 'CANCELLED' | 'EXPIRED' | string; amount: number }> {
  const info = await getClient().getPaymentLinkInformation(orderCode);
  return { status: info.status, amount: info.amount };
}
