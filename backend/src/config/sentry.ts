import * as Sentry from '@sentry/node';
import { env } from './env';
import { logger } from './logger';

let initialized = false;

/**
 * Khởi tạo Sentry. No-op nếu SENTRY_DSN không được set — cho phép dev/local
 * chạy mà không cần Sentry account, đồng thời cho phép prod-environment
 * bật bằng cách set env var.
 */
export function initSentry() {
  if (initialized) return;
  if (!env.SENTRY_DSN) {
    logger.info('Sentry disabled (SENTRY_DSN not set)');
    return;
  }

  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    // Sample rate thấp cho performance traces — tăng khi cần.
    tracesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
  });

  initialized = true;
  logger.info({ env: env.NODE_ENV }, 'Sentry initialized');
}

export { Sentry };
