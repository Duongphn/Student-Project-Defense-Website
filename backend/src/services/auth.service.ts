import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomInt } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';
import { User, IUser } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { emailService } from './email.service';

const MAX_DEVICES = 5;
const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);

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

    const tokens = this.generateTokens(String(user._id), user.isAdmin, user.tokenVersion ?? 0);
    await this.pushRefreshToken(user, tokens.refreshToken, device);

    return { user: this.sanitizeUser(user), ...tokens };
  }

  static async login(email: string, password: string, device = 'unknown') {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) throw ApiError.unauthorized('Email hoac mat khau khong dung');
    if (!user.password) {
      throw ApiError.unauthorized('Tài khoản này đăng nhập bằng Google. Vui lòng dùng nút "Đăng nhập với Google".');
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) throw ApiError.unauthorized('Email hoac mat khau khong dung');

    this.updateStreak(user);

    const tokens = this.generateTokens(String(user._id), user.isAdmin, user.tokenVersion ?? 0);
    await this.pushRefreshToken(user, tokens.refreshToken, device);

    return { user: this.sanitizeUser(user), ...tokens };
  }

  static async loginWithGoogle(idToken: string, device = 'unknown') {
    if (!env.GOOGLE_CLIENT_ID) {
      throw ApiError.internal('Đăng nhập Google chưa được cấu hình.');
    }

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch {
      throw ApiError.unauthorized('Token Google không hợp lệ');
    }

    if (!payload || !payload.sub || !payload.email) {
      throw ApiError.unauthorized('Token Google không hợp lệ');
    }

    const googleId = payload.sub;
    const email = payload.email.toLowerCase().trim();

    let user = await User.findOne({ googleId });
    if (!user) {
      // Chống chiếm tài khoản: chỉ liên kết/tạo tài khoản khi Google đã xác thực email.
      // Nếu không kiểm tra, kẻ tấn công có thể tạo Google account khai email chưa verify
      // của nạn nhân rồi được gắn googleId vào tài khoản local sẵn có.
      if (!payload.email_verified) {
        throw ApiError.unauthorized('Email Google chưa được xác thực. Vui lòng dùng email đã xác thực.');
      }
      // Liên kết với tài khoản local cùng email nếu đã tồn tại
      user = await User.findOne({ email });
      if (user) {
        user.googleId = googleId;
        if (!user.avatar && payload.picture) user.avatar = payload.picture;
      } else {
        user = await User.create({
          name: payload.name || email.split('@')[0],
          email,
          googleId,
          provider: 'google',
          avatar: payload.picture || '',
        });
      }
    }

    this.updateStreak(user);

    const tokens = this.generateTokens(String(user._id), user.isAdmin, user.tokenVersion ?? 0);
    await this.pushRefreshToken(user, tokens.refreshToken, device);

    return { user: this.sanitizeUser(user), ...tokens };
  }

  static async requestPasswordReset(email: string) {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    // Luôn trả về thành công để chống email enumeration
    if (!user) return;

    const code = String(randomInt(100000, 1000000));
    user.resetCodeHash = await bcrypt.hash(code, 12);
    user.resetCodeExpiry = new Date(Date.now() + RESET_CODE_TTL_MS);
    user.resetCodeAttempts = 0;
    await user.save();

    await emailService.sendPasswordResetCode(normalizedEmail, code);
  }

  static async resetPassword(email: string, code: string, newPassword: string) {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user || !user.resetCodeHash || !user.resetCodeExpiry) {
      throw ApiError.badRequest('Mã không hợp lệ hoặc đã hết hạn');
    }

    if (user.resetCodeExpiry.getTime() < Date.now()) {
      user.resetCodeHash = undefined;
      user.resetCodeExpiry = undefined;
      user.resetCodeAttempts = 0;
      await user.save();
      throw ApiError.badRequest('Mã đã hết hạn. Vui lòng yêu cầu mã mới.');
    }

    if ((user.resetCodeAttempts ?? 0) >= MAX_RESET_ATTEMPTS) {
      user.resetCodeHash = undefined;
      user.resetCodeExpiry = undefined;
      user.resetCodeAttempts = 0;
      await user.save();
      throw ApiError.badRequest('Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới.');
    }

    const isMatch = await bcrypt.compare(code, user.resetCodeHash);
    if (!isMatch) {
      user.resetCodeAttempts = (user.resetCodeAttempts ?? 0) + 1;
      await user.save();
      throw ApiError.badRequest('Mã xác nhận không đúng');
    }

    user.password = await bcrypt.hash(newPassword, 12);
    if (user.provider === 'google') user.provider = 'local';
    user.resetCodeHash = undefined;
    user.resetCodeExpiry = undefined;
    user.resetCodeAttempts = 0;
    // Thu hồi toàn bộ refresh token — buộc đăng nhập lại mọi thiết bị
    user.refreshTokens = [];
    // Vô hiệu mọi access token đã phát hành trước khi đổi mật khẩu
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();
  }

  private static updateStreak(user: IUser) {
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
    // Tài khoản bị khoá không được phép cấp access token mới — mirror authMiddleware.
    if (user.isLocked) {
      throw ApiError.forbidden('Tài khoản đã bị khoá');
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

    const tokens = this.generateTokens(String(user._id), user.isAdmin, user.tokenVersion ?? 0);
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

    // Bump tokenVersion to invalidate any outstanding access tokens for this user
    // (stateless JWTs can't otherwise be revoked before they expire).
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;

    if (refreshToken) {
      // Cookie present → remove only the matching entry so other devices are unaffected.
      const remaining: typeof user.refreshTokens = [];
      for (const entry of user.refreshTokens) {
        const match = await bcrypt.compare(refreshToken, entry.hash);
        if (!match) remaining.push(entry);
      }
      user.refreshTokens = remaining;
    }
    // No cookie → access token is already invalidated by the tokenVersion bump above.
    // We leave other devices' refresh tokens intact so they are not silently logged out.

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

  private static generateTokens(userId: string, isAdmin = false, tokenVersion = 0) {
    const accessToken = jwt.sign({ userId, isAdmin, tokenVersion }, env.JWT_SECRET, {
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
      credits: user.credits,
      isAdmin: user.isAdmin || false,
    };
  }
}
