import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';
import { trackError } from '../services/admin.service';

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ApiError) {
    if (err.statusCode >= 500) trackError(err.statusCode, err.message, req.path);
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    // Extract per-field messages without leaking model names or schema paths.
    const mongooseErr = err as any;
    const fieldErrors: Record<string, string> = {};
    if (mongooseErr.errors && typeof mongooseErr.errors === 'object') {
      for (const [field, detail] of Object.entries(mongooseErr.errors)) {
        const d = detail as any;
        fieldErrors[field] = d?.message ?? 'Giá trị không hợp lệ';
      }
    }
    return res.status(400).json({
      success: false,
      message: 'Dữ liệu không hợp lệ',
      errors: fieldErrors,
    });
  }

  // Mongoose duplicate key
  if ((err as any).code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'Dữ liệu đã tồn tại',
    });
  }

  trackError(500, err.message || 'Lỗi hệ thống', req.path);
  logger.error({ err, reqId: (req as any).id, path: req.path }, 'Unhandled error');
  return res.status(500).json({
    success: false,
    message: 'Lỗi hệ thống',
  });
};
