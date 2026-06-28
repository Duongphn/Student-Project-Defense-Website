import { z } from 'zod';

export const startDefenseSchema = z.object({
  documentId: z.string().min(1, 'Thiếu documentId'),
  sessionId: z.string().optional(),
  language: z.enum(['vi', 'en']),
  timePerQuestion: z.union([z.literal(60), z.literal(90), z.literal(120)]),
  majorId: z.string().optional(),
  subjectId: z.string().optional(),
});

// Route answer là multipart (multer) nên mọi field body là string → coerce.
// Trần 19: multi-turn tối đa maxTurns lượt; 19 là trần an toàn rộng rãi.
export const defenseAnswerSchema = z.object({
  questionIndex: z.coerce.number().int().min(0).max(19),
});
