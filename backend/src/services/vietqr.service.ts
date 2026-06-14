import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';

// Bọc API VietQR.vn (api.vietqr.vn) sau một interface mỏng để:
// 1. Controller không phụ thuộc trực tiếp HTTP API (mock được khi test).
// 2. Server vẫn chạy bình thường khi chưa cấu hình VietQR — checkout trả 503.
//
// Hai chiều tích hợp:
// - Chiều gọi đi (mình → VietQR): token_generate, generate-customer (tạo QR), check-order (đối soát).
// - Chiều callback (VietQR → mình): họ xin Bearer token qua Basic auth rồi gọi
//   transaction-sync khi tiền về — xem signCallbackToken/verifyCallbackToken.

const FETCH_TIMEOUT_MS = 15_000;

/** Đủ cấu hình để gọi API VietQR (tạo QR, đối soát). */
export function isVietqrConfigured(): boolean {
  return !!(
    env.VIETQR_USERNAME &&
    env.VIETQR_PASSWORD &&
    env.VIETQR_BANK_CODE &&
    env.VIETQR_BANK_ACCOUNT &&
    env.VIETQR_USER_BANK_NAME
  );
}

/** Đủ cấu hình để nhận callback từ VietQR (token + transaction-sync). */
export function isCallbackConfigured(): boolean {
  return !!(
    env.VIETQR_CALLBACK_USERNAME &&
    env.VIETQR_CALLBACK_PASSWORD &&
    env.VIETQR_CALLBACK_TOKEN_SECRET
  );
}

function requireConfigured(): void {
  if (!isVietqrConfigured()) {
    throw new ApiError(503, 'Thanh toán chưa được cấu hình. Liên hệ quản trị viên.');
  }
}

// ── Chiều gọi đi: token VietQR cấp cho mình ─────────────────────────────────

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getToken(): Promise<string> {
  requireConfigured();
  // Trừ 60s đệm để không dùng token sát hạn.
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) return cachedToken.value;

  const basic = Buffer.from(`${env.VIETQR_USERNAME}:${env.VIETQR_PASSWORD}`).toString('base64');
  const res = await fetch(`${env.VIETQR_API_BASE}/vqr/api/token_generate`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    logger.error({ status: res.status }, 'VietQR token_generate failed');
    throw new ApiError(502, 'Không kết nối được cổng thanh toán, vui lòng thử lại');
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    logger.error({ data }, 'VietQR token_generate trả về thiếu access_token');
    throw new ApiError(502, 'Không kết nối được cổng thanh toán, vui lòng thử lại');
  }
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 300) * 1000,
  };
  return cachedToken.value;
}

async function vietqrPost<T>(path: string, body: unknown): Promise<T> {
  const token = await getToken();
  const res = await fetch(`${env.VIETQR_API_BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    logger.error({ path, status: res.status, data }, 'VietQR API call failed');
    throw new ApiError(502, 'Không kết nối được cổng thanh toán, vui lòng thử lại');
  }
  return data as T;
}

export interface VietqrCheckout {
  qrCode: string; // chuỗi EMV VietQR — frontend render thành ảnh QR
  qrLink?: string; // link ảnh QR do VietQR host (nếu có)
}

/** Tạo QR động (qrType 0): có amount + orderId, VietQR callback khi tiền về. */
export async function generateQr(params: { orderCode: number; amount: number }): Promise<VietqrCheckout> {
  const res = await vietqrPost<{ qrCode?: string; qrLink?: string }>('/vqr/api/qr/generate-customer', {
    bankCode: env.VIETQR_BANK_CODE,
    bankAccount: env.VIETQR_BANK_ACCOUNT,
    userBankName: env.VIETQR_USER_BANK_NAME,
    // Nội dung CK tối đa 23 ký tự không dấu — dùng orderCode để đối soát tay khi cần.
    content: `DH${params.orderCode}`,
    qrType: 0,
    amount: params.amount,
    orderId: String(params.orderCode),
    transType: 'C',
  });
  if (!res.qrCode) {
    logger.error({ res }, 'VietQR generate-customer trả về thiếu qrCode');
    throw new ApiError(502, 'Không kết nối được cổng thanh toán, vui lòng thử lại');
  }
  return { qrCode: res.qrCode, qrLink: res.qrLink };
}

// Trạng thái giao dịch ecommerce VietQR: 0 = chờ thanh toán, 1 = thành công, 2 = đã huỷ.
interface VietqrEcommerceTransaction {
  orderId?: string;
  referenceNumber?: string;
  amount?: number;
  status?: number;
  timePaid?: number;
}

/** Đối soát chủ động theo orderId (fallback khi callback không tới, ví dụ dev local). */
export async function checkOrder(
  orderCode: number
): Promise<{ status: 'PAID' | 'PENDING' | 'CANCELLED' | 'UNKNOWN'; amount: number; reference?: string }> {
  requireConfigured();
  const checkSum = crypto
    .createHash('md5')
    .update(`${env.VIETQR_BANK_ACCOUNT}${env.VIETQR_USERNAME}`)
    .digest('hex');
  const res = await vietqrPost<VietqrEcommerceTransaction[] | { object?: VietqrEcommerceTransaction[] }>(
    '/vqr/api/ecommerce-transactions/check-order',
    {
      bankAccount: env.VIETQR_BANK_ACCOUNT,
      type: '0', // 0 = tra theo orderId
      value: String(orderCode),
      checkSum,
    }
  );
  const list = Array.isArray(res) ? res : (res?.object ?? []);
  const tx = list.find((t) => t.orderId === String(orderCode)) ?? list[0];
  if (!tx) return { status: 'UNKNOWN', amount: 0 };
  const status = tx.status === 1 ? 'PAID' : tx.status === 2 ? 'CANCELLED' : 'PENDING';
  return { status, amount: Number(tx.amount ?? 0), reference: tx.referenceNumber };
}

// ── Chiều callback: token mình cấp cho VietQR ───────────────────────────────

const CALLBACK_TOKEN_TTL_SECONDS = 300;

/** Kiểm tra Basic auth của VietQR khi họ xin token callback. */
export function verifyCallbackBasicAuth(header: string | undefined): boolean {
  if (!isCallbackConfigured() || !header?.startsWith('Basic ')) return false;
  const expected = Buffer.from(
    `${env.VIETQR_CALLBACK_USERNAME}:${env.VIETQR_CALLBACK_PASSWORD}`
  ).toString('base64');
  const given = Buffer.from(header.slice('Basic '.length));
  const want = Buffer.from(expected);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}

/** Cấp Bearer token ngắn hạn cho VietQR dùng khi gọi transaction-sync. */
export function signCallbackToken(): { access_token: string; token_type: 'Bearer'; expires_in: number } {
  return {
    access_token: jwt.sign({ iss: 'vietqr-callback' }, env.VIETQR_CALLBACK_TOKEN_SECRET!, {
      expiresIn: CALLBACK_TOKEN_TTL_SECONDS,
    }),
    token_type: 'Bearer',
    expires_in: CALLBACK_TOKEN_TTL_SECONDS,
  };
}

/** Verify Bearer token VietQR gửi kèm transaction-sync. */
export function verifyCallbackToken(header: string | undefined): boolean {
  if (!isCallbackConfigured() || !header?.startsWith('Bearer ')) return false;
  try {
    const payload = jwt.verify(header.slice('Bearer '.length), env.VIETQR_CALLBACK_TOKEN_SECRET!);
    return typeof payload === 'object' && payload.iss === 'vietqr-callback';
  } catch {
    return false;
  }
}
