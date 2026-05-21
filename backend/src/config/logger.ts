import pino from 'pino';
import pinoHttp from 'pino-http';
import { randomUUID } from 'crypto';
import { env } from './env';

const isProd = env.NODE_ENV === 'production';

export const logger = pino({
  level: env.LOG_LEVEL,
  // Trong dev dùng pretty-print, prod giữ JSON để aggregator (Logflare/Datadog) parse.
  transport: isProd
    ? undefined
    : {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
      },
  // Redact các field nhạy cảm để không leak vào log
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.password',
      'req.body.currentPassword',
      'req.body.newPassword',
      'req.body.refreshToken',
    ],
    censor: '[REDACTED]',
  },
});

/**
 * Eagerly set X-Request-Id header trước khi bất kỳ middleware sau gửi response.
 * pino-http's genReqId chạy lazily nên không guarantee header được set kịp khi
 * downstream middleware (rate-limit, error handler) gọi res.status().send().
 */
export function requestIdMiddleware(req: any, res: any, next: any) {
  const existing = req.headers['x-request-id'];
  const id = typeof existing === 'string' && existing ? existing : randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}

export const httpLogger = pinoHttp({
  logger,
  // pino-http sẽ dùng req.id đã được set bởi requestIdMiddleware
  genReqId: (req) => (req as any).id,
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  // Health check không cần log mỗi request, sẽ noise log
  autoLogging: {
    ignore: (req) => req.url === '/api/health',
  },
});
