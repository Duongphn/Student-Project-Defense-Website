import { Response } from 'express';
import { DocumentModel } from '../models/Document';
import { AnalysisResult } from '../models/AnalysisResult';
import { QASession } from '../models/QASession';
import { VocabularyProgress, IVocabularyProgress } from '../models/VocabularyProgress';
import { Activity } from '../models/Activity';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { vocabularyData } from '../seed/vocabulary.seed';
import { parsePagination } from '../utils/pagination';
import { completedQAFilter } from '../utils/qaFilters';
import { ProgressInsight } from '../models/ProgressInsight';
import {
  buildProgressPoints,
  buildFreeInsights,
  buildInsightSummary,
  filterByRange,
  ProgressSource,
} from '../utils/progressData';
import * as creditService from '../services/credit.service';
import { CREDIT_COSTS } from '../config/credits.config';
import { AIService } from '../services/ai.service';
import { ApiError } from '../utils/ApiError';

const countUniqueLearnedWords = (progress: IVocabularyProgress | null) => {
  if (!progress) return 0;

  const words = new Set(progress.learnedWords);
  progress.learnedWordsBySpecialization?.forEach((items) => {
    items.forEach((word) => words.add(word));
  });

  return words.size;
};

export const getStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!._id;

  // Q&A chỉ tính session ĐÃ TRẢ LỜI XONG (mọi câu hỏi đều có userAnswer).
  // Session vừa gen xong, chưa trả lời câu nào -> KHÔNG đếm và KHÔNG tham gia tính điểm.
  const [docCount, analyses, qaTotalGenerated, qaCompletedCount, vocabProgress, analysisBestAgg, qaAgg] =
    await Promise.all([
      DocumentModel.countDocuments({ userId }),
      AnalysisResult.find({ userId }).sort({ createdAt: -1 }).limit(1).lean(),
      QASession.countDocuments({ userId }),
      QASession.countDocuments(completedQAFilter(userId)),
      VocabularyProgress.findOne({ userId }),
      AnalysisResult.aggregate<{ _id: null; bestScore: number; avgScore: number }>([
        { $match: { userId } },
        { $group: { _id: null, bestScore: { $max: '$overallScore' }, avgScore: { $avg: '$overallScore' } } },
      ]),
      QASession.aggregate<{ _id: null; bestScore: number; avgScore: number }>([
        { $match: completedQAFilter(userId) },
        { $group: { _id: null, bestScore: { $max: '$averageScore' }, avgScore: { $avg: '$averageScore' } } },
      ]),
    ]);

  const latestScore = analyses.length > 0 ? analyses[0].overallScore : 0;
  const vocabCount = countUniqueLearnedWords(vocabProgress);

  const analysisBest = analysisBestAgg[0]?.bestScore ?? 0;
  const analysisAvg = analysisBestAgg[0]?.avgScore ?? 0;
  const qaBest = qaAgg[0]?.bestScore ?? 0;
  const qaAvg = qaAgg[0]?.avgScore ?? 0;

  // Điểm cao nhất tổng = max của slide analysis + Q&A (chỉ Q&A đã hoàn thành).
  const overallBest = Math.max(analysisBest, qaBest);

  res.json({
    success: true,
    data: {
      documents: docCount,
      avgScore: latestScore,
      bestScore: overallBest,
      analysisBestScore: analysisBest,
      analysisAvgScore: Number(analysisAvg.toFixed(1)),
      qaBestScore: qaBest,
      qaAvgScore: Number(qaAvg.toFixed(1)),
      qaCount: qaCompletedCount, // chỉ session đã hoàn thành
      qaGeneratedCount: qaTotalGenerated, // số session đã gen (kể cả chưa trả lời) — debug/insight
      vocabCount,
      totalVocab: vocabularyData.length,
      streak: req.user!.streak || 0,
    },
  });
});

export const getScoreHistory = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analyses = await AnalysisResult.find({ userId: req.user!._id })
    .sort({ createdAt: 1 })
    .select('overallScore createdAt')
    .lean();

  const history = analyses.map((a, i) => ({
    label: `Lần ${i + 1}`,
    score: a.overallScore,
    date: a.createdAt,
  }));

  res.json({ success: true, data: history });
});

export const getSkills = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!._id;
  const mode = req.user!.presentationMode || 'thesis_defense';

  const [latestAnalysis, latestCompletedQA, vocabProgress] = await Promise.all([
    AnalysisResult.findOne({ userId }).sort({ createdAt: -1 }).lean(),
    // Chỉ lấy session Q&A đã trả lời xong; nếu user chỉ mới gen câu hỏi mà chưa trả lời -> null
    QASession.findOne(completedQAFilter(userId)).sort({ createdAt: -1 }).lean(),
    VocabularyProgress.findOne({ userId }),
  ]);

  const learnedVocabularyCount = countUniqueLearnedWords(vocabProgress);
  const englishScore =
    vocabularyData.length > 0 && learnedVocabularyCount > 0
      ? Math.min((learnedVocabularyCount / vocabularyData.length) * 10, 10)
      : 0;
  const hasEnglishData = learnedVocabularyCount > 0;
  const hasAnalysisData = !!latestAnalysis;
  const hasQAData = !!latestCompletedQA;

  const namesByMode = {
    thesis_defense: ['Báo cáo', 'Nội dung', 'Tiếng Anh', 'Phản biện', 'Phong thái'],
    class_presentation: ['Nội dung', 'Cấu trúc', 'Tiếng Anh', 'Phản biện', 'Slide & phong thái'],
    competition: ['Ý tưởng', 'Thuyết phục', 'Tiếng Anh', 'Hỏi đáp cuộc thi', 'Demo & phong thái'],
  } as const;
  const names = namesByMode[mode as keyof typeof namesByMode] || namesByMode.thesis_defense;

  // `hasData=false` -> chưa có dữ liệu để chấm điểm tiêu chí này (frontend sẽ hiện "Chưa đánh giá").
  const skills = [
    // Section scores (report/content/performance) được lưu thang 0-100 -> chia 10 về 0-10 cho khớp `max: 10`.
    { name: names[0], score: (latestAnalysis?.report?.score || 0) / 10, max: 10, hasData: hasAnalysisData },
    { name: names[1], score: (latestAnalysis?.content?.score || 0) / 10, max: 10, hasData: hasAnalysisData },
    { name: names[2], score: englishScore, max: 10, hasData: hasEnglishData },
    { name: names[3], score: latestCompletedQA?.averageScore || 0, max: 10, hasData: hasQAData },
    { name: names[4], score: (latestAnalysis?.performance?.score || 0) / 10, max: 10, hasData: hasAnalysisData },
  ];

  res.json({ success: true, data: skills });
});

export const getActivities = asyncHandler(async (req: AuthRequest, res: Response) => {
  // Default limit 10 cho activity feed (giữ behavior cũ), client truyền ?limit= để custom.
  const rawLimit = Number.parseInt(String(req.query.limit ?? ''), 10);
  const { offset } = parsePagination(req);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;

  const activities = await Activity.find({ userId: req.user!._id })
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .lean();

  res.json({ success: true, data: activities });
});

// ── Trung tâm tiến bộ: điểm hợp nhất 4 nguồn ──────────────────────────────────
// analysis = AnalysisResult; qa = QASession typed HOÀN THÀNH (completedQAFilter);
// defense/speaking = QASession nói có ít nhất 1 câu đã trả lời.
const SPOKEN_KINDS = ['mock_defense', 'english_speaking'] as const;

const fetchProgressInputs = async (userId: any, richSelect = false) => {
  const analysisSelect = richSelect
    ? 'overallScore createdAt documentId report content performance'
    : 'overallScore createdAt documentId';
  const [analyses, qaSessions] = await Promise.all([
    AnalysisResult.find({ userId }).select(analysisSelect).lean(),
    QASession.find({
      $or: [
        completedQAFilter(userId),
        { userId, sessionKind: { $in: SPOKEN_KINDS }, answeredCount: { $gt: 0 } },
      ],
    })
      .select('sessionKind averageScore createdAt topic subjectLabel documentId answeredCount totalQuestions')
      .lean(),
  ]);
  return { analyses, qaSessions };
};

export const getProgress = asyncHandler(async (req: AuthRequest, res: Response) => {
  const range = req.query.range === '30d' ? '30d' : req.query.range === '90d' ? '90d' : 'all';
  const { analyses, qaSessions } = await fetchProgressInputs(req.user!._id);
  const points = filterByRange(buildProgressPoints(analyses as any, qaSessions as any), range, Date.now());
  res.json({ success: true, data: points });
});

const HISTORY_SOURCES: ProgressSource[] = ['analysis', 'qa', 'defense', 'speaking'];

export const getHistory = asyncHandler(async (req: AuthRequest, res: Response) => {
  const rawLimit = Number.parseInt(String(req.query.limit ?? ''), 10);
  const { offset } = parsePagination(req);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 10;
  const source = HISTORY_SOURCES.includes(req.query.source as ProgressSource)
    ? (req.query.source as ProgressSource)
    : undefined;

  const { analyses, qaSessions } = await fetchProgressInputs(req.user!._id);
  let points = buildProgressPoints(analyses as any, qaSessions as any).reverse(); // mới nhất trước
  if (source) points = points.filter((p) => p.source === source);

  res.json({
    success: true,
    data: { items: points.slice(offset, offset + limit), total: points.length },
  });
});

export const getInsights = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { analyses, qaSessions } = await fetchProgressInputs(req.user!._id, true);
  const free = buildFreeInsights(analyses as any, qaSessions as any);
  const deep = await ProgressInsight.findOne({ userId: req.user!._id }).lean();
  res.json({
    success: true,
    data: {
      free,
      deep: deep
        ? { overview: deep.overview, actions: deep.actions, roadmap: deep.roadmap, createdAt: deep.createdAt }
        : null,
    },
  });
});

export const generateDeepInsight = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { analyses, qaSessions } = await fetchProgressInputs(req.user!._id, true);
  const free = buildFreeInsights(analyses as any, qaSessions as any);
  if (free.sampleSize === 0) {
    throw ApiError.badRequest('Chưa có dữ liệu luyện tập để phân tích. Hãy hoàn thành ít nhất một lần luyện trước.');
  }

  creditService.assertSufficient(req.user!, CREDIT_COSTS.DEEP_INSIGHT);
  const isAdmin = !!req.user!.isAdmin;
  const reservation = await creditService.reserve(req.user!._id, CREDIT_COSTS.DEEP_INSIGHT, isAdmin);
  if (!reservation.ok) {
    throw ApiError.paymentRequired(
      `Không đủ credit: cần ${CREDIT_COSTS.DEEP_INSIGHT}, bạn còn ${reservation.balance}. Vui lòng nạp thêm để tiếp tục.`
    );
  }

  try {
    const points = buildProgressPoints(analyses as any, qaSessions as any);
    const insight = await AIService.generateProgressInsight(buildInsightSummary(points, free));
    const saved = await ProgressInsight.findOneAndUpdate(
      { userId: req.user!._id },
      { ...insight, sampleSize: free.sampleSize },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({
      success: true,
      data: {
        overview: saved!.overview,
        actions: saved!.actions,
        roadmap: saved!.roadmap,
        createdAt: saved!.createdAt,
        creditsRemaining: reservation.balance,
      },
    });
  } catch (err) {
    await creditService.refund(req.user!._id, CREDIT_COSTS.DEEP_INSIGHT, isAdmin);
    throw err;
  }
});
