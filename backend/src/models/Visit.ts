import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

// Một document = một lượt truy cập (một tab-session của trình duyệt).
// visitorId ẩn danh (UUID lưu ở localStorage phía client) để đếm khách unique.
export interface IVisit extends MongoDocument {
  visitorId: string;
  userId?: mongoose.Types.ObjectId;
  path?: string;
  referrer?: string;
  userAgent?: string;
  createdAt: Date;
}

const visitSchema = new Schema<IVisit>(
  {
    visitorId: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    path: { type: String, default: '' },
    referrer: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

visitSchema.index({ createdAt: 1 });

export const Visit = mongoose.model<IVisit>('Visit', visitSchema);
