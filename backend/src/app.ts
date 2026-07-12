import express from 'express';
import path from 'path';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env';
import { connectDB } from './config/database';
import { corsOptions } from './config/cors';
import { logger, httpLogger, requestIdMiddleware } from './config/logger';
import { initSentry, Sentry } from './config/sentry';
import { errorHandler } from './middleware/error.middleware';
import { reapStuckAnalyses } from './controllers/analysis.controller';
import { getUploadDir } from './utils/uploadPaths';

initSentry();

// Route imports
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import documentRoutes from './routes/document.routes';
import sessionRoutes from './routes/session.routes';
import analysisRoutes from './routes/analysis.routes';
import qaRoutes from './routes/qa.routes';
import englishRoutes from './routes/english.routes';
import dashboardRoutes from './routes/dashboard.routes';
import adminRoutes from './routes/admin.routes';
import feedbackRoutes from './routes/feedback.routes';
import subjectsRoutes from './routes/subjects.routes';
import paymentRoutes from './routes/payment.routes';
import visitRoutes from './routes/visit.routes';

const app = express();

// Behind Render's reverse proxy (TLS terminated upstream). Trust exactly 1 hop
// so express-rate-limit keys on the real client IP (req.ip) instead of bucketing
// every user under the proxy IP. Numeric 1 (not `true`) to avoid the spoofable
// trust-all bypass.
app.set('trust proxy', 1);

// Request ID phải set trước mọi middleware khác để header luôn xuất hiện
// kể cả khi rate-limit/helmet/error handler short-circuit response.
app.use(requestIdMiddleware);
app.use(httpLogger);

// Security headers
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],       // API returns JSON, nothing to load
        frameAncestors: ["'none'"],   // prevents clickjacking on any error pages
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // FE/BE on different domains
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: false },
  })
);

// Middleware
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Serve ONLY uploaded avatars statically (NOT the whole upload root — documents
// there are auth-protected via their download route). helmet's
// crossOriginResourcePolicy is already 'cross-origin' for FE <img> loads.
app.use('/uploads/avatars', express.static(path.join(getUploadDir(), 'avatars')));

// Health check (liveness + readiness): trả 503 khi MongoDB không connected
// để load balancer / Render auto-restart hoặc remove khỏi pool.
app.get('/api/health', (_req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus =
    dbState === 1 ? 'connected' : dbState === 2 ? 'connecting' : dbState === 3 ? 'disconnecting' : 'disconnected';
  const ok = dbState === 1;
  res.status(ok ? 200 : 503).json({
    success: ok,
    message: ok ? 'ThesisCore API is running' : 'Service unavailable',
    db: dbStatus,
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api/qa', qaRoutes);
app.use('/api/english', englishRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/subjects', subjectsRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/visits', visitRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route không tồn tại' });
});

// Báo Sentry trước khi error handler trả response
app.use((err: any, _req: any, _res: any, next: any) => {
  if (env.SENTRY_DSN) Sentry.captureException(err);
  next(err);
});

// Error handler
app.use(errorHandler);

// Global safety net: log + report mọi rejection/exception lọt ra ngoài handler
// (vd job fire-and-forget `void processAnalysisJob(...)` hoặc setInterval reaper) thay
// vì để Node chỉ in cảnh báo rồi có thể crash im lặng. Không tự exit ở unhandledRejection
// để một lỗi không nghiêm trọng không làm sập cả server.
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
  if (env.SENTRY_DSN) Sentry.captureException(reason);
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  if (env.SENTRY_DSN) Sentry.captureException(err);
});

// Start server
const PORT = parseInt(env.PORT);

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    logger.info(
      { port: PORT, frontend: env.FRONTEND_URL, sentry: !!env.SENTRY_DSN },
      'ThesisCore backend started'
    );
  });

  // Quét doc bị stuck ở 'analyzing' quá lâu (server crash giữa job).
  // Chạy mỗi 5 phút, fire-and-forget — lỗi không làm crash app.
  setInterval(() => {
    reapStuckAnalyses().catch((err) => logger.warn({ err }, 'reapStuckAnalyses failed'));
  }, 5 * 60 * 1000).unref();
};

startServer().catch((err) => logger.fatal({ err }, 'Failed to start server'));
