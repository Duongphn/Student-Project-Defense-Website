import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { AdminService } from '../services/admin.service';
import { FeedbackService } from '../services/feedback.service';
import { updateFeedbackStatusSchema } from '../validators/feedback.validator';
import { ApiError } from '../utils/ApiError';

type Period = 'today' | 'week' | 'month' | 'all';

function parsePeriod(raw: any): Period {
  return ['today', 'week', 'month', 'all'].includes(raw) ? raw : 'month';
}

export const getStats = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const data = await AdminService.getStats(period);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getVisits = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const data = await AdminService.getVisits(period);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getUsers = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 10);
    const search = (req.query.search as string) || undefined;
    const status = (req.query.status as 'all' | 'active' | 'locked') || 'all';
    const sort = (req.query.sort as 'newest' | 'oldest') || 'newest';
    const data = await AdminService.getUsers({ page, limit, search, status, sort });
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

const TX_STATUSES = ['all', 'pending', 'paid', 'cancelled', 'expired'] as const;

export const getTransactions = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 10);
    const rawStatus = req.query.status as string;
    const status = (TX_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as (typeof TX_STATUSES)[number])
      : 'all';
    const sort = req.query.sort === 'oldest' ? 'oldest' : 'newest';
    const data = await AdminService.getTransactions({ page, limit, status, sort });
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getUserById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await AdminService.getUserById(String(req.params.id));
    if (!data) return next(ApiError.notFound('Người dùng không tồn tại'));
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const lockUser = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { locked } = req.body;
    if (typeof locked !== 'boolean') return next(ApiError.badRequest('locked phải là boolean'));
    const adminId = String(req.user!._id);
    const data = await AdminService.setUserLock(String(req.params.id), locked, adminId);
    if (!data) return next(ApiError.notFound('Người dùng không tồn tại'));
    res.json({ success: true, data });
  } catch (err: any) {
    if (err.message?.includes('tự khoá')) return next(ApiError.forbidden(err.message));
    next(err);
  }
};

// Giới hạn một lần cấp/trừ — chặn typo kiểu 1000000 làm lệch hệ thống.
const MAX_GRANT_AMOUNT = 10000;

export const grantCredits = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { amount, note } = req.body;
    if (typeof amount !== 'number' || !Number.isInteger(amount) || amount === 0) {
      return next(ApiError.badRequest('amount phải là số nguyên khác 0'));
    }
    if (Math.abs(amount) > MAX_GRANT_AMOUNT) {
      return next(ApiError.badRequest(`amount tối đa ±${MAX_GRANT_AMOUNT} mỗi lần`));
    }
    const safeNote = typeof note === 'string' ? note.trim().slice(0, 200) : '';
    const adminId = String(req.user!._id);
    const data = await AdminService.grantCredits(String(req.params.id), amount, safeNote, adminId);
    if (!data) return next(ApiError.notFound('Người dùng không tồn tại'));
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getCreditHistory = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await AdminService.getCreditHistory(String(req.params.id));
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getDocumentStats = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const data = await AdminService.getDocumentStats(period);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getSystemHealth = async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await AdminService.getSystemHealth();
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getFeedback = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 10);
    const rawStatus = req.query.status as string;
    const rawType = req.query.type as string;
    const status = ['new', 'resolved'].includes(rawStatus) ? (rawStatus as 'new' | 'resolved') : 'all';
    const type = ['suggestion', 'bug', 'other'].includes(rawType)
      ? (rawType as 'suggestion' | 'bug' | 'other')
      : 'all';
    const sort = req.query.sort === 'oldest' ? 'oldest' : 'newest';
    const data = await FeedbackService.list({ page, limit, status, type, sort });
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const updateFeedbackStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = updateFeedbackStatusSchema.safeParse(req.body);
    if (!parsed.success) return next(ApiError.badRequest('Trạng thái không hợp lệ'));
    const data = await FeedbackService.setStatus(String(req.params.id), parsed.data.status);
    if (!data) return next(ApiError.notFound('Phản hồi không tồn tại'));
    res.json({ success: true, data });
  } catch (err) { next(err); }
};
