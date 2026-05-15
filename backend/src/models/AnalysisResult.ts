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
}

interface IExtractionSummary {
  sourceType: string;
  pagesOrSlides: number;
  warnings: string[];
}

export interface IAnalysisResult extends MongoDocument {
  documentId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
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
    score: number;
    criteria: ICriterion[];
    metrics: IMetrics;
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
      score: { type: Number, required: true },
      criteria: [criterionSchema],
      metrics: {
        speakingSpeed: String,
        pauseRate: String,
        fillerWords: String,
        pronunciation: String,
        bodyLanguage: String,
        voiceVariation: String,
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
    },
    previousScore: Number,
  },
  { timestamps: true }
);

export const AnalysisResult = mongoose.model<IAnalysisResult>('AnalysisResult', analysisResultSchema);
