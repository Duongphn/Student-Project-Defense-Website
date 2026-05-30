import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

interface ICriterion {
  name: string;
  score: number;
  sublabel?: string;
  level?: string;
  note?: string;
}

interface IMetrics {
  speakingSpeed: string;
  pauseRate: string;
  fillerWords: string;
  pronunciation: string;
  bodyLanguage: string;
  voiceVariation: string;
  eyeContact?: string;
  facePresence?: string;
  lightingQuality?: string;
  gestureLevel?: string;
  attentionConsistency?: string;
}

interface IExtractionSummary {
  sourceType: string;
  pagesOrSlides: number;
  warnings: string[];
  truncated?: boolean;
  totalChars?: number;
}

interface IMediaAnalysis {
  source: 'video_upload';
  languageDetected: 'vi' | 'en' | 'mixed' | 'unknown';
  transcript?: string;
  transcriptSummary?: string;
  transcriptConfidence?: number;
  durationEstimateSeconds?: number;
  speech?: {
    speakingSpeedWpm?: number;
    pauseRate?: string;
    fillerWordCount?: number;
    fillerWords?: string[];
    pronunciationComment?: string;
    voiceVariationComment?: string;
  };
  visual?: {
    facePresenceRate?: number;
    postureStability?: string;
    gestureLevel?: string;
    lightingQuality?: string;
    bodyLanguageComment?: string;
  };
  gaze?: {
    eyeContactRate?: number;
    lookAwayEvents?: number;
    attentionConsistency?: string;
    confidence?: number;
    limitations?: string[];
  };
  warnings: string[];
}

export interface IAnalysisResult extends MongoDocument {
  documentId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  presentationMode?: 'thesis_defense' | 'class_presentation' | 'competition';
  majorId?: string;
  subjectId?: string;
  subjectLabel?: string;
  overallScore: number;
  report: {
    score: number;
    criteria: ICriterion[];
    strengths: string[];
    improvements: string[];
    suggestions: string[];
  };
  content: {
    score: number;
    criteria: ICriterion[];
    strengths: string[];
    suggestions: string[];
  };
  performance: {
    score: number | null;
    skipped?: boolean;
    criteria: ICriterion[];
    metrics: IMetrics;
    mediaAnalysis?: IMediaAnalysis;
    strengths: string[];
    suggestions: string[];
    overallComment: string;
  };
  qaScore: number;
  extraction?: IExtractionSummary;
  previousScore?: number;
  createdAt: Date;
}

const criterionSchema = new Schema<ICriterion>(
  {
    name: { type: String, required: true },
    score: { type: Number, required: true },
    sublabel: String,
    level: String,
    note: String,
  },
  { _id: false }
);

const analysisResultSchema = new Schema<IAnalysisResult>(
  {
    documentId: { type: Schema.Types.ObjectId, ref: 'Document', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    presentationMode: { type: String, enum: ['thesis_defense', 'class_presentation', 'competition'] },
    majorId: { type: String },
    subjectId: { type: String },
    subjectLabel: { type: String },
    overallScore: { type: Number, required: true, min: 0, max: 10 },

    report: {
      score: { type: Number, required: true },
      criteria: [criterionSchema],
      strengths: [String],
      improvements: [String],
      suggestions: [String],
    },

    content: {
      score: { type: Number, required: true },
      criteria: [criterionSchema],
      strengths: [String],
      suggestions: [String],
    },

    performance: {
      score: { type: Number, default: null },
      skipped: { type: Boolean, default: false },
      criteria: [criterionSchema],
      metrics: {
        speakingSpeed: String,
        pauseRate: String,
        fillerWords: String,
        pronunciation: String,
        bodyLanguage: String,
        voiceVariation: String,
        eyeContact: String,
        facePresence: String,
        lightingQuality: String,
        gestureLevel: String,
        attentionConsistency: String,
      },
      mediaAnalysis: {
        source: { type: String, enum: ['video_upload'] },
        languageDetected: { type: String, enum: ['vi', 'en', 'mixed', 'unknown'] },
        transcript: String,
        transcriptSummary: String,
        transcriptConfidence: Number,
        durationEstimateSeconds: Number,
        speech: {
          speakingSpeedWpm: Number,
          pauseRate: String,
          fillerWordCount: Number,
          fillerWords: [String],
          pronunciationComment: String,
          voiceVariationComment: String,
        },
        visual: {
          facePresenceRate: Number,
          postureStability: String,
          gestureLevel: String,
          lightingQuality: String,
          bodyLanguageComment: String,
        },
        gaze: {
          eyeContactRate: Number,
          lookAwayEvents: Number,
          attentionConsistency: String,
          confidence: Number,
          limitations: [String],
        },
        warnings: [String],
      },
      strengths: [String],
      suggestions: [String],
      overallComment: String,
    },

    qaScore: { type: Number, default: 0 },
    extraction: {
      sourceType: String,
      pagesOrSlides: Number,
      warnings: [String],
      truncated: { type: Boolean, default: false },
      totalChars: Number,
    },
    previousScore: Number,
  },
  { timestamps: true }
);

export const AnalysisResult = mongoose.model<IAnalysisResult>('AnalysisResult', analysisResultSchema);
