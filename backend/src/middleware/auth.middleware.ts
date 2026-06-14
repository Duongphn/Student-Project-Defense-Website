import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { User, IUser } from '../models/User';

export interface AuthRequest extends Request {
  user?: IUser;
}

export const authMiddleware = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized('Token không được cung cấp');
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: string; tokenVersion?: number };

    const user = await User.findById(decoded.userId).select(
      '-password -refreshTokens -resetCodeHash -resetCodeExpiry -resetCodeAttempts'
    );
    if (!user) {
      throw ApiError.unauthorized('Người dùng không tồn tại');
    }
    if (user.isLocked) {
      throw ApiError.forbidden('Tài khoản đã bị khoá');
    }
    // Reject access tokens minted before the user's last logout / password change.
    if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      throw ApiError.unauthorized('Phiên đăng nhập đã hết hạn');
    }

    req.user = user;
    next();
  } catch (error) {
    if (error instanceof ApiError) return next(error);
    next(ApiError.unauthorized('Token không hợp lệ'));
  }
};
