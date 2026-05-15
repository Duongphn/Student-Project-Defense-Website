import { Response } from 'express';
import { QASession } from '../models/QASession';
import { Activity } from '../models/Activity';
import { AIService } from '../services/ai.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { DocumentModel } from '../models/Document';

export const generateQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { count = 5, difficulty = 'mixed' } = req.body;

  const doc = await DocumentModel.findOne({ userId: req.user._id }).sort({ createdAt: -1 });
  const questions = await AIService.generateQuestions(doc, count, difficulty, req.user.presentationMode || 'thesis_defense');

  const session = await QASession.create({
    userId: req.user._id,
    questions,
    totalQuestions: questions.length,
    averageScore: 0,
    excellentCount: 0,
  });

  res.status(201).json({ success: true, data: session });
});

export const submitAnswer = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { questionIndex, answer } = req.body;
  const sessionId = req.params.id;

  const session = await QASession.findOne({ _id: sessionId, userId: req.user._id });
  if (!session) throw ApiError.notFound('Phiên Q&A không tồn tại');
  if (questionIndex >= session.questions.length) throw ApiError.badRequest('Câu hỏi không hợp lệ');

  const question = session.questions[questionIndex];
  const doc = await DocumentModel.findOne({ userId: req.user._id }).sort({ createdAt: -1 });
  const grading = await AIService.gradeAnswer(question, answer, doc);

  // Update the question with answer and grading
  session.questions[questionIndex].userAnswer = answer;
  session.questions[questionIndex].aiScore = grading.aiScore;
  session.questions[questionIndex].criteria = grading.criteria;
  session.questions[questionIndex].aiFeedback = grading.aiFeedback;
  session.questions[questionIndex].betterAnswer = grading.betterAnswer;

  // Recalculate session stats
  const answeredQuestions = session.questions.filter(q => q.userAnswer !== '');
  session.averageScore = parseFloat(
    (answeredQuestions.reduce((sum, q) => sum + q.aiScore, 0) / answeredQuestions.length).toFixed(1)
  );
  session.excellentCount = answeredQuestions.filter(q => q.aiScore >= 8).length;

  await session.save();

  // Log activity if all questions answered
  if (answeredQuestions.length === session.totalQuestions) {
    await Activity.create({
      userId: req.user._id,
      action: 'Hoàn thành bài luyện Q&A',
      detail: `Điểm: ${session.averageScore}/10 · ${session.excellentCount}/${session.totalQuestions} câu xuất sắc`,
      type: 'qa',
    });
  }

  res.json({
    success: true,
    data: {
      grading,
      sessionStats: {
        averageScore: session.averageScore,
        answeredCount: answeredQuestions.length,
        totalQuestions: session.totalQuestions,
        excellentCount: session.excellentCount,
      },
    },
  });
});

export const getSessions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const sessions = await QASession.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .select('averageScore totalQuestions excellentCount createdAt')
    .lean();

  res.json({ success: true, data: sessions });
});

export const getSession = asyncHandler(async (req: AuthRequest, res: Response) => {
  const session = await QASession.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!session) throw ApiError.notFound('Phiên Q&A không tồn tại');

  res.json({ success: true, data: session });
});
