import { Response } from 'express';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { resolveUploadedFilePath } from '../utils/uploadPaths';
import { AuthRequest } from '../middleware/auth.middleware';

export const getProfile = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.json({ success: true, data: req.user });
});

export const updateProfile = asyncHandler(async (req: AuthRequest, res: Response) => {
  const allowedFields = ['name', 'university', 'major', 'projectTitle', 'englishLevel', 'presentationMode', 'presentationTopic'];
  const updates: any = {};

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const user = await User.findByIdAndUpdate(req.user!._id, updates, {
    new: true,
    runValidators: true,
  }).select('-password -refreshTokens');

  res.json({ success: true, data: user });
});

export const changePassword = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user!._id);
  if (!user) throw ApiError.notFound('Người dùng không tồn tại');
  if (!user.password) {
    throw ApiError.badRequest('Tài khoản Google chưa có mật khẩu. Dùng "Quên mật khẩu" để tạo mật khẩu.');
  }

  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) throw ApiError.badRequest('Mật khẩu hiện tại không đúng');

  user.password = await bcrypt.hash(newPassword, 12);
  await user.save();

  res.json({ success: true, message: 'Đổi mật khẩu thành công' });
});

export const uploadAvatar = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.file) throw ApiError.badRequest('Vui lòng chọn ảnh');

  const current = await User.findById(req.user!._id).select('avatar');
  const avatarUrl = `/uploads/avatars/${req.file.filename}`;

  const user = await User.findByIdAndUpdate(
    req.user!._id,
    { avatar: avatarUrl },
    { new: true }
  ).select('-password -refreshTokens');

  if (current?.avatar) {
    try {
      const oldPath = resolveUploadedFilePath(current.avatar);
      await fs.promises.unlink(oldPath).catch(() => {});
    } catch {
      /* invalid stored path, ignore */
    }
  }

  res.json({ success: true, data: user });
});
