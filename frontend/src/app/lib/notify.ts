// frontend/src/app/lib/notify.ts
import { toast } from 'sonner';

/**
 * Lớp tiện ích tập trung cho toast phản hồi hành động.
 * - success: hành động người dùng hoàn tất.
 * - error: hành động thất bại; tự lấy err.message (API đã gắn), fallback tiếng Việt.
 * Chỉ dùng cho hành động NGƯỜI DÙNG CHỦ ĐỘNG. Không dùng cho load nền/polling.
 */
export const notify = {
  success: (msg: string) => toast.success(msg),
  error: (err: unknown, fallback: string) =>
    toast.error((err as { message?: string } | null)?.message || fallback),
  info: (msg: string) => toast.info(msg),
};
