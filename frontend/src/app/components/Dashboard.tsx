import { useEffect, useState } from 'react';
import { Flame, FileText, Plus } from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding, isOnboardingDone } from '@/contexts/OnboardingContext';
import { dashboardAPI, sessionAPI } from '@/services/api';
import { EmptyState } from '@/app/components/EmptyState';
import { SKILLS, SKILL_ORDER, verdictBand, SESSION_TYPES } from '@/app/components/thesiscore/tokens';
import { TCCard, Chip, TCProgressBar, TCIcon } from '@/app/components/thesiscore/primitives';
import { SkillCard, SkillMini, type SkillLevel } from '@/app/components/thesiscore/skillCards';
import { Reveal, useCountUp } from '@/app/lib/motion';
import { fluid, fz, sp, usePhone } from '@/app/lib/responsive';

function CountUp({ value, decimals, suffix }: { value: number; decimals?: number; suffix?: string }) {
  const ref = useCountUp(value, { decimals, suffix });
  return <span ref={ref}>0</span>;
}

interface DashboardProps {
  onNavigate: (page: PageType) => void;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((s, x) => s + x, 0) / xs.length) : 0);

export function Dashboard({ onNavigate }: DashboardProps) {
  const { user } = useAuth();
  const phone = usePhone();
  const { startWelcome, startTour } = useOnboarding();
  const [sessions, setSessions] = useState<any[]>([]);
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
        setSessions(s || []);
        setStats(st);
      } catch { /* ignore */ }
      setLoading(false);
    };
    load();
  }, []);

  const presentNow = avg(sessions.filter((s) => s.present > 0).map((s) => s.present));
  const rebuttalNow = avg(sessions.filter((s) => s.hasQAPractice).map((s) => s.rebuttal));
  const overallNow = avg(sessions.filter((s) => s.overall > 0).map((s) => s.overall));

  const levels: Record<string, SkillLevel> = {
    present: { now: presentNow, prev: presentNow, hist: [presentNow] },
    rebuttal: { now: rebuttalNow, prev: rebuttalNow, hist: [rebuttalNow] },
  };

  const firstName = user?.name?.split(' ').slice(-1)[0] || 'bạn';

  const openSession = (id: string) => { localStorage.setItem('currentSessionId', id); onNavigate('session'); };

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', padding: `${fluid(24, 36)} ${sp.gutter} ${sp.sectionY}` }}>
      {/* Welcome banner */}
      <div data-tour="welcome-banner" style={{ background: 'var(--tc-gradient-hero)', borderRadius: 20, padding: sp.cardPad, marginBottom: 24, color: '#fff', position: 'relative', overflow: 'hidden', boxShadow: 'var(--tc-shadow-blue)' }}>
        <div style={{ position: 'absolute', right: -110, top: -110, width: 260, height: 260, background: 'rgba(255,255,255,.05)', borderRadius: '50%' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: fz.h1, fontWeight: 800, margin: '0 0 6px', letterSpacing: '-0.02em' }}>Xin chào, {firstName}! 👋</h1>
            <p style={{ color: 'rgba(219,234,254,.95)', fontSize: fz.body, margin: 0 }}>Cùng rèn 2 kỹ năng cốt lõi: thuyết trình & phản biện. Bạn có {sessions.length} buổi luyện tập.</p>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 10, fontSize: 12.5, color: 'rgba(219,234,254,.95)' }}>
              <Flame className="w-4 h-4" style={{ color: '#FDBA74' }} />
              Chuỗi luyện tập: <strong style={{ color: '#fff' }}>{user?.streak || stats?.streak || 0} ngày</strong>
            </div>
          </div>
          <button onClick={() => onNavigate('create')} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '13px 22px', width: phone ? '100%' : undefined, background: '#fff', color: '#1D4ED8', fontWeight: 700, fontSize: 14, borderRadius: 12, border: 0, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-lg)' }}>
            <Plus size={16} aria-hidden="true" />Buổi luyện mới
          </button>
        </div>
      </div>

      {/* Section label */}
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, margin: '0 0 14px' }}>
        <h2 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0 }}>2 kỹ năng của bạn</h2>
        <span style={{ fontSize: 12.5, color: 'var(--tc-text-4)', fontWeight: 600, textAlign: 'right' }}>Tổng hợp trên mọi buổi luyện</span>
      </div>

      {/* Two skill cards */}
      <Reveal preset="stagger" childSelector="> *" deps={[sessions]} as="div" data-tour="progress-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,300px),1fr))', gap: 16, marginBottom: 16 }}>
        {SKILL_ORDER.map((id) => <SkillCard key={id} skill={SKILLS[id]} level={levels[id]} historyLabels={['Nay']} />)}
      </Reveal>

      {/* Overall progress strip */}
      <Reveal preset="fadeUp" deps={[sessions]}>
      <TCCard style={{ padding: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 220 }}>
            <div style={{ width: 46, height: 46, borderRadius: 13, background: 'var(--tc-gradient-brand)', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
              <TCIcon name="trend" size={22} />
            </div>
            <div>
              <p style={{ fontSize: 12.5, color: 'var(--tc-text-4)', margin: '0 0 2px', fontWeight: 600 }}>Tiến trình luyện tập chung</p>
              <p style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Điểm tổng hợp <CountUp value={overallNow} decimals={1} />/10 · {verdictBand(overallNow)}</p>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 'min(100%, 240px)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--tc-text-3)', marginBottom: 7 }}>
              <span>Thuyết trình {presentNow} · Phản biện {rebuttalNow}</span>
              <strong style={{ color: 'var(--tc-text-2)' }}>Mục tiêu 9.0</strong>
            </div>
            <TCProgressBar value={Math.min(100, (overallNow / 9) * 100)} height={9} />
          </div>
        </div>
      </TCCard>
      </Reveal>

      {/* Practice session list */}
      <div style={{ height: 32 }} />
      <div data-tour="quick-actions" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 16 }}>
        <h2 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0 }}>Buổi luyện tập của bạn</h2>
        <button onClick={() => onNavigate('create')} className="tc-focus" style={{ fontSize: 13, fontWeight: 700, color: '#1D4ED8', background: 'transparent', border: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          Tạo buổi mới<TCIcon name="arrow" size={14} />
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,300px),1fr))', gap: 16 }}>
          {[0, 1].map((i) => <div key={i} style={{ height: 150, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />)}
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
        <Reveal preset="stagger" childSelector="> *" deps={[sessions]} as="div" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,300px),1fr))', gap: 16 }}>
          {sessions.map((s) => {
            const type = SESSION_TYPES[(s.type as keyof typeof SESSION_TYPES)] || SESSION_TYPES.thesis_defense;
            return (
              <TCCard key={s._id} hover onClick={() => openSession(s._id)} style={{ padding: 20, cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 14 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: '0 0 6px', lineHeight: 1.35, color: 'var(--tc-text-1)' }}>{s.title}</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Chip bg={SKILLS.present.soft} fg={SKILLS.present.chipFg} icon={type.icon}>{type.name}</Chip>
                      <span style={{ fontSize: 12, color: 'var(--tc-text-4)' }}>{s.fileCount} tài liệu</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'center', flexShrink: 0 }}>
                    <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.03em', lineHeight: 1 }}>{s.overall}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--tc-text-4)', fontWeight: 600, marginTop: 3 }}>Đánh giá chung</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <SkillMini skill={SKILLS.present} value={s.present} empty={s.present <= 0} />
                  <SkillMini skill={SKILLS.rebuttal} value={s.rebuttal} empty={!s.hasQAPractice} />
                </div>
                {!s.hasQAPractice && (
                  <div style={{ marginTop: 10 }}>
                    <Chip bg="#FFF7ED" fg="#C2410C" icon="message">Phản biện = 0 · luyện Q&A để chấm</Chip>
                  </div>
                )}
              </TCCard>
            );
          })}
        </Reveal>
      )}
    </div>
  );
}
