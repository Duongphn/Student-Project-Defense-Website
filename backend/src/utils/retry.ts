// Retry helper cho gọi Gemini. Chỉ retry trên lỗi tạm thời (5xx, timeout, RPC unavailable).
// Không retry trên INVALID_ARGUMENT (lỗi prompt) hay PERMISSION_DENIED (lỗi cấu hình).

interface RetryOptions {
  retries?: number;
  backoffMs?: number[]; // delay tường minh giữa mỗi lần retry (ghi đè backoff lũy thừa)
  baseMs?: number; // backoff lũy thừa: base * 2^attempt (khi không truyền backoffMs)
  maxMs?: number; // trần của một lần chờ backoff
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
  /timed out/i, // withTimeout (utils/genaiFiles) ném "<label> timed out after <ms>ms"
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

// Backoff cho lần thử `attempt` (0-based). Ưu tiên mảng backoffMs tường minh (tương
// thích cũ); nếu không, dùng lũy thừa base*2^attempt có trần maxMs + jitter (50–100%)
// để tránh "thundering herd" khi nhiều request cùng retry sau một đợt 503.
function computeBackoff(attempt: number, opts: RetryOptions): number {
  if (opts.backoffMs && opts.backoffMs.length > 0) {
    return opts.backoffMs[Math.min(attempt, opts.backoffMs.length - 1)];
  }
  const base = opts.baseMs ?? 1000;
  const max = opts.maxMs ?? 16000;
  const exp = Math.min(base * 2 ** attempt, max);
  return Math.round(exp * (0.5 + Math.random() * 0.5));
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  // 4 lần retry (tối đa 5 lần gọi): các model Gemini mới hay trả 503 "high demand"
  // theo đợt ngắn — thêm vài nhịp backoff lũy thừa giúp vượt qua mà không cần can thiệp.
  const retries = opts.retries ?? 4;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === retries || !isTransient(err)) break;
      opts.onRetry?.(attempt + 1, err);
      await delay(computeBackoff(attempt, opts));
    }
  }
  throw lastError;
}
