import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface IActivity extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  action: string;
  detail: string;
  type: 'qa' | 'upload' | 'english' | 'analysis';
  createdAt: Date;
}

const activitySchema = new Schema<IActivity>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: { type: String, required: true },
    detail: { type: String, default: '' },
    type: { type: String, enum: ['qa', 'upload', 'english', 'analysis'], required: true },
  },
  { timestamps: true }
);

export const Activity = mongoose.model<IActivity>('Activity', activitySchema);
