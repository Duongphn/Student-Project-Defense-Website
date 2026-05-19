import { MediaAnalysisLanguage, MediaAnalysisResult } from '../types/mediaAnalysis';

const VALID_LANGUAGES = new Set<MediaAnalysisLanguage>(['vi', 'en', 'mixed', 'unknown']);

function toFiniteNumber(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function clamp(value: unknown, min: number, max: number): number | undefined {
  const parsed = toFiniteNumber(value);
  if (parsed === undefined) return undefined;
  return Math.min(max, Math.max(min, parsed));
}

function normalizeRate(value: unknown): number | undefined {
  const parsed = toFiniteNumber(value);
  if (parsed === undefined) return undefined;
  return clamp(parsed > 1 ? parsed / 100 : parsed, 0, 1);
}

function normalizeString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function normalizeStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const normalized = value
    .map((item) => normalizeString(item))
    .filter((item): item is string => Boolean(item));
  return normalized.length > 0 ? normalized : undefined;
}

export function mapLanguageDetected(value: unknown): MediaAnalysisLanguage {
  if (typeof value !== 'string') return 'unknown';
  const normalized = value.trim().toLowerCase();

  if (VALID_LANGUAGES.has(normalized as MediaAnalysisLanguage)) {
    return normalized as MediaAnalysisLanguage;
  }

  if (normalized.includes('mixed') || normalized.includes('bilingual')) {
    return 'mixed';
  }

  const mentionsVietnamese = normalized.includes('vietnamese') || normalized.includes('tiếng việt') || normalized.includes('tieng viet');
  const mentionsEnglish = normalized.includes('english') || normalized.includes('tiếng anh') || normalized.includes('tieng anh');

  if (mentionsVietnamese && mentionsEnglish) {
    return 'mixed';
  }

  if (mentionsVietnamese) {
    return 'vi';
  }

  if (mentionsEnglish) {
    return 'en';
  }

  return 'unknown';
}

export function normalizeMediaAnalysisPayload(payload: unknown, fallbackWarnings: string[] = []): MediaAnalysisResult {
  const input = (payload && typeof payload === 'object' ? payload : {}) as Record<string, any>;
  const warnings = [
    ...fallbackWarnings,
    ...(normalizeStringArray(input.warnings) || []),
  ];

  const speechInput = input.speech && typeof input.speech === 'object' ? input.speech : {};
  const visualInput = input.visual && typeof input.visual === 'object' ? input.visual : {};
  const gazeInput = input.gaze && typeof input.gaze === 'object' ? input.gaze : {};

  return {
    source: 'video_upload',
    languageDetected: mapLanguageDetected(input.languageDetected),
    transcript: normalizeString(input.transcript),
    transcriptSummary: normalizeString(input.transcriptSummary),
    transcriptConfidence: clamp(input.transcriptConfidence, 0, 1),
    durationEstimateSeconds: clamp(input.durationEstimateSeconds, 0, 24 * 60 * 60),
    speech: {
      speakingSpeedWpm: clamp(speechInput.speakingSpeedWpm, 0, 400),
      pauseRate: normalizeString(speechInput.pauseRate),
      fillerWordCount: clamp(speechInput.fillerWordCount, 0, 10000),
      fillerWords: normalizeStringArray(speechInput.fillerWords),
      pronunciationComment: normalizeString(speechInput.pronunciationComment),
      voiceVariationComment: normalizeString(speechInput.voiceVariationComment),
    },
    visual: {
      facePresenceRate: normalizeRate(visualInput.facePresenceRate),
      postureStability: normalizeString(visualInput.postureStability),
      gestureLevel: normalizeString(visualInput.gestureLevel),
      lightingQuality: normalizeString(visualInput.lightingQuality),
      bodyLanguageComment: normalizeString(visualInput.bodyLanguageComment),
    },
    gaze: {
      eyeContactRate: normalizeRate(gazeInput.eyeContactRate),
      lookAwayEvents: clamp(gazeInput.lookAwayEvents, 0, 10000),
      attentionConsistency: normalizeString(gazeInput.attentionConsistency),
      confidence: clamp(gazeInput.confidence, 0, 1),
      limitations: normalizeStringArray(gazeInput.limitations),
    },
    warnings,
  };
}

export function createUnavailableMediaAnalysis(warnings: string[]): MediaAnalysisResult {
  return normalizeMediaAnalysisPayload(
    {
      languageDetected: 'unknown',
      warnings,
    },
    []
  );
}
