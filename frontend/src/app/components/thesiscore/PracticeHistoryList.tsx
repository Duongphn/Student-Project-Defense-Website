import { ChevronRight, Loader2 } from 'lucide-react';
import { TCCard } from './primitives';
import { relativeDay } from './dashboardData';
import { SOURCE_META } from './UnifiedProgressChart';
import type { ProgressPoint, ProgressSource } from '@/services/api';
import { fz } from '@/app/lib/responsive';

type Filter = ProgressSource | 'all';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'analysis', label: 'Phân tích' },
  { value: 'qa', label: 'Q&A' },
  { value: 'defense', label: 'Defense' },
  { value: 'speaking', label: 'Speaking' },
];

export function PracticeHistoryList({
  items,
  total,
  filter,
  loadingMore,
  onFilterChange,
  onLoadMore,
  onOpen,
}: {
  items: ProgressPoint[];
  total: number;
  filter: Filter;
  loadingMore: boolean;
  onFilterChange: (f: Filter) => void;
  onLoadMore: () => void;
  onOpen: (item: ProgressPoint) => void;
}) {
  return (
    <TCCard style={{ padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0 }}>Lịch sử luyện tập</h3>
        <div role="group" aria-label="Lọc theo loại" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => onFilterChange(f.value)}
              className="tc-focus"
              aria-pressed={filter === f.value}
              style={{
                padding: '5px 11px', borderRadius: 999, border: '1px solid var(--tc-border-soft)',
                fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                background: filter === f.value ? 'var(--tc-gradient-hero)' : '#fff',
                color: filter === f.value ? '#fff' : 'var(--tc-text-3)',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <p style={{ margin: 0, padding: '24px 0', textAlign: 'center', color: 'var(--tc-text-3)', fontSize: fz.body }}>
          Chưa có lần luyện tập nào{filter !== 'all' ? ' cho bộ lọc này' : ''}.
        </p>
      ) : (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {items.map((item) => (
            <li key={item.refId} style={{ borderTop: '1px solid var(--tc-border-soft)' }}>
              <button
                onClick={() => onOpen(item)}
                className="tc-focus"
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 56,
                  padding: '10px 4px', background: 'transparent', border: 0, cursor: 'pointer',
                  fontFamily: 'inherit', textAlign: 'left',
                }}
              >
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', flexShrink: 0, background: SOURCE_META[item.source].color }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: fz.body, fontWeight: 600, color: 'var(--tc-text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.title}
                  </span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--tc-text-3)' }}>
                    {SOURCE_META[item.source].label} · {relativeDay(item.date)}
                  </span>
                </span>
                <span style={{ fontSize: 14, fontWeight: 800, color: SOURCE_META[item.source].color, flexShrink: 0 }}>
                  {item.score}/10
                </span>
                <ChevronRight size={16} aria-hidden="true" style={{ color: '#9CA3AF', flexShrink: 0 }} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {items.length < total && (
        <button
          onClick={onLoadMore}
          disabled={loadingMore}
          className="tc-focus"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%',
            marginTop: 10, padding: '11px 0', borderRadius: 12, border: '1px solid var(--tc-border-soft)',
            background: '#fff', fontSize: 13, fontWeight: 700, color: '#1D4ED8',
            cursor: loadingMore ? 'wait' : 'pointer', fontFamily: 'inherit',
          }}
        >
          {loadingMore && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
          Xem thêm ({items.length}/{total})
        </button>
      )}
    </TCCard>
  );
}
