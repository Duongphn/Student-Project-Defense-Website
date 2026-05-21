import { Response, NextFunction } from 'express';
import { AuthRequest, authMiddleware } from './auth.middleware';
import { ApiError } from '../utils/ApiError';

export const requireAdmin = [
  authMiddleware,
  (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user?.isAdmin) return next(ApiError.forbidden('Chỉ admin mới có quyền truy cập'));
    next();
  },
];
