import { Request, Response, NextFunction } from 'express';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
}

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit({ windowMs, max, message = 'Qua nhieu yeu cau, vui long thu lai sau.' }: RateLimitOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization || '';
    const key = `${req.ip}:${token}:${req.method}:${req.baseUrl}${req.route?.path || req.path}`;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (bucket.count >= max) {
      return res.status(429).json({ success: false, message });
    }

    bucket.count += 1;
    return next();
  };
}
