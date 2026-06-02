import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

// A "buổi luyện tập" (practice session) groups multiple uploaded documents
// (slide, report, video…) under one presentation. Each document is scored on its
// own; the session aggregates them into an overall evaluation. Re-uploading an
// edited file (see Document.replacesDocumentId) keeps a version history per slot.
export interface IPracticeSession extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  type: 'thesis_defense' | 'class_presentation';
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

const practiceSessionSchema = new Schema<IPracticeSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['thesis_defense', 'class_presentation'], default: 'thesis_defense' },
    title: { type: String, default: 'Buổi luyện tập' },
  },
  { timestamps: true }
);

export const PracticeSession = mongoose.model<IPracticeSession>('PracticeSession', practiceSessionSchema);
