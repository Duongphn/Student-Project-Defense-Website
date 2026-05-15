import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface IVocabularyProgress extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  learnedWords: string[];
  learnedWordsBySpecialization: Map<string, string[]>;
  totalWords: number;
  lastUpdated: Date;
}

const vocabularyProgressSchema = new Schema<IVocabularyProgress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    learnedWords: [{ type: String }],
    learnedWordsBySpecialization: { type: Map, of: [String], default: {} },
    totalWords: { type: Number, default: 0 },
    lastUpdated: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const VocabularyProgress = mongoose.model<IVocabularyProgress>(
  'VocabularyProgress',
  vocabularyProgressSchema
);
