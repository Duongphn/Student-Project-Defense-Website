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
  required: ['name', 'score'],
  properties: {
    name: { type: Type.STRING },
    score: { type: Type.NUMBER, description: '0-10 integer scale' },
    sublabel: { type: Type.STRING },
    level: { type: Type.STRING, enum: ['Excellent', 'Good', 'Average', 'Weak'] },
    note: { type: Type.STRING },
  },
};

export const analysisResponseSchema = {
  type: Type.OBJECT,
  required: ['overallScore', 'report', 'content', 'performance'],
  properties: {
    overallScore: { type: Type.NUMBER, description: '0-10 scale, weighted average across sections' },
    report: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.NUMBER, description: '0-100 weighted section score' },
        criteria: { type: Type.ARRAY, items: criterionSchema },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
        suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
    content: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.NUMBER, description: '0-100' },
        criteria: { type: Type.ARRAY, items: criterionSchema },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
    performance: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.NUMBER, description: '0-100, or omit if no video uploaded (will be skipped)' },
        skipped: { type: Type.BOOLEAN, description: 'true if no video evidence available' },
        criteria: { type: Type.ARRAY, items: criterionSchema },
        metrics: {
          type: Type.OBJECT,
          properties: {
            speakingSpeed: { type: Type.STRING },
            pauseRate: { type: Type.STRING },
            fillerWords: { type: Type.STRING },
            pronunciation: { type: Type.STRING },
            bodyLanguage: { type: Type.STRING },
            voiceVariation: { type: Type.STRING },
            eyeContact: { type: Type.STRING },
            facePresence: { type: Type.STRING },
            lightingQuality: { type: Type.STRING },
            gestureLevel: { type: Type.STRING },
            attentionConsistency: { type: Type.STRING },
          },
        },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
        overallComment: { type: Type.STRING },
      },
    },
    qaScore: { type: Type.NUMBER, description: '0-100, AI estimate of Q&A defense readiness' },
  },
};

export function buildQuestionListSchema(mode: PresentationMode) {
  return {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      required: ['question', 'difficulty', 'category'],
      properties: {
        quote: { type: Type.STRING, description: 'Exact verbatim quote from the document' },
        question: { type: Type.STRING },
        difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'hard'] },
        category: { type: Type.STRING, enum: [...QA_CATEGORIES[mode]] },
      },
    },
  };
}

export const gradeAnswerResponseSchema = {
  type: Type.OBJECT,
  required: ['aiScore', 'criteria', 'aiFeedback', 'betterAnswer'],
  properties: {
    aiScore: { type: Type.NUMBER, description: '0-10 overall score' },
    criteria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['key', 'label', 'score'],
        properties: {
          key: { type: Type.STRING, enum: ['relevance', 'depth', 'clarity', 'evidence'] },
          label: { type: Type.STRING },
          sublabel: { type: Type.STRING },
          score: { type: Type.NUMBER, description: '0-100' },
        },
      },
    },
    aiFeedback: { type: Type.STRING },
    betterAnswer: { type: Type.STRING },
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

const zCriterion = z.object({
  name: z.string(),
  score: z.coerce.number(),
  sublabel: z.string().optional(),
  level: z.string().optional(),
  note: z.string().optional(),
});

export const zAnalysis = z.object({
  overallScore: z.coerce.number(),
  report: z.object({
    score: z.coerce.number(),
    criteria: z.array(zCriterion).default([]),
    strengths: z.array(z.string()).default([]),
    improvements: z.array(z.string()).default([]),
    suggestions: z.array(z.string()).default([]),
  }),
  content: z.object({
    score: z.coerce.number(),
    criteria: z.array(zCriterion).default([]),
    strengths: z.array(z.string()).default([]),
    suggestions: z.array(z.string()).default([]),
  }),
  performance: z.object({
    score: z.coerce.number().nullable().optional(),
    skipped: z.boolean().optional(),
    criteria: z.array(zCriterion).default([]),
    metrics: z.record(z.string(), z.string()).default({}),
    strengths: z.array(z.string()).default([]),
    suggestions: z.array(z.string()).default([]),
    overallComment: z.string().default(''),
  }),
  qaScore: z.coerce.number().default(0),
});

export const zQuestionList = z.array(
  z.object({
    quote: z.string().optional().default(''),
    question: z.string(),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    category: z.string(),
  })
);

export const zGradeAnswer = z.object({
  aiScore: z.coerce.number(),
  criteria: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        sublabel: z.string().optional().default(''),
        score: z.coerce.number(),
      })
    )
    .default([]),
  aiFeedback: z.string().default(''),
  betterAnswer: z.string().default(''),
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
