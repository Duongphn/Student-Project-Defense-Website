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

/**
 * Reserve (trừ) credit NGUYÊN TỬ *trước* khi chạy tác vụ AI tốn phí. Đây là cách
 * đóng cửa sổ double-spend: với `assertSufficient` (đọc) → AI → `charge`, hai
 * request song song đều qua được assertSufficient và đều chạy AI miễn phí cho một
 * trong hai. Reserve khiến việc trừ tiền trở thành cổng chặn: chỉ request nào trừ
 * được mới chạy AI; request thua trả về `ok:false` mà KHÔNG trừ. Admin không bị trừ.
 *
 * Nếu tác vụ AI thất bại sau khi reserve, gọi `refund` để hoàn lại.
 */
export async function reserve(
  userId: string | Types.ObjectId,
  cost: number,
  isAdmin = false
): Promise<{ ok: boolean; balance: number }> {
  if (isAdmin) {
    const u = await User.findById(userId).select('credits').lean();
    return { ok: true, balance: u?.credits ?? 0 };
  }
  const updated = await User.findOneAndUpdate(
    { _id: userId, credits: { $gte: cost } },
    { $inc: { credits: -cost } },
    { returnDocument: 'after' }
  ).select('credits').lean();
  if (!updated) {
    const u = await User.findById(userId).select('credits').lean();
    return { ok: false, balance: u?.credits ?? 0 };
  }
  return { ok: true, balance: updated.credits };
}

/** Hoàn lại credit đã `reserve` khi tác vụ AI thất bại. Admin/cost<=0 là no-op. */
export async function refund(
  userId: string | Types.ObjectId,
  cost: number,
  isAdmin = false
): Promise<void> {
  if (isAdmin || cost <= 0) return;
  await User.updateOne({ _id: userId }, { $inc: { credits: cost } });
}
