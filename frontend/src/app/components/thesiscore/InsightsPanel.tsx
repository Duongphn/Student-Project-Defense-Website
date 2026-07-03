import { Sparkles, TrendingDown, ArrowRight, Loader2 } from 'lucide-react';
import { TCCard } from './primitives';
import { relativeDay } from './dashboardData';
import type { InsightsResponse } from '@/services/api';
import type { PageType } from '@/app/App';
import { fz } from '@/app/lib/responsive';

const TARGET_LABEL: Record<string, string> = {
  qa: 'Luyện Q&A',
  defense: 'Vào Mock Defense',
  english: 'Luyện tiếng Anh',
  analysis: 'Xem phân tích',
  upload: 'Tải tài liệu lên',
};

export function InsightsPanel({
  insights,
  generating,
  credits,
  isAdmin,
  onGenerateDeep,
  onNavigate,
}: {
  insights: InsightsResponse | null;
  generating: boolean;
  credits: number;
  isAdmin: boolean;
  onGenerateDeep: () => void;
  onNavigate: (page: PageType) => void;
}) {
  if (!insights) return null;
  const { free, deep } = insights;
  const canAfford = isAdmin || credits >= 1;

  return (
    <TCCard style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Sparkles size={18} aria-hidden="true" style={{ color: '#7C3AED' }} />
        Gợi ý cải thiện
      </h3>

      {/* Tầng miễn phí */}
      {free.weakSpots.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--tc-text-3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Điểm yếu lặp lại
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {free.weakSpots.map((w) => (
              <span key={w.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', borderRadius: 999, background: '#FEF2F2', color: '#DC2626', fontSize: 12, fontWeight: 700 }}>
                <TrendingDown size={12} aria-hidden="true" />
                {w.label} {w.avgScore}/10
              </span>
            ))}
          </div>
        </div>
      )}

      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {free.recommendations.map((r, i) => (
          <li key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: fz.body, color: 'var(--tc-text-2)', flex: '1 1 200px' }}>{r.text}</span>
            <button
              onClick={() => onNavigate(r.targetPage as PageType)}
              className="tc-focus"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: '#1D4ED8', background: 'transparent', border: 0, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
            >
              {TARGET_LABEL[r.targetPage] ?? 'Mở'}
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      {/* Tầng AI sâu */}
      <div style={{ borderTop: '1px solid var(--tc-border-soft)', paddingTop: 14 }}>
        {deep ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: 0, fontSize: fz.body, color: 'var(--tc-text-2)' }}>{deep.overview}</p>
            <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {deep.actions.map((a, i) => (
                <li key={i} style={{ fontSize: fz.body, color: 'var(--tc-text-2)' }}>
                  <strong>{a.title}</strong>{a.detail ? ` — ${a.detail}` : ''}
                </li>
              ))}
            </ol>
            {deep.roadmap && <p style={{ margin: 0, fontSize: fz.body, color: 'var(--tc-text-3)' }}>{deep.roadmap}</p>}
            <span style={{ fontSize: 12, color: 'var(--tc-text-3)' }}>Tạo {relativeDay(deep.createdAt).toLowerCase()}</span>
          </div>
        ) : (
          <p style={{ margin: '0 0 10px', fontSize: fz.body, color: 'var(--tc-text-3)' }}>
            AI đọc toàn bộ lịch sử luyện tập của bạn và đề xuất lộ trình cải thiện riêng.
          </p>
        )}

        {free.sampleSize > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
            <button
              onClick={onGenerateDeep}
              disabled={generating || !canAfford}
              className="tc-focus"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px',
                background: generating || !canAfford ? '#E5E7EB' : 'var(--tc-gradient-hero)',
                color: generating || !canAfford ? '#6B7280' : '#fff',
                fontWeight: 700, fontSize: 13, borderRadius: 12, border: 0,
                cursor: generating || !canAfford ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
              }}
            >
              {generating ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
              {generating ? 'Đang phân tích...' : deep ? 'Phân tích lại (1 credit)' : 'Phân tích sâu bằng AI (1 credit)'}
            </button>
            {!canAfford && (
              <button onClick={() => onNavigate('pricing')} className="tc-focus" style={{ fontSize: 12, fontWeight: 700, color: '#1D4ED8', background: 'transparent', border: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
                Nạp credit →
              </button>
            )}
          </div>
        )}
      </div>
    </TCCard>
  );
}
