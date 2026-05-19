import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default('5000'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/thesiscore'),
  JWT_SECRET: z.string().default('thesiscore_jwt_secret_dev'),
  JWT_REFRESH_SECRET: z.string().default('thesiscore_refresh_secret_dev'),
  JWT_EXPIRES_IN: z.string().default('1d'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  UPLOAD_DIR: z.string().default('uploads'),
  MAX_FILE_SIZE: z.string().default('524288000'),
  MAX_VIDEO_ANALYSIS_FILE_SIZE: z.string().default('209715200'),
  MAX_VIDEO_DURATION_SECONDS: z.string().default('600'),
  MEDIA_ANALYSIS_TIMEOUT_MS: z.string().default('180000'),
  MEDIA_ANALYSIS_MODEL: z.string().default('gemini-2.5-flash'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
