import { z } from 'zod';

// visitorId: chuỗi an toàn 8-64 ký tự (UUID hoặc token localStorage). path/referrer
// bị cắt độ dài để chống payload rác. userId chỉ là gợi ý từ client (spoofable) —
// controller sẽ xác thực lại bằng ObjectId.isValid trước khi lưu.
export const visitBeaconSchema = z.object({
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  path: z.string().trim().max(512).optional(),
  referrer: z.string().trim().max(512).optional(),
  userId: z.string().trim().max(64).optional(),
});

export type VisitBeaconInput = z.infer<typeof visitBeaconSchema>;
