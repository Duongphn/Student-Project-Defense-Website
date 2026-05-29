import { Response } from 'express';
import { AnalysisResult } from '../models/AnalysisResult';
import { DocumentModel } from '../models/Document';
import { Activity } from '../models/Activity';
import { AIService } from '../services/ai.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { getSubjectContext, getSubjectLabel } from '../config/subjects.config';

// Job được coi là "chết" nếu analysisStartedAt cũ hơn STUCK_TIMEOUT_MS.
// Một lần re-claim sẽ ghi đè analyzing job cũ.
const STUCK_TIMEOUT_MS = 10 * 60 * 1000;

async function processAnalysisJob(
  docId: string,
  userId: string,
  presentationMode: string,
  subject?: { majorId?: string; subjectId?: string; subjectLabel?: string },
) {
  const doc = await DocumentModel.findById(docId);
  if (!doc) return;

  try {
    const lastAnalysis = await AnalysisResult.findOne({ userId }).sort({ createdAt: -1 });
    const subjectContext = getSubjectContext(subject?.majorId, subject?.subjectId);
    const aiData = await AIService.generateAnalysis(doc, presentationMode as any, subjectContext);

    const analysis = await AnalysisResult.create({
      documentId: doc._id,
      userId,
      ...aiData, // aiData đã chứa presentationMode
      ...(subjectContext
        ? { majorId: subject?.majorId, subjectId: subject?.subjectId, subjectLabel: subject?.subjectLabel }
        : {}),
      previousScore: lastAnalysis?.overallScore,
    });

    doc.status = 'done';
    doc.score = Math.round(aiData.overallScore * 10);
    doc.analysisResult = analysis._id as any;
    doc.analysisStartedAt = undefined;
    await doc.save();

    await Activity.create({
      userId,
      action: `Hoan thanh phan tich AI cho "${doc.name}"`,
      detail: `Diem tong: ${aiData.overallScore}/10`,
      type: 'analysis',
    });
  } catch (error) {
    console.error('[analyze] Job failed', { docId, error });
    await DocumentModel.findByIdAndUpdate(docId, { status: 'error', analysisStartedAt: undefined }).catch(() => {});
  }
}

// Cron quét doc bị stuck ở 'analyzing' quá lâu (server crash giữa chừng).
// Set về 'error' để user thấy và có thể re-trigger.
export async function reapStuckAnalyses(): Promise<number> {
  const threshold = new Date(Date.now() - STUCK_TIMEOUT_MS);
  const result = await DocumentModel.updateMany(
    { status: 'analyzing', analysisStartedAt: { $lt: threshold } },
    { status: 'error', analysisStartedAt: null },
  );
  if (result.modifiedCount > 0) {
    console.warn(`[analyze] Reaped ${result.modifiedCount} stuck analyzing jobs`);
  }
  return result.modifiedCount;
}

export const analyzeDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  // Atomic claim: cho phép start nếu doc KHÔNG ở 'analyzing', HOẶC analyzing đã quá lâu
  // (job cũ coi như chết). Tránh race khi user click 2 lần hoặc 2 tab cùng request.
  const stuckCutoff = new Date(Date.now() - STUCK_TIMEOUT_MS);
  const doc = await DocumentModel.findOneAndUpdate(
    {
      _id: req.params.id,
      userId: req.user._id,
      $or: [
        { status: { $ne: 'analyzing' } },
        { analysisStartedAt: { $lt: stuckCutoff } },
      ],
    },
    { status: 'analyzing', analysisStartedAt: new Date() },
    { new: true }
  );
  if (!doc) {
    // Doc không tồn tại HOẶC đang được phân tích (chưa quá timeout)
    const existing = await DocumentModel.findOne({ _id: req.params.id, userId: req.user._id });
    if (!existing) throw ApiError.notFound('Tai lieu khong ton tai');
    throw ApiError.conflict('Tai lieu dang duoc phan tich');
  }

  const presentationMode = req.user.presentationMode || 'thesis_defense';
  const { majorId, subjectId } = req.body || {};
  const subjectLabel = getSubjectLabel(majorId, subjectId);

  // Fire-and-forget. HTTP request trả về ngay; FE polling status qua GET /:id.
  // Chú ý: nếu server crash giữa chừng, doc có thể stuck ở 'analyzing'.
  // Khi scale lớn cần queue persistent (BullMQ + Redis).
  void processAnalysisJob(String(doc._id), String(req.user._id), presentationMode, {
    majorId,
    subjectId,
    subjectLabel,
  });

  res.status(202).json({
    success: true,
    data: { id: doc._id, status: doc.status },
    message: 'Da nhan yeu cau phan tich. Polling GET /api/documents/:id de kiem tra trang thai.',
  });
});

export const getLatestAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filter: Record<string, any> = { userId: req.user._id };
  if (typeof req.query.documentId === 'string') {
    filter.documentId = req.query.documentId;
  }

  const analysis = await AnalysisResult.findOne(filter).sort({ createdAt: -1 }).lean();
  if (!analysis) throw ApiError.notFound('Chua co ket qua phan tich nao');

  res.json({ success: true, data: analysis });
});

export const getAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analysis = await AnalysisResult.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!analysis) throw ApiError.notFound('Ket qua phan tich khong ton tai');

  res.json({ success: true, data: analysis });
});

export const getDocumentAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analysis = await AnalysisResult.findOne({ documentId: req.params.id, userId: req.user._id })
    .sort({ createdAt: -1 })
    .lean();
  if (!analysis) throw ApiError.notFound('Tai lieu chua co ket qua phan tich');

  res.json({ success: true, data: analysis });
});
