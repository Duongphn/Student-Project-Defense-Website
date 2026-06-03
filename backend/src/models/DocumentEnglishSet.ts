import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface VocabEntry {
  word: string;
  phonetic: string;
  type: string;
  meaning: string;
  example: string;
  level: 'basic' | 'intermediate' | 'advanced';
}

export interface PhraseEntry {
  english: string;
  vietnamese: string;
  usage: string;
  situation: string;
}

export interface IDocumentEnglishSet extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  documentId: mongoose.Types.ObjectId;
  sourceName: string;
  vocabulary: VocabEntry[];
  phrases: PhraseEntry[];
  generatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const vocabEntrySchema = new Schema<VocabEntry>(
  {
    word: { type: String, required: true },
    phonetic: { type: String, default: '' },
    type: { type: String, default: 'noun' },
    meaning: { type: String, required: true },
    example: { type: String, default: '' },
    level: { type: String, enum: ['basic', 'intermediate', 'advanced'], default: 'intermediate' },
  },
  { _id: false }
);

const phraseEntrySchema = new Schema<PhraseEntry>(
  {
    english: { type: String, required: true },
    vietnamese: { type: String, required: true },
    usage: { type: String, default: '' },
    situation: { type: String, default: '' },
  },
  { _id: false }
);

const documentEnglishSetSchema = new Schema<IDocumentEnglishSet>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    documentId: { type: Schema.Types.ObjectId, ref: 'Document', required: true, unique: true },
    sourceName: { type: String, required: true },
    vocabulary: { type: [vocabEntrySchema], default: [] },
    phrases: { type: [phraseEntrySchema], default: [] },
    generatedAt: { type: Date, required: true },
  },
  { timestamps: true }
);

export const DocumentEnglishSet = mongoose.model<IDocumentEnglishSet>(
  'DocumentEnglishSet',
  documentEnglishSetSchema
);
