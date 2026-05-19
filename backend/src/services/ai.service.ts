import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { DocumentTextExtractor, ExtractedDocumentContent } from './documentTextExtractor.service';
import { MediaAnalysisService } from './mediaAnalysis.service';
import { MediaAnalysisResult } from '../types/mediaAnalysis';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

type PresentationMode = 'thesis_defense' | 'class_presentation' | 'competition';
type QuestionDifficulty = 'easy' | 'medium' | 'hard';

const SECTION_WEIGHTS: Record<PresentationMode, { report: number; content: number; performance: number; qaScore: number }> = {
  thesis_defense: { report: 40, content: 25, performance: 20, qaScore: 15 },
  class_presentation: { report: 35, content: 25, performance: 20, qaScore: 20 },
  competition: { report: 30, content: 25, performance: 20, qaScore: 25 },
};

function clampScore(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeOverallScore(value: unknown): number {
  const score = toNumber(value);
  return clampScore(score > 10 ? score / 10 : score, 0, 10);
}

function normalizeDisplayScore(value: unknown, weightedMax?: number): number {
  const score = toNumber(value);

  if (weightedMax && score > 10 && score <= weightedMax) {
    return Math.round(clampScore((score / weightedMax) * 100, 0, 100));
  }

  if (score <= 10) {
    return Math.round(clampScore(score * 10, 0, 100));
  }

  return Math.round(clampScore(score, 0, 100));
}

function normalizeCriteriaScores(criteria: any[] = []) {
  return criteria.map((criterion) => ({
    ...criterion,
    score: normalizeDisplayScore(criterion?.score),
  }));
}

function percentMetric(value?: number): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return `${Math.round(clampScore(value, 0, 1) * 100)}%`;
}

function normalizeMetricValue(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value.trim() : 'N/A';
}

function buildMediaMetricFallbacks(mediaAnalysis?: MediaAnalysisResult) {
  if (!mediaAnalysis) return {};

  const speech = mediaAnalysis.speech;
  const visual = mediaAnalysis.visual;
  const gaze = mediaAnalysis.gaze;
  const fillerWords = speech?.fillerWords?.length ? ` (${speech.fillerWords.join(', ')})` : '';

  return {
    speakingSpeed: speech?.speakingSpeedWpm !== undefined ? `${Math.round(speech.speakingSpeedWpm)} WPM` : undefined,
    pauseRate: speech?.pauseRate,
    fillerWords: speech?.fillerWordCount !== undefined ? `${speech.fillerWordCount}${fillerWords}` : undefined,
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

function normalizePerformanceMetrics(metrics: any = {}, mediaAnalysis?: MediaAnalysisResult) {
  const mediaFallbacks = buildMediaMetricFallbacks(mediaAnalysis) as Record<string, string | undefined>;
  const keys = [
    'speakingSpeed',
    'pauseRate',
    'fillerWords',
    'pronunciation',
    'bodyLanguage',
    'voiceVariation',
    'eyeContact',
    'facePresence',
    'lightingQuality',
    'gestureLevel',
    'attentionConsistency',
  ];

  return keys.reduce<Record<string, string>>((result, key) => {
    result[key] = normalizeMetricValue(mediaFallbacks[key] || metrics?.[key]);
    return result;
  }, {});
}

function buildMediaEvidence(mediaAnalysis?: MediaAnalysisResult): string {
  if (!mediaAnalysis) {
    return 'No uploaded video media analysis is available.';
  }

  return JSON.stringify(
    {
      languageDetected: mediaAnalysis.languageDetected,
      transcriptSummary: mediaAnalysis.transcriptSummary,
      transcriptConfidence: mediaAnalysis.transcriptConfidence,
      durationEstimateSeconds: mediaAnalysis.durationEstimateSeconds,
      transcript: mediaAnalysis.transcript?.substring(0, 60000),
      speech: mediaAnalysis.speech,
      visual: mediaAnalysis.visual,
      gaze: mediaAnalysis.gaze,
      warnings: mediaAnalysis.warnings,
    },
    null,
    2
  );
}

function normalizeAnalysisPayload(parsed: any, presentationMode: PresentationMode, mediaAnalysis?: MediaAnalysisResult) {
  const weights = SECTION_WEIGHTS[presentationMode] || SECTION_WEIGHTS.thesis_defense;

  return {
    ...parsed,
    overallScore: normalizeOverallScore(parsed?.overallScore),
    report: {
      ...parsed?.report,
      score: normalizeDisplayScore(parsed?.report?.score, weights.report),
      criteria: normalizeCriteriaScores(parsed?.report?.criteria),
    },
    content: {
      ...parsed?.content,
      score: normalizeDisplayScore(parsed?.content?.score, weights.content),
      criteria: normalizeCriteriaScores(parsed?.content?.criteria),
    },
    performance: {
      ...parsed?.performance,
      score: normalizeDisplayScore(parsed?.performance?.score, weights.performance),
      criteria: normalizeCriteriaScores(parsed?.performance?.criteria),
      metrics: normalizePerformanceMetrics(parsed?.performance?.metrics, mediaAnalysis),
      ...(mediaAnalysis ? { mediaAnalysis } : {}),
    },
    qaScore: normalizeDisplayScore(parsed?.qaScore, weights.qaScore),
  };
}

function normalizeQuestionDifficulty(value: unknown): QuestionDifficulty {
  if (value === 'easy' || value === 'medium' || value === 'hard') {
    return value;
  }

  return 'medium';
}

export class AIService {
  static async extractTextFromFile(fileUrl: string, type: string): Promise<string> {
    const extracted = await this.extractDocumentContent(fileUrl, type);
    return extracted.plainText || extracted.warnings.join('\n') || `No text content is available for ${type}.`;
  }

  static async extractDocumentContent(fileUrl: string, type: string): Promise<ExtractedDocumentContent> {
    return DocumentTextExtractor.extract(fileUrl, type);
  }

  private static getRubricByMode(presentationMode: PresentationMode): string {
    const rubrics: Record<PresentationMode, string> = {
      thesis_defense: `- Report quality (40%): research problem, literature review, logical argument, methodology, data analysis, discussion/results, recommendation/conclusion, structure, referencing, academic language.
- Presentation content (25%): academic vocabulary, clarity of explanation, logical structure, answer/content relevance, argument strength, critical thinking.
- Presentation performance (20%): only assess from transcript/video/metrics when available; otherwise mark N/A and score cautiously from the prepared structure.
- Q&A defense (15%): if no Q&A answer is available, score 0.`,
      class_presentation: `- Content (35%): accuracy, depth, evidence, alignment with class assignment requirements.
- Presentation structure (25%): opening-body-closing, logical flow, transitions, time allocation.
- Slide & visual (20%): design, layout, amount of text, charts/visuals when extractable.
- Delivery (20%): clarity, confidence, interaction; if no video/transcript exists, evaluate only the prepared material.`,
      competition: `- Idea & solution (30%): creativity, feasibility, impact, problem-solution fit.
- Persuasion (25%): storytelling, hook, differentiation, call-to-action.
- Slide & demo (20%): visual impact, demo/prototype evidence when mentioned.
- Delivery & Q&A (25%): energy, handling objections, market/competitor/deployment readiness.`,
    };

    return rubrics[presentationMode] || rubrics.thesis_defense;
  }

  private static getAnalysisModeContext(presentationMode: PresentationMode): string {
    const contexts: Record<PresentationMode, string> = {
      thesis_defense: 'This is a thesis/project defense document. Evaluate academic rigor, methodology, results, limitations, and defense readiness.',
      class_presentation: 'This is a class presentation document. Evaluate correctness, class-presentation structure, evidence, slide clarity, and ability to explain to lecturers/classmates.',
      competition: 'This is a competition pitch document. Evaluate creativity, persuasiveness, feasibility, impact, demo readiness, and judge Q&A readiness.',
    };

    return contexts[presentationMode] || contexts.thesis_defense;
  }

  private static getAnalysisFocus(sourceType: string, presentationMode: PresentationMode): string {
    const modeContext = this.getAnalysisModeContext(presentationMode);

    if (sourceType === 'pptx') {
      return `${modeContext}
The file is PPTX. Prioritize slide structure, flow, clarity, depth, vocabulary, and speaker notes if available. Do not judge visual design when the extracted text contains no visual data.`;
    }

    if (sourceType === 'pdf') {
      return `${modeContext}
The file is PDF. Prioritize argument quality, evidence, structure, results/conclusions, references if present, and language fit for the selected presentation mode.`;
    }

    if (sourceType === 'docx' || sourceType === 'txt') {
      return `${modeContext}
The file is an outline/script. Evaluate the planned speaking structure, transitions, evidence, and missing slide/demo/report details.`;
    }

    if (sourceType === 'video') {
      return `${modeContext}
The file is an uploaded presentation video. Use media evidence when available for transcript, speech, visual presentation, and eye-contact estimates. Treat gaze as an estimate with confidence/limitations, not a precise biometric measurement.`;
    }

    return `${modeContext}
This format may not have complete extracted text. Only evaluate the extracted text and clearly state extraction limits.`;
  }

  static async generateAnalysis(document: any, presentationMode: PresentationMode = 'thesis_defense') {
    const extracted = await this.extractDocumentContent(document.fileUrl, document.type);
    const mediaAnalysis = await MediaAnalysisService.analyzeVideoUpload(document);
    const textContent = extracted.plainText || extracted.warnings.join('\n') || 'No document text could be extracted.';
    const analysisFocus = this.getAnalysisFocus(extracted.sourceType, presentationMode);
    const rubric = this.getRubricByMode(presentationMode);
    const mediaEvidence = buildMediaEvidence(mediaAnalysis);

    const prompt = `CRITICAL SYSTEM INSTRUCTION:
1. Use only information present in the attached document text and uploaded video media evidence.
2. Do not invent external facts, data, terms, or theory if they are not in the document.
3. If information is missing, explicitly say "The document does not mention this" and score accordingly.
4. If extraction or media warnings exist, reflect those limits and do not behave as if images/video were fully inspected.
5. Gaze/eye-contact fields are estimates only. Include confidence and limitations when available.

FILE CONTEXT:
- File name: ${document.name}
- Upload type: ${document.type}
- Extracted content type: ${extracted.sourceType}
- Extracted pages/slides: ${extracted.pagesOrSlides}
- Extraction warnings: ${extracted.warnings.length > 0 ? extracted.warnings.join(' | ') : 'None'}
- Media analysis warnings: ${mediaAnalysis?.warnings?.length ? mediaAnalysis.warnings.join(' | ') : 'None'}
- Presentation mode: ${presentationMode}

EVALUATION FOCUS:
${analysisFocus}

MODE-SPECIFIC RUBRIC:
${rubric}

Document content:
"""
${textContent.substring(0, 150000)}
"""

Uploaded video media evidence:
"""
${mediaEvidence}
"""

Return only valid JSON with this exact shape:
{
  "presentationMode": "${presentationMode}",
  "overallScore": number,
  "report": {
    "score": number,
    "criteria": [
      { "name": "Research problem / Core problem", "score": number, "sublabel": "Short note" },
      { "name": "Evidence / Literature / Data", "score": number, "sublabel": "Short note" },
      { "name": "Method / Approach", "score": number, "sublabel": "Short note" },
      { "name": "Analysis / Feasibility", "score": number, "sublabel": "Short note" },
      { "name": "Results / Impact", "score": number, "sublabel": "Short note" },
      { "name": "Conclusion / Call to action", "score": number, "sublabel": "Short note" }
    ],
    "strengths": [string],
    "improvements": [string],
    "suggestions": [string]
  },
  "content": {
    "score": number,
    "criteria": [
      { "name": "Clarity", "score": number, "level": "Excellent|Good|Average|Weak", "note": "Comment" },
      { "name": "Structure", "score": number, "level": "Excellent|Good|Average|Weak", "note": "Comment" },
      { "name": "Depth", "score": number, "level": "Excellent|Good|Average|Weak", "note": "Comment" },
      { "name": "Audience fit", "score": number, "level": "Excellent|Good|Average|Weak", "note": "Comment" }
    ],
    "strengths": [string],
    "suggestions": [string]
  },
  "performance": {
    "score": number,
    "criteria": [
      { "name": "Prepared delivery structure", "score": number, "sublabel": "Short note" },
      { "name": "Visual/script readiness", "score": number, "sublabel": "Short note" }
    ],
    "metrics": {
      "speakingSpeed": "N/A",
      "pauseRate": "N/A",
      "fillerWords": "N/A",
      "pronunciation": "N/A",
      "bodyLanguage": "N/A",
      "voiceVariation": "N/A",
      "eyeContact": "N/A",
      "facePresence": "N/A",
      "lightingQuality": "N/A",
      "gestureLevel": "N/A",
      "attentionConsistency": "N/A"
    },
    "mediaAnalysis": ${mediaAnalysis ? JSON.stringify(mediaAnalysis) : 'null'},
    "strengths": [string],
    "suggestions": [string],
    "overallComment": "Overall comment"
  },
  "qaScore": number,
  "extraction": {
    "sourceType": "${extracted.sourceType}",
    "pagesOrSlides": ${extracted.pagesOrSlides},
    "warnings": ${JSON.stringify(extracted.warnings)}
  }
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const resultText = response.text || '';
    try {
      const parsed = normalizeAnalysisPayload(JSON.parse(resultText), presentationMode, mediaAnalysis);
      return {
        ...parsed,
        presentationMode,
        extraction: {
          sourceType: extracted.sourceType,
          pagesOrSlides: extracted.pagesOrSlides,
          warnings: extracted.warnings,
        },
      };
    } catch (e) {
      console.error('Parse JSON failed for generateAnalysis:', e, resultText);
      throw new Error('AI analysis failed to produce valid JSON');
    }
  }

  static async generateQuestions(
    document: any,
    count: number,
    difficulty: string,
    presentationMode: PresentationMode = 'thesis_defense'
  ) {
    const textContent = document ? await this.extractTextFromFile(document.fileUrl, document.type) : 'No content.';
    const rolePrompt: Record<PresentationMode, string> = {
      thesis_defense: 'You are a thesis defense committee. Ask about academic justification, methodology, results, limitations, and defense readiness.',
      class_presentation: 'You are a lecturer and classmates asking questions after a class presentation. Ask about explanations, data sources, examples, and logical flow.',
      competition: 'You are competition judges. Ask sharp questions about feasibility, innovation, impact, competitors, deployment, and growth plan.',
    };

    const prompt = `SYSTEM: ${rolePrompt[presentationMode] || rolePrompt.thesis_defense}
Task: Generate ${count} challenging questions. Difficulty: ${difficulty}.

RULES:
1. Every question must be grounded in a concrete quote from the document.
2. Do not ask generic theory. Ask about limits, assumptions, data, choices, feasibility, or claims found in the document.

Document:
"""
${textContent.substring(0, 150000)}
"""

Return only a JSON array:
[
  {
    "quote": "Exact quote from the student's document",
    "question": "Question",
    "difficulty": "${difficulty}",
    "category": "Category"
  }
]`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    try {
      const qList = JSON.parse(response.text || '[]');
      return qList.map((q: any) => ({
        ...q,
        difficulty: normalizeQuestionDifficulty(q?.difficulty),
        userAnswer: '',
        aiScore: 0,
        criteria: [],
        aiFeedback: '',
        betterAnswer: '',
      }));
    } catch (e) {
      console.error('Parse JSON failed for generateQuestions:', e, response.text);
      throw new Error('AI question generation failed to produce valid JSON');
    }
  }

  static async gradeAnswer(questionObj: any, answer: string, document?: any) {
    const textContent = document ? await this.extractTextFromFile(document.fileUrl, document.type) : '';

    const prompt = `You are an AI presentation examiner grading a student's answer.
Student document:
"""
${textContent.substring(0, 50000)}
"""

Document quote: "${questionObj.quote}"
Question: "${questionObj.question}"
Student answer: "${answer}"

Evaluate the answer based on relevance, depth, clarity, and evidence grounded in the document. Return only valid JSON:
{
  "aiScore": number,
  "criteria": [
    { "key": "relevance", "label": "Độ liên quan", "sublabel": "Đúng trọng tâm câu hỏi", "score": number },
    { "key": "depth", "label": "Chiều sâu", "sublabel": "Phân tích chi tiết, có dẫn chứng", "score": number },
    { "key": "clarity", "label": "Rõ ràng", "sublabel": "Trình bày mạch lạc, dễ hiểu", "score": number },
    { "key": "evidence", "label": "Dẫn chứng", "sublabel": "Bám tài liệu và ví dụ cụ thể", "score": number }
  ],
  "aiFeedback": "Detailed feedback",
  "betterAnswer": "Suggested stronger answer"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        tools: [{ googleSearch: {} }],
      },
    });

    try {
      return JSON.parse(response.text || '{}');
    } catch (e) {
      console.error('Parse JSON failed for gradeAnswer:', e, response.text);
      throw new Error('AI grading failed to produce valid JSON');
    }
  }
}
