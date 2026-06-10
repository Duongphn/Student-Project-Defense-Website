import { Response } from 'express';
import { QASession } from '../models/QASession';
import { Activity } from '../models/Activity';
import { AnalysisResult } from '../models/AnalysisResult';
import { AIService } from '../services/ai.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { DocumentModel } from '../models/Document';
import { defenseAnswerSchema } from '../validators/defense.validator';

// Spec chốt: buổi bảo vệ thử luôn có đúng 3 câu hỏi.
const DEFENSE_QUESTION_COUNT = 3;

export const startDefense = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { documentId, sessionId, language, timePerQuestion } = req.body;

  const doc = await DocumentModel.findOne({ _id: documentId, userId: req.user._id });
  if (!doc) throw ApiError.notFound('Tai lieu khong ton tai');
  if (sessionId && String(doc.sessionId || '') !== String(sessionId)) {
    throw ApiError.badRequest('Tai lieu khong thuoc buoi luyen tap nay');
  }

  const latestAnalysis = await AnalysisResult.findOne({ userId: req.user._id, documentId: doc._id })
    .sort({ createdAt: -1 })
    .lean();

  const questions = await AIService.generateQuestions(
    doc,
    DEFENSE_QUESTION_COUNT,
    'mixed',
    req.user.presentationMode || 'thesis_defense',
    latestAnalysis,
    undefined,
    language,
  );
  if (questions.length === 0) throw ApiError.internal('Khong sinh duoc cau hoi cho buoi bao ve thu');

  const session = await QASession.create({
    userId: req.user._id,
    documentId: doc._id,
    ...(doc.sessionId ? { sessionId: doc.sessionId } : {}),
    sessionKind: 'mock_defense',
    language,
    timePerQuestion,
    questions: questions.map((q) => ({ ...q, gradingStatus: 'pending' })),
    totalQuestions: questions.length,
    averageScore: 0,
    excellentCount: 0,
  });

  res.status(201).json({ success: true, data: session });
});

export const submitDefenseAnswer = asyncHandler(async (req: AuthRequest, res: Response) => {
  // Multipart body → field là string; validate middleware không chạy được sau multer
  // nên parse tại đây.
  const bodyCheck = defenseAnswerSchema.safeParse(req.body);
  if (!bodyCheck.success) throw ApiError.badRequest('questionIndex khong hop le');
  const { questionIndex } = bodyCheck.data;

  const file = req.file;
  if (!file) throw ApiError.badRequest('Thieu file am thanh');

  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user._id,
    sessionKind: 'mock_defense',
  });
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');
  if (questionIndex >= session.questions.length) throw ApiError.badRequest('Cau hoi khong hop le');

  const question = session.questions[questionIndex];
  // One-shot: đã chấm xong thì không nhận lại; 'failed' được phép gửi lại (retry phía FE).
  if (question.gradingStatus === 'done') throw ApiError.badRequest('Cau nay da duoc cham');

  const doc = session.documentId
    ? await DocumentModel.findOne({ _id: session.documentId, userId: req.user._id })
    : null;

  let grading;
  try {
    grading = await AIService.evaluateSpokenAnswer(
      file.buffer,
      file.mimetype.split(';')[0].trim().toLowerCase(),
      question,
      doc,
      session.language || 'vi',
    );
  } catch (err) {
    session.questions[questionIndex].gradingStatus = 'failed';
    await session.save();
    console.error('[defense.submitAnswer] grading failed', err);
    throw ApiError.internal('Khong cham duoc cau tra loi. Vui long thu lai.');
  }

  const q = session.questions[questionIndex];
  q.transcript = grading.transcript;
  // userAnswer = transcript để các filter "đã trả lời" hiện có (qaFilters, dashboard)
  // hoạt động thống nhất với phiên gõ tay.
  q.userAnswer = grading.transcript;
  q.aiScore = grading.aiScore;
  q.criteria = grading.criteria;
  q.aiFeedback = grading.aiFeedback;
  q.betterAnswer = grading.betterAnswer;
  q.deliveryFeedback = grading.delivery;
  q.gradingStatus = 'done';

  const graded = session.questions.filter((qq) => qq.gradingStatus === 'done');
  session.averageScore = parseFloat(
    (graded.reduce((s, qq) => s + qq.aiScore, 0) / graded.length).toFixed(1)
  );
  session.answeredCount = graded.length;
  session.excellentCount = graded.filter((qq) => qq.aiScore >= 8).length;

  await session.save();

  if (graded.length === session.totalQuestions) {
    await Activity.create({
      userId: req.user._id,
      action: 'Hoan thanh buoi bao ve thu',
      detail: `Diem: ${session.averageScore}/10 - ${session.excellentCount}/${session.totalQuestions} cau xuat sac`,
      type: 'qa',
    });
  }

  res.json({ success: true, data: { questionIndex, grading } });
});

export const getDefenseReport = asyncHandler(async (req: AuthRequest, res: Response) => {
  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user._id,
    sessionKind: 'mock_defense',
  })
    .populate('documentId', 'name type')
    .lean();
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');

  res.json({ success: true, data: session });
});
