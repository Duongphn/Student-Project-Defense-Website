import { Request, Response } from 'express';
import { visitBeaconSchema } from '../validators/visit.validator';
import { recordVisit } from '../services/visit.service';
import { logger } from '../config/logger';

// Beacon công khai, fire-and-forget: luôn trả 204 kể cả khi ghi thất bại để
// không bao giờ làm vỡ trải nghiệm người dùng. Payload sai → 400 (client bỏ qua).
export const trackVisit = async (req: Request, res: Response) => {
  const parsed = visitBeaconSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false });
    return;
  }
  try {
    await recordVisit({
      ...parsed.data,
      userAgent: (req.headers['user-agent'] || '').slice(0, 512),
    });
  } catch (err) {
    logger.warn({ err }, 'recordVisit failed');
  }
  res.status(204).end();
};
