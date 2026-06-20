import cors from 'cors';
import { env } from './env';

// FRONTEND_URL có thể là 1 origin hoặc danh sách phân tách dấu phẩy (vd thêm
// preview deploy, www vs non-www). Giữ tương thích ngược với cấu hình 1 origin.
const allowedOrigins = env.FRONTEND_URL.split(',').map((o) => o.trim()).filter(Boolean);

export const corsOptions: cors.CorsOptions = {
  origin(origin, callback) {
    // Cho phép request không có Origin (curl, health check, server-to-server).
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    // Origin lạ → không set CORS header (callback false) để browser tự chặn,
    // KHÔNG throw (tránh phát sinh 500 cho mỗi probe cross-origin).
    callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true, // required for httpOnly cookie + credentials:'include' fetch
};
