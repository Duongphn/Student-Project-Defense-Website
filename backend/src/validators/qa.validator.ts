import { z } from 'zod';

export const submitAnswerSchema = z.object({
  questionIndex: z.number().int().min(0),
  answer: z.string().min(1, 'Câu trả lời không được để trống'),
});

export const generateQuestionsSchema = z.object({
  documentId: z.string().optional(),
  sessionId: z.string().optional(),
  count: z.number().int().min(1).max(10).optional().default(5),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).optional().default('mixed'),
  language: z.enum(['vi', 'en']).optional().default('vi'),
  majorId: z.string().optional(),
  subjectId: z.string().optional(),
});
