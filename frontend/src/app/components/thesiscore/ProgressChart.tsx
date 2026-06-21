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
