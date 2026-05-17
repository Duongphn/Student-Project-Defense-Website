import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface IVocabularyItem extends MongoDocument {
  word: string;
  phonetic: string;
  type: string;
  meaning: string;
  example: string;
  category: string;
  level: 'basic' | 'intermediate' | 'advanced';
  audioUrl?: string;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const vocabularyItemSchema = new Schema<IVocabularyItem>(
  {
    word: { type: String, required: true, trim: true },
    phonetic: { type: String, default: '' },
    type: { type: String, default: 'noun' },
    meaning: { type: String, required: true },
    example: { type: String, default: '' },
    category: { type: String, required: true, index: true },
    level: { type: String, enum: ['basic', 'intermediate', 'advanced'], default: 'intermediate', index: true },
    audioUrl: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

vocabularyItemSchema.index({ word: 1, category: 1 }, { unique: true });

export const VocabularyItem = mongoose.model<IVocabularyItem>('VocabularyItem', vocabularyItemSchema);
