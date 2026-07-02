import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface IRefreshTokenEntry {
  hash: string;
  device: string;
  createdAt: Date;
}

export interface IUser extends MongoDocument {
  name: string;
  email: string;
  password?: string;
  googleId?: string;
  provider: 'local' | 'google';
  resetCodeHash?: string;
  resetCodeExpiry?: Date;
  resetCodeAttempts?: number;
  university: string;
  major: string;
  projectTitle: string;
  englishLevel: 'basic' | 'intermediate' | 'advanced';
  presentationMode: 'thesis_defense' | 'class_presentation' | 'competition';
  presentationTopic: string;
  avatar?: string;
  streak: number;
  credits: number;
  lastActiveDate: Date;
  isAdmin: boolean;
  isLocked: boolean;
  refreshTokens: IRefreshTokenEntry[];
  // Bumped on logout / password reset to invalidate every access token issued
  // before that point (stateless JWTs can't otherwise be revoked server-side).
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: {
      type: String,
      minlength: 8,
      required: function (this: IUser) {
        return this.provider !== 'google';
      },
    },
    googleId: { type: String, unique: true, sparse: true },
    provider: { type: String, enum: ['local', 'google'], default: 'local' },
    resetCodeHash: { type: String },
    resetCodeExpiry: { type: Date },
    resetCodeAttempts: { type: Number, default: 0 },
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
    // Gói "Trải nghiệm" miễn phí: user mới có 10 credits.
    // User cũ thiếu trường này sẽ nhận default khi hydrate; $inc trên field
    // chưa tồn tại trong DB cũng hoạt động đúng (Mongo coi như 0).
    credits: { type: Number, default: 10 },
    lastActiveDate: { type: Date, default: Date.now },
    isAdmin: { type: Boolean, default: false },
    isLocked: { type: Boolean, default: false },
    tokenVersion: { type: Number, default: 0 },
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
