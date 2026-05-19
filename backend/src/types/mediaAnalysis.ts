export type MediaAnalysisLanguage = 'vi' | 'en' | 'mixed' | 'unknown';

export interface MediaSpeechAnalysis {
  speakingSpeedWpm?: number;
  pauseRate?: string;
  fillerWordCount?: number;
  fillerWords?: string[];
  pronunciationComment?: string;
  voiceVariationComment?: string;
}

export interface MediaVisualAnalysis {
  facePresenceRate?: number;
  postureStability?: string;
  gestureLevel?: string;
  lightingQuality?: string;
  bodyLanguageComment?: string;
}

export interface MediaGazeAnalysis {
  eyeContactRate?: number;
  lookAwayEvents?: number;
  attentionConsistency?: string;
  confidence?: number;
  limitations?: string[];
}

export interface MediaAnalysisResult {
  source: 'video_upload';
  languageDetected: MediaAnalysisLanguage;
  transcript?: string;
  transcriptSummary?: string;
  transcriptConfidence?: number;
  durationEstimateSeconds?: number;
  speech?: MediaSpeechAnalysis;
  visual?: MediaVisualAnalysis;
  gaze?: MediaGazeAnalysis;
  warnings: string[];
}
