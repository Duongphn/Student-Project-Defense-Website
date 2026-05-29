import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().min(2, 'Tên tối thiểu 2 ký tự').max(100),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z
    .string()
    .min(8, 'Mật khẩu tối thiểu 8 ký tự')
    .regex(/[A-Z]/, 'Mật khẩu phải có ít nhất 1 chữ hoa')
    .regex(/[a-z]/, 'Mật khẩu phải có ít nhất 1 chữ thường')
    .regex(/[0-9]/, 'Mật khẩu phải có ít nhất 1 chữ số'),
  university: z.string().optional().default(''),
  major: z.string().optional().default(''),
  projectTitle: z.string().optional().default(''),
  englishLevel: z.enum(['basic', 'intermediate', 'advanced']).optional().default('intermediate'),
  presentationMode: z.enum(['thesis_defense', 'class_presentation', 'competition']).optional().default('thesis_defense'),
  presentationTopic: z.string().optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(1, 'Mật khẩu không được để trống'),
});

export const googleLoginSchema = z.object({
  idToken: z.string().min(1, 'Thiếu Google token'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  code: z.string().regex(/^\d{6}$/, 'Mã xác nhận gồm 6 chữ số'),
  newPassword: z
    .string()
    .min(8, 'Mật khẩu tối thiểu 8 ký tự')
    .regex(/[A-Z]/, 'Mật khẩu phải có ít nhất 1 chữ hoa')
    .regex(/[a-z]/, 'Mật khẩu phải có ít nhất 1 chữ thường')
    .regex(/[0-9]/, 'Mật khẩu phải có ít nhất 1 chữ số'),
});
