import rateLimitLib from 'express-rate-limit';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
}

/**
 * Wrapper around express-rate-limit giữ chữ ký cũ để các route đang dùng
 * không phải đổi. Memory store — chỉ phù hợp single-instance. Khi scale
 * multi-instance / serverless, swap sang rate-limit-redis store.
 */
export function rateLimit({ windowMs, max, message = 'Qua nhieu yeu cau, vui long thu lai sau.' }: RateLimitOptions) {
  return rateLimitLib({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
  });
}
