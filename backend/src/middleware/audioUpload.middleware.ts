import multer from 'multer';
import { ApiError } from '../utils/ApiError';

// Thu âm Mock Defense: file nhỏ (≤ ~2 phút opus ≈ 1-2MB) → giữ trong memory,
// gửi thẳng cho Gemini dạng base64, KHÔNG ghi xuống đĩa (spec: không lưu audio).
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10MB

// MediaRecorder: Chrome/Edge/Firefox → audio/webm; Safari → audio/mp4.
const ALLOWED_AUDIO_MIMETYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'];

export const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES },
  fileFilter: (_req, file, cb) => {
    // mimetype có thể kèm codec: "audio/webm;codecs=opus" → so phần gốc.
    const base = file.mimetype.split(';')[0].trim().toLowerCase();
    if (ALLOWED_AUDIO_MIMETYPES.includes(base)) {
      cb(null, true);
    } else {
      cb(ApiError.badRequest(`Không hỗ trợ định dạng âm thanh ${file.mimetype}`));
    }
  },
});
