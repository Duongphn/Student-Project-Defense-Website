import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { env } from '../config/env';
import { parseDurationToMs } from '../utils/duration';

const REFRESH_COOKIE = 'refreshToken';
// Cookie lifetime tracks the refresh-token TTL so they never diverge.
const REFRESH_COOKIE_MAX_AGE_MS = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN);

function setRefreshCookie(res: Response, token: string) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,                          // not accessible to JS
    secure: isProd,                          // HTTPS only in production
    sameSite: isProd ? 'strict' : 'lax',    // lax in dev (localhost needs it)
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,       // tracks JWT_REFRESH_EXPIRES_IN
  });
}

function clearRefreshCookie(res: Response) {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
  });
}

function getDevice(req: Request): string {
  const ua = req.headers['user-agent'];
  if (typeof ua === 'string' && ua.trim()) return ua.substring(0, 200);
  return 'unknown';
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await AuthService.register(req.body, getDevice(req));
  setRefreshCookie(res, result.refreshToken);
  // Don't send refreshToken in body — it's in the httpOnly cookie now
  res.status(201).json({
    success: true,
    data: { user: result.user, accessToken: result.accessToken },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const result = await AuthService.login(email, password, getDevice(req));
  setRefreshCookie(res, result.refreshToken);
  res.json({
    success: true,
    data: { user: result.user, accessToken: result.accessToken },
  });
});

export const googleLogin = asyncHandler(async (req: Request, res: Response) => {
  const { idToken } = req.body;
  const result = await AuthService.loginWithGoogle(idToken, getDevice(req));
  setRefreshCookie(res, result.refreshToken);
  res.json({
    success: true,
    data: { user: result.user, accessToken: result.accessToken },
  });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  await AuthService.requestPasswordReset(req.body.email);
  res.json({
    success: true,
    message: 'Neu email ton tai, ma xac nhan da duoc gui den hop thu cua ban.',
  });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email, code, newPassword } = req.body;
  await AuthService.resetPassword(email, code, newPassword);
  res.json({ success: true, message: 'Dat lai mat khau thanh cong. Vui long dang nhap lai.' });
});

export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  // Read refreshToken from httpOnly cookie instead of request body
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    return res.status(401).json({ success: false, message: 'Refresh token khong ton tai' });
  }
  const tokens = await AuthService.refreshToken(token, getDevice(req));
  setRefreshCookie(res, tokens.refreshToken);  // rotate the cookie too
  res.json({ success: true, data: { accessToken: tokens.accessToken } });
});

export const logout = asyncHandler(async (req: AuthRequest, res: Response) => {
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  await AuthService.logout(String(req.user!._id), token);
  clearRefreshCookie(res);
  res.json({ success: true, message: 'Dang xuat thanh cong' });
});
