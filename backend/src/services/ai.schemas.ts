import { Type } from '@google/genai';
import { z } from 'zod';

// Categories ràng buộc theo presentationMode để chuẩn hoá output Q&A.
export const QA_CATEGORIES = {
  thesis_defense: ['Problem', 'Literature', 'Methodology', 'Results', 'Limitations', 'Conclusion', 'Defense'],
  class_presentation: ['Content', 'Structure', 'Evidence', 'Visual', 'Delivery'],
  competition: ['Idea', 'Market', 'Feasibility', 'Demo', 'Business'],
} as const;

export type PresentationMode = keyof typeof QA_CATEGORIES;

// ── Gemini responseSchema (JSON Schema dùng cho structured output) ─────────────

const criterionSchema = {
  type: Type.OBJECT,
  required: ['key', 'evidence', 'reasoning', 'score'],
  properties: {
    key: { type: Type.STRING, description: 'Must match a rubric criterion key' },
    evidence: { type: Type.STRING, description: 'Concrete evidence from the document; if missing write "Tài liệu không đề cập".' },
    reasoning: { type: Type.STRING, description: 'Why this score, referencing the closest anchor descriptor.' },
    score: { type: Type.NUMBER, description: '0-10 integer' },
  },
};

const feedbackPointSchema = {
  type: Type.OBJECT,
  required: ['point'],
  properties: {
    point: { type: Type.STRING },
    evidence: { type: Type.STRING, description: 'Evidence/anchor in the document for this point' },
  },
};

export const analysisResponseSchema = {
  type: Type.OBJECT,
  required: ['report', 'content', 'performance'],
  properties: {
    report: {
      type: Type.OBJECT,
      properties: {
        criteria: { type: Type.ARRAY, items: criterionSchema },
        strengths: { type: Type.ARRAY, items: feedbackPointSchema },
        improvements: { type: Type.ARRAY, items: feedbackPointSchema },
        suggestions: { type: Type.ARRAY, items: feedbackPointSchema },
      },
    },
    content: {
      type: Type.OBJECT,
      properties: {
        criteria: { type: Type.ARRAY, items: criterionSchema },
        strengths: { type: Type.ARRAY, items: feedbackPointSchema },
        suggestions: { type: Type.ARRAY, items: feedbackPointSchema },
      },
    },
    performance: {
      type: Type.OBJECT,
      properties: {
        criteria: { type: Type.ARRAY, items: criterionSchema },
        metrics: {
          type: Type.OBJECT,
          properties: {
            speakingSpeed: { type: Type.STRING }, pauseRate: { type: Type.STRING },
            fillerWords: { type: Type.STRING }, pronunciation: { type: Type.STRING },
            bodyLanguage: { type: Type.STRING }, voiceVariation: { type: Type.STRING },
            eyeContact: { type: Type.STRING }, facePresence: { type: Type.STRING },
            lightingQuality: { type: Type.STRING }, gestureLevel: { type: Type.STRING },
            attentionConsistency: { type: Type.STRING },
          },
        },
        strengths: { type: Type.ARRAY, items: feedbackPointSchema },
        suggestions: { type: Type.ARRAY, items: feedbackPointSchema },
        overallComment: { type: Type.STRING },
      },
    },
    qa: {
      type: Type.OBJECT,
      properties: {
        criteria: { type: Type.ARRAY, items: criterionSchema },
      },
    },
    selfCheck: { type: Type.STRING, description: 'Self-audit: are all scores 0-10? is evidence real? were missing parts penalised?' },
  },
};

export function buildQuestionListSchema(mode: PresentationMode) {
  const properties: any = {
    quote: { type: Type.STRING, description: 'Exact verbatim quote from the document' },
    question: { type: Type.STRING },
    difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'hard'] },
    category: { type: Type.STRING, enum: [...QA_CATEGORIES[mode]] },
  };
  if (mode === 'class_presentation') {
    properties.asker = { type: Type.STRING, enum: ['Giảng viên', 'Bạn cùng lớp'] };
  }
  return {
    type: Type.ARRAY,
    items: { type: Type.OBJECT, required: ['question', 'difficulty', 'category'], properties },
  };
}

// Câu hỏi luyện nói tiếng Anh theo CHỦ ĐỀ (không có tài liệu → không có quote).
// Dùng categories của class_presentation để đồng bộ với follow-up engine.
export const speakingQuestionListSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    required: ['question', 'difficulty', 'category'],
    properties: {
      question: { type: Type.STRING },
      difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'hard'] },
      category: { type: Type.STRING, enum: [...QA_CATEGORIES.class_presentation] },
    },
  },
};

// Single follow-up question (Mock Defense multi-turn). class_presentation categories.
export const followUpQuestionSchema = {
  type: Type.OBJECT,
  required: ['question', 'difficulty', 'category'],
  properties: {
    quote: { type: Type.STRING, description: 'Exact verbatim quote from the document (>= 8 words)' },
    question: { type: Type.STRING },
    difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'hard'] },
    category: { type: Type.STRING, enum: [...QA_CATEGORIES.class_presentation] },
  },
};

export const progressInsightResponseSchema = {
  type: Type.OBJECT,
  required: ['overview', 'actions', 'roadmap'],
  properties: {
    overview: { type: Type.STRING, description: 'Nhận xét tổng quan 2-3 câu về xu hướng tiến bộ của sinh viên' },
    actions: {
      type: Type.ARRAY,
      description: '3-5 hành động cải thiện cụ thể, sắp theo độ ưu tiên',
      items: {
        type: Type.OBJECT,
        required: ['title', 'detail'],
        properties: {
          title: { type: Type.STRING, description: 'Tên hành động, ngắn gọn' },
          detail: { type: Type.STRING, description: 'Cách thực hiện cụ thể trong app hoặc khi luyện tập' },
        },
      },
    },
    roadmap: { type: Type.STRING, description: 'Lộ trình luyện tập gợi ý cho 1-2 tuần tới' },
  },
};

export const gradeAnswerResponseSchema = {
  type: Type.OBJECT,
  required: ['criteria', 'aiFeedback', 'betterAnswer'],
  properties: {
    criteria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['key', 'score'],
        properties: {
          key: { type: Type.STRING, enum: ['relevance', 'depth', 'clarity', 'evidence'] },
          evidence: { type: Type.STRING },
          reasoning: { type: Type.STRING },
          score: { type: Type.NUMBER, description: '0-10' },
        },
      },
    },
    aiFeedback: { type: Type.STRING },
    betterAnswer: { type: Type.STRING },
  },
};

// ── Spoken answer (Mock Defense) responseSchema ───────────────────────────────

export const spokenAnswerResponseSchema = {
  type: Type.OBJECT,
  required: ['noSpeechDetected', 'transcript', 'criteria', 'aiFeedback', 'betterAnswer', 'delivery'],
  properties: {
    noSpeechDetected: {
      type: Type.BOOLEAN,
      description:
        'TRUE if the audio is silent, noise-only, or contains no intelligible spoken words. When TRUE, transcript MUST be "" and every criterion score MUST be 0. Never infer an answer from the question or document context.',
    },
    transcript: {
      type: Type.STRING,
      description: 'Verbatim transcript of the student audio. KEEP filler words and hesitations (ơ, à, ừm, uh, um...).',
    },
    criteria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['key', 'score'],
        properties: {
          key: { type: Type.STRING, enum: ['relevance', 'depth', 'clarity', 'evidence'] },
          evidence: { type: Type.STRING },
          reasoning: { type: Type.STRING },
          score: { type: Type.NUMBER, description: '0-10' },
        },
      },
    },
    aiFeedback: { type: Type.STRING },
    betterAnswer: { type: Type.STRING },
    delivery: {
      type: Type.OBJECT,
      required: ['fillerWords', 'pace', 'lengthAssessment', 'confidence'],
      properties: {
        fillerWords: { type: Type.STRING, description: 'Số lần + ví dụ từ đệm, vd "5 lần (ơ, à, ừm)". Nếu không có: "Không đáng kể".' },
        pace: { type: Type.STRING, description: 'Nhận xét tốc độ nói (quá nhanh/chậm/vừa, ước lượng WPM).' },
        lengthAssessment: { type: Type.STRING, description: 'Quá ngắn / vừa đủ / dài dòng — kèm lý do.' },
        confidence: { type: Type.STRING, description: 'Mức độ tự tin cảm nhận từ giọng nói (ngập ngừng, dứt khoát...).' },
      },
    },
  },
};

// ── English-from-document responseSchema ─────────────────────────────────────

const geminiVocabEntrySchema = {
  type: Type.OBJECT,
  required: ['word', 'phonetic', 'type', 'meaning', 'example', 'level'],
  properties: {
    word: { type: Type.STRING, description: 'English word or term' },
    phonetic: { type: Type.STRING, description: 'IPA phonetic transcription' },
    type: { type: Type.STRING, description: 'Part of speech, e.g. noun, verb, adjective' },
    meaning: { type: Type.STRING, description: 'Vietnamese meaning of the word' },
    example: { type: Type.STRING, description: 'Example sentence in English using the word' },
    level: { type: Type.STRING, enum: ['basic', 'intermediate', 'advanced'] },
  },
};

const geminiPhraseEntrySchema = {
  type: Type.OBJECT,
  required: ['english', 'vietnamese', 'usage', 'situation'],
  properties: {
    english: { type: Type.STRING, description: 'Sample sentence or phrase in English' },
    vietnamese: { type: Type.STRING, description: 'Vietnamese translation of the phrase' },
    usage: { type: Type.STRING, description: 'Vietnamese note on how/when to use this phrase' },
    situation: { type: Type.STRING, description: 'Vietnamese description of the context or situation' },
  },
};

export const englishSetResponseSchema = {
  type: Type.OBJECT,
  required: ['vocabulary', 'phrases'],
  properties: {
    vocabulary: { type: Type.ARRAY, items: geminiVocabEntrySchema },
    phrases: { type: Type.ARRAY, items: geminiPhraseEntrySchema },
  },
};

// ── Zod schemas dùng để validate sau parse (safety net) ────────────────────────

const zFeedbackPoint = z.object({ point: z.string(), evidence: z.string().optional().default('') });

const zCriterion = z.object({
  key: z.string(),
  evidence: z.string().optional().default(''),
  reasoning: z.string().optional().default(''),
  score: z.coerce.number(),
});

const zSection = z.object({
  criteria: z.array(zCriterion).default([]),
  strengths: z.array(zFeedbackPoint).default([]),
  improvements: z.array(zFeedbackPoint).default([]),
  suggestions: z.array(zFeedbackPoint).default([]),
});

export const zAnalysis = z.object({
  report: zSection,
  content: zSection,
  performance: zSection.extend({
    metrics: z.record(z.string(), z.string()).default({}),
    overallComment: z.string().default(''),
  }),
  qa: z.object({ criteria: z.array(zCriterion).default([]) }).optional().default({ criteria: [] }),
  selfCheck: z.string().optional().default(''),
});

export const zQuestionList = z.array(
  z.object({
    quote: z.string().optional().default(''),
    question: z.string(),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    category: z.string(),
    asker: z.enum(['Giảng viên', 'Bạn cùng lớp']).optional(),
  })
);

export const zSpeakingQuestionList = z.array(
  z.object({
    question: z.string(),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    category: z.string(),
  })
);

export const zFollowUpQuestion = z.object({
  quote: z.string().optional().default(''),
  question: z.string(),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  category: z.string(),
});

export const zProgressInsight = z.object({
  overview: z.string().default(''),
  actions: z
    .array(z.object({ title: z.string(), detail: z.string().optional().default('') }))
    .default([]),
  roadmap: z.string().default(''),
});

export const zGradeAnswer = z.object({
  criteria: z
    .array(z.object({
      key: z.string(),
      evidence: z.string().optional().default(''),
      reasoning: z.string().optional().default(''),
      score: z.coerce.number(),
    }))
    .default([]),
  aiFeedback: z.string().default(''),
  betterAnswer: z.string().default(''),
});

export const zSpokenAnswer = zGradeAnswer.extend({
  noSpeechDetected: z.boolean().default(false),
  transcript: z.string().default(''),
  delivery: z
    .object({
      fillerWords: z.string().default(''),
      pace: z.string().default(''),
      lengthAssessment: z.string().default(''),
      confidence: z.string().default(''),
    })
    .default({ fillerWords: '', pace: '', lengthAssessment: '', confidence: '' }),
});

export const zEnglishSet = z.object({
  vocabulary: z.array(
    z.object({
      word: z.string(),
      phonetic: z.string().default(''),
      type: z.string().default('noun'),
      meaning: z.string(),
      example: z.string().default(''),
      level: z.enum(['basic', 'intermediate', 'advanced']),
    })
  ),
  phrases: z.array(
    z.object({
      english: z.string(),
      vietnamese: z.string(),
      usage: z.string().default(''),
      situation: z.string().default(''),
    })
  ),
});
