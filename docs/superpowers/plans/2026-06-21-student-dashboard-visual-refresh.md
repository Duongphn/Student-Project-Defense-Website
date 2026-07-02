# Student Dashboard Visual Refresh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refresh the student dashboard (`Dashboard.tsx`) into an "overview-first" layout — stat tiles, a real score-over-time chart, per-skill sparklines, and color-by-band session cards — within the existing blue→purple design language.

**Architecture:** Frontend-only. All visualizations are derived from data already loaded (`sessionAPI.list()` + `dashboardAPI.getStats()`); no backend or API changes. New presentational components live in `frontend/src/app/components/thesiscore/`; pure data-derivation lives in a single helper module. `Dashboard.tsx` is rewritten in one final assembly task to compose them.

**Tech Stack:** React 18 + TypeScript, Vite, inline-style components, `recharts@2.15.2` (already installed), existing ThesisCore primitives (`TCCard`, `ScoreRing`, `Chip`, `TCProgressBar`, `TCIcon`), responsive helpers (`fluid`/`fz`/`sp`/`usePhone`/`useCompact`), motion helpers (`Reveal`, `useCountUp`).

## Global Constraints

- **Frontend-only.** Do NOT modify backend, API client (`services/api.ts`), routing (`App.tsx`), or any schema.
- **Design language:** stay in the blue→purple ThesisCore palette; reuse existing primitives and CSS variables (`--tc-*`). Soft accent colors for tiles/bands are allowed (the codebase already uses green/red/orange accents).
- **Responsive:** never hardcode breakpoints in inline styles; use `fluid()`, `fz`, `sp` and grid `minmax(min(100%, Npx), 1fr)` / `minmax(0, …)` so nothing overflows at 360–375px. Use `usePhone()` / `useCompact()` for layout switches.
- **Focus rings:** any new focusable element uses CSS `outline`, never `box-shadow`.
- **Type gate (the project has NO frontend unit-test runner):** after every task run `npx tsc --noEmit` from `frontend/` — it MUST stay at exit 0 / zero errors (baseline is currently clean). This replaces a unit-test cycle for compile correctness; behavior is verified visually in the running app.
- **GitNexus (per CLAUDE.md):** run `gitnexus_impact` before editing `Dashboard` (Task 0); run `gitnexus_detect_changes` before the final commit (Task 7). Load these MCP tools via `ToolSearch` (`select:mcp__gitnexus__impact`, `select:mcp__gitnexus__detect_changes`).
- **Branch:** work on `feat/dashboard-visual-refresh` (already created; the spec is already committed there).
- **Commit trailer:** every commit message ends with these two lines:
  ```
  Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01QZiRxAQpXeAY31kVu26ism
  ```
  Task steps below show only the subject line; append this trailer to each.
- **Commands run from `frontend/`** unless stated otherwise.

---

## File Structure

| File | Responsibility |
|------|----------------|
| `src/app/components/thesiscore/dashboardData.ts` (new) | Pure helpers: `buildTrend`, `skillSeries`, `seriesNow`, `seriesDelta`, `relativeDay`; types `SessionLike`, `TrendPoint`, `SkillKey`. No React. |
| `src/app/components/thesiscore/tokens.ts` (modify) | Add `verdictColor(score)` and `TILE_ACCENTS`. Additive only. |
| `src/app/components/thesiscore/StatTile.tsx` (new) | One KPI tile (icon chip + value + label). |
| `src/app/components/thesiscore/Sparkline.tsx` (new) | Tiny hand-rolled SVG sparkline. |
| `src/app/components/thesiscore/ProgressChart.tsx` (new) | recharts area+line chart (overall + 2 skills) + goal footer bar. |
| `src/app/components/thesiscore/skillCards.tsx` (modify) | Add presentational `SkillSnapshot` (+ `SkillSnapshotDatum` type). Keep `SkillCard`/`SkillMini`. |
| `src/app/components/thesiscore/SessionCard.tsx` (new) | Upgraded session card (band color border/pill, score bar, relative date). |
| `src/app/components/Dashboard.tsx` (rewrite) | Compose the above in the overview-first layout. |

---

## Task 0: Pre-flight — refresh index & impact analysis

**Files:** none (analysis only).

- [ ] **Step 1: Refresh the GitNexus index** (it is stale per the post-commit hook).

Check whether embeddings exist, then analyze with the matching flag (from repo root):
```bash
cd "C:/Student Project Defense Website"
EMB=$(node -e "try{console.log(require('./.gitnexus/meta.json').stats?.embeddings ?? 0)}catch{console.log(0)}")
echo "embeddings: $EMB"
if [ "$EMB" -gt 0 ]; then npx gitnexus analyze --embeddings; else npx gitnexus analyze; fi
```
Expected: analyze completes; index now reflects the current commit.

- [ ] **Step 2: Run impact analysis on `Dashboard`.**

Load the tool, then call it:
```
ToolSearch: select:mcp__gitnexus__impact
gitnexus_impact({ target: "Dashboard", direction: "upstream" })
```
Expected: a blast-radius report. `Dashboard` is a top-level page rendered by `App.tsx` routing — direct importer is `App.tsx` (which we are NOT changing its contract: same `Dashboard({ onNavigate })` props). Report the risk level. If HIGH/CRITICAL, STOP and warn the user before continuing. Expected risk: LOW (leaf page, unchanged public props).

- [ ] **Step 3: Confirm props contract is preserved.** Note in the task output that the rewrite keeps `export function Dashboard({ onNavigate }: DashboardProps)` identical, so `App.tsx` is unaffected.

No commit (analysis only).

---

## Task 1: Foundation — data helpers + color tokens

**Files:**
- Create: `src/app/components/thesiscore/dashboardData.ts`
- Modify: `src/app/components/thesiscore/tokens.ts` (append at end)

**Interfaces:**
- Produces: `interface SessionLike { _id; title; type; createdAt; fileCount; present; rebuttal; overall; hasQAPractice; verdict? }`; `interface TrendPoint { idx; label; dateMs; present: number|null; rebuttal: number|null; overall }`; `type SkillKey = 'present'|'rebuttal'`; `buildTrend(sessions): TrendPoint[]`; `skillSeries(sessions, skill): number[]`; `seriesNow(series): number`; `seriesDelta(series): number`; `relativeDay(iso, nowMs?): string`; `verdictColor(score): { bar; pillBg; pillFg; border }`; `TILE_ACCENTS: Record<string,{bg;fg}>`.

- [ ] **Step 1: Create `dashboardData.ts`.**

```ts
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
```

- [ ] **Step 2: Append color tokens to `tokens.ts`** (after `verdictBand`, end of file). Thresholds match the existing `verdictBand` bands (8.5 / 7 / 5.5).

```ts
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
```

- [ ] **Step 3: Type-check.** Run: `npx tsc --noEmit` — Expected: PASS (0 errors).

- [ ] **Step 4: Commit.**
```bash
git add src/app/components/thesiscore/dashboardData.ts src/app/components/thesiscore/tokens.ts
git commit -m "feat(dashboard): add trend/skill helpers + verdict & tile color tokens"
```

---

## Task 2: `StatTile` component

**Files:** Create `src/app/components/thesiscore/StatTile.tsx`

**Interfaces:**
- Consumes: `TILE_ACCENTS` (Task 1), `TCCard`/`TCIcon` (primitives).
- Produces: `StatTile({ icon, label, value, sub?, accent? })` where `value: ReactNode` (lets the caller pass a `<CountUp/>` node) and `accent: keyof typeof TILE_ACCENTS`.

- [ ] **Step 1: Create the file.**
```tsx
import type { ReactNode } from 'react';
import { TCCard, TCIcon } from './primitives';
import { TILE_ACCENTS } from './tokens';

export interface StatTileProps {
  icon: string;
  label: string;
  value: ReactNode;                 // pre-formatted (often a <CountUp/> node)
  sub?: string;
  accent?: keyof typeof TILE_ACCENTS;
}

export function StatTile({ icon, label, value, sub, accent = 'blue' }: StatTileProps) {
  const a = TILE_ACCENTS[accent];
  return (
    <TCCard style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ width: 40, height: 40, borderRadius: 12, background: a.bg, color: a.fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        <TCIcon name={icon} size={20} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
          {value}
          {sub ? <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--tc-text-4)' }}> {sub}</span> : null}
        </div>
        <div style={{ fontSize: 12, color: 'var(--tc-text-4)', fontWeight: 600, marginTop: 2 }}>{label}</div>
      </div>
    </TCCard>
  );
}
```

- [ ] **Step 2: Type-check.** `npx tsc --noEmit` — Expected: PASS. (Visual verification happens at assembly, Task 7.)

- [ ] **Step 3: Commit.**
```bash
git add src/app/components/thesiscore/StatTile.tsx
git commit -m "feat(dashboard): StatTile KPI component"
```

---

## Task 3: `Sparkline` component

**Files:** Create `src/app/components/thesiscore/Sparkline.tsx`

**Interfaces:**
- Produces: `Sparkline({ data: number[], width?, height?, color?, max? })`. Renders nothing for empty data; a single dot for one point; an area+line for ≥2.

- [ ] **Step 1: Create the file.**
```tsx
export interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  max?: number;
}

export function Sparkline({ data, width = 120, height = 26, color = '#2563EB', max = 10 }: SparklineProps) {
  if (data.length === 0) return null;

  const clampY = (v: number) => {
    const y = height - (Math.max(0, Math.min(v, max)) / max) * height;
    return Math.max(2, Math.min(height - 2, y));
  };

  if (data.length === 1) {
    return (
      <svg width={width} height={height} aria-hidden="true" style={{ display: 'block' }}>
        <circle cx={width - 3} cy={clampY(data[0])} r={3} fill={color} />
      </svg>
    );
  }

  const stepX = width / (data.length - 1);
  const pts = data.map((v, i) => [i * stepX, clampY(v)] as const);
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const id = `spk-${color.replace('#', '')}`;
  const last = pts[pts.length - 1];

  return (
    <svg width={width} height={height} aria-hidden="true" style={{ display: 'block' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.18} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={2.5} fill={color} />
    </svg>
  );
}
```

- [ ] **Step 2: Type-check.** `npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 3: Commit.**
```bash
git add src/app/components/thesiscore/Sparkline.tsx
git commit -m "feat(dashboard): Sparkline SVG component"
```

---

## Task 4: `ProgressChart` component

**Files:** Create `src/app/components/thesiscore/ProgressChart.tsx`

**Interfaces:**
- Consumes: `TrendPoint` (Task 1), `TCCard`/`TCProgressBar` (primitives), `recharts`.
- Produces: `ProgressChart({ data: TrendPoint[], overallNow: number, goal?: number })`.

- [ ] **Step 1: Create the file.**
```tsx
import {
  ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import { TCCard, TCProgressBar } from './primitives';
import type { TrendPoint } from './dashboardData';

const LEGEND: Array<[string, string]> = [
  ['Tổng hợp', '#6D28D9'],
  ['Thuyết trình', '#2563EB'],
  ['Phản biện', '#DB2777'],
];

export function ProgressChart({ data, overallNow, goal = 9 }: { data: TrendPoint[]; overallNow: number; goal?: number }) {
  const single = data.length < 2;
  return (
    <TCCard style={{ padding: 22 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
        <h3 style={{ fontSize: 15, fontWeight: 800, margin: 0 }}>Tiến bộ theo buổi</h3>
        <span style={{ fontSize: 12, color: 'var(--tc-text-4)', fontWeight: 600 }}>Điểm qua {data.length} buổi</span>
      </div>

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 4 }}>
        {LEGEND.map(([label, c]) => (
          <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--tc-text-3)' }}>
            <span style={{ width: 9, height: 9, borderRadius: 3, background: c }} />
            {label}
          </span>
        ))}
      </div>

      <div style={{ height: 220, marginTop: 6 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <defs>
              <linearGradient id="ov-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7C3AED" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#2563EB" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F4" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 10]} ticks={[0, 2.5, 5, 7.5, 10]} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} width={34} />
            <Tooltip
              contentStyle={{ borderRadius: 12, border: '1px solid #E5E7EB', fontSize: 12, boxShadow: '0 8px 24px -8px rgba(0,0,0,.15)' }}
              formatter={(v: any, name: any) => [v == null ? '—' : v, name]}
            />
            <Area type="monotone" dataKey="overall" name="Tổng hợp" stroke="#6D28D9" strokeWidth={2.5} fill="url(#ov-fill)" dot={single ? { r: 4, fill: '#6D28D9' } : false} activeDot={{ r: 5 }} />
            <Line type="monotone" dataKey="present" name="Thuyết trình" stroke="#2563EB" strokeWidth={1.75} dot={false} connectNulls strokeDasharray="4 3" />
            <Line type="monotone" dataKey="rebuttal" name="Phản biện" stroke="#DB2777" strokeWidth={1.75} dot={false} connectNulls strokeDasharray="4 3" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {single ? (
        <p style={{ fontSize: 11.5, color: 'var(--tc-text-4)', margin: '6px 0 0', textAlign: 'center' }}>
          Luyện thêm buổi nữa để thấy đường xu hướng.
        </p>
      ) : null}

      <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--tc-border-soft)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--tc-text-3)', marginBottom: 7 }}>
          <span>Điểm tổng hợp <strong style={{ color: 'var(--tc-text-1)' }}>{overallNow}</strong>/10</span>
          <strong style={{ color: 'var(--tc-text-2)' }}>Mục tiêu {goal.toFixed(1)}</strong>
        </div>
        <TCProgressBar value={Math.min(100, (overallNow / goal) * 100)} height={9} />
      </div>
    </TCCard>
  );
}
```

- [ ] **Step 2: Type-check.** `npx tsc --noEmit` — Expected: PASS (recharts ships its own types; `skipLibCheck` is on).

- [ ] **Step 3: Commit.**
```bash
git add src/app/components/thesiscore/ProgressChart.tsx
git commit -m "feat(dashboard): ProgressChart (recharts) with goal footer"
```

---

## Task 5: `SkillSnapshot` (presentational)

**Files:** Modify `src/app/components/thesiscore/skillCards.tsx` (add at end; keep `SkillCard`/`SkillMini`).

**Interfaces:**
- Consumes: `SkillDef` (tokens), `ScoreRing`/`Chip`/`TCCard`/`TCIcon` (primitives), `Sparkline` (Task 3).
- Produces: `interface SkillSnapshotDatum { skill: SkillDef; now: number; delta: number; series: number[]; hasData: boolean }`; `SkillSnapshot({ items: SkillSnapshotDatum[] })`. Purely presentational — caller computes `now`/`delta`/`series`.

- [ ] **Step 1: Add imports at the top of `skillCards.tsx`** (the file currently imports `TCCard, ScoreRing, Chip, TCIcon` from `./primitives` and `SkillDef` from `./tokens`). Add:
```tsx
import { Sparkline } from './Sparkline';
```

- [ ] **Step 2: Append `SkillSnapshot` at the end of `skillCards.tsx`.**
```tsx
export interface SkillSnapshotDatum {
  skill: SkillDef;
  now: number;
  delta: number;
  series: number[];
  hasData: boolean;
}

export function SkillSnapshot({ items }: { items: SkillSnapshotDatum[] }) {
  return (
    <TCCard style={{ padding: 20 }}>
      <h3 style={{ fontSize: 15, fontWeight: 800, margin: '0 0 4px' }}>2 kỹ năng của bạn</h3>
      <p style={{ fontSize: 12, color: 'var(--tc-text-4)', margin: '0 0 16px' }}>Điểm mới nhất &amp; xu hướng</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {items.map(({ skill, now, delta, series, hasData }) => {
          const up = delta >= 0;
          return (
            <div key={skill.id} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <ScoreRing value={hasData ? now : 0} max={10} size={58} ring1={skill.ring1} ring2={skill.ring2} id={`snap-${skill.id}`} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
                  <div style={{ width: 22, height: 22, borderRadius: 7, background: skill.soft, color: skill.accent, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    <TCIcon name={skill.icon} size={13} />
                  </div>
                  <span style={{ fontSize: 13.5, fontWeight: 700 }}>{skill.name}</span>
                  {hasData && series.length >= 2 ? (
                    <Chip bg={up ? '#F0FDF4' : '#FEF2F2'} fg={up ? '#15803D' : '#DC2626'} style={{ fontSize: 11, padding: '2px 8px' }}>
                      {(up ? '↑ +' : '↓ ') + Math.abs(delta)}
                    </Chip>
                  ) : null}
                </div>
                {hasData ? (
                  <Sparkline data={series} color={skill.accent} width={150} height={26} />
                ) : (
                  <span style={{ fontSize: 11.5, color: 'var(--tc-text-4)' }}>Chưa đánh giá · luyện Q&amp;A để chấm</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </TCCard>
  );
}
```

- [ ] **Step 3: Type-check.** `npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 4: Commit.**
```bash
git add src/app/components/thesiscore/skillCards.tsx
git commit -m "feat(dashboard): SkillSnapshot compact 2-skill panel"
```

---

## Task 6: `SessionCard` (upgraded)

**Files:** Create `src/app/components/thesiscore/SessionCard.tsx`

**Interfaces:**
- Consumes: `SessionLike`/`relativeDay` (Task 1), `verdictColor`/`verdictBand`/`SKILLS`/`SESSION_TYPES` (tokens), `SkillMini` (skillCards), `TCCard`/`Chip` (primitives).
- Produces: `SessionCard({ session: SessionLike, onOpen: (id: string) => void })`.

- [ ] **Step 1: Create the file.**
```tsx
import { TCCard, Chip } from './primitives';
import { SKILLS, SESSION_TYPES, verdictColor, verdictBand } from './tokens';
import { SkillMini } from './skillCards';
import { relativeDay, type SessionLike } from './dashboardData';

export function SessionCard({ session, onOpen }: { session: SessionLike; onOpen: (id: string) => void }) {
  const s = session;
  const type = SESSION_TYPES[(s.type as keyof typeof SESSION_TYPES)] || SESSION_TYPES.thesis_defense;
  const vc = verdictColor(s.overall);
  const band = s.verdict || verdictBand(s.overall);
  return (
    <TCCard hover onClick={() => onOpen(s._id)} style={{ padding: 20, cursor: 'pointer', borderLeft: `4px solid ${vc.border}` }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: '0 0 6px', lineHeight: 1.35, color: 'var(--tc-text-1)' }}>{s.title}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Chip bg={SKILLS.present.soft} fg={SKILLS.present.chipFg} icon={type.icon}>{type.name}</Chip>
            <span style={{ fontSize: 12, color: 'var(--tc-text-4)' }}>{s.fileCount} tài liệu</span>
            {relativeDay(s.createdAt) ? <span style={{ fontSize: 12, color: 'var(--tc-text-4)' }}>· {relativeDay(s.createdAt)}</span> : null}
          </div>
        </div>
        <div style={{ textAlign: 'center', flexShrink: 0 }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.03em', lineHeight: 1 }}>{s.overall}</div>
          <span style={{ display: 'inline-block', marginTop: 5, fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: vc.pillBg, color: vc.pillFg }}>{band}</span>
        </div>
      </div>
      <div style={{ marginBottom: 12 }}>
        <div style={{ height: 6, background: '#F3F4F6', borderRadius: 999, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.max(0, Math.min(100, (s.overall / 10) * 100))}%`, background: vc.bar, borderRadius: 999, transition: 'width .9s var(--tc-ease-out)' }} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <SkillMini skill={SKILLS.present} value={s.present} empty={s.present <= 0} />
        <SkillMini skill={SKILLS.rebuttal} value={s.rebuttal} empty={!s.hasQAPractice} />
      </div>
      {!s.hasQAPractice && (
        <div style={{ marginTop: 10 }}>
          <Chip bg="#FFF7ED" fg="#C2410C" icon="message">Phản biện = 0 · luyện Q&amp;A để chấm</Chip>
        </div>
      )}
    </TCCard>
  );
}
```

- [ ] **Step 2: Type-check.** `npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 3: Commit.**
```bash
git add src/app/components/thesiscore/SessionCard.tsx
git commit -m "feat(dashboard): SessionCard with band color + score bar + date"
```

---

## Task 7: Assemble — rewrite `Dashboard.tsx` & verify

**Files:** Modify (full rewrite) `src/app/components/Dashboard.tsx`

**Interfaces:**
- Consumes: every component/helper from Tasks 1–6.
- Produces: unchanged public contract — `export function Dashboard({ onNavigate }: DashboardProps)` with `interface DashboardProps { onNavigate: (page: PageType) => void }`.

- [ ] **Step 1: Replace the entire contents of `Dashboard.tsx` with:**
```tsx
import { useEffect, useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding, isOnboardingDone } from '@/contexts/OnboardingContext';
import { dashboardAPI, sessionAPI } from '@/services/api';
import { EmptyState } from '@/app/components/EmptyState';
import { SKILLS, SKILL_ORDER } from '@/app/components/thesiscore/tokens';
import { TCIcon } from '@/app/components/thesiscore/primitives';
import { StatTile } from '@/app/components/thesiscore/StatTile';
import { ProgressChart } from '@/app/components/thesiscore/ProgressChart';
import { SkillSnapshot } from '@/app/components/thesiscore/skillCards';
import { SessionCard } from '@/app/components/thesiscore/SessionCard';
import { buildTrend, skillSeries, seriesNow, seriesDelta, type SessionLike } from '@/app/components/thesiscore/dashboardData';
import { Reveal, useCountUp } from '@/app/lib/motion';
import { fluid, fz, sp, usePhone, useCompact } from '@/app/lib/responsive';

function CountUp({ value, decimals, suffix }: { value: number; decimals?: number; suffix?: string }) {
  const ref = useCountUp(value, { decimals, suffix });
  return <span ref={ref}>0</span>;
}

interface DashboardProps {
  onNavigate: (page: PageType) => void;
}

export function Dashboard({ onNavigate }: DashboardProps) {
  const { user } = useAuth();
  const phone = usePhone();
  const compact = useCompact();
  const { startWelcome, startTour } = useOnboarding();
  const [sessions, setSessions] = useState<SessionLike[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Onboarding trigger (unchanged behavior)
  useEffect(() => {
    if (!user || isOnboardingDone(user.id)) return;
    const justRegistered = sessionStorage.getItem('thesiscore_just_registered');
    if (justRegistered) {
      sessionStorage.removeItem('thesiscore_just_registered');
      const t = setTimeout(() => startWelcome(user.id), 600);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => startTour(user.id), 800);
    return () => clearTimeout(t);
  }, [user, startWelcome, startTour]);

  useEffect(() => {
    const load = async () => {
      try {
        const [s, st] = await Promise.all([
          sessionAPI.list().catch(() => []),
          dashboardAPI.getStats().catch(() => null),
        ]);
        setSessions((s as SessionLike[]) || []);
        setStats(st);
      } catch { /* ignore */ }
      setLoading(false);
    };
    load();
  }, []);

  const firstName = user?.name?.split(' ').slice(-1)[0] || 'bạn';
  const openSession = (id: string) => { localStorage.setItem('currentSessionId', id); onNavigate('session'); };

  const trend = buildTrend(sessions);
  const overallNow = trend.length ? trend[trend.length - 1].overall : 0;
  const skillItems = SKILL_ORDER.map((id) => {
    const series = skillSeries(sessions, id);
    return { skill: SKILLS[id], now: seriesNow(series), delta: seriesDelta(series), series, hasData: series.length > 0 };
  });

  const insightCols = compact ? '1fr' : 'minmax(0, 1.55fr) minmax(0, 1fr)';
  const listCols = 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))';

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', padding: `${fluid(24, 36)} ${sp.gutter} ${sp.sectionY}` }}>
      {/* Welcome banner (slim) */}
      <div data-tour="welcome-banner" style={{ background: 'var(--tc-gradient-hero)', borderRadius: 20, padding: fluid(20, 28), marginBottom: 16, color: '#fff', position: 'relative', overflow: 'hidden', boxShadow: 'var(--tc-shadow-blue)' }}>
        <div style={{ position: 'absolute', right: -110, top: -110, width: 260, height: 260, background: 'rgba(255,255,255,.05)', borderRadius: '50%' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: fz.h1, fontWeight: 800, margin: '0 0 6px', letterSpacing: '-0.02em' }}>Xin chào, {firstName}! 👋</h1>
            <p style={{ color: 'rgba(219,234,254,.95)', fontSize: fz.body, margin: 0 }}>Cùng rèn 2 kỹ năng cốt lõi: thuyết trình &amp; phản biện. Bạn có {sessions.length} buổi luyện tập.</p>
          </div>
          <button onClick={() => onNavigate('create')} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '13px 22px', width: phone ? '100%' : undefined, background: '#fff', color: '#1D4ED8', fontWeight: 700, fontSize: 14, borderRadius: 12, border: 0, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-lg)' }}>
            <Plus size={16} aria-hidden="true" />Buổi luyện mới
          </button>
        </div>
      </div>

      {/* Stat tiles */}
      <Reveal preset="stagger" childSelector="> *" deps={[stats, sessions]} as="div" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12, marginBottom: 20 }}>
        <StatTile icon="award" accent="amber" label="Điểm cao nhất" value={<CountUp value={stats?.bestScore || 0} decimals={1} />} sub="/10" />
        <StatTile icon="calendar" accent="blue" label="Buổi đã luyện" value={<CountUp value={sessions.length} />} />
        <StatTile icon="file" accent="indigo" label="Tài liệu" value={<CountUp value={stats?.documents || 0} />} />
        <StatTile icon="spark" accent="teal" label="Từ vựng" value={<CountUp value={stats?.vocabCount || 0} />} sub={`/${stats?.totalVocab || 0}`} />
        <StatTile icon="flame" accent="orange" label="Chuỗi ngày" value={<CountUp value={user?.streak || stats?.streak || 0} />} sub="ngày" />
      </Reveal>

      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: insightCols, gap: 16, marginBottom: 32 }}>
          <div style={{ height: 340, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
          <div style={{ height: 340, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-7 h-7" />}
          title="Chưa có buổi luyện tập nào"
          description="Tạo buổi luyện tập, tải tài liệu lên để AI chấm 2 kỹ năng của bạn."
          actionLabel="Tạo buổi luyện tập"
          onAction={() => onNavigate('create')}
          gradient="from-blue-500 to-purple-600"
        />
      ) : (
        <>
          {/* Insight row: progress chart + skills snapshot */}
          <Reveal preset="fadeUp" deps={[sessions]} as="div" data-tour="progress-section" style={{ display: 'grid', gridTemplateColumns: insightCols, gap: 16, marginBottom: 32 }}>
            <ProgressChart data={trend} overallNow={overallNow} />
            <SkillSnapshot items={skillItems} />
          </Reveal>

          {/* Session list */}
          <div data-tour="quick-actions" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 16 }}>
            <h2 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0 }}>Buổi luyện tập của bạn</h2>
            <button onClick={() => onNavigate('create')} className="tc-focus" style={{ fontSize: 13, fontWeight: 700, color: '#1D4ED8', background: 'transparent', border: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              Tạo buổi mới<TCIcon name="arrow" size={14} />
            </button>
          </div>

          <Reveal preset="stagger" childSelector="> *" deps={[sessions]} as="div" style={{ display: 'grid', gridTemplateColumns: listCols, gap: 16 }}>
            {sessions.map((s) => <SessionCard key={s._id} session={s} onOpen={openSession} />)}
          </Reveal>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Type-check.** `npx tsc --noEmit` — Expected: PASS (0 errors). If any error mentions a missing export, cross-check the symbol name against the producing task's Interfaces block.

- [ ] **Step 3: Production build.** `npm run build` — Expected: build completes with no errors.

- [ ] **Step 4: Visual verification — desktop.** Start the dev server (`npm run dev`) with the backend running; log in with the test account (see memory `test-accounts`) and open `/dashboard`. Confirm:
  - Slim hero (no streak chip), 5 stat tiles with real numbers counting up.
  - Insight row: area chart with 3 series + legend + goal bar on the left; 2-skill snapshot (rings + real delta chips + sparklines) on the right.
  - Session cards: colored left border + status pill + score bar + relative date.
  - Clicking a session still navigates to its detail (`openSession`).

- [ ] **Step 5: Visual verification — mobile (375px).** Using browser responsive mode (or chrome-devtools MCP `resize_page` to 375×800), confirm: tiles wrap to 1–2 per row, insight row stacks to one column, session cards stack, and there is **no horizontal scroll**.

- [ ] **Step 6: Edge states.** Confirm a brand-new account (0 sessions) shows hero + tiles + EmptyState (no chart errors); an account with exactly 1 session shows the single-point chart + "Luyện thêm…" caption.

- [ ] **Step 7: Scope check before commit.** Load and run:
```
ToolSearch: select:mcp__gitnexus__detect_changes
gitnexus_detect_changes({ scope: "all" })
```
Expected: only the 7 dashboard/thesiscore files from this plan are reported. Investigate anything unexpected.

- [ ] **Step 8: Commit.**
```bash
git add src/app/components/Dashboard.tsx
git commit -m "feat(dashboard): overview-first layout — tiles, progress chart, skill snapshot, richer session cards"
```

---

## Self-Review (completed during planning)

**1. Spec coverage:**
- "Thêm biểu đồ tiến bộ thật" → Task 4 `ProgressChart` (real series from `buildTrend`) + per-skill `Sparkline` (Task 3/5). ✅
- "Dải chỉ số tổng quan (stat tiles)" → Task 2 `StatTile` + Task 7 tiles row (bestScore, sessions, documents, vocab, streak). ✅
- "Bố cục & phân cấp rõ hơn" → Task 7 slim hero, tiles, 2-col insight row, folded old strip into chart footer. ✅
- "Làm card buổi luyện trực quan hơn" → Task 6 `SessionCard` (band color, score bar, date). ✅
- No backend/API change → all tasks frontend-only. ✅
- Streak shown once (tile, removed from hero) → Task 7. ✅
- Chart shows all 3 series → Task 4. ✅
- 0/1-session states → Task 7 Steps 6. ✅
- Responsive via helpers → Task 7 Steps 5. ✅
- GitNexus impact/detect → Task 0 + Task 7 Step 7. ✅

**2. Placeholder scan:** No TBD/TODO; every code step shows complete code; commands have expected outputs. ✅

**3. Type consistency:** `SessionLike`, `TrendPoint`, `SkillSnapshotDatum`, `TileAccent` defined once and consumed with matching field names. `verdictColor` returns `{bar,pillBg,pillFg,border}` — used exactly in `SessionCard`. `StatTile` `value: ReactNode` matches `<CountUp/>` usage. `ProgressChart({data, overallNow, goal?})` and `SkillSnapshot({items})` signatures match their Task 7 call sites. `seriesNow`/`seriesDelta`/`skillSeries`/`buildTrend` names consistent across Tasks 1 and 7. ✅
