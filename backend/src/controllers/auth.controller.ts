import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { env } from '../config/env';
import { parseDurationToMs } from '../utils/duration';

const REFRESH_COOKIE = 'refreshToken';
// Cookie lifetime tracks the refresh-token TTL so they never diverge.
const REFRESH_COOKIE_MAX_AGE_MS = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN);

// Prod triển khai cross-origin (FE và BE khác domain — xem CORS + app.ts). Cookie
// refresh là httpOnly và được gửi qua fetch cross-site tới /auth/refresh, nên BẮT
// BUỘC dùng SameSite=None + Secure; nếu để 'strict'/'lax' trình duyệt sẽ KHÔNG đính
// kèm cookie trong request cross-site → /auth/refresh luôn 401 → user bị đá về login
// mỗi lần reload. Dev là same-site (localhost khác port vẫn same-site) nên giữ 'lax'
// (SameSite=None yêu cầu Secure, mà dev chạy http → không đặt None được).
function refreshCookieOptions() {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true as const,                          // not accessible to JS
    secure: isProd,                                   // HTTPS only in production (bắt buộc cho SameSite=None)
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
  };
}

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    ...refreshCookieOptions(),
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,       // tracks JWT_REFRESH_EXPIRES_IN
  });
}

function clearRefreshCookie(res: Response) {
  // Thuộc tính PHẢI khớp với lúc set thì trình duyệt mới xoá đúng cookie.
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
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
