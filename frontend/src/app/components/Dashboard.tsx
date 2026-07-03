import { useEffect, useRef, useState } from 'react';
import { FileText, Plus, AlertCircle, RotateCw } from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding, isOnboardingDone } from '@/contexts/OnboardingContext';
import { dashboardAPI, sessionAPI, type ProgressPoint, type ProgressSource, type InsightsResponse } from '@/services/api';
import { EmptyState } from '@/app/components/EmptyState';
import { SKILLS, SKILL_ORDER } from '@/app/components/thesiscore/tokens';
import { TCIcon } from '@/app/components/thesiscore/primitives';
import { StatTile } from '@/app/components/thesiscore/StatTile';
import { UnifiedProgressChart } from '@/app/components/thesiscore/UnifiedProgressChart';
import { InsightsPanel } from '@/app/components/thesiscore/InsightsPanel';
import { PracticeHistoryList } from '@/app/components/thesiscore/PracticeHistoryList';
import { SkillSnapshot } from '@/app/components/thesiscore/skillCards';
import { SessionCard } from '@/app/components/thesiscore/SessionCard';
import { skillSeries, seriesNow, seriesDelta, type SessionLike } from '@/app/components/thesiscore/dashboardData';
import { Reveal, useCountUp } from '@/app/lib/motion';
import { fluid, fz, sp, usePhone, useCompact } from '@/app/lib/responsive';
import { toast } from 'sonner';

function CountUp({ value, decimals, suffix }: { value: number; decimals?: number; suffix?: string }) {
  const ref = useCountUp(value, { decimals, suffix });
  return <span ref={ref}>0</span>;
}

// ── Trung tâm tiến bộ: card lỗi nhỏ dùng chung cho các khối tải độc lập ──
function TCCardErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: 260, borderRadius: 16, border: '1px solid var(--tc-border-soft)', background: '#fff', padding: 24, textAlign: 'center' }}>
      <div>
        <p style={{ margin: '0 0 12px', color: 'var(--tc-text-3)', fontSize: 14 }}>Không tải được khối này.</p>
        <button onClick={onRetry} className="tc-focus" style={{ padding: '9px 18px', borderRadius: 10, border: '1px solid var(--tc-border-soft)', background: '#fff', fontWeight: 700, fontSize: 13, color: '#1D4ED8', cursor: 'pointer', fontFamily: 'inherit' }}>
          Thử lại
        </button>
      </div>
    </div>
  );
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
  const [loadError, setLoadError] = useState(false);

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

  // Sessions là dữ liệu then chốt — nếu fetch lỗi thì hiện CARD LỖI (có "Thử lại"),
  // KHÔNG để rơi vào trạng thái "Chưa có buổi luyện tập nào" gây hiểu nhầm là mất
  // dữ liệu. Stats là phụ → best-effort.
  const load = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const s = await sessionAPI.list();
      setSessions((s as SessionLike[]) || []);
      const st = await dashboardAPI.getStats().catch(() => null);
      setStats(st);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  // ── Trung tâm tiến bộ: mỗi khối tải/lỗi độc lập, không kéo sập cả trang ──
  const [range, setRange] = useState<'30d' | '90d' | 'all'>('all');
  const [progress, setProgress] = useState<ProgressPoint[] | null>(null);
  const [progressError, setProgressError] = useState(false);

  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [insightsError, setInsightsError] = useState(false);
  const [generatingDeep, setGeneratingDeep] = useState(false);

  const [histFilter, setHistFilter] = useState<ProgressSource | 'all'>('all');
  const [histItems, setHistItems] = useState<ProgressPoint[]>([]);
  const [histTotal, setHistTotal] = useState(0);
  const [histError, setHistError] = useState(false);
  const [histLoading, setHistLoading] = useState(true);
  const [histLoadingMore, setHistLoadingMore] = useState(false);

  const progressReqId = useRef(0);
  const histReqId = useRef(0);

  const loadProgress = (r: '30d' | '90d' | 'all') => {
    const reqId = ++progressReqId.current;
    setProgressError(false);
    dashboardAPI
      .getProgress(r)
      .then((data) => { if (reqId === progressReqId.current) setProgress(data); })
      .catch(() => { if (reqId === progressReqId.current) setProgressError(true); });
  };
  useEffect(() => { loadProgress(range); }, [range]);

  const loadInsights = () => {
    setInsightsError(false);
    dashboardAPI.getInsights().then(setInsights).catch(() => setInsightsError(true));
  };
  useEffect(() => { loadInsights(); }, []);

  const loadHistory = (filter: ProgressSource | 'all', offset: number, append: boolean) => {
    const reqId = ++histReqId.current;
    if (append) setHistLoadingMore(true);
    else { setHistError(false); setHistLoading(true); }
    dashboardAPI
      .getHistory({ offset, limit: 10, source: filter === 'all' ? undefined : filter })
      .then((r) => {
        if (reqId !== histReqId.current) return;
        setHistItems((prev) => {
          if (!append) return r.items;
          const seen = new Set(prev.map((p) => p.refId));
          return [...prev, ...r.items.filter((i) => !seen.has(i.refId))];
        });
        setHistTotal(r.total);
      })
      .catch(() => {
        if (reqId !== histReqId.current) return;
        if (!append) { setHistItems([]); setHistTotal(0); setHistError(true); }
        else { toast.error('Không tải thêm được lịch sử. Thử lại sau.'); }
      })
      .finally(() => {
        // Luôn clear loadingMore: nút "Xem thêm" disable khi đang append nên không có
        // 2 append chồng nhau; guard reqId ở đây từng làm cờ kẹt true khi user đổi
        // filter giữa chừng (append bị vượt → finally bị chặn).
        setHistLoadingMore(false);
        if (!append && reqId === histReqId.current) setHistLoading(false);
      });
  };
  useEffect(() => { loadHistory(histFilter, 0, false); }, [histFilter]);

  const handleGenerateDeep = async () => {
    setGeneratingDeep(true);
    try {
      const deep = await dashboardAPI.generateDeepInsight();
      setInsights((prev) => (prev ? { ...prev, deep } : prev));
      toast.success('Đã tạo phân tích tiến bộ mới');
    } catch (e: any) {
      // 402 = không đủ credit → chưa trừ gì, đừng nhắc chuyện hoàn tiền gây hoang mang.
      const base = e?.message || 'Không tạo được phân tích.';
      const refundNote = e?.status === 402 ? '' : ' Nếu credit đã bị trừ, hệ thống đã hoàn lại.';
      toast.error(base + refundNote);
    } finally {
      setGeneratingDeep(false);
    }
  };

  const openHistoryItem = (item: ProgressPoint) => {
    if (item.source === 'analysis') {
      if (item.documentId) localStorage.setItem('analysisDocumentId', item.documentId);
      onNavigate('analysis');
    } else if (item.source === 'defense') {
      localStorage.setItem('defenseOpenReportId', item.refId);
      onNavigate('defense');
    } else if (item.source === 'speaking') {
      localStorage.setItem('speakingOpenReportId', item.refId);
      onNavigate('english');
    } else {
      localStorage.setItem('qaOpenSessionId', item.refId);
      onNavigate('qa');
    }
  };

  const firstName = user?.name?.split(' ').slice(-1)[0] || 'bạn';
  const openSession = (id: string) => { localStorage.setItem('currentSessionId', id); onNavigate('session'); };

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
            <p style={{ color: 'rgba(219,234,254,.95)', fontSize: fz.body, margin: 0 }}>Cùng rèn 2 kỹ năng cốt lõi: thuyết trình &amp; phản biện.{!loading && !loadError ? ` Bạn có ${sessions.length} buổi luyện tập.` : ''}</p>
          </div>
          <button onClick={() => onNavigate('create')} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '13px 22px', width: phone ? '100%' : undefined, background: '#fff', color: '#1D4ED8', fontWeight: 700, fontSize: 14, borderRadius: 12, border: 0, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-lg)' }}>
            <Plus size={16} aria-hidden="true" />Buổi luyện mới
          </button>
        </div>
      </div>

      {/* Stat tiles — skeleton khi đang tải để không nháy số 0 (trông như mất dữ liệu) */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12, marginBottom: 20 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} style={{ height: 92, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
          ))}
        </div>
      ) : !loadError && (
        <Reveal preset="stagger" childSelector="> *" deps={[stats, sessions]} as="div" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12, marginBottom: 20 }}>
          <StatTile icon="award" accent="amber" label="Điểm cao nhất" value={<CountUp value={stats?.bestScore || 0} decimals={1} />} sub="/10" />
          <StatTile icon="calendar" accent="blue" label="Buổi đã luyện" value={<CountUp value={sessions.length} />} />
          <StatTile icon="file" accent="indigo" label="Tài liệu" value={<CountUp value={stats?.documents || 0} />} />
          <StatTile icon="spark" accent="teal" label="Từ vựng" value={<CountUp value={stats?.vocabCount || 0} />} sub={`/${stats?.totalVocab || 0}`} />
          <StatTile icon="flame" accent="orange" label="Chuỗi ngày" value={<CountUp value={user?.streak || stats?.streak || 0} />} sub="ngày" />
        </Reveal>
      )}

      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: insightCols, gap: 16, marginBottom: 32 }}>
          <div style={{ height: 340, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
          <div style={{ height: 340, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
        </div>
      ) : loadError ? (
        <div style={{ textAlign: 'center', padding: '48px 24px', borderRadius: 20, border: '1px solid var(--tc-border-soft)', background: '#fff' }}>
          <div style={{ width: 56, height: 56, margin: '0 auto 16px', borderRadius: 16, background: '#FEF2F2', color: '#DC2626', display: 'grid', placeItems: 'center' }}>
            <AlertCircle className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: '0 0 6px' }}>Không tải được dữ liệu</h3>
          <p style={{ color: 'var(--tc-text-3)', fontSize: fz.body, margin: '0 0 20px' }}>Có lỗi khi tải bảng điều khiển. Kiểm tra kết nối rồi thử lại.</p>
          <button onClick={() => load()} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 22px', background: 'var(--tc-gradient-hero)', color: '#fff', fontWeight: 700, fontSize: 14, borderRadius: 12, border: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
            <RotateCw size={16} aria-hidden="true" />Thử lại
          </button>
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
            {progressError ? (
              <TCCardErrorBlock onRetry={() => loadProgress(range)} />
            ) : progress === null ? (
              <div style={{ height: 340, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
            ) : (
              <UnifiedProgressChart points={progress} range={range} onRangeChange={setRange} />
            )}
            <SkillSnapshot items={skillItems} />
          </Reveal>

          {/* Trung tâm tiến bộ: gợi ý AI + lịch sử luyện tập */}
          <Reveal preset="fadeUp" deps={[insights, histItems]} as="div" style={{ display: 'grid', gridTemplateColumns: compact ? '1fr' : 'minmax(0, 1fr) minmax(0, 1.55fr)', gap: 16, marginBottom: 32 }}>
            {insightsError ? (
              <TCCardErrorBlock onRetry={loadInsights} />
            ) : insights === null ? (
              <div style={{ height: 340, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
            ) : (
              <InsightsPanel
                insights={insights}
                generating={generatingDeep}
                credits={user?.credits ?? 0}
                isAdmin={!!user?.isAdmin}
                onGenerateDeep={handleGenerateDeep}
                onNavigate={onNavigate}
              />
            )}
            {histError ? (
              <TCCardErrorBlock onRetry={() => loadHistory(histFilter, 0, false)} />
            ) : histLoading ? (
              <div style={{ height: 340, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
            ) : (
              <PracticeHistoryList
                items={histItems}
                total={histTotal}
                filter={histFilter}
                loadingMore={histLoadingMore}
                onFilterChange={setHistFilter}
                onLoadMore={() => loadHistory(histFilter, histItems.length, true)}
                onOpen={openHistoryItem}
              />
            )}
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
