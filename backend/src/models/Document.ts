import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface IDocument extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  sessionId?: mongoose.Types.ObjectId;
  replacesDocumentId?: mongoose.Types.ObjectId;
  name: string;
  type: 'ppt' | 'pdf' | 'video' | 'outline';
  fileUrl: string;
  fileSize: string;
  status: 'uploaded' | 'analyzing' | 'done' | 'error';
  analysisResult?: mongoose.Types.ObjectId;
  analysisStartedAt?: Date;
  score?: number;
  extractedText?: string;
  extractionMethod?: 'text-layer' | 'vision';
  extractedPages?: number;
  createdAt: Date;
  updatedAt: Date;
}

const documentSchema = new Schema<IDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sessionId: { type: Schema.Types.ObjectId, ref: 'PracticeSession', index: true },
    replacesDocumentId: { type: Schema.Types.ObjectId, ref: 'Document' },
    name: { type: String, required: true },
    type: { type: String, enum: ['ppt', 'pdf', 'video', 'outline'], required: true },
    fileUrl: { type: String, required: true },
    fileSize: { type: String, required: true },
    status: { type: String, enum: ['uploaded', 'analyzing', 'done', 'error'], default: 'uploaded' },
    analysisResult: { type: Schema.Types.ObjectId, ref: 'AnalysisResult' },
    analysisStartedAt: { type: Date },
    score: { type: Number, min: 0, max: 100 },
    extractedText: { type: String },
    extractionMethod: { type: String, enum: ['text-layer', 'vision'] },
    extractedPages: { type: Number },
  },
  { timestamps: true }
);

export const DocumentModel = mongoose.model<IDocument>('Document', documentSchema);
