import os from 'os';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { DocumentModel } from '../models/Document';
import { AnalysisResult } from '../models/AnalysisResult';
import { QASession } from '../models/QASession';
import { CreditGrant } from '../models/CreditGrant';
import { Visit } from '../models/Visit';
import { ApiError } from '../utils/ApiError';
import { PaymentOrder } from '../models/PaymentOrder';
import { CREDIT_PACKAGES, CreditPackageId } from '../config/packages.config';

interface ErrorEntry {
  statusCode: number;
  message: string;
  endpoint: string;
  count: number;
  lastOccurredAt: Date;
}

const errorStore: Map<string, ErrorEntry> = new Map();

export function trackError(statusCode: number, message: string, endpoint: string) {
  const key = `${statusCode}:${endpoint}`;
  const existing = errorStore.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastOccurredAt = new Date();
  } else {
    errorStore.set(key, { statusCode, message, endpoint, count: 1, lastOccurredAt: new Date() });
  }
  // Giữ tối đa 50 entries — xoá entry cũ nhất khi vượt giới hạn
  if (errorStore.size > 50) {
    const oldestKey = [...errorStore.entries()].sort(
      (a, b) => a[1].lastOccurredAt.getTime() - b[1].lastOccurredAt.getTime()
    )[0][0];
    errorStore.delete(oldestKey);
  }
}

// Escape regex metacharacters so a user-supplied search term is matched
// literally — chống ReDoS (vd "(a+)+$") và tránh match ngoài ý muốn.
function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

type Period = 'today' | 'week' | 'month' | 'all';

function getPeriodStart(period: Period): Date | null {
  const now = new Date();
  if (period === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (period === 'week') {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return d;
  }
  if (period === 'month') {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 1);
    return d;
  }
  return null;
}

export class AdminService {
  static async getStats(period: Period) {
    const since = getPeriodStart(period);
    const dateFilter = since ? { $gte: since } : undefined;

    const [totalUsers, newUsers, lockedUsers, totalDocs, uploadedDocs, docsByType, totalAnalyses, successAnalyses, failedAnalyses] = await Promise.all([
      User.countDocuments({ isAdmin: { $ne: true } }),
      since ? User.countDocuments({ createdAt: dateFilter, isAdmin: { $ne: true } }) : Promise.resolve(0),
      User.countDocuments({ isLocked: true }),
      DocumentModel.countDocuments(),
      since ? DocumentModel.countDocuments({ createdAt: dateFilter }) : Promise.resolve(0),
      DocumentModel.aggregate([
        { $group: { _id: '$type', count: { $sum: 1 } } },
      ]),
      AnalysisResult.countDocuments(),
      DocumentModel.countDocuments({ status: 'done' }),
      DocumentModel.countDocuments({ status: 'error' }),
    ]);

    const byType = { pdf: 0, ppt: 0, video: 0 };
    for (const d of docsByType) {
      if (d._id === 'pdf') byType.pdf = d.count;
      else if (d._id === 'ppt') byType.ppt = d.count;
      else if (d._id === 'video') byType.video = d.count;
    }

    const pendingAnalyses = totalDocs - successAnalyses - failedAnalyses;

    return {
      period,
      users: { total: totalUsers, newInPeriod: newUsers, locked: lockedUsers },
      documents: { total: totalDocs, uploadedInPeriod: uploadedDocs, byType },
      analyses: {
        total: totalAnalyses,
        success: successAnalyses,
        failed: failedAnalyses,
        pending: Math.max(0, pendingAnalyses),
      },
      uptime: 99.9,
    };
  }

  static async getVisits(period: Period) {
    const since = getPeriodStart(period);
    const match: any = since ? { createdAt: { $gte: since } } : {};

    const now = new Date();
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      d.setUTCDate(d.getUTCDate() - (6 - i));
      return d;
    });

    const [totalVisits, uniqueAgg, loggedInVisits, dailyAgg] = await Promise.all([
      Visit.countDocuments(match),
      Visit.aggregate([{ $match: match }, { $group: { _id: '$visitorId' } }, { $count: 'n' }]),
      Visit.countDocuments({ ...match, userId: { $ne: null } }),
      Visit.aggregate([
        { $match: { createdAt: { $gte: last7Days[0] } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            visits: { $sum: 1 },
            visitors: { $addToSet: '$visitorId' },
          },
        },
        { $project: { visits: 1, unique: { $size: '$visitors' } } },
      ]),
    ]);

    const uniqueVisitors = uniqueAgg[0]?.n ?? 0;

    const dailyMap: Record<string, { visits: number; unique: number }> = {};
    for (const d of dailyAgg) dailyMap[d._id] = { visits: d.visits, unique: d.unique };

    const trend = last7Days.map((d) => {
      const key = d.toISOString().split('T')[0];
      return { date: key, visits: dailyMap[key]?.visits ?? 0, unique: dailyMap[key]?.unique ?? 0 };
    });

    return {
      period,
      totalVisits,
      uniqueVisitors,
      loggedInVisits,
      anonymousVisits: totalVisits - loggedInVisits,
      trend,
    };
  }

  static async getUsers(opts: {
    page: number;
    limit: number;
    search?: string;
    status?: 'all' | 'active' | 'locked';
    sort?: 'newest' | 'oldest';
  }) {
    const { page = 1, limit = 10, search, status = 'all', sort = 'newest' } = opts;
    const filter: any = { isAdmin: { $ne: true } };

    if (search) {
      const safe = escapeRegExp(search);
      filter.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { email: { $regex: safe, $options: 'i' } },
        { university: { $regex: safe, $options: 'i' } },
      ];
    }
    if (status === 'active') filter.isLocked = { $ne: true };
    if (status === 'locked') filter.isLocked = true;

    const sortOrder = sort === 'oldest' ? 1 : -1;
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.aggregate([
        { $match: filter },
        { $sort: { createdAt: sortOrder } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'documents',
            localField: '_id',
            foreignField: 'userId',
            as: 'docs',
          },
        },
        {
          $project: {
            _id: 1,
            name: 1,
            email: 1,
            university: 1,
            isLocked: { $ifNull: ['$isLocked', false] },
            documentCount: { $size: '$docs' },
            createdAt: 1,
          },
        },
      ]),
      User.countDocuments(filter),
    ]);

    return { users, total, page, limit };
  }

  static async getTransactions(opts: {
    page: number;
    limit: number;
    status?: 'all' | 'pending' | 'paid' | 'cancelled' | 'expired';
    sort?: 'newest' | 'oldest';
  }) {
    const { page = 1, limit = 10, status = 'all', sort = 'newest' } = opts;
    const filter: any = {};
    if (status !== 'all') filter.status = status;

    const sortOrder = sort === 'oldest' ? 1 : -1;
    const skip = (page - 1) * limit;

    const [rows, total, summaryAgg] = await Promise.all([
      PaymentOrder.aggregate([
        { $match: filter },
        { $sort: { createdAt: sortOrder } },
        { $skip: skip },
        { $limit: limit },
        { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'user' } },
        { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            orderCode: 1,
            packageId: 1,
            amount: 1,
            credits: 1,
            status: 1,
            payosTransactionId: 1,
            paidAt: 1,
            createdAt: 1,
            userName: { $ifNull: ['$user.name', 'Unknown'] },
            userEmail: { $ifNull: ['$user.email', '—'] },
          },
        },
      ]),
      PaymentOrder.countDocuments(filter),
      PaymentOrder.aggregate([
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] } },
            paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
            pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          },
        },
      ]),
    ]);

    // Tên gói là nguồn sự thật ở config — map sau khi aggregate, không denormalize.
    const transactions = rows.map((r: any) => ({
      ...r,
      packageName: CREDIT_PACKAGES[r.packageId as CreditPackageId]?.name ?? r.packageId,
    }));

    const s = summaryAgg[0] ?? {};
    return {
      transactions,
      total,
      page,
      limit,
      summary: {
        totalRevenue: s.totalRevenue ?? 0,
        paidCount: s.paidCount ?? 0,
        pendingCount: s.pendingCount ?? 0,
      },
    };
  }

  static async getUserById(userId: string) {
    const [user, docCount, analysisCount, qaCount] = await Promise.all([
      User.findOne({ _id: userId, isAdmin: { $ne: true } }).select('-password -refreshTokens'),
      DocumentModel.countDocuments({ userId }),
      AnalysisResult.countDocuments({ userId }),
      QASession.countDocuments({ userId }),
    ]);

    if (!user) return null;

    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      university: user.university,
      isLocked: user.isLocked || false,
      credits: user.credits ?? 0,
      englishLevel: user.englishLevel,
      presentationMode: user.presentationMode,
      documentCount: docCount,
      analysisCount,
      qaSessionCount: qaCount,
      createdAt: user.createdAt,
      lastActiveAt: user.lastActiveDate,
    };
  }

  static async setUserLock(userId: string, locked: boolean, requestingAdminId: string) {
    if (userId === requestingAdminId) {
      throw new Error('Admin không thể tự khoá tài khoản của mình');
    }
    // Khi khoá: thu hồi mọi refresh token và bump tokenVersion để vô hiệu hoá
    // toàn bộ access token đã phát hành — mirror cách resetPassword/logout revoke.
    const update: any = locked
      ? { $set: { isLocked: true, refreshTokens: [] }, $inc: { tokenVersion: 1 } }
      : { $set: { isLocked: false } };
    // Exclude admins: locking another admin is not allowed. No match → null.
    const user = await User.findOneAndUpdate(
      { _id: userId, isAdmin: { $ne: true } },
      update,
      { new: true }
    ).select('_id name email isLocked');
    if (!user) return null;
    return user;
  }

  /**
   * Cấp (amount > 0) hoặc thu hồi (amount < 0) credit cho user thường.
   * Update nguyên tử trên User.credits: khi trừ, điều kiện `credits >= |amount|`
   * đảm bảo số dư không bao giờ âm kể cả khi user đang tiêu credit song song
   * (cùng pattern với reserve/charge trong credit.service).
   */
  static async grantCredits(userId: string, amount: number, note: string, adminId: string) {
    const filter: any = { _id: userId, isAdmin: { $ne: true } };
    if (amount < 0) filter.credits = { $gte: -amount };

    const user = await User.findOneAndUpdate(
      filter,
      { $inc: { credits: amount } },
      { new: true }
    ).select('_id name email credits');

    if (!user) {
      // Phân biệt "user không tồn tại / là admin" với "số dư không đủ để trừ".
      if (amount < 0) {
        const exists = await User.findOne({ _id: userId, isAdmin: { $ne: true } })
          .select('credits')
          .lean();
        if (exists) {
          throw ApiError.badRequest(
            `Số dư không đủ để trừ: user còn ${exists.credits ?? 0}, yêu cầu trừ ${-amount}`
          );
        }
      }
      return null;
    }

    const grant = await CreditGrant.create({
      userId: user._id,
      adminId,
      amount,
      note,
      balanceAfter: user.credits,
    });

    return {
      credits: user.credits,
      grant: {
        _id: grant._id,
        amount: grant.amount,
        note: grant.note,
        balanceAfter: grant.balanceAfter,
        createdAt: grant.createdAt,
      },
    };
  }

  static async getCreditHistory(userId: string, limit = 10) {
    const grants = await CreditGrant.find({ userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('adminId', 'name')
      .lean();

    return grants.map((g: any) => ({
      _id: g._id,
      amount: g.amount,
      note: g.note,
      balanceAfter: g.balanceAfter,
      adminName: g.adminId?.name || 'Admin',
      createdAt: g.createdAt,
    }));
  }

  static async getDocumentStats(period: Period) {
    const since = getPeriodStart(period);
    const dateFilter = since ? { $gte: since } : undefined;

    const now = new Date();
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      d.setHours(0, 0, 0, 0);
      return d;
    });

    const [totalDocs, uploadedInPeriod, byType, byStatus, recentUploads, dailyUploads] = await Promise.all([
      DocumentModel.countDocuments(),
      since ? DocumentModel.countDocuments({ createdAt: dateFilter }) : DocumentModel.countDocuments(),
      DocumentModel.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
      DocumentModel.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      DocumentModel.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .populate('userId', 'name email')
        .select('name type fileSize status createdAt userId'),
      DocumentModel.aggregate([
        {
          $match: {
            createdAt: { $gte: last7Days[0] },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
            },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const byTypeMap: Record<string, number> = {};
    for (const d of byType) byTypeMap[d._id] = d.count;

    const byStatusMap: Record<string, number> = {};
    for (const d of byStatus) byStatusMap[d._id] = d.count;

    const dailyMap: Record<string, number> = {};
    for (const d of dailyUploads) dailyMap[d._id] = d.count;

    const uploadTrend = last7Days.map((d) => ({
      date: d.toISOString().split('T')[0],
      count: dailyMap[d.toISOString().split('T')[0]] || 0,
    }));

    const totalAnalyses = (byStatusMap['done'] || 0) + (byStatusMap['error'] || 0);
    const analysisRate = totalDocs > 0 ? Math.round((byStatusMap['done'] || 0) / totalDocs * 100) : 0;

    return {
      period,
      totalDocuments: totalDocs,
      uploadedInPeriod,
      byType: {
        pdf: byTypeMap['pdf'] || 0,
        ppt: byTypeMap['ppt'] || 0,
        video: byTypeMap['video'] || 0,
        outline: byTypeMap['outline'] || 0,
      },
      analyses: {
        total: totalAnalyses,
        success: byStatusMap['done'] || 0,
        failed: byStatusMap['error'] || 0,
        pending: (byStatusMap['uploaded'] || 0) + (byStatusMap['analyzing'] || 0),
        analysisRate,
      },
      uploadTrend,
      recentUploads: recentUploads.map((d: any) => ({
        _id: d._id,
        name: d.name,
        type: d.type,
        fileSize: d.fileSize,
        status: d.status,
        createdAt: d.createdAt,
        userName: d.userId?.name || 'Unknown',
      })),
    };
  }

  static async getSystemHealth() {
    const uptimeSeconds = process.uptime();
    const uptimeDays = Math.floor(uptimeSeconds / 86400);

    let dbStatus: 'ok' | 'error' = 'ok';
    let dbLatencyMs = 0;
    try {
      const start = Date.now();
      await mongoose.connection.db?.admin().ping();
      dbLatencyMs = Date.now() - start;
    } catch {
      dbStatus = 'error';
    }

    const memUsage = process.memoryUsage();
    const totalRamGB = os.totalmem() / (1024 ** 3);
    const usedRamGB = memUsage.rss / (1024 ** 3);
    const cpuLoad = os.loadavg()[0]; // 1-min load average
    const cpuPercent = Math.min(Math.round((cpuLoad / os.cpus().length) * 100), 100);

    const recentErrors = [...errorStore.values()]
      .sort((a, b) => b.lastOccurredAt.getTime() - a.lastOccurredAt.getTime())
      .slice(0, 10);

    return {
      server: { status: 'ok' as const, uptimeDays },
      database: { status: dbStatus, latencyMs: dbLatencyMs },
      aiService: { status: 'ok' as const, avgResponseMs: 0 },
      storage: { usedGB: 0, limitGB: 50 },
      resources: {
        cpuPercent,
        ramUsedGB: parseFloat(usedRamGB.toFixed(2)),
        ramTotalGB: parseFloat(totalRamGB.toFixed(1)),
      },
      recentErrors,
      apiResponseTimes: [],
    };
  }
}
