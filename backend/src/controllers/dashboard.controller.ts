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

const countUniqueLearnedWords = (progress: IVocabularyProgress | null) => {
  if (!progress) return 0;

  const words = new Set(progress.learnedWords);
  progress.learnedWordsBySpecialization?.forEach((items) => {
    items.forEach((word) => words.add(word));
  });

  return words.size;
};

// Một QA session được coi là "đã hoàn thành" khi mọi câu hỏi đều có userAnswer.
// Mongo $expr cho phép so sánh số câu đã trả lời với totalQuestions trong cùng document.
const completedQAFilter = (userId: any) => ({
  userId,
  $expr: {
    $eq: [
      {
        $size: {
          $filter: {
            input: '$questions',
            as: 'q',
            cond: { $and: [{ $ne: ['$$q.userAnswer', ''] }, { $ne: ['$$q.userAnswer', null] }] },
          },
        },
      },
      '$totalQuestions',
    ],
  },
});

export const getStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user._id;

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
      streak: req.user.streak || 0,
    },
  });
});

export const getScoreHistory = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analyses = await AnalysisResult.find({ userId: req.user._id })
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
  const userId = req.user._id;
  const mode = req.user.presentationMode || 'thesis_defense';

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
    { name: names[0], score: latestAnalysis?.report?.score || 0, max: 10, hasData: hasAnalysisData },
    { name: names[1], score: latestAnalysis?.content?.score || 0, max: 10, hasData: hasAnalysisData },
    { name: names[2], score: englishScore, max: 10, hasData: hasEnglishData },
    { name: names[3], score: latestCompletedQA?.averageScore || 0, max: 10, hasData: hasQAData },
    { name: names[4], score: latestAnalysis?.performance?.score || 0, max: 10, hasData: hasAnalysisData },
  ];

  res.json({ success: true, data: skills });
});

export const getActivities = asyncHandler(async (req: AuthRequest, res: Response) => {
  // Default limit 10 cho activity feed (giữ behavior cũ), client truyền ?limit= để custom.
  const rawLimit = Number.parseInt(String(req.query.limit ?? ''), 10);
  const { offset } = parsePagination(req);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;

  const activities = await Activity.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .lean();

  res.json({ success: true, data: activities });
});
