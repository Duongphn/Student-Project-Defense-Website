import { z } from 'zod';

// Whitelist các field người dùng được phép set khi tạo/sửa từ vựng tùy chỉnh.
// KHÔNG cho phép `createdBy`, `_id`, timestamps... (chống mass-assignment: đổi chủ
// sở hữu item, hoặc ghi đè field hệ thống). Ownership do controller kiểm soát.
const vocabularyBase = {
  word: z.string().trim().min(1, 'Thiếu từ vựng').max(120),
  phonetic: z.string().trim().max(120).optional(),
  type: z.string().trim().max(40).optional(),
  meaning: z.string().trim().min(1, 'Thiếu nghĩa của từ').max(500),
  example: z.string().trim().max(1000).optional(),
  category: z.string().trim().min(1, 'Thiếu category').max(80),
  level: z.enum(['basic', 'intermediate', 'advanced']).optional(),
  audioUrl: z.string().trim().max(500).optional(),
};

export const createVocabularySchema = z.object(vocabularyBase).strict();

// Update: mọi field optional nhưng vẫn whitelist + strict để chặn field lạ.
export const updateVocabularySchema = z
  .object({
    word: vocabularyBase.word.optional(),
    phonetic: vocabularyBase.phonetic,
    type: vocabularyBase.type,
    meaning: vocabularyBase.meaning.optional(),
    example: vocabularyBase.example,
    category: vocabularyBase.category.optional(),
    level: vocabularyBase.level,
    audioUrl: vocabularyBase.audioUrl,
  })
  .strict();

export const updateProgressSchema = z.object({
  word: z.string().trim().min(1).max(120),
  learned: z.boolean().optional(),
  specialization: z.string().trim().max(120).optional(),
});
