import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface IUser extends MongoDocument {
  name: string;
  email: string;
  password: string;
  university: string;
  major: string;
  projectTitle: string;
  englishLevel: 'basic' | 'intermediate' | 'advanced';
  avatar?: string;
  streak: number;
  lastActiveDate: Date;
  refreshToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6 },
    university: { type: String, default: '' },
    major: { type: String, default: '' },
    projectTitle: { type: String, default: '' },
    englishLevel: { type: String, enum: ['basic', 'intermediate', 'advanced'], default: 'intermediate' },
    avatar: { type: String, default: '' },
    streak: { type: Number, default: 0 },
    lastActiveDate: { type: Date, default: Date.now },
    refreshToken: { type: String, default: '' },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', userSchema);
