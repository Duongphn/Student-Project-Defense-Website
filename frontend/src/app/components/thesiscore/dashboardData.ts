/**
 * Pure data-derivation helpers for the student Dashboard.
 * No React / JSX — turns the sessions list into chart / sparkline / delta inputs.
 */
export interface SessionLike {
  _id: string;
  title: string;
  type: string;
  createdAt: string;
  fileCount: number;
  present: number;       // 0-10; 0 = slide chưa phân tích
  rebuttal: number;      // 0-10; chỉ có nghĩa khi hasQAPractice
  overall: number;       // 0-10
  hasQAPractice: boolean;
  verdict?: string;
}

export interface TrendPoint {
  idx: number;
  label: string;                  // short x-axis label, e.g. "B1"
  dateMs: number;
  present: number | null;         // null → no presentation score that session
  rebuttal: number | null;        // null → no Q&A that session
  overall: number;
}

export type SkillKey = 'present' | 'rebuttal';

const toMs = (d: string): number => {
  const t = Date.parse(d);
  return Number.isNaN(t) ? 0 : t;
};

const byCreatedAtAsc = (a: SessionLike, b: SessionLike) => toMs(a.createdAt) - toMs(b.createdAt);

/** Sessions oldest→newest, shaped for the progress chart. */
export function buildTrend(sessions: SessionLike[]): TrendPoint[] {
  return [...sessions].sort(byCreatedAtAsc).map((s, i) => ({
    idx: i,
    label: `B${i + 1}`,
    dateMs: toMs(s.createdAt),
    present: s.present > 0 ? s.present : null,
    rebuttal: s.hasQAPractice ? s.rebuttal : null,
    overall: s.overall,
  }));
}

/** Chronological scores for one skill, only sessions that actually scored it. */
export function skillSeries(sessions: SessionLike[], skill: SkillKey): number[] {
  return [...sessions]
    .sort(byCreatedAtAsc)
    .filter((s) => (skill === 'present' ? s.present > 0 : s.hasQAPractice))
    .map((s) => (skill === 'present' ? s.present : s.rebuttal));
}

/** Latest value in a series (0 if empty). */
export const seriesNow = (series: number[]): number => (series.length ? series[series.length - 1] : 0);

/** Latest minus previous, rounded to 1 dp (0 if fewer than 2 points). */
export function seriesDelta(series: number[]): number {
  if (series.length < 2) return 0;
  return Math.round((series[series.length - 1] - series[series.length - 2]) * 10) / 10;
}

/** Vietnamese "x ago" label from an ISO date string. */
export function relativeDay(iso: string, nowMs: number = Date.now()): string {
  const ms = toMs(iso);
  if (!ms) return '';
  const days = Math.floor((nowMs - ms) / 86_400_000);
  if (days <= 0) return 'Hôm nay';
  if (days === 1) return 'Hôm qua';
  if (days < 30) return `${days} ngày trước`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} tháng trước`;
  return `${Math.floor(months / 12)} năm trước`;
}
