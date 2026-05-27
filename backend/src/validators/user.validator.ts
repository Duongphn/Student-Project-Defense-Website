import { z } from 'zod';

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  university: z.string().optional(),
  major: z.string().optional(),
  projectTitle: z.string().optional(),
  englishLevel: z.enum(['basic', 'intermediate', 'advanced']).optional(),
  presentationMode: z.enum(['thesis_defense', 'class_presentation', 'competition']).optional(),
  presentationTopic: z.string().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Mật khẩu hiện tại không được để trống'),
  newPassword: z
    .string()
    .min(8, 'Mật khẩu mới tối thiểu 8 ký tự')
    .regex(/[A-Z]/, 'Mật khẩu phải có ít nhất 1 chữ hoa')
    .regex(/[a-z]/, 'Mật khẩu phải có ít nhất 1 chữ thường')
    .regex(/[0-9]/, 'Mật khẩu phải có ít nhất 1 chữ số'),
});
