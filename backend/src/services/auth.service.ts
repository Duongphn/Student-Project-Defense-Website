import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User, IUser } from '../models/User';
import { ApiError } from '../utils/ApiError';

export class AuthService {
  static async register(data: {
    name: string;
    email: string;
    password: string;
    university?: string;
    major?: string;
    projectTitle?: string;
    englishLevel?: 'basic' | 'intermediate' | 'advanced';
    presentationMode?: 'thesis_defense' | 'class_presentation' | 'competition';
    presentationTopic?: string;
  }) {
    const existing = await User.findOne({ email: data.email });
    if (existing) throw ApiError.conflict('Email da duoc su dung');

    const hashedPassword = await bcrypt.hash(data.password, 12);
    const user = await User.create({
      name: data.name,
      email: data.email,
      password: hashedPassword,
      university: data.university || '',
      major: data.major || '',
      projectTitle: data.projectTitle || '',
      englishLevel: data.englishLevel || 'intermediate',
      presentationMode: data.presentationMode || 'thesis_defense',
      presentationTopic: data.presentationTopic || data.projectTitle || '',
    });

    const tokens = this.generateTokens(String(user._id));
    user.refreshToken = await this.hashRefreshToken(tokens.refreshToken);
    await user.save();

    return { user: this.sanitizeUser(user), ...tokens };
  }

  static async login(email: string, password: string) {
    const user = await User.findOne({ email });
    if (!user) throw ApiError.unauthorized('Email hoac mat khau khong dung');

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) throw ApiError.unauthorized('Email hoac mat khau khong dung');

    const now = new Date();
    const lastActive = user.lastActiveDate ? new Date(user.lastActiveDate) : null;
    if (lastActive) {
      const diffDays = Math.floor((now.getTime() - lastActive.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays === 1) user.streak += 1;
      else if (diffDays > 1) user.streak = 1;
    } else {
      user.streak = 1;
    }
    user.lastActiveDate = now;

    const tokens = this.generateTokens(String(user._id));
    user.refreshToken = await this.hashRefreshToken(tokens.refreshToken);
    await user.save();

    return { user: this.sanitizeUser(user), ...tokens };
  }

  static async refreshToken(token: string) {
    try {
      const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as { userId: string };
      const user = await User.findById(decoded.userId);
      if (!user?.refreshToken) throw ApiError.unauthorized('Refresh token khong hop le');

      const isValidRefreshToken = await bcrypt.compare(token, user.refreshToken);
      if (!isValidRefreshToken) throw ApiError.unauthorized('Refresh token khong hop le');

      const tokens = this.generateTokens(String(user._id));
      user.refreshToken = await this.hashRefreshToken(tokens.refreshToken);
      await user.save();

      return tokens;
    } catch (error) {
      throw ApiError.unauthorized('Refresh token het han');
    }
  }

  static async logout(userId: string) {
    await User.findByIdAndUpdate(userId, { refreshToken: '' });
  }

  private static generateTokens(userId: string) {
    const accessToken = jwt.sign({ userId }, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN,
    } as jwt.SignOptions);

    const refreshToken = jwt.sign({ userId }, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN,
    } as jwt.SignOptions);

    return { accessToken, refreshToken };
  }

  private static async hashRefreshToken(token: string) {
    return bcrypt.hash(token, 12);
  }

  private static sanitizeUser(user: IUser) {
    return {
      id: user._id,
      name: user.name,
      email: user.email,
      university: user.university,
      major: user.major,
      projectTitle: user.projectTitle,
      englishLevel: user.englishLevel,
      presentationMode: user.presentationMode || 'thesis_defense',
      presentationTopic: user.presentationTopic || user.projectTitle || '',
      avatar: user.avatar,
      streak: user.streak,
    };
  }
}
