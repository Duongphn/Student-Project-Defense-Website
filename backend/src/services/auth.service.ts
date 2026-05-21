import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User, IUser } from '../models/User';
import { ApiError } from '../utils/ApiError';

const MAX_DEVICES = 5;

export class AuthService {
  static async register(
    data: {
      name: string;
      email: string;
      password: string;
      university?: string;
      major?: string;
      projectTitle?: string;
      englishLevel?: 'basic' | 'intermediate' | 'advanced';
      presentationMode?: 'thesis_defense' | 'class_presentation' | 'competition';
      presentationTopic?: string;
    },
    device = 'unknown'
  ) {
    const email = data.email.toLowerCase().trim();
    const existing = await User.findOne({ email });
    if (existing) throw ApiError.conflict('Email da duoc su dung');

    const hashedPassword = await bcrypt.hash(data.password, 12);
    const user = await User.create({
      name: data.name,
      email,
      password: hashedPassword,
      university: data.university || '',
      major: data.major || '',
      projectTitle: data.projectTitle || '',
      englishLevel: data.englishLevel || 'intermediate',
      presentationMode: data.presentationMode || 'thesis_defense',
      presentationTopic: data.presentationTopic || data.projectTitle || '',
    });

    const tokens = this.generateTokens(String(user._id), user.isAdmin);
    await this.pushRefreshToken(user, tokens.refreshToken, device);

    return { user: this.sanitizeUser(user), ...tokens };
  }

  static async login(email: string, password: string, device = 'unknown') {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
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

    const tokens = this.generateTokens(String(user._id), user.isAdmin);
    await this.pushRefreshToken(user, tokens.refreshToken, device);

    return { user: this.sanitizeUser(user), ...tokens };
  }

  static async refreshToken(token: string, device = 'unknown') {
    let userId: string;
    try {
      const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as { userId: string };
      userId = decoded.userId;
    } catch {
      throw ApiError.unauthorized('Refresh token het han');
    }

    const user = await User.findById(userId);
    if (!user || user.refreshTokens.length === 0) {
      throw ApiError.unauthorized('Refresh token khong hop le');
    }

    // Tìm entry khớp với token được gửi lên
    let matchedIndex = -1;
    for (let i = 0; i < user.refreshTokens.length; i++) {
      if (await bcrypt.compare(token, user.refreshTokens[i].hash)) {
        matchedIndex = i;
        break;
      }
    }
    if (matchedIndex === -1) throw ApiError.unauthorized('Refresh token khong hop le');

    const tokens = this.generateTokens(String(user._id), user.isAdmin);
    // Thay thế entry cũ bằng entry mới (rotate per-device)
    user.refreshTokens[matchedIndex] = {
      hash: await this.hashRefreshToken(tokens.refreshToken),
      device,
      createdAt: new Date(),
    };
    await user.save();

    return tokens;
  }

  static async logout(userId: string, refreshToken?: string) {
    const user = await User.findById(userId);
    if (!user) return;

    if (!refreshToken) {
      // Không có token → logout tất cả device
      user.refreshTokens = [];
      await user.save();
      return;
    }

    // Có token → chỉ xóa entry tương ứng
    const remaining: typeof user.refreshTokens = [];
    for (const entry of user.refreshTokens) {
      const match = await bcrypt.compare(refreshToken, entry.hash);
      if (!match) remaining.push(entry);
    }
    user.refreshTokens = remaining;
    await user.save();
  }

  private static async pushRefreshToken(user: IUser, plainToken: string, device: string) {
    const hash = await this.hashRefreshToken(plainToken);
    user.refreshTokens.push({ hash, device, createdAt: new Date() });
    // Giữ tối đa MAX_DEVICES entry — prune oldest
    if (user.refreshTokens.length > MAX_DEVICES) {
      user.refreshTokens = user.refreshTokens
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(-MAX_DEVICES);
    }
    await user.save();
  }

  private static generateTokens(userId: string, isAdmin = false) {
    const accessToken = jwt.sign({ userId, isAdmin }, env.JWT_SECRET, {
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
      isAdmin: user.isAdmin || false,
    };
  }
}
