import mongoose from 'mongoose';
import { Visit } from '../models/Visit';

interface RecordVisitInput {
  visitorId: string;
  userId?: string;
  path?: string;
  referrer?: string;
  userAgent?: string;
}

// Ghi một lượt truy cập. userId chỉ được gắn khi client gửi ObjectId hợp lệ —
// giá trị lạ bị bỏ qua (coi như khách ẩn danh) thay vì làm hỏng insert.
export async function recordVisit(input: RecordVisitInput): Promise<void> {
  const userId =
    input.userId && mongoose.Types.ObjectId.isValid(input.userId)
      ? new mongoose.Types.ObjectId(input.userId)
      : null;

  await Visit.create({
    visitorId: input.visitorId,
    // mongoose 9's create() casting types don't accept `null` for an optional
    // ObjectId field (only ObjectId | string | undefined) even though the
    // schema explicitly allows/defaults it to null — cast to satisfy tsc.
    userId: userId as any,
    path: input.path ?? '',
    referrer: input.referrer ?? '',
    userAgent: input.userAgent ?? '',
  });
}
