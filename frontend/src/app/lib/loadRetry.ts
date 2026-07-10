// Phân loại + retry cho các lần TẢI dữ liệu (đọc). Dùng chung cho các trang hay
// "không tải được" trên production (SessionDetail, Dashboard, AIAnalysis, DefenseSetup).
//
// Lỗi TẠM THỜI (mạng/timeout/5xx) — hay gặp trên production do Render cold start,
// redeploy hoặc DB chậm — thì đáng retry. Local gần như không có blip nào nên các
// lỗi này chỉ xuất hiện trên production, giải thích vì sao "chỉ prod mới lỗi".

export const isTransientLoadError = (e: any): boolean =>
  !!e?.isNetwork || !!e?.isTimeout || (typeof e?.status === 'number' && e.status >= 500);

// 404/400 = tài nguyên đã bị xoá, hoặc id cũ/hỏng (vd sessionId trong localStorage).
export const isDeadResourceError = (e: any): boolean =>
  e?.status === 404 || e?.status === 400;

/**
 * Gọi `fn`, tự thử lại khi gặp lỗi TẠM THỜI với backoff tăng dần, rồi ném lỗi cuối
 * cùng nếu vẫn thất bại. Lỗi vĩnh viễn (4xx) ném NGAY, không retry — để caller tự
 * xử lý (self-heal id cũ, hiện empty, v.v.).
 *
 * `isCancelled` cho phép hủy giữa các lần chờ (vd component đã unmount) — khi bị hủy
 * sẽ ném lại lỗi vừa bắt để caller thoát sớm.
 *
 * Mặc định 2 lần retry (800ms → 2500ms): network fail nhanh nên tốn ~vài giây; còn
 * cold-start timeout thì lần thử sau thường đã gặp server đã "ấm" và thành công.
 */
export async function withTransientRetry<T>(
  fn: () => Promise<T>,
  opts: { delays?: number[]; isCancelled?: () => boolean } = {},
): Promise<T> {
  const delays = opts.delays ?? [800, 2500];
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (opts.isCancelled?.()) throw e;
      if (isTransientLoadError(e) && attempt < delays.length) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
        if (opts.isCancelled?.()) throw e;
        continue;
      }
      throw e;
    }
  }
}
