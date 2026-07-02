import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

interface IQACriterion {
  key: string;
  label: string;
  sublabel: string;
  score: number;
  evidence?: string;
  reasoning?: string;
}

interface IDeliveryFeedback {
  fillerWords: string;
  pace: string;
  lengthAssessment: string;
  confidence: string;
}

interface IQuestion {
  quote?: string;
  quoteVerified?: boolean;
  question: string;
  difficulty: 'easy' | 'medium' | 'hard';
  category: string;
  asker?: string;
  userAnswer: string;
  aiScore: number;
  criteria: IQACriterion[];
  aiFeedback: string;
  betterAnswer: string;
  transcript?: string;
  gradingStatus?: 'pending' | 'grading' | 'done' | 'failed';
  gradingClaimedAt?: Date;
  deliveryFeedback?: IDeliveryFeedback;
  isFollowUp?: boolean;
  parentIndex?: number;
}

export interface IQASession extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  documentId?: mongoose.Types.ObjectId;
  sessionId?: mongoose.Types.ObjectId;
  majorId?: string;
  subjectId?: string;
  subjectLabel?: string;
  sessionKind: 'typed' | 'mock_defense' | 'english_speaking';
  // Chủ đề luyện nói (english_speaking) — phiên này không gắn tài liệu.
  topic?: string;
  language?: 'vi' | 'en';
  timePerQuestion?: number;
  questions: IQuestion[];
  rootQueue: IQuestion[];
  maxTurns?: number;
  conversationComplete?: boolean;
  averageScore: number;
  totalQuestions: number;
  answeredCount: number;
  excellentCount: number;
  createdAt: Date;
}

const qaCriterionSchema = new Schema<IQACriterion>(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    sublabel: { type: String, default: '' },
    score: { type: Number, required: true, min: 0, max: 100 },
    evidence: { type: String, default: '' },
    reasoning: { type: String, default: '' },
  },
  { _id: false }
);

const deliveryFeedbackSchema = new Schema<IDeliveryFeedback>(
  {
    fillerWords: { type: String, default: '' },
    pace: { type: String, default: '' },
    lengthAssessment: { type: String, default: '' },
    confidence: { type: String, default: '' },
  },
  { _id: false }
);

const questionSchema = new Schema<IQuestion>(
  {
    quote: { type: String },
    quoteVerified: { type: Boolean, default: false },
    question: { type: String, required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], required: true },
    category: { type: String, required: true },
    asker: { type: String, enum: ['Giảng viên', 'Bạn cùng lớp'], required: false },
    userAnswer: { type: String, default: '' },
    aiScore: { type: Number, default: 0, min: 0, max: 10 },
    criteria: [qaCriterionSchema],
    aiFeedback: { type: String, default: '' },
    betterAnswer: { type: String, default: '' },
    transcript: { type: String, default: '' },
    gradingStatus: { type: String, enum: ['pending', 'grading', 'done', 'failed'], required: false },
    gradingClaimedAt: { type: Date },
    deliveryFeedback: { type: deliveryFeedbackSchema, required: false },
    isFollowUp: { type: Boolean, required: false },
    parentIndex: { type: Number, required: false },
  },
  { _id: false }
);

const qaSessionSchema = new Schema<IQASession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    documentId: { type: Schema.Types.ObjectId, ref: 'Document' },
    sessionId: { type: Schema.Types.ObjectId, ref: 'PracticeSession', index: true },
    majorId: { type: String },
    subjectId: { type: String },
    subjectLabel: { type: String },
    sessionKind: { type: String, enum: ['typed', 'mock_defense', 'english_speaking'], default: 'typed', index: true },
    topic: { type: String },
    language: { type: String, enum: ['vi', 'en'] },
    timePerQuestion: { type: Number },
    questions: [questionSchema],
    rootQueue: { type: [questionSchema], default: [] },
    maxTurns: { type: Number, default: 6 },
    conversationComplete: { type: Boolean, default: false },
    averageScore: { type: Number, default: 0 },
    totalQuestions: { type: Number, default: 0 },
    answeredCount: { type: Number, default: 0 },
    excellentCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Compound index cho truy vấn list/thống kê nóng: lọc theo userId (+ sessionKind ở
// QA Simulator) rồi sort theo thời gian. Phủ getSessions/getDocumentQAScore/dashboard.
qaSessionSchema.index({ userId: 1, sessionKind: 1, createdAt: -1 });

export const QASession = mongoose.model<IQASession>('QASession', qaSessionSchema);
