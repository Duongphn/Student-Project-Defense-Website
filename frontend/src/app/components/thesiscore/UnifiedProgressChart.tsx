import { useMemo, useState } from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import { TCCard } from './primitives';
import type { ProgressPoint, ProgressSource } from '@/services/api';
import { fz } from '@/app/lib/responsive';

// Nhãn + màu cho 4 nguồn điểm — Task 7 (lịch sử) tái dùng để đồng bộ màu.
export const SOURCE_META: Record<ProgressSource, { label: string; color: string }> = {
  analysis: { label: 'Phân tích', color: '#2563EB' },
  qa: { label: 'Q&A', color: '#7C3AED' },
  defense: { label: 'Defense', color: '#F97316' },
  speaking: { label: 'Speaking', color: '#0D9488' },
};

const RANGES: { value: '30d' | '90d' | 'all'; label: string }[] = [
  { value: '30d', label: '30 ngày' },
  { value: '90d', label: '90 ngày' },
  { value: 'all', label: 'Tất cả' },
];

const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });

interface Row { dateMs: number; analysis?: number; qa?: number; defense?: number; speaking?: number; title?: string }

export function UnifiedProgressChart({
  points,
  range,
  onRangeChange,
}: {
  points: ProgressPoint[];
  range: '30d' | '90d' | 'all';
  onRangeChange: (r: '30d' | '90d' | 'all') => void;
}) {
  const [hidden, setHidden] = useState<Set<ProgressSource>>(new Set());
  const toggle = (s: ProgressSource) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  // Mỗi point một row (các nguồn khác undefined) — Line connectNulls nối trend từng nguồn.
  const rows = useMemo<Row[]>(
    () =>
      points
        .map((p) => ({
          dateMs: Date.parse(p.date),
          [p.source]: p.score,
          title: p.title,
        }))
        .sort((a, b) => a.dateMs - b.dateMs),
    [points],
  );

  const xDomain = useMemo<[number | string, number | string]>(() => {
    if (rows.length === 0) return ['dataMin', 'dataMax'];
    const min = rows[0].dateMs;
    const max = rows[rows.length - 1].dateMs;
    if (min === max) return [min - 43_200_000, max + 43_200_000]; // ±12h quanh điểm đơn độc
    return ['dataMin', 'dataMax'];
  }, [rows]);

  const sources = Object.keys(SOURCE_META) as ProgressSource[];
  const visibleSources = sources.filter((s) => !hidden.has(s) && points.some((p) => p.source === s));

  return (
    <TCCard style={{ padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0 }}>Tiến bộ của bạn</h3>
        <div role="group" aria-label="Khoảng thời gian" style={{ display: 'flex', gap: 4 }}>
          {RANGES.map((r) => (
            <button
              key={r.value}
              onClick={() => onRangeChange(r.value)}
              className="tc-focus"
              aria-pressed={range === r.value}
              style={{
                padding: '6px 12px', borderRadius: 999, border: '1px solid var(--tc-border-soft)',
                fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                background: range === r.value ? 'var(--tc-gradient-hero)' : '#fff',
                color: range === r.value ? '#fff' : 'var(--tc-text-3)',
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chip bật/tắt từng nguồn */}
      <div role="group" aria-label="Nguồn điểm" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        {sources.map((s) => {
          const has = points.some((p) => p.source === s);
          const active = has && !hidden.has(s);
          return (
            <button
              key={s}
              onClick={() => has && toggle(s)}
              disabled={!has}
              className="tc-focus"
              aria-pressed={active}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 11px',
                borderRadius: 999, border: '1px solid var(--tc-border-soft)', fontSize: 12,
                fontWeight: 600, fontFamily: 'inherit', cursor: has ? 'pointer' : 'not-allowed',
                background: active ? `${SOURCE_META[s].color}14` : '#fff',
                color: active ? SOURCE_META[s].color : '#9CA3AF',
                opacity: has ? 1 : 0.5,
              }}
            >
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: has ? SOURCE_META[s].color : '#D1D5DB' }} />
              {SOURCE_META[s].label}
            </button>
          );
        })}
      </div>

      <div style={{ width: '100%', height: 260 }}>
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
            <XAxis
              type="number" dataKey="dateMs" domain={xDomain} scale="time"
              tickFormatter={fmtDate} tick={{ fontSize: 11, fill: '#9CA3AF' }} tickLine={false} axisLine={false}
            />
            <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#9CA3AF' }} tickLine={false} axisLine={false} />
            <Tooltip
              labelFormatter={(v) => fmtDate(Number(v))}
              formatter={(value: number, name: string) => [`${value}/10`, SOURCE_META[name as ProgressSource]?.label ?? name]}
            />
            {visibleSources.map((s) => (
              <Line
                key={s} type="monotone" dataKey={s} connectNulls
                stroke={SOURCE_META[s].color} strokeWidth={2.5}
                dot={{ r: 4, fill: SOURCE_META[s].color, strokeWidth: 0 }}
                activeDot={{ r: 6 }} isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </TCCard>
  );
}
