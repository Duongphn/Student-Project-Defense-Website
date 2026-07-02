import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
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

  // Multer upload errors (file size/type/etc.) → 4xx, not 500.
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        message: 'File vượt quá dung lượng cho phép',
      });
    }
    return res.status(400).json({
      success: false,
      message: `Lỗi upload file: ${err.code}`,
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

  // Mongoose CastError (vd :id không phải ObjectId hợp lệ) → 400, không phải 500.
  // Tránh log/track sai thành lỗi hệ thống khi client gửi param rác.
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Tham số không hợp lệ',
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
