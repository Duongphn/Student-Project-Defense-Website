import { Response } from 'express';
import { QASession } from '../models/QASession';
import { Activity } from '../models/Activity';
import { AnalysisResult } from '../models/AnalysisResult';
import { AIService } from '../services/ai.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { DocumentModel } from '../models/Document';
import { parsePagination } from '../utils/pagination';
import { getSubjectContext, getSubjectLabel } from '../config/subjects.config';
import { completedQAFilter } from '../utils/qaFilters';
import { CREDIT_COSTS } from '../config/credits.config';
import * as creditService from '../services/credit.service';

async function findUserDocument(userId: string, documentId?: string) {
  if (documentId) {
    const doc = await DocumentModel.findOne({ _id: documentId, userId });
    if (!doc) throw ApiError.notFound('Tai lieu Q&A khong ton tai');
    return doc;
  }

  return DocumentModel.findOne({ userId }).sort({ createdAt: -1 });
}

export const generateQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const rawCount = Number(req.body.count);
  const count = Number.isFinite(rawCount) ? Math.min(Math.max(1, rawCount), 20) : 5;
  const { difficulty = 'mixed', documentId, sessionId, majorId, subjectId } = req.body;
  // Ngôn ngữ feedback + câu hỏi chọn theo từng lần; mặc định tiếng Việt.
  const language: 'vi' | 'en' = req.body?.language === 'en' ? 'en' : 'vi';

  const doc = await findUserDocument(String(req.user!._id), documentId);
  if (!doc) throw ApiError.badRequest('Vui long tai len tai lieu truoc khi luyen Q&A');

  // Q&A được tách theo buổi: tài liệu phải thuộc đúng buổi được yêu cầu.
  if (sessionId && String(doc.sessionId || '') !== String(sessionId)) {
    throw ApiError.badRequest('Tai lieu khong thuoc buoi luyen tap nay');
  }

  creditService.assertSufficient(req.user!, CREDIT_COSTS.GENERATE_QA);

  // Lấy AnalysisResult mới nhất của doc này (nếu có) để target các điểm yếu.
  const latestAnalysis = await AnalysisResult.findOne({ userId: req.user!._id, documentId: doc._id })
    .sort({ createdAt: -1 })
    .lean();

  const subjectContext = getSubjectContext(majorId, subjectId);
  const subjectLabel = getSubjectLabel(majorId, subjectId);

  // Reserve credit NGUYÊN TỬ trước khi gọi AI — chặn double-spend khi 2 request song song.
  const isAdmin = !!req.user!.isAdmin;
  const reservation = await creditService.reserve(req.user!._id, CREDIT_COSTS.GENERATE_QA, isAdmin);
  if (!reservation.ok) {
    throw ApiError.paymentRequired(
      `Không đủ credit: cần ${CREDIT_COSTS.GENERATE_QA}, bạn còn ${reservation.balance}. Vui lòng nạp thêm để tiếp tục.`
    );
  }

  let session;
  try {
    const questions = await AIService.generateQuestions(
      doc,
      count,
      difficulty,
      req.user!.presentationMode || 'thesis_defense',
      latestAnalysis,
      subjectContext,
      language,
    );
    if (questions.length === 0) throw ApiError.internal('Khong sinh duoc cau hoi cho buoi luyen Q&A');

    session = await QASession.create({
      userId: req.user!._id,
      documentId: doc._id,
      ...(doc.sessionId ? { sessionId: doc.sessionId } : {}),
      language,
      questions,
      totalQuestions: questions.length,
      averageScore: 0,
      excellentCount: 0,
      ...(subjectContext ? { majorId, subjectId, subjectLabel } : {}),
    });
  } catch (err) {
    // AI/lưu thất bại sau khi đã reserve → hoàn lại credit.
    await creditService.refund(req.user!._id, CREDIT_COSTS.GENERATE_QA, isAdmin);
    throw err;
  }

  res.status(201).json({ success: true, data: { ...session.toObject(), creditsRemaining: reservation.balance } });
});

export const submitAnswer = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { questionIndex, answer } = req.body;
  const sessionId = req.params.id;

  const session = await QASession.findOne({ _id: sessionId, userId: req.user!._id });
  if (!session) throw ApiError.notFound('Phien Q&A khong ton tai');

  // Các phiên NÓI (bảo vệ thử + luyện nói tiếng Anh) chấm qua /qa/defense bằng giọng
  // nói — không nhận câu trả lời gõ tay. Nếu lọt english_speaking vào đây, doc fallback
  // sẽ chấm bằng tài liệu KHÔNG liên quan và làm hỏng thống kê phiên nói.
  if (session.sessionKind === 'mock_defense' || session.sessionKind === 'english_speaking') {
    throw ApiError.badRequest('Phien nay cham bang giong noi - khong ho tro tra loi go tay');
  }

  if (questionIndex >= session.questions.length) throw ApiError.badRequest('Cau hoi khong hop le');

  const question = session.questions[questionIndex];
  // Chặn chấm lại câu đã trả lời: chấm Q&A là MIỄN PHÍ, nếu không chặn user có thể lặp
  // vô hạn cùng một câu để gọi Gemini Pro miễn phí (một buổi 3 credit → không giới hạn).
  if (question.userAnswer && question.userAnswer.trim() !== '') {
    throw ApiError.badRequest('Cau nay da duoc cham - khong the cham lai.');
  }
  const doc = session.documentId
    ? await DocumentModel.findOne({ _id: session.documentId, userId: req.user!._id })
    : await DocumentModel.findOne({ userId: req.user!._id }).sort({ createdAt: -1 });
  const grading = await AIService.gradeAnswer(question, answer, doc, session.language || 'vi');

  // Ghi kết quả NGUYÊN TỬ cho đúng câu này. Tránh lost-update khi nhiều câu được
  // trả lời song song: `session.save()` cũ ghi đè cả document → mất câu của request
  // chạy đồng thời. (mirror defense.controller.submitDefenseAnswer.)
  await QASession.updateOne(
    { _id: session._id },
    {
      $set: {
        [`questions.${questionIndex}.userAnswer`]: answer,
        [`questions.${questionIndex}.aiScore`]: grading.aiScore,
        [`questions.${questionIndex}.criteria`]: grading.criteria,
        [`questions.${questionIndex}.aiFeedback`]: grading.aiFeedback,
        [`questions.${questionIndex}.betterAnswer`]: grading.betterAnswer,
      },
    },
  );

  // Tính lại thống kê từ bản mới nhất (không dựa snapshot cũ trong RAM).
  const fresh = await QASession.findById(session._id);
  const answeredQuestions = (fresh?.questions || []).filter((q) => q.userAnswer !== '');
  let averageScore = 0;
  let excellentCount = 0;
  if (fresh) {
    averageScore = parseFloat(
      (answeredQuestions.reduce((sum, q) => sum + q.aiScore, 0) / Math.max(answeredQuestions.length, 1)).toFixed(1)
    );
    excellentCount = answeredQuestions.filter((q) => q.aiScore >= 8).length;
    fresh.averageScore = averageScore;
    fresh.answeredCount = answeredQuestions.length;
    fresh.excellentCount = excellentCount;
    await fresh.save();

    if (answeredQuestions.length === fresh.totalQuestions) {
      await Activity.create({
        userId: req.user!._id,
        action: 'Hoan thanh bai luyen Q&A',
        detail: `Diem: ${averageScore}/10 - ${excellentCount}/${fresh.totalQuestions} cau xuat sac`,
        type: 'qa',
      });
    }
  }

  res.json({
    success: true,
    data: {
      grading,
      sessionStats: {
        averageScore,
        answeredCount: answeredQuestions.length,
        totalQuestions: fresh?.totalQuestions ?? session.totalQuestions,
        excellentCount,
      },
    },
  });
});

export const getSessions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { limit, offset } = parsePagination(req);
  const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
  // QA Simulator chi hien thi phien go tay — phien NOI (mock_defense + english_speaking)
  // co trang bao cao rieng va khong duoc lot vao day (english_speaking khong co documentId
  // → hien thi ten tai lieu rong + click vao se cham sai).
  const filter: Record<string, unknown> = {
    userId: req.user!._id,
    sessionKind: { $nin: ['mock_defense', 'english_speaking'] },
  };
  if (sessionId) filter.sessionId = sessionId;

  const sessions = await QASession.find(filter)
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .select('documentId averageScore totalQuestions answeredCount excellentCount createdAt subjectLabel')
    .populate('documentId', 'name type')
    .lean();

  res.json({ success: true, data: sessions });
});

export const getSession = asyncHandler(async (req: AuthRequest, res: Response) => {
  // Loại rootQueue khỏi response: với phiên NÓI nó chứa câu hỏi sắp tới (lộ đề). Các
  // endpoint dành riêng (startDefense/getDefenseReport/listSpokenSessions) đều đã strip.
  const session = await QASession.findOne({ _id: req.params.id, userId: req.user!._id })
    .select('-rootQueue')
    .populate('documentId', 'name type')
    .lean();
  if (!session) throw ApiError.notFound('Phien Q&A khong ton tai');

  res.json({ success: true, data: session });
});

// Per-document "Phản biện" (rebuttal) score = avg of completed Q&A sessions practiced
// on that document. Returns rebuttalScore=0 / hasPractice=false when none exist yet.
export const getDocumentQAScore = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!._id;
  const documentId = req.params.id;

  const completed = await QASession.find(completedQAFilter(userId, documentId))
    .sort({ createdAt: -1 })
    .select('averageScore createdAt')
    .lean();

  if (completed.length === 0) {
    res.json({
      success: true,
      data: { documentId, rebuttalScore: 0, hasPractice: false, completedSessions: 0, lastPracticedAt: null },
    });
    return;
  }

  const avg = completed.reduce((s, c) => s + (c.averageScore || 0), 0) / completed.length;
  res.json({
    success: true,
    data: {
      documentId,
      rebuttalScore: Math.round(avg * 10) / 10,
      hasPractice: true,
      completedSessions: completed.length,
      lastPracticedAt: completed[0].createdAt,
    },
  });
});
