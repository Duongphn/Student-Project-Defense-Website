import { z } from 'zod';

export const createFeedbackSchema = z.object({
  type: z.enum(['suggestion', 'bug', 'other']),
  content: z
    .string()
    .trim()
    .min(1, 'Nội dung không được để trống')
    .max(2000, 'Nội dung tối đa 2000 ký tự'),
});

export const updateFeedbackStatusSchema = z.object({
  status: z.enum(['new', 'resolved']),
});
