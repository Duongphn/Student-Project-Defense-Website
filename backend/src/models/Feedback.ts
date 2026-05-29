import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export type FeedbackType = 'suggestion' | 'bug' | 'other';
export type FeedbackStatus = 'new' | 'resolved';

export interface IFeedback extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  userName: string;
  userEmail: string;
  type: FeedbackType;
  content: string;
  status: FeedbackStatus;
  createdAt: Date;
  updatedAt: Date;
}

const feedbackSchema = new Schema<IFeedback>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, default: '' },
    userEmail: { type: String, default: '' },
    type: { type: String, enum: ['suggestion', 'bug', 'other'], required: true },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: ['new', 'resolved'], default: 'new', index: true },
  },
  { timestamps: true }
);

export const Feedback = mongoose.model<IFeedback>('Feedback', feedbackSchema);
