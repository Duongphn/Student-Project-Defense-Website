import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { FeedbackService } from '../services/feedback.service';

export const createFeedback = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { type, content } = req.body;
  const feedback = await FeedbackService.create({
    userId: String(req.user!._id),
    userName: req.user!.name || '',
    userEmail: req.user!.email || '',
    type,
    content,
  });
  res.status(201).json({
    success: true,
    data: { _id: feedback._id, type: feedback.type, status: feedback.status, createdAt: feedback.createdAt },
  });
});
