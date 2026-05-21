import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { connectDB } from './config/database';
import { corsOptions } from './config/cors';
import { errorHandler } from './middleware/error.middleware';

// Route imports
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import documentRoutes from './routes/document.routes';
import analysisRoutes from './routes/analysis.routes';
import qaRoutes from './routes/qa.routes';
import englishRoutes from './routes/english.routes';
import dashboardRoutes from './routes/dashboard.routes';

const app = express();

// Security headers
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: false, // API JSON-only, no HTML to protect
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // FE/BE on different domains
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: false },
  })
);

// Middleware
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'ThesisCore API is running',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api/qa', qaRoutes);
app.use('/api/english', englishRoutes);
app.use('/api/dashboard', dashboardRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route không tồn tại' });
});

// Error handler
app.use(errorHandler);

// Start server
const PORT = parseInt(env.PORT);

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`
🚀 ThesisCore Backend Server
━━━━━━━━━━━━━━━━━━━━━━━━━━━
📡 Port:     ${PORT}
🌐 URL:      http://localhost:${PORT}
💊 Health:   http://localhost:${PORT}/api/health
📁 Frontend: ${env.FRONTEND_URL}
━━━━━━━━━━━━━━━━━━━━━━━━━━━
    `);
  });
};

startServer().catch(console.error);
