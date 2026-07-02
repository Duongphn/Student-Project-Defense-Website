/**
 * ThesisCore design tokens & static data — ported from prototype/data.jsx.
 *
 * The TWO core skills are the product's spine:
 *   present  (Thuyết trình) → how you deliver: content, structure, slide, voice, timing
 *   rebuttal (Phản biện)    → how you answer Q&A: accuracy, reasoning, composure, focus
 *
 * Only static copy lives here. Live numbers come from the API.
 */
import {
  Presentation, MessageCircle, Brain, Mic, Target, Shield, Check, LayoutGrid,
  Image as ImageIcon, Timer, Sparkles, ArrowRight, Award, Users, Smile, TrendingUp,
  Upload, FileText, Calendar, Flame, ChevronLeft, ChevronRight, Lightbulb, Send,
  type LucideIcon,
} from 'lucide-react';

export type PresentationMode = 'thesis_defense' | 'class_presentation';
export type SkillId = 'present' | 'rebuttal';

/** Map prototype icon names → lucide components (used by TC primitives). */
export const iconMap: Record<string, LucideIcon> = {
  presentation: Presentation,
  message: MessageCircle,
  brain: Brain,
  mic: Mic,
  target: Target,
  shield: Shield,
  check: Check,
  layout: LayoutGrid,
  image: ImageIcon,
  timer: Timer,
  spark: Sparkles,
  arrow: ArrowRight,
  award: Award,
  users: Users,
  smile: Smile,
  trend: TrendingUp,
  upload: Upload,
  file: FileText,
  calendar: Calendar,
  flame: Flame,
  chevleft: ChevronLeft,
  chevr: ChevronRight,
  lightbulb: Lightbulb,
  send: Send,
};

export interface SkillCriterion { key: string; name: string; icon: string }
export interface SkillDef {
  id: SkillId;
  name: string;
  short: string;
  icon: string;
  blurb: string;
  accent: string;
  ring1: string;
  ring2: string;
  soft: string;
  chipFg: string;
  glow: string;
  criteria: SkillCriterion[];
}

export const SKILLS: Record<SkillId, SkillDef> = {
  present: {
    id: 'present', name: 'Thuyết trình', short: 'Thuyết trình', icon: 'presentation',
    blurb: 'Cách bạn truyền đạt: nội dung, cấu trúc, slide, giọng nói và thời gian.',
    accent: '#2563EB', ring1: '#2563EB', ring2: '#6366F1', soft: '#EFF6FF', chipFg: '#1D4ED8',
    glow: 'rgba(37,99,235,.30)',
    criteria: [
      { key: 'content', name: 'Nội dung & thông điệp', icon: 'brain' },
      { key: 'structure', name: 'Cấu trúc & mạch dẫn dắt', icon: 'layout' },
      { key: 'slide', name: 'Chất lượng slide', icon: 'image' },
      { key: 'voice', name: 'Giọng nói & ngôn ngữ cơ thể', icon: 'mic' },
      { key: 'timing', name: 'Quản lý thời gian', icon: 'timer' },
    ],
  },
  rebuttal: {
    id: 'rebuttal', name: 'Phản biện', short: 'Phản biện', icon: 'message',
    blurb: 'Cách bạn trả lời câu hỏi phản biện: độ chính xác, lập luận và sự bình tĩnh.',
    accent: '#7C3AED', ring1: '#7C3AED', ring2: '#DB2777', soft: '#FAF5FF', chipFg: '#6D28D9',
    glow: 'rgba(124,58,237,.30)',
    criteria: [
      { key: 'accuracy', name: 'Độ chính xác & chiều sâu', icon: 'target' },
      { key: 'reasoning', name: 'Lập luận & bảo vệ quan điểm', icon: 'brain' },
      { key: 'composure', name: 'Bình tĩnh khi bị chất vấn', icon: 'shield' },
      { key: 'coverage', name: 'Bám sát & đúng trọng tâm', icon: 'check' },
    ],
  },
};
export const SKILL_ORDER: SkillId[] = ['present', 'rebuttal'];

export interface SessionTypeDef {
  id: PresentationMode;
  name: string;
  short: string;
  icon: string;
  blurb: string;
  examples: string[];
  qaPersona: string;
  qaPersonaDesc: string;
}

/** Live app has 3 modes; the prototype's two contexts map onto them. */
export const SESSION_TYPES: Record<PresentationMode, SessionTypeDef> = {
  thesis_defense: {
    id: 'thesis_defense', name: 'Bảo vệ đồ án', short: 'Đồ án', icon: 'award',
    blurb: 'Luận văn, đồ án tốt nghiệp, báo cáo nghiên cứu trước hội đồng.',
    examples: ['Đồ án tốt nghiệp', 'Luận văn thạc sĩ', 'Báo cáo NCKH', 'Bảo vệ thực tập'],
    qaPersona: 'Hội đồng phản biện',
    qaPersonaDesc: 'AI đóng vai thành viên hội đồng đặt câu hỏi học thuật, phản biện.',
  },
  class_presentation: {
    id: 'class_presentation', name: 'Thuyết trình trên lớp', short: 'Thuyết trình', icon: 'presentation',
    blurb: 'Bài tập nhóm, seminar, present cá nhân hoặc nhóm trên lớp.',
    examples: ['Thuyết trình nhóm', 'Seminar môn học', 'Present cá nhân', 'Pitch lớp học'],
    qaPersona: 'Câu hỏi từ lớp',
    qaPersonaDesc: 'AI đóng vai bạn học & giảng viên đặt câu hỏi đời thường, dễ tiếp cận.',
  },
};

export interface ModeTheme {
  accent: string; accent2: string;
  gradient: string; heroGradient: string;
  soft: string; chipBg: string; chipFg: string;
  ring1: string; ring2: string; glow: string;
}

/**
 * Accent theme per mode. distinct=false (default) → unified brand blue→purple
 * for every context, per the project brief.
 */
export function getModeTheme(mode: PresentationMode | undefined, distinct = false): ModeTheme {
  const brand: ModeTheme = {
    accent: '#2563EB', accent2: '#7C3AED',
    gradient: 'linear-gradient(135deg,#2563EB 0%,#7C3AED 100%)',
    heroGradient: 'linear-gradient(120deg,#1D4ED8 0%,#6D28D9 48%,#DB2777 100%)',
    soft: '#EFF6FF', chipBg: '#EFF6FF', chipFg: '#1D4ED8',
    ring1: '#2563EB', ring2: '#7C3AED', glow: 'rgba(37,99,235,.30)',
  };
  if (!distinct) return brand;
  if (mode === 'class_presentation') {
    return {
      accent: '#EA580C', accent2: '#F97316',
      gradient: 'linear-gradient(135deg,#FB923C 0%,#EA580C 100%)',
      heroGradient: 'linear-gradient(135deg,#EA580C 0%,#F97316 50%,#DB2777 100%)',
      soft: '#FFF7ED', chipBg: '#FFEDD5', chipFg: '#C2410C',
      ring1: '#FB923C', ring2: '#EA580C', glow: 'rgba(234,88,12,.28)',
    };
  }
  return {
    accent: '#2563EB', accent2: '#4F46E5',
    gradient: 'linear-gradient(135deg,#2563EB 0%,#4F46E5 100%)',
    heroGradient: 'linear-gradient(135deg,#1D4ED8 0%,#2563EB 50%,#4338CA 100%)',
    soft: '#EFF6FF', chipBg: '#EFF6FF', chipFg: '#1D4ED8',
    ring1: '#2563EB', ring2: '#4F46E5', glow: 'rgba(37,99,235,.30)',
  };
}

/** Deterministic sub-criterion scores anchored to a skill's overall score (0-10). */
export function subScores(base: number, criteria: SkillCriterion[], seed: number) {
  return criteria.map((c, i) => {
    const delta = ((seed + i * 7) % 13) / 10 - 0.6; // -0.6..+0.6
    let s = Math.round((base + delta) * 10) / 10;
    s = Math.max(5.5, Math.min(9.7, s));
    return { ...c, score: s };
  });
}

/** Verdict band from an overall 0-10 score. */
export function verdictBand(score: number): string {
  if (score >= 8.5) return 'Xuất sắc';
  if (score >= 7) return 'Khá';
  if (score >= 5.5) return 'Trung bình';
  return 'Cần cải thiện';
}

/** Verdict band → colors for session cards (score bar, status pill, left border). */
export function verdictColor(score: number): { bar: string; pillBg: string; pillFg: string; border: string } {
  if (score >= 8.5) return { bar: '#16A34A', pillBg: '#F0FDF4', pillFg: '#15803D', border: '#16A34A' };
  if (score >= 7)   return { bar: '#2563EB', pillBg: '#EFF6FF', pillFg: '#1D4ED8', border: '#2563EB' };
  if (score >= 5.5) return { bar: '#D97706', pillBg: '#FFFBEB', pillFg: '#B45309', border: '#D97706' };
  return { bar: '#DC2626', pillBg: '#FEF2F2', pillFg: '#DC2626', border: '#DC2626' };
}

/** Soft accent palette for dashboard stat tiles (icon chip background / foreground). */
export interface TileAccent { bg: string; fg: string }
export const TILE_ACCENTS: Record<string, TileAccent> = {
  amber:  { bg: '#FFFBEB', fg: '#B45309' },
  blue:   { bg: '#EFF6FF', fg: '#1D4ED8' },
  indigo: { bg: '#EEF2FF', fg: '#4338CA' },
  teal:   { bg: '#F0FDFA', fg: '#0F766E' },
  orange: { bg: '#FFF7ED', fg: '#C2410C' },
};
