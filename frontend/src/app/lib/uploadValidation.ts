// Client-side guard khớp giới hạn backend (MAX_FILE_SIZE 500MB + ALLOWED_EXTENSIONS)
// để chặn sớm file sai định dạng/quá lớn — tránh upload xong mới bị server từ chối.
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = ['.ppt', '.pptx', '.pdf', '.mp4', '.avi', '.mov', '.txt', '.doc', '.docx'];

export function validateUploadFile(file: File): string | null {
  const dot = file.name.lastIndexOf('.');
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return `Định dạng ${ext || 'file này'} không được hỗ trợ. Cho phép: ${ACCEPTED_EXTENSIONS.join(', ')}.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'File vượt quá dung lượng cho phép (tối đa 500 MB).';
  }
  return null;
}

// m:ss cho đồng hồ "đang phân tích" — cảm nhận tiến trình rõ hơn spinner vô định.
export const formatElapsed = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
