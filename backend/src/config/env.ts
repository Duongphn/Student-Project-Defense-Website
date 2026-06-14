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
  MEDIA_ANALYSIS_MODEL: z.string().default('gemini-2.5-flash'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  // VietQR.vn (thanh toán chuyển khoản VietQR) — optional: thiếu key thì API thanh toán trả 503.
  VIETQR_API_BASE: z.string().default('https://api.vietqr.org'), // dev: https://dev.vietqr.org
  VIETQR_USERNAME: z.string().optional(),
  VIETQR_PASSWORD: z.string().optional(),
  VIETQR_BANK_CODE: z.string().optional(),
  VIETQR_BANK_ACCOUNT: z.string().optional(),
  VIETQR_USER_BANK_NAME: z.string().optional(),
  // Cặp Basic auth mình tự đặt + khai trên dashboard VietQR để họ gọi callback vào mình.
  VIETQR_CALLBACK_USERNAME: z.string().optional(),
  VIETQR_CALLBACK_PASSWORD: z.string().optional(),
  VIETQR_CALLBACK_TOKEN_SECRET: z.string().optional(),
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
