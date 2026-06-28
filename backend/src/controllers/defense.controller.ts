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
import { CREDIT_COSTS } from '../config/credits.config';
import * as creditService from '../services/credit.service';
import { getSubjectContext, getSubjectLabel } from '../config/subjects.config';
import { env } from '../config/env';
import { resolveTtsRequest } from '../services/tts.helpers';
import { synthesizeSpeech } from '../services/tts.service';

// Spec chốt: buổi bảo vệ thử luôn có đúng 3 câu hỏi.
const DEFENSE_QUESTION_COUNT = 3;

// Claim 'grading' quá hạn này coi như chết (server crash giữa chừng) → cho phép chấm lại.
const STALE_GRADING_MS = 3 * 60 * 1000;

export const startDefense = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { documentId, sessionId, language, timePerQuestion, majorId, subjectId } = req.body;

  const doc = await DocumentModel.findOne({ _id: documentId, userId: req.user!._id });
  if (!doc) throw ApiError.notFound('Tai lieu khong ton tai');
  if (sessionId && String(doc.sessionId || '') !== String(sessionId)) {
    throw ApiError.badRequest('Tai lieu khong thuoc buoi luyen tap nay');
  }

  creditService.assertSufficient(req.user!, CREDIT_COSTS.START_DEFENSE);

  const latestAnalysis = await AnalysisResult.findOne({ userId: req.user!._id, documentId: doc._id })
    .sort({ createdAt: -1 })
    .lean();

  const subjectContext = getSubjectContext(majorId, subjectId);
  const subjectLabel = getSubjectLabel(majorId, subjectId);

  // Reserve credit NGUYÊN TỬ trước khi gọi AI — chặn double-spend khi 2 request song song.
  const isAdmin = !!req.user!.isAdmin;
  const reservation = await creditService.reserve(req.user!._id, CREDIT_COSTS.START_DEFENSE, isAdmin);
  if (!reservation.ok) {
    throw ApiError.paymentRequired(
      `Không đủ credit: cần ${CREDIT_COSTS.START_DEFENSE}, bạn còn ${reservation.balance}. Vui lòng nạp thêm để tiếp tục.`
    );
  }

  let session;
  try {
    // Bảo vệ thử mô phỏng buổi học trên lớp: người hỏi là giảng viên + bạn cùng lớp
    // (chế độ class_presentation), câu hỏi dễ hiểu và ở mức dễ — không phải kiểu hội
    // đồng bảo vệ đồ án căng thẳng. Cố định bất kể presentationMode của user.
    const questions = await AIService.generateQuestions(
      doc,
      DEFENSE_QUESTION_COUNT,
      'easy',
      'class_presentation',
      latestAnalysis,
      subjectContext,
      language,
    );
    if (questions.length === 0) throw ApiError.internal('Khong sinh duoc cau hoi cho buoi bao ve thu');

    const prepared = questions.map((q) => ({ ...q, gradingStatus: 'pending' as const, isFollowUp: false }));
    const [firstRoot, ...restRoots] = prepared;

    session = await QASession.create({
      userId: req.user!._id,
      documentId: doc._id,
      ...(doc.sessionId ? { sessionId: doc.sessionId } : {}),
      sessionKind: 'mock_defense',
      language,
      timePerQuestion,
      ...(subjectContext ? { majorId, subjectId, subjectLabel } : {}),
      questions: [firstRoot],
      rootQueue: restRoots,
      maxTurns: 6,
      conversationComplete: false,
      totalQuestions: 1,
      averageScore: 0,
      excellentCount: 0,
    });
  } catch (err) {
    // AI/lưu thất bại sau khi đã reserve → hoàn lại credit.
    await creditService.refund(req.user!._id, CREDIT_COSTS.START_DEFENSE, isAdmin);
    throw err;
  }

  // KHÔNG để lộ rootQueue cho client (chứa câu hỏi sắp tới sẽ làm lộ đề).
  const { rootQueue: _omit, ...safeSession } = session.toObject();
  res.status(201).json({ success: true, data: { ...safeSession, creditsRemaining: reservation.balance } });
});

export const submitDefenseAnswer = asyncHandler(async (req: AuthRequest, res: Response) => {
  // Multipart body → field là string; validate middleware không chạy được sau multer
  // nên parse tại đây.
  const bodyCheck = defenseAnswerSchema.safeParse(req.body);
  if (!bodyCheck.success) throw ApiError.badRequest('questionIndex khong hop le');
  const { questionIndex } = bodyCheck.data;

  const file = req.file;
  if (!file) throw ApiError.badRequest('Thieu file am thanh');
  if (!file.buffer || file.buffer.length === 0) throw ApiError.badRequest('File am thanh rong');

  // Claim nguyên tử: chỉ một request được chấm một câu tại một thời điểm.
  // pending/failed → grading; câu đã 'done' hoặc đang 'grading' sẽ không match.
  const session = await QASession.findOneAndUpdate(
    {
      _id: req.params.id,
      userId: req.user!._id,
      sessionKind: 'mock_defense',
      $or: [
        { [`questions.${questionIndex}.gradingStatus`]: { $in: ['pending', 'failed'] } },
        {
          [`questions.${questionIndex}.gradingStatus`]: 'grading',
          [`questions.${questionIndex}.gradingClaimedAt`]: { $lt: new Date(Date.now() - STALE_GRADING_MS) },
        },
      ],
    },
    {
      $set: {
        [`questions.${questionIndex}.gradingStatus`]: 'grading',
        [`questions.${questionIndex}.gradingClaimedAt`]: new Date(),
      },
    },
    { new: true },
  );
  if (!session) {
    // Phân biệt 404 (không có phiên) với 400 (câu không nhận chấm: sai index/đã chấm/đang chấm).
    const exists = await QASession.findOne({
      _id: req.params.id,
      userId: req.user!._id,
      sessionKind: 'mock_defense',
    }).select('_id');
    if (!exists) throw ApiError.notFound('Phien bao ve thu khong ton tai');
    throw ApiError.badRequest('Cau hoi khong hop le hoac da/dang duoc cham');
  }

  const question = session.questions[questionIndex];

  const doc = session.documentId
    ? await DocumentModel.findOne({ _id: session.documentId, userId: req.user!._id })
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
    await QASession.updateOne(
      { _id: session._id },
      { $set: { [`questions.${questionIndex}.gradingStatus`]: 'failed' } },
    );
    console.error('[defense.submitAnswer] grading failed', err);
    throw ApiError.internal('Khong cham duoc cau tra loi. Vui long thu lai.');
  }

  // Ghi kết quả chấm nguyên tử cho đúng câu này.
  await QASession.updateOne(
    { _id: session._id },
    {
      $set: {
        [`questions.${questionIndex}.transcript`]: grading.transcript,
        [`questions.${questionIndex}.userAnswer`]: grading.transcript,
        [`questions.${questionIndex}.aiScore`]: grading.aiScore,
        [`questions.${questionIndex}.criteria`]: grading.criteria,
        [`questions.${questionIndex}.aiFeedback`]: grading.aiFeedback,
        [`questions.${questionIndex}.betterAnswer`]: grading.betterAnswer,
        [`questions.${questionIndex}.deliveryFeedback`]: grading.delivery,
        [`questions.${questionIndex}.gradingStatus`]: 'done',
      },
    },
  );

  // Tính lại thống kê từ bản mới nhất (tránh snapshot cũ ghi đè câu khác).
  const fresh = await QASession.findById(session._id);
  if (fresh) {
    const graded = fresh.questions.filter((qq) => qq.gradingStatus === 'done');
    fresh.averageScore = parseFloat(
      (graded.reduce((s, qq) => s + qq.aiScore, 0) / Math.max(graded.length, 1)).toFixed(1)
    );
    fresh.answeredCount = graded.length;
    fresh.excellentCount = graded.filter((qq) => qq.aiScore >= 8).length;
    await fresh.save();

    if (graded.length === fresh.totalQuestions) {
      await Activity.create({
        userId: req.user!._id,
        action: 'Hoan thanh buoi bao ve thu',
        detail: `Diem: ${fresh.averageScore}/10 - ${fresh.excellentCount}/${fresh.totalQuestions} cau xuat sac`,
        type: 'qa',
      });
    }
  }

  res.json({ success: true, data: { questionIndex, grading } });
});

export const getDefenseReport = asyncHandler(async (req: AuthRequest, res: Response) => {
  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user!._id,
    sessionKind: 'mock_defense',
  })
    .populate('documentId', 'name type')
    .lean();
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');

  res.json({ success: true, data: session });
});

// Cache WAV theo "sessionId:questionIndex" — câu hỏi bất biến nên audio tái dùng
// được cho nghe lại/prefetch mà không gọi lại Gemini. Bounded theo FIFO (xoá cũ nhất
// khi đầy), PER-PROCESS: không chia sẻ giữa nhiều instance — mỗi instance tự sinh lại
// (chấp nhận được vì TTS miễn phí + có fallback).
const TTS_CACHE = new Map<string, Buffer>();
const TTS_CACHE_MAX = 200;

function ttsCacheSet(key: string, wav: Buffer): void {
  if (TTS_CACHE.size >= TTS_CACHE_MAX) {
    const oldest = TTS_CACHE.keys().next().value;
    if (oldest !== undefined) TTS_CACHE.delete(oldest);
  }
  TTS_CACHE.set(key, wav);
}

// Đọc câu hỏi bằng Gemini TTS. Trả audio/wav. Miễn phí (không trừ credit).
// TTS_PROVIDER=browser → 204 để frontend dùng giọng trình duyệt.
export const getDefenseQuestionTTS = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (env.TTS_PROVIDER !== 'gemini') {
    res.status(204).end();
    return;
  }

  const questionIndex = Number(req.params.questionIndex);
  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user!._id,
    sessionKind: 'mock_defense',
  })
    .select('questions language')
    .lean();
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');

  let info;
  try {
    info = resolveTtsRequest(session.questions as { question: string; asker?: string }[], session.language, questionIndex);
  } catch (err) {
    // Chỉ RangeError (index sai — gồm NaN khi param không phải số) → 400; lỗi khác
    // bất ngờ thì ném tiếp để thành 500, không che giấu bug.
    if (err instanceof RangeError) throw ApiError.badRequest('questionIndex khong hop le');
    throw err;
  }

  const cacheKey = `${req.params.id}:${questionIndex}`;
  let wav = TTS_CACHE.get(cacheKey);
  if (!wav) {
    try {
      wav = await synthesizeSpeech(info.text, info.role, info.language);
    } catch (err) {
      console.error('[defense.tts] synthesize failed', err);
      // 500 → frontend bắt lỗi và fallback Web Speech (không vỡ phiên).
      throw ApiError.internal('Khong tao duoc giong doc');
    }
    ttsCacheSet(cacheKey, wav);
  }

  res.set('Content-Type', 'audio/wav');
  res.set('Cache-Control', 'private, max-age=86400');
  res.send(wav);
});
