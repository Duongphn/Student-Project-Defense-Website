import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { DocumentTextExtractor, ExtractedDocumentContent } from './documentTextExtractor.service';
import { MediaAnalysisService } from './mediaAnalysis.service';
import { MediaAnalysisResult } from '../types/mediaAnalysis';
import { VisionExtractor } from './visionExtractor.service';
import { shouldUseVision } from './visionExtraction.policy';
import { DocumentModel } from '../models/Document';
import {
  analysisResponseSchema,
  buildQuestionListSchema,
  englishSetResponseSchema,
  followUpQuestionSchema,
  gradeAnswerResponseSchema,
  progressInsightResponseSchema,
  speakingQuestionListSchema,
  spokenAnswerResponseSchema,
  QA_CATEGORIES,
  PresentationMode,
  zAnalysis,
  zEnglishSet,
  zFollowUpQuestion,
  zGradeAnswer,
  zProgressInsight,
  zQuestionList,
  zSpeakingQuestionList,
  zSpokenAnswer,
} from './ai.schemas';
import { VocabEntry, PhraseEntry } from '../models/DocumentEnglishSet';
import { sanitizeForPrompt, sanitizeListForPrompt } from '../utils/promptSanitize';
import { SubjectContext, buildSubjectPromptBlock } from '../config/subjects.config';
import { withRetry } from '../utils/retry';
import { withTimeout } from '../utils/genaiFiles';
import { runGemini } from '../utils/concurrency';
import { questionSimilarity, verifyQuote } from '../utils/quoteVerify';
import { getRubric, renderRubricForPrompt, aggregateScores, scoreToLevel, RubricSection } from '../config/rubrics.config';
import { buildQaCriteriaScore, renderQaRubricBlock } from '../utils/qaGrading';
import { ApiError } from '../utils/ApiError';
import { FeedbackLanguage, buildFeedbackStyleBlock } from './feedbackStyle';
import { buildFollowUpPrompt, extractWeakCriteria } from './defenseFlow';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

// Trần thời gian cho MỘT lời gọi text Gemini. Không có timeout, một request treo
// (undici ~300s) nhân với 4 lần retry có thể vượt STUCK_TIMEOUT_MS (10') của job phân
// tích → reaper reclaim job còn sống → double-spend/flapping. Giữ đủ nhỏ để tổng thời
// gian (5 lần × timeout + backoff) < 10'. Lỗi "timed out" khớp /timed out/i nên vẫn được
// withRetry coi là tạm thời và thử lại.
const TEXT_GEN_TIMEOUT_MS = Math.max(10_000, Number(process.env.TEXT_GEN_TIMEOUT_MS) || 90_000);

// Mọi lời gọi Gemini đi qua hạn mức đồng thời DÙNG CHUNG (xem utils/concurrency) để
// tránh 503 "high demand" khi nhiều câu chấm/đọc cùng lúc. Lồng trong withRetry ở
// caller → mỗi lần retry tự xin lại slot, thời gian backoff KHÔNG giữ slot.
function genContent(args: Parameters<typeof ai.models.generateContent>[0]) {
  return runGemini(() =>
    withTimeout(ai.models.generateContent(args), TEXT_GEN_TIMEOUT_MS, 'gemini generateContent'),
  );
}

// Sinh nội dung từ tài liệu (câu hỏi phản biện, bộ từ vựng).
const QUESTION_MODEL = env.QUESTION_MODEL;
// Chấm điểm (phân tích/chấm tổng, chấm câu trả lời).
const GRADING_MODEL = env.GRADING_MODEL;
// Tác vụ multimodal (audio/video) — ưu tiên model nhanh/rẻ.
const MEDIA_MODEL = env.MEDIA_ANALYSIS_MODEL;
// Model media DỰ PHÒNG khi MEDIA_MODEL trả 503/UNAVAILABLE kéo dài (model mới hay
// quá tải từng đợt dài). gemini-2.5-flash ổn định + hỗ trợ audio. Đổi/tắt qua env.
const MEDIA_FALLBACK_MODEL = process.env.MEDIA_ANALYSIS_FALLBACK_MODEL ?? 'gemini-2.5-flash';

// thinkingLevel chỉ có ở Gemini 3.x — model khác trả 400 "Thinking level is not
// supported". Gate theo NĂNG LỰC model (tên), không theo "có phải model chính":
// nhờ đó gemini-2.5-flash làm media model vẫn chấm được (chạy không có thinking).
function supportsThinkingLevel(model: string): boolean {
  return /gemini-3/i.test(model);
}

if (!supportsThinkingLevel(MEDIA_MODEL)) {
  logger.warn(
    { MEDIA_MODEL },
    '[ai] MEDIA_ANALYSIS_MODEL không hỗ trợ thinkingLevel — chấm câu nói vẫn chạy nhưng không dùng thinking. Đổi sang model Gemini 3.x nếu muốn chấm sâu hơn.',
  );
}
const MAX_DOC_CHARS = 150_000;
const MAX_GRADE_DOC_CHARS = 50_000;

type QuestionDifficulty = 'easy' | 'medium' | 'hard';

// Tuning sinh nội dung per tác vụ (ưu tiên chất lượng trước, chi phí sau).
// thinkingLevel là tham số đúng cho Gemini 3 (model đang dùng); temperature an toàn mọi model.
const GEN_TUNING = {
  // Chấm ổn định + lập luận sâu cho nhận xét.
  analysis: { temperature: 0.4, thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } },
  // Câu hỏi đa dạng, tránh lặp mô-típ, nhưng vẫn đào sâu.
  questions: { temperature: 0.9, thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } },
  // Chấm câu trả lời: nhất quán.
  grade: { temperature: 0.3, thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } },
  // Chấm câu nói (flash + audio): giữ độ trễ hợp lý.
  spoken: { temperature: 0.3, thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } },
} as const;

// Ghép config sinh nội dung cho MỘT model: temperature áp cho mọi model; thinkingLevel
// (chỉ Gemini 3.x hỗ trợ) CHỈ gửi khi model hỗ trợ — gửi cho model 2.x sẽ 400 "Thinking
// level is not supported". Nhờ helper này, đổi model qua env (kể cả về gemini-2.5-flash)
// không bao giờ làm vỡ lời gọi vì thừa tham số thinking.
function tuningFor(
  model: string,
  preset: { temperature: number; thinkingConfig: { thinkingLevel: ThinkingLevel } },
) {
  return {
    temperature: preset.temperature,
    ...(supportsThinkingLevel(model) ? { thinkingConfig: preset.thinkingConfig } : {}),
  };
}

// ── Helpers thuần (không có "đoán thang điểm") ────────────────────────────────

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function percentMetric(value?: number): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return `${Math.round(clamp(value, 0, 1) * 100)}%`;
}

function buildMediaMetricFallbacks(media?: MediaAnalysisResult) {
  if (!media) return {} as Record<string, string | undefined>;
  const { speech, visual, gaze } = media;
  const fillers = speech?.fillerWords?.length ? ` (${speech.fillerWords.join(', ')})` : '';
  return {
    speakingSpeed: speech?.speakingSpeedWpm !== undefined ? `${Math.round(speech.speakingSpeedWpm)} WPM` : undefined,
    pauseRate: speech?.pauseRate,
    fillerWords: speech?.fillerWordCount !== undefined ? `${speech.fillerWordCount}${fillers}` : undefined,
    pronunciation: speech?.pronunciationComment,
    bodyLanguage: visual?.bodyLanguageComment || visual?.postureStability,
    voiceVariation: speech?.voiceVariationComment,
    eyeContact: percentMetric(gaze?.eyeContactRate),
    facePresence: percentMetric(visual?.facePresenceRate),
    lightingQuality: visual?.lightingQuality,
    gestureLevel: visual?.gestureLevel,
    attentionConsistency: gaze?.attentionConsistency,
  };
}

function normalizeMetrics(metrics: any = {}, media?: MediaAnalysisResult) {
  const fallbacks = buildMediaMetricFallbacks(media);
  const keys = [
    'speakingSpeed', 'pauseRate', 'fillerWords', 'pronunciation',
    'bodyLanguage', 'voiceVariation', 'eyeContact', 'facePresence',
    'lightingQuality', 'gestureLevel', 'attentionConsistency',
  ];
  return keys.reduce<Record<string, string>>((acc, k) => {
    const val = fallbacks[k] || metrics?.[k];
    acc[k] = typeof val === 'string' && val.trim() ? val.trim() : 'N/A';
    return acc;
  }, {});
}

function buildMediaEvidence(media?: MediaAnalysisResult): string {
  if (!media) return 'No uploaded video media analysis is available.';
  return JSON.stringify(
    {
      languageDetected: media.languageDetected,
      transcriptSummary: media.transcriptSummary,
      transcriptConfidence: media.transcriptConfidence,
      durationEstimateSeconds: media.durationEstimateSeconds,
      transcript: media.transcript?.substring(0, 60000),
      speech: media.speech,
      visual: media.visual,
      gaze: media.gaze,
      warnings: media.warnings,
    },
    null,
    2,
  );
}

function safeJsonParse(text: string): any {
  if (!text) throw new Error('Empty response from AI');
  // Gemini structured output trả JSON chuẩn, nhưng phòng trường hợp model
  // tự thêm markdown fence, lột bỏ trước khi parse.
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  }
  return JSON.parse(cleaned);
}

// AI trả criteria theo key (0-10) + evidence/reasoning. Map về criteria FE đọc được
// (name/sublabel/score 0-100/level/note) và GIỮ thêm evidence/reasoning.
function buildSectionCriteria(section: RubricSection, aiCriteria: any[] = []) {
  const byKey = new Map<string, any>();
  for (const c of aiCriteria) if (c?.key) byKey.set(c.key, c);
  return section.criteria.map((rc) => {
    const ai = byKey.get(rc.key);
    const score10 = ai ? clamp(toNumber(ai.score), 0, 10) : 0;
    return {
      key: rc.key,
      name: rc.name,
      sublabel: rc.evidenceHint,
      score: Math.round(score10 * 10),       // 0-100 cho FE
      level: scoreToLevel(score10),
      note: ai?.reasoning || (ai ? '' : 'AI không đánh giá tiêu chí này.'),
      evidence: ai?.evidence || '',
      reasoning: ai?.reasoning || '',
    };
  });
}

// strengths/improvements/suggestions: AI trả {point, evidence}. FE đọc trực tiếp →
// chỉ cần lọc item rỗng, giữ nguyên cấu trúc object.
function cleanFeedback(points: any[] = []): { point: string; evidence: string }[] {
  return points
    .filter((p) => p && typeof p.point === 'string' && p.point.trim())
    .map((p) => ({ point: p.point.trim(), evidence: (p.evidence || '').trim() }));
}

// Mọi mode đều dùng 4 section key report/content/performance/qa nên field name
// trong parsed JSON trùng key — đọc thẳng parsed[sec.key].
function collectScoresByKey(rubric: ReturnType<typeof getRubric>, parsed: any): Record<string, number> {
  const map: Record<string, number> = {};
  for (const sec of rubric.sections) {
    const aiSec = parsed[sec.key];
    for (const c of (aiSec?.criteria || [])) if (c?.key) map[c.key] = clamp(toNumber(c.score), 0, 10);
  }
  return map;
}

// ── AIService ─────────────────────────────────────────────────────────────────

export class AIService {
  static async extractTextFromFile(document: any): Promise<string> {
    const extracted = await this.extractDocumentContent(document);
    return extracted.plainText || extracted.warnings.join('\n') || `No text content is available for ${document?.type}.`;
  }

  static async extractDocumentContent(document: any): Promise<ExtractedDocumentContent> {
    // Cache vĩnh viễn: vision OCR tốn phí — chỉ chạy một lần cho mỗi tài liệu (bất biến).
    // extractedText chỉ được persist khi đi qua đường vision (luôn là PDF) → sourceType 'pdf'.
    if (document?.extractedText) {
      return {
        plainText: document.extractedText,
        sourceType: 'pdf',
        pagesOrSlides: document.extractedPages ?? 0,
        warnings: [],
      };
    }

    const base = await DocumentTextExtractor.extract(document.fileUrl, document.type);

    // PDF scan/ảnh: text-layer rỗng/quá ngắn → OCR bằng Gemini vision.
    if (shouldUseVision(base.sourceType, base.plainText)) {
      const vision = await VisionExtractor.extractPdfWithVision(document.fileUrl);
      if (vision.text) {
        const result: ExtractedDocumentContent = {
          plainText: vision.text,
          sourceType: base.sourceType,
          pagesOrSlides: base.pagesOrSlides,
          warnings: [...base.warnings, 'Đã OCR nội dung bằng AI vision.'],
        };
        // Chỉ persist khi non-empty (bài học empty-extraction-cache). Lỗi persist không chặn.
        if (document._id) {
          await DocumentModel.updateOne(
            { _id: document._id },
            { $set: { extractedText: result.plainText, extractionMethod: 'vision', extractedPages: result.pagesOrSlides } },
          ).catch((err) => logger.error({ err, documentId: String(document._id) }, '[extract] persist vision text failed'));
        }
        return result;
      }
    }

    return base;
  }

  // ── A. Document analysis ─────────────────────────────────────────────────

  static async generateAnalysis(
    document: any,
    presentationMode: PresentationMode = 'thesis_defense',
    subjectContext?: SubjectContext,
    feedbackLanguage: FeedbackLanguage = 'vi',
  ) {
    const extracted = await this.extractDocumentContent(document);
    const mediaAnalysis = await MediaAnalysisService.analyzeVideoUpload(document);

    // Không có text thật VÀ không có video → chặn TRƯỚC khi gọi AI để không trừ credit
    // cho tài liệu không đọc được (mirror generateQuestions). Video vẫn cho qua vì chấm
    // từ media. Lỗi này rơi vào catch của processAnalysisJob → refund + mark 'error'.
    if (!mediaAnalysis && !extracted.plainText) {
      const reason = extracted.warnings[0] || 'Không trích xuất được nội dung văn bản từ tài liệu.';
      throw ApiError.badRequest(
        `${reason} Hãy dùng file có chữ chọn được (PDF/PPTX/TXT) — PDF scan hoặc ảnh, .ppt cũ sẽ không đọc được.`,
      );
    }

    const fullText = extracted.plainText || extracted.warnings.join('\n') || 'No document text could be extracted.';

    const totalChars = fullText.length;
    const truncated = totalChars > MAX_DOC_CHARS;
    const textContent = truncated ? fullText.substring(0, MAX_DOC_CHARS) : fullText;
    const truncationNote = truncated
      ? `\n[Document truncated: showing first ${MAX_DOC_CHARS.toLocaleString()} of ${totalChars.toLocaleString()} chars. Mention this limitation in your evaluation.]`
      : '';

    const noVideo = !mediaAnalysis;
    const rubricBlock = renderRubricForPrompt(presentationMode, subjectContext);
    const mediaEvidence = buildMediaEvidence(mediaAnalysis);

    const safeName = sanitizeForPrompt(document.name, 200);
    const safeExtractionWarnings = sanitizeListForPrompt(extracted.warnings, 200).join(' | ') || 'None';
    const safeMediaWarnings = sanitizeListForPrompt(mediaAnalysis?.warnings || [], 200).join(' | ') || 'None';

    const prompt = `CRITICAL SYSTEM INSTRUCTION:
1. Use only information present in the attached document text and uploaded video media evidence.
2. Do not invent external facts, data, terms, or theory not in the document.
3. If information is missing, explicitly say "Tài liệu không đề cập" and score that criterion low.
4. If extraction or media warnings exist, reflect those limits.
5. Gaze/eye-contact fields are estimates only.
6. ${noVideo ? 'NO VIDEO uploaded — still fill the performance criteria with notes about "no video evidence" but the system will skip the performance section automatically. Do NOT invent performance scores.' : 'Video evidence is provided — score performance from media metrics.'}
7. For EVERY criterion return {key, evidence, reasoning, score 0-10}. The "key" MUST match a rubric key. Do NOT return section totals or an overall score — the system computes those.
8. strengths/improvements/suggestions: each item is {point, evidence} grounded in the document.

${buildFeedbackStyleBlock(feedbackLanguage)}

FILE CONTEXT:
- File name: ${safeName}
- Upload type: ${sanitizeForPrompt(document.type, 50)}
- Extracted content type: ${extracted.sourceType}
- Extracted pages/slides: ${extracted.pagesOrSlides}
- Extraction warnings: ${safeExtractionWarnings}
- Media analysis warnings: ${safeMediaWarnings}
- Presentation mode: ${presentationMode}

${rubricBlock}

Document content:${truncationNote}
"""
${textContent}
"""

Uploaded video media evidence:
"""
${mediaEvidence}
"""

Return JSON matching the provided schema exactly. All criterion scores are integers 0-10.`;

    const response = await withRetry(() =>
      genContent({
        model: GRADING_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: analysisResponseSchema as any,
          ...tuningFor(GRADING_MODEL, GEN_TUNING.analysis),
        },
      }),
    );

    let parsed: any;
    try {
      parsed = zAnalysis.parse(safeJsonParse(response.text || ''));
    } catch (e) {
      logger.error({ err: e, responseText: response.text?.slice(0, 500) }, '[ai.generateAnalysis] schema validation failed');
      throw new Error('AI analysis failed to produce valid JSON');
    }

    const rubric = getRubric(presentationMode);
    const scoresByKey = collectScoresByKey(rubric, parsed);
    const agg = aggregateScores(rubric, scoresByKey, { noVideo });

    const sectionByKey = (k: string) => agg.sections.find((s) => s.key === k);
    const reportSec = rubric.sections.find((s) => s.key === 'report')!;
    const contentSec = rubric.sections.find((s) => s.key === 'content')!;
    const perfSec = rubric.sections.find((s) => s.key === 'performance')!;
    const qaSec = rubric.sections.find((s) => s.key === 'qa')!;

    const performanceAgg = sectionByKey('performance');
    const performanceSkipped = performanceAgg?.skipped ?? noVideo;

    // qaScore (0-100) đến từ section 'qa' do AI chấm theo criteria.
    const qaScore = agg.qaScore;

    return {
      presentationMode,
      overallScore: agg.overallScore,
      report: {
        score: sectionByKey('report')?.score ?? 0,
        criteria: buildSectionCriteria(reportSec, parsed.report?.criteria),
        strengths: cleanFeedback(parsed.report?.strengths),
        improvements: cleanFeedback(parsed.report?.improvements),
        suggestions: cleanFeedback(parsed.report?.suggestions),
      },
      content: {
        score: sectionByKey('content')?.score ?? 0,
        criteria: buildSectionCriteria(contentSec, parsed.content?.criteria),
        strengths: cleanFeedback(parsed.content?.strengths),
        suggestions: cleanFeedback(parsed.content?.suggestions),
      },
      performance: {
        score: performanceSkipped ? null : (performanceAgg?.score ?? null),
        skipped: performanceSkipped,
        criteria: buildSectionCriteria(perfSec, parsed.performance?.criteria),
        metrics: normalizeMetrics(parsed.performance?.metrics, mediaAnalysis),
        strengths: cleanFeedback(parsed.performance?.strengths),
        suggestions: cleanFeedback(parsed.performance?.suggestions),
        overallComment: parsed.performance?.overallComment || '',
        ...(mediaAnalysis ? { mediaAnalysis } : {}),
      },
      qa: {
        score: sectionByKey('qa')?.score ?? 0,
        criteria: buildSectionCriteria(qaSec, parsed.qa?.criteria),
      },
      qaScore,
      selfCheck: parsed.selfCheck || '',
      extraction: {
        sourceType: extracted.sourceType,
        pagesOrSlides: extracted.pagesOrSlides,
        warnings: extracted.warnings,
        truncated,
        totalChars,
      },
    };
  }

  // ── B. Q&A generation with target-weakness + verify + dedup ──────────────

  static async generateQuestions(
    document: any,
    count: number,
    difficulty: string,
    presentationMode: PresentationMode = 'thesis_defense',
    latestAnalysis?: any,
    subjectContext?: SubjectContext,
    forcedLanguage?: 'vi' | 'en',
  ) {
    const extracted = await this.extractDocumentContent(document);
    // Không có text thật → chặn TRƯỚC khi gọi AI (tránh sinh câu "no content" và
    // tránh trừ credit cho tài liệu không đọc được). Báo lý do cụ thể cho người dùng.
    if (!extracted.plainText) {
      const reason = extracted.warnings[0] || 'Không trích xuất được nội dung văn bản từ tài liệu.';
      throw ApiError.badRequest(
        `${reason} Hãy dùng file có chữ chọn được (PDF/PPTX/TXT) — PDF scan hoặc ảnh, .ppt cũ sẽ không đọc được.`,
      );
    }
    const fullText = extracted.plainText;
    const textForVerify = fullText; // dùng full text để verify quote, không cắt.
    const textForPrompt = fullText.substring(0, MAX_DOC_CHARS);

    const weakAreas = extractWeakAreas(latestAnalysis);
    const categoriesEnum = QA_CATEGORIES[presentationMode] || QA_CATEGORIES.thesis_defense;

    // Mixed difficulty: tự chia tỷ lệ rồi gọi 1 lần với spec rõ ràng.
    const wantMixed = difficulty === 'mixed';
    const targetDistribution = wantMixed ? splitDifficulty(count) : null;

    const wantAsker = presentationMode === 'class_presentation';
    const askerInstruction = wantAsker
      ? `\nEACH question must include "asker": either "Bạn cùng lớp" or "Giảng viên". Aim for a roughly even split. ` +
        `"Bạn cùng lớp" questions are curious/clarifying (examples, "vì sao chọn cách này", real-world links). ` +
        `"Giảng viên" questions are sharper (assumptions, limitations, rigor, data sources). ` +
        `The "question" text MUST start directly with the actual question — do NOT prepend a speaker label such as "Giảng viên muốn hỏi," or "Bạn cùng lớp muốn hỏi,". Identify the speaker ONLY via the "asker" field, never inside the question text.`
      : '';

    const rolePrompt: Record<PresentationMode, string> = {
      thesis_defense: 'You are a thesis defense committee. Ask about academic justification, methodology, results, limitations, defense readiness.',
      class_presentation: 'You are a lecturer and classmates. Ask about explanations, data sources, examples, logical flow.',
      competition: 'You are competition judges. Ask sharp questions about feasibility, innovation, impact, competitors, deployment.',
    };

    const difficultyInstruction = wantMixed && targetDistribution
      ? `Generate exactly ${count} questions with this difficulty distribution: ${targetDistribution.easy} easy, ${targetDistribution.medium} medium, ${targetDistribution.hard} hard.`
      : `Generate exactly ${count} questions, all with difficulty="${difficulty}".`;

    const weakAreasBlock = weakAreas.length
      ? `\nWEAK AREAS detected by prior AI analysis (focus AT LEAST 60% of questions here):\n${weakAreas.map((w) => `- ${w.key ? `[${w.key}] ` : ''}${w.name} (score ${w.score}/10): ${w.note}`).join('\n')}\n`
      : '';

    const subjectBlock = buildSubjectPromptBlock(subjectContext);

    const languageRule = forcedLanguage
      ? `4. Write EVERY question in ${forcedLanguage === 'vi' ? 'Vietnamese' : 'English'}, regardless of the document language.`
      : '4. Each question must be in Vietnamese if the document is Vietnamese, English if English. Match document language.';

    const buildPrompt = (avoid: string[] = []) => `SYSTEM: ${rolePrompt[presentationMode] || rolePrompt.thesis_defense}
${difficultyInstruction}
${weakAreasBlock}${subjectBlock}${askerInstruction}
RULES:
1. EVERY question must include a "quote" field with EXACT VERBATIM text from the document (≥ 8 words). Copy character-for-character.
2. Do NOT paraphrase or summarize in the quote field.
3. Do not ask generic theory. Ask about limits, assumptions, data, choices, feasibility, or specific claims in the document.
${languageRule}
5. category MUST be one of: ${categoriesEnum.join(', ')}.
${avoid.length ? `6. AVOID these topics already covered: ${avoid.map((s) => `"${sanitizeForPrompt(s, 80)}"`).join(', ')}.` : ''}

Document:
"""
${textForPrompt}
"""`;

    const questionSchema = buildQuestionListSchema(presentationMode);

    const callModel = async (avoid: string[] = []) => {
      const resp = await withRetry(() =>
        genContent({
          model: QUESTION_MODEL,
          contents: buildPrompt(avoid),
          config: { responseMimeType: 'application/json', responseSchema: questionSchema as any, ...tuningFor(QUESTION_MODEL, GEN_TUNING.questions) },
        }),
      );
      try {
        return zQuestionList.parse(safeJsonParse(resp.text || '[]'));
      } catch (e) {
        logger.error({ err: e, responseText: resp.text?.slice(0, 500) }, '[ai.generateQuestions] schema validation failed');
        return [];
      }
    };

    // Lần 1.
    let candidates = await callModel();
    // Verify quote, dedup, normalize.
    let processed = processQuestions(candidates, textForVerify, categoriesEnum);

    // Nếu thiếu hoặc trùng nhiều, gọi bổ sung 1 lần với danh sách avoid.
    if (processed.length < count) {
      const avoid = processed.map((q) => q.question);
      const more = await callModel(avoid);
      processed = mergeUnique(processed, processQuestions(more, textForVerify, categoriesEnum), count);
    }

    // Cắt về đúng count nếu dư.
    processed = processed.slice(0, count);

    // Calibrate difficulty distribution nếu mixed lệch quá xa.
    if (wantMixed && targetDistribution && processed.length >= count) {
      processed = rebalanceDifficulty(processed, targetDistribution);
    }

    // Cân bằng asker ~50/50 cho class_presentation. Normalize TRƯỚC khi rebalance
    // để câu nào AI bỏ trống asker vẫn được rebalanceAskers nhìn thấy và cân.
    if (wantAsker) {
      processed = processed.map((q) => ({ ...q, asker: normalizeAsker(q.asker) }));
      processed = rebalanceAskers(processed);
    }

    return processed.map((q) => ({
      ...q,
      asker: wantAsker ? normalizeAsker(q.asker) : undefined,
      userAnswer: '',
      aiScore: 0,
      criteria: [],
      aiFeedback: '',
      betterAnswer: '',
    }));
  }

  // ── C. Answer grading (Q&A rubric + deterministic score) ─────────────────

  static async gradeAnswer(questionObj: any, answer: string, document?: any, feedbackLanguage: FeedbackLanguage = 'vi') {
    const fullText = document ? await this.extractTextFromFile(document) : '';
    const textContent = fullText.substring(0, MAX_GRADE_DOC_CHARS);

    const safeQuote = sanitizeForPrompt(questionObj?.quote || '', 800);
    const safeQuestion = sanitizeForPrompt(questionObj?.question || '', 500);
    const safeAnswer = sanitizeForPrompt(answer, 4000);

    const qaRubricBlock = renderQaRubricBlock();

    const prompt = `You are an AI presentation examiner grading a student's answer.

Student document:
"""
${textContent}
"""

Document quote: "${safeQuote}"
Question: "${safeQuestion}"
Student answer: "${safeAnswer}"

Score EACH criterion 0-10 against the closest anchor and return {key, evidence, reasoning, score}:
${qaRubricBlock}

${buildFeedbackStyleBlock(feedbackLanguage)}

Return JSON matching the provided schema. Do NOT return an overall score — the system computes it.`;

    const response = await withRetry(() =>
      genContent({
        model: GRADING_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: gradeAnswerResponseSchema as any,
          ...tuningFor(GRADING_MODEL, GEN_TUNING.grade),
        },
      }),
    );

    try {
      const parsed = zGradeAnswer.parse(safeJsonParse(response.text || '{}'));
      const { aiScore, criteria } = buildQaCriteriaScore(parsed.criteria);
      return { aiScore, criteria, aiFeedback: parsed.aiFeedback, betterAnswer: parsed.betterAnswer };
    } catch (e) {
      logger.error({ err: e, responseText: response.text?.slice(0, 500) }, '[ai.gradeAnswer] schema validation failed');
      throw new Error('AI grading failed to produce valid JSON');
    }
  }

  // ── C2. Spoken answer grading (Mock Defense): audio → transcript + content + delivery ──

  static async evaluateSpokenAnswer(
    audio: Buffer,
    mimeType: string,
    questionObj: any,
    document: any | null,
    language: 'vi' | 'en',
  ) {
    const hasDocument = !!document;
    const fullText = hasDocument ? await this.extractTextFromFile(document) : '';
    const textContent = fullText.substring(0, MAX_GRADE_DOC_CHARS);

    const safeQuestion = sanitizeForPrompt(questionObj?.question || '', 500);
    const answerLanguage = language === 'vi' ? 'Vietnamese' : 'English';

    const qaRubricBlock = renderQaRubricBlock();

    // Buổi luyện nói (english_speaking) KHÔNG có tài liệu: đổi persona sang huấn luyện
    // viên tiếng Anh và diễn giải lại tiêu chí "evidence" (vốn là "bám tài liệu", 25%)
    // thành "ví dụ cụ thể + bám chủ đề" — nếu không, 25% điểm luôn bị dìm vì không có
    // tài liệu để dẫn chứng.
    const personaLine = hasDocument
      ? "You are a thesis defense committee member grading a student's SPOKEN answer (audio attached)."
      : "You are an English speaking coach grading a student's SPOKEN practice answer (audio attached).";
    const documentBlock = hasDocument
      ? `Student document (context):\n"""\n${textContent}\n"""\n\n`
      : 'There is NO source document — this is an open speaking-practice answer.\n\n';
    const evidenceRule = hasDocument
      ? ''
      : `\nNOTE: There is no document. For the "evidence" criterion, judge the use of concrete examples, specifics, and relevance to the question/topic — do NOT penalize the student for not citing a document.\n`;

    const prompt = `${personaLine}

${documentBlock}Question asked: "${safeQuestion}"
The student was asked to answer in ${answerLanguage}.

TASKS:
1. FIRST decide whether the audio actually contains intelligible spoken words. If it is silent, only background noise, or you cannot clearly hear speech, set "noSpeechDetected"=true, "transcript"="", and EVERY criterion score to 0. NEVER invent, guess, or infer an answer from the question or document context — transcribe ONLY what is actually spoken.
2. If speech IS present, set "noSpeechDetected"=false and "transcript": transcribe the audio VERBATIM. KEEP filler words and hesitations (ơ, à, ừm, uh, um...) — do NOT clean them up.
3. Score EACH criterion 0-10 on the CONTENT of the answer against the closest anchor, return {key, evidence, reasoning, score}:
${qaRubricBlock}${evidenceRule}
4. "delivery": judge HOW the student spoke based on the audio itself:
   - fillerWords: how many filler words/hesitations, with examples.
   - pace: too fast / too slow / good, estimate words-per-minute.
   - lengthAssessment: too short / adequate / rambling.
   - confidence: hesitant or assured, based on voice.
5. "aiFeedback": overall feedback on the answer. "betterAnswer": a model answer in ${answerLanguage}.

${buildFeedbackStyleBlock(language)}

Do NOT return an overall score — the system computes it.`;

    // Thử model chính trước; nếu vẫn lỗi (vd 503 "high demand" kéo dài) sau khi đã
    // retry, hạ xuống model dự phòng ổn định hơn để buổi chấm không "chết" theo model.
    const mediaModels = [MEDIA_MODEL, MEDIA_FALLBACK_MODEL].filter(
      (m, i, a) => m && a.indexOf(m) === i,
    );
    let response: Awaited<ReturnType<typeof genContent>> | undefined;
    let lastErr: unknown;
    for (let i = 0; i < mediaModels.length; i++) {
      const model = mediaModels[i];
      const isLast = i === mediaModels.length - 1;
      try {
        response = await withRetry(
          () =>
            genContent({
              model,
              contents: [
                { inlineData: { mimeType, data: audio.toString('base64') } },
                { text: prompt },
              ],
              config: {
                responseMimeType: 'application/json',
                responseSchema: spokenAnswerResponseSchema as any,
                temperature: GEN_TUNING.spoken.temperature,
                // thinkingLevel gate theo năng lực model — gửi cho model không hỗ trợ
                // (vd 2.5-flash) là 400 INVALID_ARGUMENT chết cả lượt chấm.
                ...(supportsThinkingLevel(model) ? { thinkingConfig: GEN_TUNING.spoken.thinkingConfig } : {}),
              },
            }),
          // Còn model dự phòng phía sau → fail nhanh (1 retry) để chuyển sang ngay;
          // model cuối → retry đầy đủ (mặc định) để chịu được spike tạm thời.
          isLast ? {} : { retries: 1 },
        );
        break;
      } catch (err) {
        lastErr = err;
        logger.warn(
          { model, err: err instanceof Error ? err.message : String(err) },
          '[ai.evaluateSpokenAnswer] media model failed, trying next',
        );
      }
    }
    if (!response) throw lastErr;

    try {
      const parsed = zSpokenAnswer.parse(safeJsonParse(response.text || '{}'));

      // Chống Gemini "bịa" transcript cho audio im lặng/không có giọng (đã thấy: 90s im
      // lặng → transcript hoàn hảo 7.4/10). Nếu model báo không có giọng, HOẶC transcript
      // rỗng (mà điểm > 0 là mâu thuẫn bất khả) → ép điểm 0, KHÔNG tin điểm model tự chấm.
      const noSpeech = parsed.noSpeechDetected || parsed.transcript.trim() === '';
      if (noSpeech) {
        const { criteria } = buildQaCriteriaScore([]); // tất cả tiêu chí = 0
        const msg =
          language === 'vi'
            ? 'Không phát hiện giọng nói rõ ràng trong bản ghi. Hãy kiểm tra micro và trả lời lại.'
            : 'No intelligible speech was detected in the recording. Please check your microphone and try again.';
        return {
          transcript: '',
          aiScore: 0,
          criteria,
          aiFeedback: msg,
          betterAnswer: parsed.betterAnswer || '',
          delivery: {
            fillerWords: language === 'vi' ? 'Không có âm thanh để đánh giá.' : 'No audio to assess.',
            pace: '',
            lengthAssessment:
              language === 'vi' ? 'Không phát hiện giọng nói.' : 'No speech detected.',
            confidence: '',
          },
        };
      }

      const { aiScore, criteria } = buildQaCriteriaScore(parsed.criteria);
      return {
        transcript: parsed.transcript,
        aiScore,
        criteria,
        aiFeedback: parsed.aiFeedback,
        betterAnswer: parsed.betterAnswer,
        delivery: parsed.delivery,
      };
    } catch (e) {
      logger.error({ err: e, responseText: response.text?.slice(0, 500) }, '[ai.evaluateSpokenAnswer] schema validation failed');
      throw new Error('AI spoken grading failed to produce valid JSON');
    }
  }

  // ── C3. Follow-up question (Mock Defense multi-turn) ─────────────────────────
  // Sinh MỘT câu đào sâu dựa trên lịch sử hội thoại + điểm yếu của câu trả lời vừa
  // rồi. Giữ ràng buộc grounded-in-document (quote verbatim) + rubric như
  // generateQuestions, nhưng KHÔNG đổi chữ ký generateQuestions (đang dùng chung).
  static async generateFollowUpQuestion(
    history: { question: string; asker?: string; transcript?: string }[],
    lastAnswerTranscript: string,
    gradingSignals: { criteria?: { label?: string; name?: string; score: number }[]; aiFeedback?: string },
    document: any | null,
    subjectContext?: SubjectContext,
    language: 'vi' | 'en' = 'vi',
  ): Promise<{ quote: string; quoteVerified: boolean; question: string; difficulty: 'easy' | 'medium' | 'hard'; category: string }> {
    const extracted = document ? await this.extractDocumentContent(document) : { plainText: '', warnings: [], sourceType: 'text', pagesOrSlides: 0 } as any;
    const fullText = extracted.plainText || '';
    const textForVerify = fullText;
    const textForPrompt = fullText.substring(0, MAX_DOC_CHARS);

    const categories = QA_CATEGORIES.class_presentation;
    const prompt = buildFollowUpPrompt({
      history,
      lastTranscript: lastAnswerTranscript,
      weakCriteria: extractWeakCriteria(gradingSignals.criteria || []),
      aiFeedback: gradingSignals.aiFeedback || '',
      documentText: textForPrompt,
      subjectBlock: buildSubjectPromptBlock(subjectContext),
      categories,
      language,
    });

    const resp = await withRetry(() =>
      genContent({
        model: QUESTION_MODEL,
        contents: prompt,
        config: { responseMimeType: 'application/json', responseSchema: followUpQuestionSchema as any, ...tuningFor(QUESTION_MODEL, GEN_TUNING.questions) },
      }),
    );

    try {
      const parsed = zFollowUpQuestion.parse(safeJsonParse(resp.text || '{}'));
      const category = categories.includes(parsed.category as any) ? parsed.category : categories[0];
      return {
        quote: parsed.quote || '',
        quoteVerified: verifyQuote(textForVerify, parsed.quote),
        question: stripSpeakerPrefix(parsed.question),
        difficulty: parsed.difficulty,
        category,
      };
    } catch (e) {
      logger.error({ err: e, responseText: resp.text?.slice(0, 500) }, '[ai.generateFollowUpQuestion] schema validation failed');
      throw new Error('AI follow-up generation failed to produce valid JSON');
    }
  }

  // ── Phân tích tiến bộ sâu cho Dashboard (summary đã ẩn nội dung tài liệu gốc) ──
  static async generateProgressInsight(
    summary: string,
  ): Promise<{ overview: string; actions: { title: string; detail: string }[]; roadmap: string }> {
    const prompt = `Bạn là huấn luyện viên kỹ năng thuyết trình & phản biện cho sinh viên đại học Việt Nam.
Dưới đây là dữ liệu luyện tập gần đây của một sinh viên trên nền tảng ThesisCore
(điểm thang 0-10; các nguồn: phân tích tài liệu, Q&A phản biện, Mock Defense nói, luyện nói tiếng Anh):

${sanitizeForPrompt(summary)}

Hãy trả JSON đúng schema với:
- "overview": 2-3 câu nhận xét tổng quan về xu hướng (tiến bộ/chững lại/không đều), giọng khích lệ nhưng thẳng thắn.
- "actions": 3-5 hành động cải thiện CỤ THỂ, ưu tiên điểm yếu lặp lại, mỗi hành động nói rõ luyện bằng tính năng nào (Q&A phản biện / Mock Defense / Luyện nói tiếng Anh / cải thiện tài liệu rồi phân tích lại).
- "roadmap": lộ trình ngắn 1-2 tuần tới, 2-3 câu.
Viết hoàn toàn bằng tiếng Việt.`;

    const resp = await withRetry(() =>
      genContent({
        model: GRADING_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: progressInsightResponseSchema as any,
          temperature: GEN_TUNING.analysis.temperature,
          // thinkingLevel gate theo năng lực model — gửi cho model không hỗ trợ
          // (vd 2.5-flash) là 400 INVALID_ARGUMENT, chết cả lượt phân tích.
          ...(supportsThinkingLevel(GRADING_MODEL) ? { thinkingConfig: GEN_TUNING.analysis.thinkingConfig } : {}),
        },
      }),
    );

    try {
      const parsed = zProgressInsight.parse(safeJsonParse(resp.text || '{}'));
      if (!parsed.overview.trim() || parsed.actions.length === 0) {
        throw new Error('AI progress insight trả nội dung rỗng');
      }
      return parsed;
    } catch (e) {
      logger.error({ err: e, responseText: resp.text?.slice(0, 500) }, '[ai.generateProgressInsight] schema validation failed');
      throw new Error('AI không tạo được phân tích tiến bộ hợp lệ');
    }
  }

  // ── C3. Speaking practice questions (Luyện nói tiếng Anh theo chủ đề) ──────
  // Không có tài liệu: câu hỏi bám vào CHỦ ĐỀ + chuyên ngành, luôn bằng tiếng Anh.
  // Trả về cùng shape với generateQuestions để tái dùng nguyên flow Mock Defense.
  static async generateSpeakingQuestions(
    topic: string,
    specializationLabel: string,
    level: string,
    count: number,
  ): Promise<{ question: string; difficulty: 'easy' | 'medium' | 'hard'; category: string; asker: string }[]> {
    const safeTopic = sanitizeForPrompt(topic, 200);
    const safeSpec = sanitizeForPrompt(specializationLabel, 100);
    const categories = QA_CATEGORIES.class_presentation;

    const prompt = `SYSTEM: You are an English presentation coach for Vietnamese university students. Generate ${count} SPOKEN practice questions for this practice topic.

PRACTICE TOPIC: "${safeTopic}"
FIELD OF STUDY: ${safeSpec}
STUDENT LEVEL: ${level || 'Intermediate'}

RULES:
1. Write ALL questions in English. The student will ANSWER out loud in English.
2. Questions must be answerable WITHOUT any specific document — they practice the skill in the topic (e.g. opening a presentation, describing a chart, defending a decision) applied to the student's field.
3. Keep each question 1-2 sentences, natural spoken style, concrete enough to answer in 60-90 seconds.
4. Order from easier to harder. difficulty MUST be one of: easy, medium, hard.
5. category MUST be one of: ${categories.join(', ')}.`;

    const response = await withRetry(() =>
      genContent({
        model: QUESTION_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: speakingQuestionListSchema as any,
          ...tuningFor(QUESTION_MODEL, GEN_TUNING.questions),
        },
      }),
    );

    try {
      const parsed = zSpeakingQuestionList.parse(safeJsonParse(response.text || '[]'));
      return parsed.slice(0, count).map((q) => ({
        question: stripSpeakerPrefix(q.question),
        difficulty: q.difficulty,
        category: categories.includes(q.category as any) ? q.category : categories[0],
        asker: 'Giảng viên',
      }));
    } catch (e) {
      logger.error({ err: e, responseText: response.text?.slice(0, 500) }, '[ai.generateSpeakingQuestions] schema validation failed');
      throw new Error('AI speaking question generation failed to produce valid JSON');
    }
  }

  // ── D. English vocabulary + phrases from document ─────────────────────────

  static async generateEnglishFromDocument(
    documentText: string,
  ): Promise<{ vocabulary: VocabEntry[]; phrases: PhraseEntry[] }> {
    if (documentText.trim().length < 200) {
      throw new Error('Tài liệu không đủ nội dung chữ để sinh từ vựng');
    }

    const safeText = documentText.substring(0, MAX_DOC_CHARS);

    const prompt = `Bạn là chuyên gia ngôn ngữ học tiếng Anh học thuật. Hãy phân tích nội dung tài liệu sau và sinh ra:
1. 15-20 từ vựng tiếng Anh TRỰC TIẾP liên quan đến nội dung tài liệu (thuật ngữ, từ chuyên ngành, từ quan trọng xuất hiện trong tài liệu).
2. 8-10 mẫu câu tiếng Anh TRỰC TIẾP liên quan đến nội dung tài liệu.

YÊU CẦU:
- "word", "example", "english": viết bằng tiếng Anh.
- "meaning" (nghĩa của từ), "usage" (cách dùng), "situation" (ngữ cảnh), "vietnamese" (dịch câu mẫu): viết bằng tiếng Việt.
- AI tự quyết định "level" (basic/intermediate/advanced) cho mỗi từ dựa trên độ khó.
- "phonetic": phiên âm IPA của từ.
- Ưu tiên từ và câu có trong tài liệu, không sinh từ vựng chung chung không liên quan.

Nội dung tài liệu:
"""
${safeText}
"""

Trả JSON khớp schema được cung cấp.`;

    const response = await withRetry(() =>
      genContent({
        model: QUESTION_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: englishSetResponseSchema as any,
        },
      }),
    );

    try {
      return zEnglishSet.parse(safeJsonParse(response.text || '{}'));
    } catch (e) {
      logger.error({ err: e, responseText: response.text?.slice(0, 500) }, '[ai.generateEnglishFromDocument] schema validation failed');
      throw new Error('AI English generation failed to produce valid JSON');
    }
  }
}

// ── Internal helpers Q&A ─────────────────────────────────────────────────────

function extractWeakAreas(analysis: any): { key: string; name: string; score: number; note: string }[] {
  if (!analysis) return [];
  const sections = ['report', 'content', 'performance', 'qa'];
  const weak: { key: string; name: string; score: number; note: string }[] = [];
  for (const sec of sections) {
    const criteria = analysis[sec]?.criteria || [];
    for (const c of criteria) {
      const score10 = Math.round(toNumber(c.score) / 10); // criteria stored 0-100
      if (score10 <= 5) {
        weak.push({ key: c.key || '', name: c.name || 'Unnamed criterion', score: score10, note: c.note || c.sublabel || '' });
      }
    }
  }
  return weak.sort((a, b) => a.score - b.score).slice(0, 6);
}

function normalizeDifficulty(value: unknown): QuestionDifficulty {
  return value === 'easy' || value === 'medium' || value === 'hard' ? value : 'medium';
}

function splitDifficulty(count: number) {
  if (count <= 0) return { easy: 0, medium: 0, hard: 0 };
  // Với count nhỏ, ép tổng = count (tránh easy+hard>count khi round + Math.max(1,…)
  // làm prompt tự mâu thuẫn, vd count=1 nhưng yêu cầu "1 easy + 1 hard").
  if (count === 1) return { easy: 0, medium: 1, hard: 0 };
  if (count === 2) return { easy: 1, medium: 0, hard: 1 };
  // 30/40/30 — với count>=3, easy+hard ≈ 0.6·count ≤ count nên medium luôn ≥ 0.
  const easy = Math.max(1, Math.round(count * 0.3));
  const hard = Math.max(1, Math.round(count * 0.3));
  const medium = count - easy - hard;
  return { easy, medium, hard };
}

type Asker = 'Giảng viên' | 'Bạn cùng lớp';
function normalizeAsker(value: unknown): Asker {
  return value === 'Giảng viên' ? 'Giảng viên' : 'Bạn cùng lớp';
}

// Cân bằng ~50/50 asker bằng cách lật nhãn các câu dư (không tái sinh).
function rebalanceAskers<T extends { asker?: Asker }>(questions: T[]): T[] {
  const target = Math.floor(questions.length / 2);
  let lecturers = questions.filter((q) => q.asker === 'Giảng viên').length;
  for (const q of questions) {
    if (lecturers > target && q.asker === 'Giảng viên') { q.asker = 'Bạn cùng lớp'; lecturers--; }
    else if (lecturers < target && q.asker === 'Bạn cùng lớp') { q.asker = 'Giảng viên'; lecturers++; }
  }
  return questions;
}

// AI thỉnh thoảng nhét tiền tố người nói vào đầu câu hỏi ("Giảng viên muốn hỏi, …")
// lệch với field asker. Cắt tiền tố đó đi, người hỏi chỉ thể hiện qua asker.
function stripSpeakerPrefix(question: string): string {
  const stripped = question.replace(
    /^\s*(?:Giảng viên|Bạn cùng lớp)\s+(?:muốn hỏi|xin hỏi|hỏi|đặt câu hỏi|thắc mắc)\s*[,:]?\s*/iu,
    '',
  );
  if (stripped === question) return question.trim();
  const trimmed = stripped.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : question.trim();
}

function processQuestions(
  raw: { quote?: string; question: string; difficulty: QuestionDifficulty; category: string; asker?: Asker }[],
  documentText: string,
  allowedCategories: readonly string[],
) {
  const seen: typeof raw = [];
  for (const q of raw) {
    if (!q?.question || typeof q.question !== 'string') continue;
    // Dedup theo similarity > 0.7 (token-level Jaccard).
    if (seen.some((s) => questionSimilarity(s.question, q.question) > 0.7)) continue;
    seen.push(q);
  }

  return seen.map((q) => {
    const quoteVerified = verifyQuote(documentText, q.quote);
    const category = allowedCategories.includes(q.category) ? q.category : allowedCategories[0];
    return {
      quote: q.quote || '',
      quoteVerified,
      question: stripSpeakerPrefix(q.question),
      difficulty: normalizeDifficulty(q.difficulty),
      category,
      asker: q.asker ? normalizeAsker(q.asker) : undefined,
    };
  });
}

function mergeUnique<T extends { question: string }>(a: T[], b: T[], max: number): T[] {
  const merged = [...a];
  for (const item of b) {
    if (merged.length >= max) break;
    if (merged.some((x) => questionSimilarity(x.question, item.question) > 0.7)) continue;
    merged.push(item);
  }
  return merged;
}

function rebalanceDifficulty<T extends { difficulty: QuestionDifficulty }>(
  questions: T[],
  target: { easy: number; medium: number; hard: number },
): T[] {
  const buckets = { easy: [] as T[], medium: [] as T[], hard: [] as T[] };
  for (const q of questions) buckets[q.difficulty].push(q);

  // Nếu thừa loại nào, gán xuống loại đang thiếu (heuristic nhẹ — không tái sinh).
  const result: T[] = [];
  (['easy', 'medium', 'hard'] as QuestionDifficulty[]).forEach((d) => {
    while (buckets[d].length > target[d]) {
      const moved = buckets[d].pop()!;
      // Gán sang loại nào còn thiếu nhất.
      const needs = (['easy', 'medium', 'hard'] as QuestionDifficulty[])
        .map((k) => ({ k, gap: target[k] - buckets[k].length }))
        .filter((x) => x.gap > 0)
        .sort((a, b) => b.gap - a.gap);
      if (needs.length > 0) {
        moved.difficulty = needs[0].k;
        buckets[needs[0].k].push(moved);
      } else {
        // Không còn loại thiếu — drop.
      }
    }
  });

  for (const d of ['easy', 'medium', 'hard'] as QuestionDifficulty[]) {
    result.push(...buckets[d]);
  }
  return result;
}
