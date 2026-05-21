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

export const getStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user._id;

  const [docCount, analyses, qaCount, vocabProgress] = await Promise.all([
    DocumentModel.countDocuments({ userId }),
    AnalysisResult.find({ userId }).sort({ createdAt: -1 }).limit(1).lean(),
    QASession.countDocuments({ userId }),
    VocabularyProgress.findOne({ userId }),
  ]);

  const latestScore = analyses.length > 0 ? analyses[0].overallScore : 0;
  const vocabCount = countUniqueLearnedWords(vocabProgress);

  res.json({
    success: true,
    data: {
      documents: docCount,
      avgScore: latestScore,
      qaCount,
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

  const [latestAnalysis, qaSession, vocabProgress] = await Promise.all([
    AnalysisResult.findOne({ userId }).sort({ createdAt: -1 }).lean(),
    QASession.findOne({ userId }).sort({ createdAt: -1 }).lean(),
    VocabularyProgress.findOne({ userId }),
  ]);

  const learnedVocabularyCount = countUniqueLearnedWords(vocabProgress);
  const englishScore = Math.min((learnedVocabularyCount / vocabularyData.length) * 10, 10);

  const namesByMode = {
    thesis_defense: ['Báo cáo', 'Nội dung', 'Tiếng Anh', 'Phản biện', 'Phong thái'],
    class_presentation: ['Nội dung', 'Cấu trúc', 'Tiếng Anh', 'Phản biện', 'Slide & phong thái'],
    competition: ['Ý tưởng', 'Thuyết phục', 'Tiếng Anh', 'Hỏi đáp cuộc thi', 'Demo & phong thái'],
  } as const;
  const names = namesByMode[mode as keyof typeof namesByMode] || namesByMode.thesis_defense;

  const skills = [
    { name: names[0], score: latestAnalysis?.report?.score || 0, max: 10 },
    { name: names[1], score: latestAnalysis?.content?.score || 0, max: 10 },
    { name: names[2], score: englishScore, max: 10 },
    { name: names[3], score: qaSession?.averageScore || 0, max: 10 },
    { name: names[4], score: latestAnalysis?.performance?.score || 0, max: 10 },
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
