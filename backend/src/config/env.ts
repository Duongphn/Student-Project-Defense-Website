import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default('5000'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/thesiscore'),
  JWT_SECRET: z
    .string()
    .min(
      32,
      'JWT_SECRET phải có tối thiểu 32 ký tự. Generate: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
    ),
  JWT_REFRESH_SECRET: z
    .string()
    .min(
      32,
      'JWT_REFRESH_SECRET phải có tối thiểu 32 ký tự và khác JWT_SECRET. Generate riêng bằng crypto.randomBytes.'
    ),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  UPLOAD_DIR: z.string().default('uploads'),
  MAX_FILE_SIZE: z.string().default('524288000'),
  MAX_VIDEO_ANALYSIS_FILE_SIZE: z.string().default('209715200'),
  MAX_VIDEO_DURATION_SECONDS: z.string().default('600'),
  MEDIA_ANALYSIS_TIMEOUT_MS: z.string().default('180000'),
  // Tác vụ multimodal (audio/video) — ưu tiên model nhanh/rẻ. Về 2.5-flash ổn định
  // (đồng bộ với MEDIA_FALLBACK_MODEL) thay vì model preview hay 503 theo đợt.
  MEDIA_ANALYSIS_MODEL: z.string().default('gemini-2.5-flash'),
  // Model vision dùng để OCR PDF scan/ảnh khi text-layer rỗng (fallback trích xuất).
  EXTRACTION_VISION_MODEL: z.string().default('gemini-2.5-flash'),
  // Model cho tác vụ SINH nội dung từ tài liệu (sinh câu hỏi phản biện, sinh bộ từ vựng).
  // Về model 2.5-flash ổn định: model preview 3.x hay 503 "high demand" theo đợt và
  // KHÔNG có fallback cho tác vụ text → phân tích/sinh câu hỏi fail. thinkingLevel được
  // tự bỏ qua cho model 2.x (xem tuningFor trong ai.service).
  QUESTION_MODEL: z.string().default('gemini-2.5-flash'),
  // Model cho tác vụ CHẤM điểm (phân tích/chấm tổng, chấm câu trả lời).
  // Tách riêng để chỉnh chất lượng/chi phí từng tác vụ độc lập với media (MEDIA_ANALYSIS_MODEL).
  GRADING_MODEL: z.string().default('gemini-2.5-flash'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  // ── Text-to-Speech (Mock Defense) ─────────────────────────────────────────
  // 'gemini' = đọc bằng Gemini TTS; 'browser' = tắt cloud TTS, FE dùng Web Speech.
  TTS_PROVIDER: z.enum(['gemini', 'browser']).default('gemini'),
  // Model preview → pin được để swap khi GA.
  TTS_MODEL: z.string().default('gemini-2.5-flash-preview-tts'),
  // Tên giọng prebuilt của Gemini TTS theo persona người hỏi.
  TTS_VOICE_LECTURER: z.string().default('Kore'),
  TTS_VOICE_CLASSMATE: z.string().default('Leda'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  // PayOS (thanh toán VietQR) — optional: thiếu key thì API thanh toán trả 503.
  PAYOS_CLIENT_ID: z.string().optional(),
  PAYOS_API_KEY: z.string().optional(),
  PAYOS_CHECKSUM_KEY: z.string().optional(),
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),
}).refine((e) => e.JWT_SECRET !== e.JWT_REFRESH_SECRET, {
  // Nếu hai secret trùng nhau, một refresh token (payload chỉ có {userId}, không có
  // tokenVersion) có thể bị dùng như access token cho user tokenVersion=0. Ép khác nhau.
  message: 'JWT_SECRET và JWT_REFRESH_SECRET phải khác nhau. Generate riêng từng cái bằng crypto.randomBytes.',
  path: ['JWT_REFRESH_SECRET'],
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
