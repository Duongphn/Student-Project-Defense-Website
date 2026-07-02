import { Response } from 'express';
import { AnalysisResult } from '../models/AnalysisResult';
import { DocumentModel } from '../models/Document';
import { QASession } from '../models/QASession';
import { Activity } from '../models/Activity';
import { User } from '../models/User';
import { AIService } from '../services/ai.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { getSubjectContext, getSubjectLabel } from '../config/subjects.config';
import { completedQAFilter } from '../utils/qaFilters';
import { presentScoreFromAnalysis, verdictBand } from '../utils/scoreUtils';
import { logger } from '../config/logger';
import { CREDIT_COSTS } from '../config/credits.config';
import * as creditService from '../services/credit.service';

// Average rebuttal (0-10) per documentId across completed Q&A sessions for a user.
async function rebuttalByDocument(userId: any): Promise<Map<string, { avg: number; count: number }>> {
  const rows = await QASession.aggregate<{ _id: any; avg: number; count: number }>([
    { $match: completedQAFilter(userId) },
    { $group: { _id: '$documentId', avg: { $avg: '$averageScore' }, count: { $sum: 1 } } },
  ]);
  const map = new Map<string, { avg: number; count: number }>();
  rows.forEach((r) => {
    if (r._id) map.set(String(r._id), { avg: Math.round(r.avg * 10) / 10, count: r.count });
  });
  return map;
}

// Job được coi là "chết" nếu analysisStartedAt cũ hơn STUCK_TIMEOUT_MS.
// Một lần re-claim sẽ ghi đè analyzing job cũ.
const STUCK_TIMEOUT_MS = 10 * 60 * 1000;

async function processAnalysisJob(
  docId: string,
  userId: string,
  presentationMode: string,
  isAdmin: boolean,
  // Dấu thời gian claim của CHÍNH job này (analyzeDocument set khi claim). Dùng để chỉ
  // commit/refund khi job VẪN sở hữu doc — tránh double-refund/free-analysis khi reaper
  // đã reclaim một job chạy chậm.
  claimStartedAt: Date,
  subject?: { majorId?: string; subjectId?: string; subjectLabel?: string },
  feedbackLanguage: 'vi' | 'en' = 'vi',
) {
  const doc = await DocumentModel.findById(docId);
  if (!doc) {
    // Doc bị xoá trước khi job kịp chạy → reaper sẽ không bao giờ refund. Refund tại đây.
    await creditService.refund(userId, CREDIT_COSTS.ANALYZE_DOCUMENT, isAdmin);
    return;
  }

  try {
    const lastAnalysis = await AnalysisResult.findOne({ userId, documentId: doc._id }).sort({ createdAt: -1 });
    const subjectContext = getSubjectContext(subject?.majorId, subject?.subjectId);
    const aiData = await AIService.generateAnalysis(doc, presentationMode as any, subjectContext, feedbackLanguage);

    const analysis = await AnalysisResult.create({
      documentId: doc._id,
      userId,
      ...aiData, // aiData đã chứa presentationMode
      feedbackLanguage,
      ...(subjectContext
        ? { majorId: subject?.majorId, subjectId: subject?.subjectId, subjectLabel: subject?.subjectLabel }
        : {}),
      previousScore: lastAnalysis?.overallScore,
    });

    // Commit CÓ ĐIỀU KIỆN: chỉ ghi 'done' nếu job này vẫn sở hữu doc (status 'analyzing'
    // + đúng dấu claim). Nếu reaper đã reclaim (→ 'error', đã refund) hoặc doc bị xoá,
    // commit thất bại → gỡ analysis vừa tạo, và chỉ refund khi doc đã bị XOÁ (reaper
    // không đụng tới được), tránh double-refund khi reaper đã xử lý.
    const committed = await DocumentModel.findOneAndUpdate(
      { _id: docId, status: 'analyzing', analysisStartedAt: claimStartedAt },
      {
        status: 'done',
        score: Math.round(aiData.overallScore * 10),
        analysisResult: analysis._id,
        analysisStartedAt: null,
      },
      { new: true },
    );

    if (!committed) {
      await AnalysisResult.deleteOne({ _id: analysis._id }).catch(() => {});
      const stillExists = await DocumentModel.exists({ _id: docId });
      if (!stillExists) {
        await creditService.refund(userId, CREDIT_COSTS.ANALYZE_DOCUMENT, isAdmin);
      }
      logger.warn({ documentId: docId }, '[analyze] Job lost ownership before commit (reaped or deleted)');
      return;
    }

    // Credit đã reserve ở analyzeDocument TRƯỚC khi job chạy — không trừ lại (tránh
    // double-spend). Ghi Activity best-effort: nếu lỗi KHÔNG được undo phân tích đã xong.
    await Activity.create({
      userId,
      action: `Hoan thanh phan tich AI cho "${doc.name}"`,
      detail: `Diem tong: ${aiData.overallScore}/10`,
      type: 'analysis',
    }).catch((err) => logger.error({ err, documentId: docId }, '[analyze] Activity log failed (non-fatal)'));
  } catch (error) {
    logger.error({ err: error, documentId: docId }, '[analyze] Job failed');
    // Chỉ refund + mark 'error' nếu job này VẪN sở hữu doc (chưa bị reaper reclaim/refund).
    const claimed = await DocumentModel.findOneAndUpdate(
      { _id: docId, status: 'analyzing', analysisStartedAt: claimStartedAt },
      { status: 'error', analysisStartedAt: null },
      { new: true },
    ).catch((err) => {
      logger.error({ err, documentId: docId }, '[analyze] Failed to mark document as error after job failure');
      return null;
    });
    if (claimed) {
      await creditService.refund(userId, CREDIT_COSTS.ANALYZE_DOCUMENT, isAdmin);
    }
  }
}

// Cron quét doc bị stuck ở 'analyzing' quá lâu (server crash giữa chừng).
// Set về 'error' để user thấy và có thể re-trigger, VÀ hoàn lại credit đã reserve —
// nếu không, mỗi lần server chết giữa job là user mất credit trắng.
export async function reapStuckAnalyses(): Promise<number> {
  const threshold = new Date(Date.now() - STUCK_TIMEOUT_MS);
  const stuck = await DocumentModel.find({ status: 'analyzing', analysisStartedAt: { $lt: threshold } })
    .select('_id userId')
    .lean();

  let reaped = 0;
  for (const d of stuck) {
    // Claim nguyên tử: chỉ request reap được doc mới refund → không double-refund khi một
    // job đang hoàn tất chạy đồng thời (job dùng cùng điều kiện analysisStartedAt).
    const claimed = await DocumentModel.findOneAndUpdate(
      { _id: d._id, status: 'analyzing', analysisStartedAt: { $lt: threshold } },
      { status: 'error', analysisStartedAt: null },
    );
    if (!claimed) continue;
    reaped++;
    const owner = await User.findById(d.userId).select('isAdmin').lean();
    await creditService.refund(d.userId, CREDIT_COSTS.ANALYZE_DOCUMENT, !!owner?.isAdmin);
  }

  if (reaped > 0) {
    logger.warn(`[analyze] Reaped ${reaped} stuck analyzing jobs (credits refunded)`);
  }
  return reaped;
}

export const analyzeDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  // Chặn sớm nếu không đủ credit — tránh claim doc & tốn lượt AI.
  creditService.assertSufficient(req.user!, CREDIT_COSTS.ANALYZE_DOCUMENT);

  const isAdmin = !!req.user!.isAdmin;
  // Reserve credit NGUYÊN TỬ TRƯỚC khi claim doc/chạy job — chặn double-spend khi 2
  // request song song (vd 2 doc khác nhau, vừa đủ cho 1): chỉ request trừ được mới chạy.
  // Refund nếu claim thất bại; job thất bại cũng refund (xem processAnalysisJob).
  const reservation = await creditService.reserve(req.user!._id, CREDIT_COSTS.ANALYZE_DOCUMENT, isAdmin);
  if (!reservation.ok) {
    throw ApiError.paymentRequired(
      `Không đủ credit: cần ${CREDIT_COSTS.ANALYZE_DOCUMENT}, bạn còn ${reservation.balance}. Vui lòng nạp thêm để tiếp tục.`
    );
  }

  // Atomic claim: cho phép start nếu doc KHÔNG ở 'analyzing', HOẶC analyzing đã quá lâu
  // (job cũ coi như chết). Tránh race khi user click 2 lần hoặc 2 tab cùng request.
  const stuckCutoff = new Date(Date.now() - STUCK_TIMEOUT_MS);
  const doc = await DocumentModel.findOneAndUpdate(
    {
      _id: req.params.id,
      userId: req.user!._id,
      $or: [
        { status: { $ne: 'analyzing' } },
        { analysisStartedAt: { $lt: stuckCutoff } },
      ],
    },
    { status: 'analyzing', analysisStartedAt: new Date() },
    { new: true }
  );
  if (!doc) {
    // Claim thất bại (doc không tồn tại HOẶC đang phân tích) → hoàn lại credit đã reserve.
    await creditService.refund(req.user!._id, CREDIT_COSTS.ANALYZE_DOCUMENT, isAdmin);
    const existing = await DocumentModel.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!existing) throw ApiError.notFound('Tai lieu khong ton tai');
    throw ApiError.conflict('Tai lieu dang duoc phan tich');
  }

  const presentationMode = req.user!.presentationMode || 'thesis_defense';
  const { majorId, subjectId } = req.body || {};
  const subjectLabel = getSubjectLabel(majorId, subjectId);
  // Ngôn ngữ feedback chọn theo từng lần; mặc định tiếng Việt nếu FE không gửi/gửi sai.
  const feedbackLanguage: 'vi' | 'en' = req.body?.feedbackLanguage === 'en' ? 'en' : 'vi';

  // Fire-and-forget. HTTP request trả về ngay; FE polling status qua GET /:id.
  // Chú ý: nếu server crash giữa chừng, doc có thể stuck ở 'analyzing' → reaper refund.
  // Khi scale lớn cần queue persistent (BullMQ + Redis).
  // Truyền analysisStartedAt vừa claim để job chỉ commit/refund khi còn sở hữu doc.
  void processAnalysisJob(String(doc._id), String(req.user!._id), presentationMode, isAdmin, doc.analysisStartedAt!, {
    majorId,
    subjectId,
    subjectLabel,
  }, feedbackLanguage);

  res.status(202).json({
    success: true,
    data: { id: doc._id, status: doc.status },
    message: 'Da nhan yeu cau phan tich. Polling GET /api/documents/:id de kiem tra trang thai.',
  });
});

export const getLatestAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filter: Record<string, any> = { userId: req.user!._id };
  if (typeof req.query.documentId === 'string') {
    filter.documentId = req.query.documentId;
  }

  const analysis = await AnalysisResult.findOne(filter).sort({ createdAt: -1 }).lean();
  if (!analysis) throw ApiError.notFound('Chua co ket qua phan tich nao');

  // Attach the 2-skill framing: present (from this doc's analysis) + rebuttal (real Q&A on this doc).
  const presentScore = presentScoreFromAnalysis(analysis);
  let rebuttalScore = 0;
  let hasQAPractice = false;
  if (analysis.documentId) {
    const completed = await QASession.find(completedQAFilter(req.user!._id, analysis.documentId))
      .select('averageScore')
      .lean();
    if (completed.length > 0) {
      hasQAPractice = true;
      rebuttalScore = Math.round((completed.reduce((s, c) => s + (c.averageScore || 0), 0) / completed.length) * 10) / 10;
    }
  }

  res.json({ success: true, data: { ...analysis, presentScore, rebuttalScore, hasQAPractice } });
});

// Overall evaluation aggregating ALL documents: average present across analyzed docs,
// average rebuttal across docs with completed Q&A, plus a per-document breakdown.
export const getOverallAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!._id;

  // Latest analysis per documentId (dedupe newest-first).
  const analyses = await AnalysisResult.find({ userId }).sort({ createdAt: -1 }).lean();
  const latestByDoc = new Map<string, (typeof analyses)[number]>();
  for (const a of analyses) {
    const key = a.documentId ? String(a.documentId) : `__noDoc_${String(a._id)}`;
    if (!latestByDoc.has(key)) latestByDoc.set(key, a);
  }

  const rebuttalMap = await rebuttalByDocument(userId);

  const docIds = [...latestByDoc.values()].map((a) => a.documentId).filter(Boolean);
  const docs = await DocumentModel.find({ _id: { $in: docIds }, userId }).select('name').lean();
  const nameById = new Map(docs.map((d) => [String(d._id), d.name]));

  const documents = [...latestByDoc.values()].map((a) => {
    const docKey = a.documentId ? String(a.documentId) : '';
    const present = presentScoreFromAnalysis(a);
    const reb = rebuttalMap.get(docKey);
    const hasQAPractice = !!reb;
    const rebuttal = reb ? reb.avg : 0;
    const overall = hasQAPractice
      ? Math.round(((present + rebuttal) / 2) * 10) / 10
      : present;
    return {
      documentId: docKey,
      name: nameById.get(docKey) || a.subjectLabel || 'Tài liệu',
      present,
      rebuttal,
      hasQAPractice,
      overall,
      analyzedAt: a.createdAt,
    };
  });

  const presentVals = documents.map((d) => d.present).filter((v) => v > 0);
  const rebuttalVals = documents.filter((d) => d.hasQAPractice).map((d) => d.rebuttal);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : 0);
  const presentAvg = avg(presentVals);
  const rebuttalAvg = avg(rebuttalVals);
  const overall = rebuttalVals.length
    ? Math.round(((presentAvg + rebuttalAvg) / 2) * 10) / 10
    : presentAvg;

  res.json({
    success: true,
    data: {
      present: { avg: presentAvg, docCount: presentVals.length },
      rebuttal: { avg: rebuttalAvg, practicedDocCount: rebuttalVals.length },
      overall,
      verdict: verdictBand(overall),
      documents,
    },
  });
});

export const getAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analysis = await AnalysisResult.findOne({ _id: req.params.id, userId: req.user!._id }).lean();
  if (!analysis) throw ApiError.notFound('Ket qua phan tich khong ton tai');

  res.json({ success: true, data: analysis });
});

export const getDocumentAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analysis = await AnalysisResult.findOne({ documentId: req.params.id, userId: req.user!._id })
    .sort({ createdAt: -1 })
    .lean();
  if (!analysis) throw ApiError.notFound('Tai lieu chua co ket qua phan tich');

  res.json({ success: true, data: analysis });
});
