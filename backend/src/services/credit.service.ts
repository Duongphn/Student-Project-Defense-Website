import { Types } from 'mongoose';
import { User, IUser } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';

export function assertSufficient(user: Pick<IUser, 'isAdmin' | 'credits'>, cost: number): void {
  if (user.isAdmin) return;
  const balance = user.credits ?? 0;
  if (balance < cost) {
    throw ApiError.paymentRequired(
      `Không đủ credit: cần ${cost}, bạn còn ${balance}. Vui lòng nạp thêm để tiếp tục.`
    );
  }
}

export async function charge(
  userId: string | Types.ObjectId,
  cost: number,
  isAdmin = false
): Promise<number> {
  if (isAdmin) {
    const u = await User.findById(userId).select('credits').lean();
    return u?.credits ?? 0;
  }
  const updated = await User.findOneAndUpdate(
    { _id: userId, credits: { $gte: cost } },
    { $inc: { credits: -cost } },
    { returnDocument: 'after' }
  ).select('credits').lean();
  if (!updated) {
    const u = await User.findById(userId).select('credits').lean();
    logger.warn({ userId: String(userId), cost }, '[credit] charge skipped — insufficient at write time (race)');
    return u?.credits ?? 0;
  }
  return updated.credits;
}
