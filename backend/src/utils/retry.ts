// Retry helper cho gọi Gemini. Chỉ retry trên lỗi tạm thời (5xx, timeout, RPC unavailable).
// Không retry trên INVALID_ARGUMENT (lỗi prompt) hay PERMISSION_DENIED (lỗi cấu hình).

interface RetryOptions {
  retries?: number;
  backoffMs?: number[]; // delay giữa mỗi lần retry
  onRetry?: (attempt: number, error: unknown) => void;
}

const TRANSIENT_PATTERNS = [
  /INTERNAL/i,
  /UNAVAILABLE/i,
  /DEADLINE_EXCEEDED/i,
  /RESOURCE_EXHAUSTED/i,
  /\b5\d\d\b/, // 500..599
  /ECONNRESET/i,
  /ETIMEDOUT/i,
  /timeout/i,
  /socket hang up/i,
];

function isTransient(error: unknown): boolean {
  if (!error) return false;
  const message = error instanceof Error ? error.message : String(error);
  return TRANSIENT_PATTERNS.some((p) => p.test(message));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 2;
  const backoff = opts.backoffMs ?? [1000, 3000];

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === retries || !isTransient(err)) break;
      opts.onRetry?.(attempt + 1, err);
      await delay(backoff[Math.min(attempt, backoff.length - 1)]);
    }
  }
  throw lastError;
}
