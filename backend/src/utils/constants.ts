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

export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;
