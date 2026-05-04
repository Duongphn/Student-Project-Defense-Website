import { z } from 'zod';

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  university: z.string().optional(),
  major: z.string().optional(),
  projectTitle: z.string().optional(),
  englishLevel: z.enum(['basic', 'intermediate', 'advanced']).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Mật khẩu hiện tại không được để trống'),
  newPassword: z.string().min(6, 'Mật khẩu mới tối thiểu 6 ký tự'),
});
