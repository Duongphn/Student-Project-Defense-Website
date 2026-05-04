import { Response } from 'express';
import { DocumentModel } from '../models/Document';
import { AnalysisResult } from '../models/AnalysisResult';
import { QASession } from '../models/QASession';
import { VocabularyProgress } from '../models/VocabularyProgress';
import { Activity } from '../models/Activity';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { vocabularyData } from '../seed/vocabulary.seed';

export const getStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user._id;

  const [docCount, analyses, qaCount, vocabProgress] = await Promise.all([
    DocumentModel.countDocuments({ userId }),
    AnalysisResult.find({ userId }).sort({ createdAt: -1 }).limit(1).lean(),
    QASession.countDocuments({ userId }),
    VocabularyProgress.findOne({ userId }),
  ]);

  const latestScore = analyses.length > 0 ? analyses[0].overallScore : 0;
  const vocabCount = vocabProgress?.learnedWords.length || 0;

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

  const [latestAnalysis, qaSession, vocabProgress] = await Promise.all([
    AnalysisResult.findOne({ userId }).sort({ createdAt: -1 }).lean(),
    QASession.findOne({ userId }).sort({ createdAt: -1 }).lean(),
    VocabularyProgress.findOne({ userId }),
  ]);

  const skills = [
    { name: 'Nội dung', score: latestAnalysis?.report?.score || 0, max: 10 },
    { name: 'Slide', score: latestAnalysis?.content?.score || 0, max: 10 },
    { name: 'Tiếng Anh', score: vocabProgress ? Math.min((vocabProgress.learnedWords.length / vocabularyData.length) * 10, 10) : 0, max: 10 },
    { name: 'Phản biện', score: qaSession?.averageScore || 0, max: 10 },
    { name: 'Phong thái', score: latestAnalysis?.performance?.score || 0, max: 10 },
  ];

  res.json({ success: true, data: skills });
});

export const getActivities = asyncHandler(async (req: AuthRequest, res: Response) => {
  const activities = await Activity.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  res.json({ success: true, data: activities });
});
