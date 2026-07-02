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
import { decideNextTurn } from '../services/defenseFlow';

// Số câu hỏi GỐC của buổi bảo vệ thử. Buổi là hội thoại nhiều lượt: mỗi câu gốc
// có thể có câu hỏi đào sâu (follow-up), tổng số lượt bị chặn bởi maxTurns.
const DEFENSE_QUESTION_COUNT = 3;

// Các loại phiên NÓI dùng chung engine này (answer/next/report/tts):
// mock_defense (bảo vệ thử theo tài liệu) + english_speaking (luyện nói theo chủ đề).
const SPOKEN_KINDS = ['mock_defense', 'english_speaking'] as const;
const SPOKEN_KIND_FILTER = { $in: [...SPOKEN_KINDS] };

// maxTurns hợp lệ cho một buổi (chọn ở màn setup; mặc định 6).
export const DEFENSE_MAX_TURNS_OPTIONS = [4, 6, 8] as const;

// Claim 'grading' quá hạn này coi như chết (server crash giữa chừng) → cho phép chấm lại.
const STALE_GRADING_MS = 3 * 60 * 1000;

export const startDefense = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { documentId, sessionId, language, timePerQuestion, majorId, subjectId, maxTurns } = req.body;
  const sessionMaxTurns = DEFENSE_MAX_TURNS_OPTIONS.includes(maxTurns) ? maxTurns : 6;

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
      maxTurns: sessionMaxTurns,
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
      sessionKind: SPOKEN_KIND_FILTER,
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
      sessionKind: SPOKEN_KIND_FILTER,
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
  }

  res.json({ success: true, data: { questionIndex, grading } });
});

export const getDefenseReport = asyncHandler(async (req: AuthRequest, res: Response) => {
  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user!._id,
    sessionKind: SPOKEN_KIND_FILTER,
  })
    .populate('documentId', 'name type')
    .lean();
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');

  if ((session as any).rootQueue) delete (session as any).rootQueue;
  res.json({ success: true, data: session });
});

// Quyết định + cấp lượt kế tiếp của hội thoại bảo vệ thử. Gọi SAU khi câu vừa rồi
// đã chấm xong (frontend await /answer trước). Idempotent: gọi lại khi câu cuối chưa
// trả lời sẽ trả lại chính câu đó thay vì sinh mới.
export const nextDefenseTurn = asyncHandler(async (req: AuthRequest, res: Response) => {
  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user!._id,
    sessionKind: SPOKEN_KIND_FILTER,
  });
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');

  // Buổi đã kết thúc (finalize xong) → trả done idempotent, KHÔNG sinh thêm lượt.
  // Nếu không chặn: một /next đang bay tới sau khi user "Kết thúc buổi" sẽ append câu
  // mới (và pop root/tốn 1 lượt AI) vào phiên đã hoàn tất → báo cáo có câu "ma".
  if (session.conversationComplete) {
    res.json({ success: true, data: { done: true, totalAsked: session.questions.length } });
    return;
  }

  // Bỏ qua câu hiện tại (vd lỗi mic): đánh dấu câu pending cuối là 'failed' để
  // decideNextTurn chuyển sang câu kế thay vì phục vụ lại chính nó. Báo cáo đã
  // hiển thị câu 'failed' là "chưa chấm được".
  // `end` = người dùng chủ động kết thúc buổi sớm: cũng đánh dấu câu dở là 'failed'
  // rồi finalize ngay — các câu đã chấm vẫn vào báo cáo.
  const endNow = req.body?.end === true || req.body?.end === 'true';
  const skipCurrent = endNow || req.body?.skip === true || req.body?.skip === 'true';
  if (skipCurrent && session.questions.length > 0) {
    const lastIdx = session.questions.length - 1;
    const last = session.questions[lastIdx];
    if (last.gradingStatus === 'pending' || last.gradingStatus === 'grading') {
      await QASession.updateOne(
        { _id: session._id },
        { $set: { [`questions.${lastIdx}.gradingStatus`]: 'failed' } },
      );
      session.questions[lastIdx].gradingStatus = 'failed';
    }
  }

  const maxTurns = session.maxTurns ?? 6;
  const decision = decideNextTurn({
    questions: session.questions.map((q) => ({
      isFollowUp: !!q.isFollowUp,
      aiScore: q.aiScore,
      gradingStatus: q.gradingStatus,
    })),
    rootQueueLength: session.rootQueue.length,
    maxTurns,
  });

  // Finalize NGUYÊN TỬ (chỉ request đầu tiên ghi Activity) rồi trả done.
  const isSpeaking = session.sessionKind === 'english_speaking';
  const finalizeDone = async () => {
    const finalized = await QASession.findOneAndUpdate(
      { _id: session._id, conversationComplete: { $ne: true } },
      { $set: { conversationComplete: true, totalQuestions: session.questions.length } },
      { new: true },
    );
    if (finalized) {
      await Activity.create({
        userId: req.user!._id,
        action: isSpeaking ? 'Hoàn thành buổi luyện nói tiếng Anh' : 'Hoan thanh buoi bao ve thu',
        detail: isSpeaking
          ? `${session.topic ? `Chủ đề: ${session.topic} — ` : ''}Điểm: ${finalized.averageScore}/10`
          : `Diem: ${finalized.averageScore}/10 - ${finalized.excellentCount}/${finalized.questions.length} cau xuat sac`,
        type: isSpeaking ? 'english' : 'qa',
      });
    }
    res.json({ success: true, data: { done: true, totalAsked: session.questions.length } });
  };

  // Kết thúc sớm theo yêu cầu người dùng — không sinh thêm lượt nào nữa.
  if (endNow) {
    await finalizeDone();
    return;
  }

  // Trả lại câu cuối chưa trả lời (double-call/refresh).
  if (decision.kind === 'await_existing') {
    const q = session.questions[decision.index];
    res.json({
      success: true,
      data: {
        done: false,
        questionIndex: decision.index,
        totalAsked: session.questions.length,
        question: { question: q.question, difficulty: q.difficulty, category: q.category, asker: q.asker, isFollowUp: !!q.isFollowUp, parentIndex: q.parentIndex },
      },
    });
    return;
  }

  if (decision.kind === 'done') {
    await finalizeDone();
    return;
  }

  // Build the next turn: a follow-up if asked for and it succeeds, otherwise the next root.
  const expectedLen = session.questions.length;
  let newTurn: any = null;

  if (decision.kind === 'serve_followup') {
    const parent = session.questions[decision.parentIndex];
    const doc = session.documentId
      ? await DocumentModel.findOne({ _id: session.documentId, userId: req.user!._id })
      : null;
    const subjectContext = getSubjectContext(session.majorId, session.subjectId);
    const history = session.questions.map((q) => ({ question: q.question, asker: q.asker, transcript: q.transcript }));

    try {
      const fu = await AIService.generateFollowUpQuestion(
        history,
        parent.transcript || '',
        { criteria: parent.criteria as any, aiFeedback: parent.aiFeedback },
        doc,
        subjectContext,
        (session.language as 'vi' | 'en') || 'vi',
      );
      newTurn = {
        quote: fu.quote,
        quoteVerified: fu.quoteVerified,
        question: fu.question,
        difficulty: fu.difficulty,
        category: fu.category,
        asker: parent.asker, // kế thừa persona câu cha
        isFollowUp: true,
        parentIndex: decision.parentIndex,
        userAnswer: '',
        aiScore: 0,
        criteria: [],
        aiFeedback: '',
        betterAnswer: '',
        gradingStatus: 'pending',
      };
    } catch (err) {
      // Engine follow-up lỗi → KHÔNG vỡ buổi: rơi xuống câu gốc kế (newTurn vẫn null).
      console.error('[defense.next] follow-up generation failed', err);
      if (session.rootQueue.length === 0) {
        await finalizeDone();
        return;
      }
    }
  }

  // newTurn null ⟺ phục vụ câu gốc kế (serve_root, hoặc follow-up lỗi mà còn gốc).
  const popRoot = !newTurn;
  if (popRoot) {
    const next = session.rootQueue[0] as any;
    const plain = next.toObject ? next.toObject() : next;
    newTurn = { ...plain, gradingStatus: 'pending', isFollowUp: false, parentIndex: undefined };
  }

  // Append NGUYÊN TỬ: chỉ push nếu chưa có ai append vào vị trí expectedLen.
  // Đồng thời pop rootQueue khi phục vụ câu gốc.
  const update: any = { $push: { questions: newTurn }, $set: { totalQuestions: expectedLen + 1 } };
  if (popRoot) update.$pop = { rootQueue: -1 };

  const appended = await QASession.findOneAndUpdate(
    { _id: session._id, [`questions.${expectedLen}`]: { $exists: false } },
    update,
    { new: true },
  );

  // Có request khác đã append trước → đọc lại câu tại expectedLen và trả về (idempotent).
  const finalSession = appended || (await QASession.findById(session._id));
  const served = finalSession!.questions[expectedLen];
  res.json({
    success: true,
    data: {
      done: false,
      questionIndex: expectedLen,
      totalAsked: finalSession!.questions.length,
      question: { question: served.question, difficulty: served.difficulty, category: served.category, asker: served.asker, isFollowUp: !!served.isFollowUp, parentIndex: served.parentIndex },
    },
  });
});

// Lịch sử phiên nói của user (mặc định mock_defense; ?kind=english_speaking cho
// luyện nói). Dùng cho danh sách "phiên gần đây": xem lại báo cáo + tiếp tục phiên dở.
export const listSpokenSessions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const kind = req.query.kind === 'english_speaking' ? 'english_speaking' : 'mock_defense';
  const sessions = await QASession.find({ userId: req.user!._id, sessionKind: kind })
    .sort({ createdAt: -1 })
    .limit(20)
    .select('createdAt averageScore answeredCount totalQuestions conversationComplete documentId subjectLabel topic language timePerQuestion maxTurns')
    .populate('documentId', 'name type')
    .lean();
  res.json({ success: true, data: sessions });
});

// Cache WAV theo "sessionId:questionIndex" — câu hỏi bất biến nên audio tái dùng
// được cho nghe lại/prefetch mà không gọi lại Gemini. Bounded theo FIFO (xoá cũ nhất
// khi đầy), PER-PROCESS: không chia sẻ giữa nhiều instance — mỗi instance tự sinh lại
// (chấp nhận được vì TTS miễn phí + có fallback).
const TTS_CACHE = new Map<string, Buffer>();
// Giới hạn theo BYTES, không theo số entry: một câu ~15s @24kHz/16-bit mono ~0.7MB, nên
// 200 entry có thể ngốn ~140MB RSS trên instance nhỏ. Giữ trần ~40MB, chỉnh qua env.
const TTS_CACHE_MAX_BYTES = Math.max(4_000_000, Number(process.env.TTS_CACHE_MAX_BYTES) || 40_000_000);
let ttsCacheBytes = 0;

function ttsCacheSet(key: string, wav: Buffer): void {
  const existing = TTS_CACHE.get(key);
  if (existing) ttsCacheBytes -= existing.length;
  // Xoá entry cũ nhất (FIFO) cho tới khi có đủ chỗ cho buffer mới.
  while (ttsCacheBytes + wav.length > TTS_CACHE_MAX_BYTES && TTS_CACHE.size > 0) {
    const oldestKey = TTS_CACHE.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = TTS_CACHE.get(oldestKey);
    TTS_CACHE.delete(oldestKey);
    if (oldest) ttsCacheBytes -= oldest.length;
  }
  TTS_CACHE.set(key, wav);
  ttsCacheBytes += wav.length;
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
    sessionKind: SPOKEN_KIND_FILTER,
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
