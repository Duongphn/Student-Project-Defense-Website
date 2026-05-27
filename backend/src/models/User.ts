import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface IRefreshTokenEntry {
  hash: string;
  device: string;
  createdAt: Date;
}

export interface IUser extends MongoDocument {
  name: string;
  email: string;
  password: string;
  university: string;
  major: string;
  projectTitle: string;
  englishLevel: 'basic' | 'intermediate' | 'advanced';
  presentationMode: 'thesis_defense' | 'class_presentation' | 'competition';
  presentationTopic: string;
  avatar?: string;
  streak: number;
  lastActiveDate: Date;
  isAdmin: boolean;
  isLocked: boolean;
  refreshTokens: IRefreshTokenEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 8 },
    university: { type: String, default: '' },
    major: { type: String, default: '' },
    projectTitle: { type: String, default: '' },
    englishLevel: { type: String, enum: ['basic', 'intermediate', 'advanced'], default: 'intermediate' },
    presentationMode: {
      type: String,
      enum: ['thesis_defense', 'class_presentation', 'competition'],
      default: 'thesis_defense',
    },
    presentationTopic: { type: String, default: '' },
    avatar: { type: String, default: '' },
    streak: { type: Number, default: 0 },
    lastActiveDate: { type: Date, default: Date.now },
    isAdmin: { type: Boolean, default: false },
    isLocked: { type: Boolean, default: false },
    refreshTokens: {
      type: [
        new Schema<IRefreshTokenEntry>(
          {
            hash: { type: String, required: true },
            device: { type: String, default: 'unknown' },
            createdAt: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', userSchema);
