import { useEffect, useState } from 'react';
import { FileText, Plus, AlertCircle, RotateCw } from 'lucide-react';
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
