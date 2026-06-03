import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { DocumentTextExtractor, ExtractedDocumentContent } from './documentTextExtractor.service';
import { MediaAnalysisService } from './mediaAnalysis.service';
import { MediaAnalysisResult } from '../types/mediaAnalysis';
import {
  analysisResponseSchema,
  buildQuestionListSchema,
  englishSetResponseSchema,
  gradeAnswerResponseSchema,
  QA_CATEGORIES,
  PresentationMode,
  zAnalysis,
  zEnglishSet,
  zGradeAnswer,
  zQuestionList,
} from './ai.schemas';
import { sanitizeForPrompt, sanitizeListForPrompt } from '../utils/promptSanitize';
import { SubjectContext, buildSubjectPromptBlock } from '../config/subjects.config';
import { withRetry } from '../utils/retry';
import { questionSimilarity, verifyQuote } from '../utils/quoteVerify';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
const MODEL = 'gemini-2.5-flash';
const MAX_DOC_CHARS = 150_000;
const MAX_GRADE_DOC_CHARS = 50_000;

type QuestionDifficulty = 'easy' | 'medium' | 'hard';

const SECTION_WEIGHTS: Record<PresentationMode, { report: number; content: number; performance: number; qaScore: number }> = {
  thesis_defense: { report: 40, content: 25, performance: 20, qaScore: 15 },
  class_presentation: { report: 35, content: 25, performance: 20, qaScore: 20 },
  competition: { report: 30, content: 25, performance: 20, qaScore: 25 },
};

// ── Helpers thuần (không có "đoán thang điểm") ────────────────────────────────

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

// criterion.score: model trả 0-10 (theo spec prompt) → quy về 0-100 cho FE.
function criterionTo100(value: unknown): number {
  return Math.round(clamp(toNumber(value) * 10, 0, 100));
}

// section.score: model trả 0-100 thẳng → chỉ clamp.
function sectionTo100(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return Math.round(clamp(toNumber(value), 0, 100));
}

function normalizeCriteria(criteria: any[] = []) {
  return criteria.map((c) => ({ ...c, score: criterionTo100(c?.score) }));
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

// Tái phân bổ trọng số khi performance bị skip (no video).
// Trả về overallScore 0-10 dựa trên các section còn lại.
function computeOverallScore(
  sections: { score: number | null; weight: number }[],
): number {
  const usable = sections.filter((s) => s.score !== null && Number.isFinite(s.score));
  if (usable.length === 0) return 0;
  const totalWeight = usable.reduce((sum, s) => sum + s.weight, 0);
  if (totalWeight === 0) return 0;
  // section.score là 0-100, đưa về 0-10 bằng /10.
  const weightedSum = usable.reduce((sum, s) => sum + ((s.score as number) / 10) * s.weight, 0);
  return Math.round(clamp(weightedSum / totalWeight, 0, 10) * 10) / 10;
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

// ── Mode-specific text ────────────────────────────────────────────────────────

function getRubricByMode(mode: PresentationMode): string {
  const rubrics: Record<PresentationMode, string> = {
    thesis_defense: `- Report quality (40%): research problem, literature review, logical argument, methodology, data analysis, discussion/results, recommendation/conclusion, structure, referencing, academic language.
- Presentation content (25%): academic vocabulary, clarity of explanation, logical structure, answer/content relevance, argument strength, critical thinking.
- Presentation performance (20%): only assess from transcript/video/metrics when available; otherwise SET performance.skipped=true and performance.score=null.
- Q&A defense (15%): if no Q&A answer is available, score 0.`,
    class_presentation: `- Content (35%): accuracy, depth, evidence, alignment with class assignment requirements.
- Presentation structure (25%): opening-body-closing, logical flow, transitions, time allocation.
- Slide & visual (20%): design, layout, amount of text, charts/visuals when extractable.
- Delivery (20%): clarity, confidence, interaction; if no video/transcript exists, SET performance.skipped=true and performance.score=null.`,
    competition: `- Idea & solution (30%): creativity, feasibility, impact, problem-solution fit.
- Persuasion (25%): storytelling, hook, differentiation, call-to-action.
- Slide & demo (20%): visual impact, demo/prototype evidence when mentioned.
- Delivery & Q&A (25%): energy, handling objections; if no video, SET performance.skipped=true and performance.score=null.`,
  };
  return rubrics[mode] || rubrics.thesis_defense;
}

function getAnalysisFocus(sourceType: string, mode: PresentationMode): string {
  const modeCtx: Record<PresentationMode, string> = {
    thesis_defense: 'This is a thesis/project defense document. Evaluate academic rigor, methodology, results, limitations, and defense readiness.',
    class_presentation: 'This is a class presentation document. Evaluate correctness, class-presentation structure, evidence, slide clarity.',
    competition: 'This is a competition pitch document. Evaluate creativity, persuasiveness, feasibility, impact, demo readiness.',
  };
  const base = modeCtx[mode] || modeCtx.thesis_defense;

  if (sourceType === 'pptx') return `${base}\nThe file is PPTX. Prioritize slide structure, flow, clarity, depth, vocabulary, speaker notes.`;
  if (sourceType === 'pdf') return `${base}\nThe file is PDF. Prioritize argument quality, evidence, structure, results/conclusions, references.`;
  if (sourceType === 'docx' || sourceType === 'txt') return `${base}\nThe file is outline/script. Evaluate planned speaking structure, evidence, missing slide/demo details.`;
  if (sourceType === 'video') return `${base}\nThe file is video. Use media evidence for transcript, speech, visual presentation, eye-contact estimates.`;
  return `${base}\nFormat may have incomplete extracted text. Only evaluate extracted text and state extraction limits.`;
}

const SCORING_SCALE_INSTRUCTION = `SCORING SCALE (STRICT):
- Each criterion.score: integer 0-10. 0=missing, 3=poor, 5=acceptable, 7=good, 9=excellent, 10=outstanding.
- Each section.score (report/content/performance): integer 0-100. Compute as weighted average of its criteria scaled to 0-100.
- overallScore: number 0-10 (one decimal). Compute as weighted sum of section scores divided by 10.
- qaScore: integer 0-100. AI estimate of Q&A defense readiness based on document depth.
- DO NOT mix scales. DO NOT return scores above the stated maximum.`;

// ── AIService ─────────────────────────────────────────────────────────────────

export class AIService {
  static async extractTextFromFile(fileUrl: string, type: string): Promise<string> {
    const extracted = await this.extractDocumentContent(fileUrl, type);
    return extracted.plainText || extracted.warnings.join('\n') || `No text content is available for ${type}.`;
  }

  static async extractDocumentContent(fileUrl: string, type: string): Promise<ExtractedDocumentContent> {
    return DocumentTextExtractor.extract(fileUrl, type);
  }

  // ── A. Document analysis ─────────────────────────────────────────────────

  static async generateAnalysis(
    document: any,
    presentationMode: PresentationMode = 'thesis_defense',
    subjectContext?: SubjectContext,
  ) {
    const extracted = await this.extractDocumentContent(document.fileUrl, document.type);
    const mediaAnalysis = await MediaAnalysisService.analyzeVideoUpload(document);
    const fullText = extracted.plainText || extracted.warnings.join('\n') || 'No document text could be extracted.';

    const totalChars = fullText.length;
    const truncated = totalChars > MAX_DOC_CHARS;
    const textContent = truncated ? fullText.substring(0, MAX_DOC_CHARS) : fullText;
    const truncationNote = truncated
      ? `\n[Document truncated: showing first ${MAX_DOC_CHARS.toLocaleString()} of ${totalChars.toLocaleString()} chars. Mention this limitation in your evaluation.]`
      : '';

    const noVideo = !mediaAnalysis;
    const analysisFocus = getAnalysisFocus(extracted.sourceType, presentationMode);
    const rubric = getRubricByMode(presentationMode);
    const mediaEvidence = buildMediaEvidence(mediaAnalysis);
    const subjectBlock = buildSubjectPromptBlock(subjectContext);

    const safeName = sanitizeForPrompt(document.name, 200);
    const safeExtractionWarnings = sanitizeListForPrompt(extracted.warnings, 200).join(' | ') || 'None';
    const safeMediaWarnings = sanitizeListForPrompt(mediaAnalysis?.warnings || [], 200).join(' | ') || 'None';

    const prompt = `CRITICAL SYSTEM INSTRUCTION:
1. Use only information present in the attached document text and uploaded video media evidence.
2. Do not invent external facts, data, terms, or theory if they are not in the document.
3. If information is missing, explicitly say "The document does not mention this" and score accordingly.
4. If extraction or media warnings exist, reflect those limits.
5. Gaze/eye-contact fields are estimates only.
6. ${noVideo ? 'NO VIDEO uploaded — you MUST set performance.skipped=true and performance.score=null. Still fill criteria with notes about "no video evidence" but do not invent scores.' : 'Video evidence is provided — assess performance from media metrics.'}

${SCORING_SCALE_INSTRUCTION}

FILE CONTEXT:
- File name: ${safeName}
- Upload type: ${sanitizeForPrompt(document.type, 50)}
- Extracted content type: ${extracted.sourceType}
- Extracted pages/slides: ${extracted.pagesOrSlides}
- Extraction warnings: ${safeExtractionWarnings}
- Media analysis warnings: ${safeMediaWarnings}
- Presentation mode: ${presentationMode}

EVALUATION FOCUS:
${analysisFocus}

MODE-SPECIFIC RUBRIC:
${rubric}
${subjectBlock}
Document content:${truncationNote}
"""
${textContent}
"""

Uploaded video media evidence:
"""
${mediaEvidence}
"""

Return JSON matching the provided schema exactly. All criterion scores 0-10, section scores 0-100, overallScore 0-10.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: analysisResponseSchema as any,
        },
      }),
    );

    let parsed: any;
    try {
      parsed = zAnalysis.parse(safeJsonParse(response.text || ''));
    } catch (e) {
      console.error('[ai.generateAnalysis] schema validation failed', e, response.text?.slice(0, 500));
      throw new Error('AI analysis failed to produce valid JSON');
    }

    const weights = SECTION_WEIGHTS[presentationMode] || SECTION_WEIGHTS.thesis_defense;
    const reportScore = sectionTo100(parsed.report?.score) ?? 0;
    const contentScore = sectionTo100(parsed.content?.score) ?? 0;
    const performanceSkipped = noVideo || parsed.performance?.skipped === true || parsed.performance?.score === null;
    const performanceScore = performanceSkipped ? null : sectionTo100(parsed.performance?.score);
    const qaScore = sectionTo100(parsed.qaScore) ?? 0;

    const overallScore = computeOverallScore([
      { score: reportScore, weight: weights.report },
      { score: contentScore, weight: weights.content },
      { score: performanceScore, weight: weights.performance },
      { score: qaScore, weight: weights.qaScore },
    ]);

    return {
      presentationMode,
      overallScore,
      report: {
        ...parsed.report,
        score: reportScore,
        criteria: normalizeCriteria(parsed.report?.criteria),
      },
      content: {
        ...parsed.content,
        score: contentScore,
        criteria: normalizeCriteria(parsed.content?.criteria),
      },
      performance: {
        ...parsed.performance,
        score: performanceScore,
        skipped: performanceSkipped,
        criteria: normalizeCriteria(parsed.performance?.criteria),
        metrics: normalizeMetrics(parsed.performance?.metrics, mediaAnalysis),
        ...(mediaAnalysis ? { mediaAnalysis } : {}),
      },
      qaScore,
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
  ) {
    const extracted = await this.extractDocumentContent(document.fileUrl, document.type);
    const fullText = extracted.plainText || 'No content.';
    const textForVerify = fullText; // dùng full text để verify quote, không cắt.
    const textForPrompt = fullText.substring(0, MAX_DOC_CHARS);

    const weakAreas = extractWeakAreas(latestAnalysis);
    const categoriesEnum = QA_CATEGORIES[presentationMode] || QA_CATEGORIES.thesis_defense;

    // Mixed difficulty: tự chia tỷ lệ rồi gọi 1 lần với spec rõ ràng.
    const wantMixed = difficulty === 'mixed';
    const targetDistribution = wantMixed ? splitDifficulty(count) : null;

    const rolePrompt: Record<PresentationMode, string> = {
      thesis_defense: 'You are a thesis defense committee. Ask about academic justification, methodology, results, limitations, defense readiness.',
      class_presentation: 'You are a lecturer and classmates. Ask about explanations, data sources, examples, logical flow.',
      competition: 'You are competition judges. Ask sharp questions about feasibility, innovation, impact, competitors, deployment.',
    };

    const difficultyInstruction = wantMixed && targetDistribution
      ? `Generate exactly ${count} questions with this difficulty distribution: ${targetDistribution.easy} easy, ${targetDistribution.medium} medium, ${targetDistribution.hard} hard.`
      : `Generate exactly ${count} questions, all with difficulty="${difficulty}".`;

    const weakAreasBlock = weakAreas.length
      ? `\nWEAK AREAS detected by prior AI analysis (focus AT LEAST 60% of questions here):\n${weakAreas.map((w) => `- ${w.name} (score ${w.score}/10): ${w.note}`).join('\n')}\n`
      : '';

    const subjectBlock = buildSubjectPromptBlock(subjectContext);

    const buildPrompt = (avoid: string[] = []) => `SYSTEM: ${rolePrompt[presentationMode] || rolePrompt.thesis_defense}
${difficultyInstruction}
${weakAreasBlock}${subjectBlock}
RULES:
1. EVERY question must include a "quote" field with EXACT VERBATIM text from the document (≥ 8 words). Copy character-for-character.
2. Do NOT paraphrase or summarize in the quote field.
3. Do not ask generic theory. Ask about limits, assumptions, data, choices, feasibility, or specific claims in the document.
4. Each question must be in Vietnamese if the document is Vietnamese, English if English. Match document language.
5. category MUST be one of: ${categoriesEnum.join(', ')}.
${avoid.length ? `6. AVOID these topics already covered: ${avoid.map((s) => `"${sanitizeForPrompt(s, 80)}"`).join(', ')}.` : ''}

Document:
"""
${textForPrompt}
"""`;

    const questionSchema = buildQuestionListSchema(presentationMode);

    const callModel = async (avoid: string[] = []) => {
      const resp = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL,
          contents: buildPrompt(avoid),
          config: { responseMimeType: 'application/json', responseSchema: questionSchema as any },
        }),
      );
      try {
        return zQuestionList.parse(safeJsonParse(resp.text || '[]'));
      } catch (e) {
        console.error('[ai.generateQuestions] schema validation failed', e, resp.text?.slice(0, 500));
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

    return processed.map((q) => ({
      ...q,
      userAnswer: '',
      aiScore: 0,
      criteria: [],
      aiFeedback: '',
      betterAnswer: '',
    }));
  }

  // ── C. Answer grading (fix bug: bỏ googleSearch + responseSchema) ────────

  static async gradeAnswer(questionObj: any, answer: string, document?: any) {
    const fullText = document ? await this.extractTextFromFile(document.fileUrl, document.type) : '';
    const textContent = fullText.substring(0, MAX_GRADE_DOC_CHARS);

    const safeQuote = sanitizeForPrompt(questionObj?.quote || '', 800);
    const safeQuestion = sanitizeForPrompt(questionObj?.question || '', 500);
    const safeAnswer = sanitizeForPrompt(answer, 4000);

    const prompt = `You are an AI presentation examiner grading a student's answer.

SCORING (STRICT):
- Each criterion score: integer 0-100.
- aiScore: integer 0-10 (overall, weighted average of criteria divided by 10).

Student document:
"""
${textContent}
"""

Document quote: "${safeQuote}"
Question: "${safeQuestion}"
Student answer: "${safeAnswer}"

Evaluate the answer based on:
- relevance (Độ liên quan — Đúng trọng tâm câu hỏi)
- depth (Chiều sâu — Phân tích chi tiết, có dẫn chứng)
- clarity (Rõ ràng — Trình bày mạch lạc, dễ hiểu)
- evidence (Dẫn chứng — Bám tài liệu và ví dụ cụ thể)

Return JSON matching the provided schema. Feedback in Vietnamese.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: gradeAnswerResponseSchema as any,
        },
      }),
    );

    try {
      const parsed = zGradeAnswer.parse(safeJsonParse(response.text || '{}'));
      // Đảm bảo label tiếng Việt nếu model trả thiếu.
      const labelMap: Record<string, { label: string; sublabel: string }> = {
        relevance: { label: 'Độ liên quan', sublabel: 'Đúng trọng tâm câu hỏi' },
        depth: { label: 'Chiều sâu', sublabel: 'Phân tích chi tiết, có dẫn chứng' },
        clarity: { label: 'Rõ ràng', sublabel: 'Trình bày mạch lạc, dễ hiểu' },
        evidence: { label: 'Dẫn chứng', sublabel: 'Bám tài liệu và ví dụ cụ thể' },
      };
      return {
        aiScore: Math.round(clamp(toNumber(parsed.aiScore), 0, 10) * 10) / 10,
        criteria: parsed.criteria.map((c) => ({
          key: c.key,
          label: c.label || labelMap[c.key]?.label || c.key,
          sublabel: c.sublabel || labelMap[c.key]?.sublabel || '',
          score: Math.round(clamp(toNumber(c.score), 0, 100)),
        })),
        aiFeedback: parsed.aiFeedback,
        betterAnswer: parsed.betterAnswer,
      };
    } catch (e) {
      console.error('[ai.gradeAnswer] schema validation failed', e, response.text?.slice(0, 500));
      throw new Error('AI grading failed to produce valid JSON');
    }
  }

  // ── D. English vocabulary + phrases from document ─────────────────────────

  static async generateEnglishFromDocument(
    documentText: string,
  ): Promise<{ vocabulary: { word: string; phonetic: string; type: string; meaning: string; example: string; level: 'basic' | 'intermediate' | 'advanced' }[]; phrases: { english: string; vietnamese: string; usage: string; situation: string }[] }> {
    if (documentText.trim().length < 200) {
      throw new Error('Tài liệu không đủ nội dung chữ để sinh từ vựng');
    }

    const safeText = sanitizeForPrompt(documentText, MAX_DOC_CHARS);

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
      ai.models.generateContent({
        model: MODEL,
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
      console.error('[ai.generateEnglishFromDocument] schema validation failed', e, response.text?.slice(0, 500));
      throw new Error('AI English generation failed to produce valid JSON');
    }
  }
}

// ── Internal helpers Q&A ─────────────────────────────────────────────────────

function extractWeakAreas(analysis: any): { name: string; score: number; note: string }[] {
  if (!analysis) return [];
  const sections = ['report', 'content', 'performance'];
  const weak: { name: string; score: number; note: string }[] = [];

  for (const sec of sections) {
    const criteria = analysis[sec]?.criteria || [];
    for (const c of criteria) {
      // criterion.score được lưu trên thang 0-100 trong AnalysisResult; quy về 0-10.
      const score10 = Math.round(toNumber(c.score) / 10);
      if (score10 <= 5) {
        weak.push({
          name: c.name || 'Unnamed criterion',
          score: score10,
          note: c.note || c.sublabel || '',
        });
      }
    }
  }
  // Sắp xếp điểm thấp nhất trước, lấy top 6 để tránh prompt quá dài.
  return weak.sort((a, b) => a.score - b.score).slice(0, 6);
}

function normalizeDifficulty(value: unknown): QuestionDifficulty {
  return value === 'easy' || value === 'medium' || value === 'hard' ? value : 'medium';
}

function splitDifficulty(count: number) {
  // 30/40/30 nhưng round để tổng đúng count.
  const easy = Math.max(1, Math.round(count * 0.3));
  const hard = Math.max(1, Math.round(count * 0.3));
  const medium = Math.max(0, count - easy - hard);
  return { easy, medium, hard };
}

function processQuestions(
  raw: { quote?: string; question: string; difficulty: QuestionDifficulty; category: string }[],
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
      question: q.question.trim(),
      difficulty: normalizeDifficulty(q.difficulty),
      category,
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
