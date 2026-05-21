import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';

function getDevice(req: Request): string {
  const ua = req.headers['user-agent'];
  if (typeof ua === 'string' && ua.trim()) return ua.substring(0, 200);
  return 'unknown';
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await AuthService.register(req.body, getDevice(req));
  res.status(201).json({ success: true, data: result });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const result = await AuthService.login(email, password, getDevice(req));
  res.json({ success: true, data: result });
});

export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  const tokens = await AuthService.refreshToken(refreshToken, getDevice(req));
  res.json({ success: true, data: tokens });
});

export const logout = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { refreshToken } = req.body || {};
  await AuthService.logout(req.user._id, refreshToken);
  res.json({ success: true, message: 'Đăng xuất thành công' });
});
