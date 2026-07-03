import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

// Kết quả "Phân tích sâu bằng AI" trên Dashboard — mỗi user giữ đúng 1 bản mới nhất
// (upsert khi generate lại). Tách khỏi User để không phình user document.
export interface IProgressInsight extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  overview: string;
  actions: { title: string; detail: string }[];
  roadmap: string;
  sampleSize: number;
  createdAt: Date;
  updatedAt: Date;
}

const actionSchema = new Schema(
  {
    title: { type: String, required: true },
    detail: { type: String, default: '' },
  },
  { _id: false }
);

const progressInsightSchema = new Schema<IProgressInsight>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    overview: { type: String, default: '' },
    actions: { type: [actionSchema], default: [] },
    roadmap: { type: String, default: '' },
    sampleSize: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const ProgressInsight = mongoose.model<IProgressInsight>('ProgressInsight', progressInsightSchema);
