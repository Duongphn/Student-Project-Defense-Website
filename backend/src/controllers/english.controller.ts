import mongoose from 'mongoose';
import { Response } from 'express';
import { VocabularyProgress, IVocabularyProgress } from '../models/VocabularyProgress';
import { VocabularyItem } from '../models/VocabularyItem';
import { Activity } from '../models/Activity';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import {
  DEFAULT_SPECIALIZATION_ID,
  GENERAL_SPECIALIZATION_ID,
  getPhrasesForSpecialization,
  getSpecialization,
  getVocabularyForSpecialization,
  specializations,
  vocabularyData,
} from '../seed/vocabulary.seed';
import { DocumentEnglishSet } from '../models/DocumentEnglishSet';
import { DocumentModel } from '../models/Document';
import { QASession } from '../models/QASession';
import { AIService } from '../services/ai.service';
import { CREDIT_COSTS } from '../config/credits.config';
import * as creditService from '../services/credit.service';
import { ApiError } from '../utils/ApiError';

const DOC_KEY_PREFIX = 'doc:';

const isDocKey = (value: string): boolean => value.startsWith(DOC_KEY_PREFIX);

/**
 * Ownership filter for vocabulary mutations. Non-admins may only mutate items
 * they created; admins may mutate any. Seeded vocab has no createdBy, so it can
 * never match a non-admin filter and stays immutable via this route.
 */
export const buildVocabMutationFilter = (
  id: string,
  user: { _id: mongoose.Types.ObjectId | string; isAdmin?: boolean }
): Record<string, any> => {
  return user.isAdmin ? { _id: id } : { _id: id, createdBy: user._id };
};

const normalizeSpecialization = (value: unknown, fallback = DEFAULT_SPECIALIZATION_ID) => {
  if (typeof value !== 'string') return fallback;
  if (value === GENERAL_SPECIALIZATION_ID || getSpecialization(value)) return value;
  // doc:<id> keys pass through unchanged without falling back
  if (isDocKey(value)) return value;
  return fallback;
};

const getLearnedWordsForSpecialization = (
  progress: IVocabularyProgress | null,
  specialization: string
) => {
  if (!progress) return [];
  const words = progress.learnedWordsBySpecialization?.get(specialization);
  if (words) return words;
  // doc: keys never fall back to progress.learnedWords (general pool)
  if (isDocKey(specialization)) return [];
  return specialization === GENERAL_SPECIALIZATION_ID ? progress.learnedWords : [];
};

/**
 * Returns totalWords for a given specialization.
 * For doc:<id> keys, loads the DocumentEnglishSet and returns vocabulary count.
 * For all other keys, uses the seeded vocabulary data.
 */
const getTotalWordsForSpecialization = async (specializationId: string): Promise<number> => {
  if (isDocKey(specializationId)) {
    const documentId = specializationId.slice(DOC_KEY_PREFIX.length);
    if (!mongoose.isValidObjectId(documentId)) return 0;
    const set = await DocumentEnglishSet.findOne({ documentId }).select('vocabulary').lean();
    return set ? set.vocabulary.length : 0;
  }
  return getVocabularyForSpecialization(specializationId).length;
};

const countUniqueLearnedWords = (progress: IVocabularyProgress | null) => {
  if (!progress) return 0;

  const words = new Set(progress.learnedWords);
  progress.learnedWordsBySpecialization?.forEach((items) => {
    items.forEach((word) => words.add(word));
  });

  return words.size;
};

export const getSpecializations = asyncHandler(async (_req: AuthRequest, res: Response) => {
  res.json({
    success: true,
    data: specializations.map(({ id, label, description, practiceTopics }) => ({
      id,
      label,
      description,
      practiceTopics,
    })),
  });
});

export const getVocabulary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { level, category, specialization } = req.query;
  const specializationId = normalizeSpecialization(specialization);

  const dbFilter: Record<string, any> = {};
  if (category && typeof category === 'string') dbFilter.category = category;
  else dbFilter.category = specializationId;
  if (level && typeof level === 'string') dbFilter.level = level;

  const customVocabulary = await VocabularyItem.find(dbFilter).sort({ word: 1 }).lean();

  let filtered = getVocabularyForSpecialization(specializationId);
  if (category && typeof category === 'string') {
    filtered = vocabularyData.filter((v) => v.category === category);
  }
  if (level && typeof level === 'string') {
    filtered = filtered.filter((v) => v.level === level);
  }

  res.json({ success: true, data: [...filtered, ...customVocabulary] });
});

export const createVocabulary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const item = await VocabularyItem.create({
    ...req.body,
    createdBy: req.user!._id,
  });

  res.status(201).json({ success: true, data: item });
});

export const updateVocabulary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filter = buildVocabMutationFilter(req.params.id as string, req.user!);
  const item = await VocabularyItem.findOneAndUpdate(filter, req.body, {
    new: true,
    runValidators: true,
  });
  if (!item) {
    return res.status(404).json({ success: false, message: 'Vocabulary item not found' });
  }

  res.json({ success: true, data: item });
});

export const deleteVocabulary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filter = buildVocabMutationFilter(req.params.id as string, req.user!);
  const item = await VocabularyItem.findOneAndDelete(filter);
  if (!item) {
    return res.status(404).json({ success: false, message: 'Vocabulary item not found' });
  }

  res.json({ success: true, message: 'Vocabulary item deleted' });
});

export const getPhrases = asyncHandler(async (req: AuthRequest, res: Response) => {
  const specializationId = normalizeSpecialization(req.query.specialization);

  res.json({ success: true, data: getPhrasesForSpecialization(specializationId) });
});

export const getProgress = asyncHandler(async (req: AuthRequest, res: Response) => {
  const specializationId = normalizeSpecialization(req.query.specialization, GENERAL_SPECIALIZATION_ID);
  const totalWords = await getTotalWordsForSpecialization(specializationId);
  let progress = await VocabularyProgress.findOne({ userId: req.user!._id });

  if (!progress) {
    progress = await VocabularyProgress.create({
      userId: req.user!._id,
      learnedWords: [],
      learnedWordsBySpecialization: new Map(),
      totalWords,
    });
  }

  const learnedWords = getLearnedWordsForSpecialization(progress, specializationId);

  res.json({
    success: true,
    data: {
      learnedWords,
      specialization: specializationId,
      totalWords,
      percentage: totalWords > 0
        ? Math.round((learnedWords.length / totalWords) * 100)
        : 0,
    },
  });
});

export const updateProgress = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { word, learned = true } = req.body;
  const specializationId = normalizeSpecialization(req.body.specialization, GENERAL_SPECIALIZATION_ID);
  const totalWords = await getTotalWordsForSpecialization(specializationId);

  let progress = await VocabularyProgress.findOne({ userId: req.user!._id });

  if (!progress) {
    progress = await VocabularyProgress.create({
      userId: req.user!._id,
      learnedWords: [],
      learnedWordsBySpecialization: new Map(),
      totalWords,
    });
  }

  if (word && typeof word === 'string') {
    const currentWords = getLearnedWordsForSpecialization(progress, specializationId);
    const nextWords = new Set(currentWords);

    if (learned) nextWords.add(word);
    else nextWords.delete(word);

    const updatedWords = Array.from(nextWords);
    if (!progress.learnedWordsBySpecialization) {
      progress.learnedWordsBySpecialization = new Map();
    }

    progress.learnedWordsBySpecialization.set(specializationId, updatedWords);

    if (specializationId === GENERAL_SPECIALIZATION_ID) {
      progress.learnedWords = updatedWords;
    }

    progress.totalWords = totalWords;
    progress.lastUpdated = new Date();
    await progress.save();

    const uniqueLearnedCount = countUniqueLearnedWords(progress);
    if (learned && uniqueLearnedCount > 0 && uniqueLearnedCount % 10 === 0) {
      await Activity.create({
        userId: req.user!._id,
        action: `Học được ${uniqueLearnedCount} từ vựng tiếng Anh`,
        detail: `${isDocKey(specializationId) ? 'Tiến độ học từ tài liệu' : 'Tiến độ chuyên ngành'}: ${totalWords > 0 ? Math.round((updatedWords.length / totalWords) * 100) : 0}%`,
        type: 'english',
      });
    }
  }

  const learnedWords = getLearnedWordsForSpecialization(progress, specializationId);

  res.json({
    success: true,
    data: {
      learnedWords,
      specialization: specializationId,
      totalWords,
      percentage: totalWords > 0
        ? Math.round((learnedWords.length / totalWords) * 100)
        : 0,
    },
  });
});

// ── Luyện nói tiếng Anh theo chủ đề (english_speaking) ────────────────────────
// Tái dùng nguyên engine Mock Defense (answer/next/report/tts trong defense.controller):
// chỉ khác nguồn câu hỏi (chủ đề luyện tập thay vì tài liệu) và ngôn ngữ luôn là 'en'.

// Số câu hỏi gốc + trần lượt của một buổi luyện nói (ngắn hơn Mock Defense).
const SPEAKING_QUESTION_COUNT = 3;
const SPEAKING_MAX_TURNS = 5;

export const startSpeakingPractice = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { specializationId, topicTitle, timePerQuestion } = req.body;

  const specialization = getSpecialization(specializationId);
  if (!specialization) throw ApiError.notFound('Chuyên ngành không tồn tại');

  // Chủ đề phải thuộc danh sách luyện tập của chuyên ngành (không nhận chủ đề tự do
  // để prompt luôn nằm trong phạm vi đã thiết kế).
  const topic = specialization.practiceTopics.find((t) => t.title === topicTitle);
  if (!topic) throw ApiError.badRequest('Chủ đề luyện tập không hợp lệ');

  creditService.assertSufficient(req.user!, CREDIT_COSTS.START_SPEAKING);

  // Reserve credit NGUYÊN TỬ trước khi gọi AI — chặn double-spend khi 2 request song song.
  const isAdmin = !!req.user!.isAdmin;
  const reservation = await creditService.reserve(req.user!._id, CREDIT_COSTS.START_SPEAKING, isAdmin);
  if (!reservation.ok) {
    throw ApiError.paymentRequired(
      `Không đủ credit: cần ${CREDIT_COSTS.START_SPEAKING}, bạn còn ${reservation.balance}. Vui lòng nạp thêm để tiếp tục.`
    );
  }

  let session;
  try {
    const questions = await AIService.generateSpeakingQuestions(
      topic.title,
      specialization.label,
      topic.level,
      SPEAKING_QUESTION_COUNT,
    );
    if (questions.length === 0) throw ApiError.internal('Không sinh được câu hỏi luyện nói');

    const prepared = questions.map((q) => ({ ...q, gradingStatus: 'pending' as const, isFollowUp: false }));
    const [firstRoot, ...restRoots] = prepared;

    session = await QASession.create({
      userId: req.user!._id,
      sessionKind: 'english_speaking',
      topic: topic.title,
      language: 'en',
      timePerQuestion: timePerQuestion || 90,
      questions: [firstRoot],
      rootQueue: restRoots,
      maxTurns: SPEAKING_MAX_TURNS,
      conversationComplete: false,
      totalQuestions: 1,
      averageScore: 0,
      excellentCount: 0,
    });

    // Best-effort: phiên đã tạo + đã tính phí; lỗi ghi Activity KHÔNG được rơi vào catch
    // để refund (sẽ thành "được hoàn tiền nhưng phiên vẫn dùng được" = miễn phí).
    await Activity.create({
      userId: req.user!._id,
      action: `Bắt đầu luyện nói tiếng Anh`,
      detail: `Chủ đề: ${topic.title}`,
      type: 'english',
    }).catch(() => {});
  } catch (err) {
    // AI/lưu thất bại sau khi đã reserve → hoàn lại credit.
    await creditService.refund(req.user!._id, CREDIT_COSTS.START_SPEAKING, isAdmin);
    throw err;
  }

  // KHÔNG để lộ rootQueue cho client (chứa câu hỏi sắp tới sẽ làm lộ đề).
  const { rootQueue: _omit, ...safeSession } = session.toObject();
  res.status(201).json({ success: true, data: { ...safeSession, creditsRemaining: reservation.balance } });
});

export const getDocumentEnglishSet = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { documentId } = req.params;

  if (!mongoose.isValidObjectId(documentId)) {
    return res.status(404).json({ success: false, message: 'Document not found' });
  }

  const document = await DocumentModel.findById(documentId);
  if (!document || String(document.userId) !== String(req.user!._id)) {
    return res.status(404).json({ success: false, message: 'Document not found' });
  }

  const set = await DocumentEnglishSet.findOne({ documentId }).lean();
  if (!set) {
    return res.status(404).json({ success: false, message: 'Chưa có nội dung tiếng Anh cho tài liệu này' });
  }

  res.json({ success: true, data: set });
});

export const generateDocumentEnglishSet = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { documentId } = req.params;
  const force = req.query.force === 'true' || req.query.force === '1';

  if (!mongoose.isValidObjectId(documentId)) {
    return res.status(404).json({ success: false, message: 'Document not found' });
  }

  const document = await DocumentModel.findById(documentId);
  if (!document || String(document.userId) !== String(req.user!._id)) {
    return res.status(404).json({ success: false, message: 'Document not found' });
  }

  // Return cached set if not forcing regeneration
  const existing = await DocumentEnglishSet.findOne({ documentId });
  if (existing && !force) {
    return res.json({ success: true, data: existing });
  }

  // Sắp gọi AI sinh mới → chặn sớm nếu không đủ credit.
  creditService.assertSufficient(req.user!, CREDIT_COSTS.GENERATE_ENGLISH_SET);

  // Extract once so we can tell the user WHY a file is rejected (old .ppt, PDF scan,
  // slide toàn ảnh...) thay vì báo "không đủ nội dung chữ" chung chung — đây là điểm
  // gây nhầm "file nhiều chữ nhưng vẫn báo quá ít từ". Lỗi I/O thật → asyncHandler (500).
  const extracted = await AIService.extractDocumentContent(document);
  const text = extracted.plainText.trim();

  if (text.length < 200) {
    const reason = extracted.warnings[0]
      || (document.type === 'video'
        ? 'Video không có nội dung chữ để trích xuất.'
        : 'Tài liệu hầu như không có chữ chọn được — có thể slide toàn ảnh, PDF scan, hoặc file .ppt cũ.');
    return res.status(422).json({
      success: false,
      message: `Tài liệu này không đủ nội dung chữ để sinh từ vựng (chỉ trích xuất được ${text.length} ký tự). ${reason}`,
    });
  }

  // Reserve credit NGUYÊN TỬ trước khi gọi AI — chặn double-spend khi 2 request song song.
  // (Đặt SAU check text<200 để path 422 không bao giờ bị trừ tiền.)
  const isAdmin = !!req.user!.isAdmin;
  const reservation = await creditService.reserve(req.user!._id, CREDIT_COSTS.GENERATE_ENGLISH_SET, isAdmin);
  if (!reservation.ok) {
    return res.status(402).json({
      success: false,
      message: `Không đủ credit: cần ${CREDIT_COSTS.GENERATE_ENGLISH_SET}, bạn còn ${reservation.balance}. Vui lòng nạp thêm để tiếp tục.`,
    });
  }

  // Upsert the result — use $set to avoid full-document replacement stripping createdAt
  let set;
  try {
    const { vocabulary, phrases } = await AIService.generateEnglishFromDocument(text);
    try {
      set = await DocumentEnglishSet.findOneAndUpdate(
        { documentId },
        { $set: { userId: req.user!._id, documentId, sourceName: document.name, vocabulary, phrases, generatedAt: new Date() } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    } catch (err: any) {
      // Concurrent force-calls can both miss the existing doc and race the upsert against
      // the unique documentId index. On duplicate-key, the other call already created it —
      // re-read and return that instead of surfacing E11000 as a 500.
      if (err?.code === 11000) {
        const existingSet = await DocumentEnglishSet.findOne({ documentId });
        if (existingSet) {
          // Thua race với force-call song song → không tính phí cho kết quả đã có sẵn.
          await creditService.refund(req.user!._id, CREDIT_COSTS.GENERATE_ENGLISH_SET, isAdmin);
          return res.json({ success: true, data: existingSet });
        }
      }
      throw err;
    }

    // Best-effort: artifact (DocumentEnglishSet) đã tạo + đã tính phí; lỗi ghi Activity
    // KHÔNG được rơi vào catch để refund (sẽ thành "trả tiền rồi vẫn được hoàn" + có sản phẩm).
    await Activity.create({
      userId: req.user!._id,
      action: `Sinh từ vựng tiếng Anh từ tài liệu "${document.name}"`,
      detail: `${vocabulary.length} từ vựng · ${phrases.length} mẫu câu`,
      type: 'english',
    }).catch(() => {});
  } catch (err) {
    // AI/lưu thất bại sau khi đã reserve → hoàn lại credit.
    await creditService.refund(req.user!._id, CREDIT_COSTS.GENERATE_ENGLISH_SET, isAdmin);
    throw err;
  }

  res.json({ success: true, data: { ...set.toObject(), creditsRemaining: reservation.balance } });
});
