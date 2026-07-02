// Giới hạn số tác vụ async chạy ĐỒNG THỜI (semaphore). Dùng để chặn việc bắn quá
// nhiều request Gemini cùng lúc — nguyên nhân gây lỗi 503 "high demand / UNAVAILABLE"
// ở bước chấm câu nói và TTS khi nhiều câu xử lý song song.

export function createLimiter(maxConcurrent: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  const acquire = (): Promise<void> =>
    new Promise((resolve) => {
      if (active < maxConcurrent) {
        active++;
        resolve();
      } else {
        queue.push(resolve);
      }
    });

  const release = (): void => {
    active--;
    const next = queue.shift();
    if (next) {
      active++;
      next();
    }
  };

  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    await acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  };
}

// Hạn mức Gemini DÙNG CHUNG toàn tiến trình (chấm + TTS chia sẻ cùng khả dụng/quota
// của project). Mặc định 3 (đủ thấp để tránh 503 vốn xuất hiện ở mức ~5 đồng thời),
// chỉnh được qua env GEMINI_MAX_CONCURRENCY.
const GEMINI_MAX_CONCURRENCY = Math.max(1, Number(process.env.GEMINI_MAX_CONCURRENCY) || 3);
export const runGemini = createLimiter(GEMINI_MAX_CONCURRENCY);
