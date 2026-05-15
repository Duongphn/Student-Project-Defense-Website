export const FILE_TYPES = {
  ppt: ['.ppt', '.pptx'],
  pdf: ['.pdf'],
  video: ['.mp4', '.avi', '.mov'],
  outline: ['.txt', '.doc', '.docx'],
} as const;

export const ALLOWED_EXTENSIONS = [
  ...FILE_TYPES.ppt,
  ...FILE_TYPES.pdf,
  ...FILE_TYPES.video,
  ...FILE_TYPES.outline,
];

export const ENGLISH_LEVELS = ['basic', 'intermediate', 'advanced'] as const;

export const QA_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export const ANALYSIS_WEIGHTS = {
  report: 0.4,
  content: 0.25,
  performance: 0.2,
  qa: 0.15,
} as const;
