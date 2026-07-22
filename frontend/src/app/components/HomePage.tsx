import { type CSSProperties, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CheckCircle, Play } from 'lucide-react';
import { PageType } from '@/app/App';
import {
  SKILLS, SKILL_ORDER, SESSION_TYPES, getModeTheme, type PresentationMode, type SkillDef,
} from '@/app/components/thesiscore/tokens';
import { Chip, PrimaryButton, TCIcon, TCProgressBar } from '@/app/components/thesiscore/primitives';
import { Reveal, useParallax } from '@/app/lib/motion';
import { fluid, fz, sp, usePhone } from '@/app/lib/responsive';

interface HomePageProps {
  onNavigate: (page: PageType) => void;
  isLoggedIn: boolean;
}

const EASE = [0.22, 1, 0.36, 1] as const;

// Landing — markets the product around the two skills, with a context chooser.
export function HomePage({ onNavigate, isLoggedIn }: HomePageProps) {
  const blobA = useParallax(48);
  const blobB = useParallax(-36);
  const panelDrift = useParallax(-26); // subtle scroll drift for the hero product panel
  const phone = usePhone();
  const reduce = useReducedMotion();

  const startSession = (mode?: PresentationMode) => {
    if (mode) localStorage.setItem('createSessionType', mode);
    onNavigate(isLoggedIn ? 'create' : 'register');
  };

  const blob = (s: { top?: string; left?: string; right?: string; bottom?: string; size: number; color: string }) => ({
    position: 'absolute' as const, top: s.top, left: s.left, right: s.right, bottom: s.bottom, width: s.size, height: s.size,
    background: s.color, borderRadius: '50%', filter: 'blur(76px)', pointerEvents: 'none' as const,
  });

  const heroAlign = phone ? 'center' : 'left';

  return (
    <div>
      {/* HERO — Editorial Offset: text left-below, product panel right-above */}
      <section style={{ position: 'relative', overflow: 'hidden', padding: `${fluid(56, 92)} ${sp.gutter} ${fluid(44, 68)}` }}>
        {/* Ambient mesh — reduced to 2 blobs, opacity ≤ .10 (avoid "AI blob slop") */}
        <div ref={blobA} className="tc-float" style={blob({ top: '2%', left: '6%', size: 380, color: 'rgba(37,99,235,.10)' })} />
        <div ref={blobB} className="tc-float" style={{ ...blob({ top: '10%', right: '4%', size: 340, color: 'rgba(124,58,237,.09)' }), animationDelay: '-3s' }} />

        <div
          style={{
            maxWidth: 1120, margin: '0 auto', position: 'relative', display: 'grid',
            gridTemplateColumns: phone ? '1fr' : 'minmax(0,1.04fr) minmax(0,0.96fr)',
            gap: fluid(28, 56), alignItems: 'center',
          }}
        >
          {/* Copy column */}
          <motion.div
            style={{ minWidth: 0, textAlign: heroAlign as 'left' | 'center' }}
            initial={reduce ? false : { opacity: 0, y: 18 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE }}
          >
            <Chip icon="spark" style={{ marginBottom: 20 }}>AI luyện thuyết trình · Cho sinh viên Việt Nam</Chip>
            <h1 style={{ fontSize: fz.hero, fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.03em', margin: '0 0 18px', color: 'var(--tc-text-1)', textWrap: 'balance' as const }}>
              Rèn 2 kỹ năng quyết định điểm bảo vệ: thuyết trình & <span className="tc-text-gradient-sunset">phản biện</span>
            </h1>
            <p style={{ fontSize: fz.lead, color: 'var(--tc-text-3)', lineHeight: 1.6, margin: '0 0 32px', maxWidth: 540, marginLeft: phone ? 'auto' : 0, marginRight: phone ? 'auto' : 0 }}>
              Tải tài liệu, AI chấm riêng từng kỹ năng sau mỗi buổi luyện và mô phỏng hỏi đáp phản biện cho mọi buổi nói trước đám đông.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: phone ? 'center' : 'flex-start', flexWrap: 'wrap', flexDirection: phone ? 'column' : 'row', alignItems: 'center' }}>
              <PrimaryButton size="lg" onClick={() => startSession()} style={phone ? { width: '100%', justifyContent: 'center' } : undefined}>
                {isLoggedIn ? 'Tạo buổi luyện tập' : 'Bắt đầu miễn phí'}
              </PrimaryButton>
              {!isLoggedIn && (
                <button
                  onClick={() => onNavigate('login')}
                  className="tc-focus"
                  style={{ padding: '15px 30px', width: phone ? '100%' : undefined, background: '#fff', color: 'var(--tc-text-2)', fontWeight: 700, fontSize: 15, border: '1px solid var(--tc-border-strong)', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  Đăng nhập
                </button>
              )}
            </div>
          </motion.div>

          {/* Product UI Panel Stack — the "image": a simulated AI scoring result card */}
          <motion.div
            style={{ minWidth: 0, perspective: 1000 }}
            initial={reduce ? false : { opacity: 0, y: 26, scale: 0.96 }}
            animate={reduce ? undefined : { opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.12, ease: EASE }}
          >
            <div ref={panelDrift} style={{ position: 'relative', maxWidth: phone ? 400 : undefined, margin: phone ? '4px auto 0' : 0 }}>
              <HeroScorePanel phone={phone} />
            </div>
          </motion.div>
        </div>
      </section>

      {/* DEMO — product video, right after Hero to show the app in motion */}
      <Reveal as="section" preset="fadeUp" style={{ padding: `0 ${sp.gutter} ${fluid(20, 32)}` }}>
        <div style={{ maxWidth: 880, margin: '0 auto' }}>
          <h2 style={{ fontSize: fz.h2, fontWeight: 800, textAlign: 'center', margin: '0 0 6px', letterSpacing: '-0.02em' }}>Xem ThesisCore hoạt động</h2>
          <p style={{ textAlign: 'center', color: 'var(--tc-text-3)', margin: `0 auto ${fluid(20, 28)}`, fontSize: fz.body, maxWidth: 540 }}>Video giới thiệu ngắn: từ tải tài liệu đến nhận điểm AI và mô phỏng phản biện.</p>
          <DemoVideo />
        </div>
      </Reveal>

      {/* TRUST STRIP — quiet beat, hairline separator above (Section System cadence) */}
      <Reveal as="section" preset="fadeUp" style={{ padding: `${fluid(4, 10)} ${sp.gutter} 4px` }}>
        <div style={{ maxWidth: 800, margin: '0 auto', paddingTop: fluid(14, 22), borderTop: '1px solid var(--tc-border-soft)', display: 'flex', gap: 20, justifyContent: 'center', fontSize: fz.small, color: 'var(--tc-text-4)', flexWrap: 'wrap' }}>
          {['Tặng credits khi đăng ký', 'Phản hồi AI tức thì', 'Tiêu chí riêng cho từng loại buổi'].map((s) => (
            <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle size={14} style={{ color: '#22C55E' }} />{s}
            </span>
          ))}
        </div>
      </Reveal>

      {/* TWO SKILLS — the product spine (Off-Grid Editorial: rebuttal card drops ~24px) */}
      <Reveal as="section" preset="fadeUp" style={{ maxWidth: 1040, margin: '0 auto', padding: `${fluid(28, 44)} ${sp.gutter} 8px` }}>
        <h2 style={{ fontSize: fz.h2, fontWeight: 800, textAlign: 'center', margin: '0 0 6px', letterSpacing: '-0.02em' }}>Hai kỹ năng, chấm tách bạch</h2>
        <p style={{ textAlign: 'center', color: 'var(--tc-text-3)', margin: `0 auto ${fluid(22, 30)}`, fontSize: fz.body, maxWidth: 540 }}>Thuyết trình và phản biện là hai năng lực khác nhau, nên AI chấm riêng từng kỹ năng để bạn biết chính xác phải cải thiện điều gì.</p>
        <Reveal preset="stagger" childSelector="> *" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 20, alignItems: 'start' }}>
          {SKILL_ORDER.map((id, i) => (
            <SkillIntroCard key={id} skill={SKILLS[id]} style={!phone && i === 1 ? { marginTop: 26 } : undefined} />
          ))}
        </Reveal>
      </Reveal>

      {/* CONTEXT CHOOSER */}
      <Reveal as="section" preset="fadeUp" style={{ maxWidth: 1040, margin: '0 auto', padding: `${fluid(36, 44)} ${sp.gutter} 16px` }}>
        <h2 style={{ fontSize: fz.h2, fontWeight: 800, textAlign: 'center', margin: '0 0 6px', letterSpacing: '-0.02em' }}>Chọn bối cảnh buổi của bạn</h2>
        <p style={{ textAlign: 'center', color: 'var(--tc-text-3)', margin: '0 0 26px', fontSize: fz.body }}>Bối cảnh quyết định giọng điệu câu hỏi phản biện. Cả hai đều chấm trên 2 kỹ năng như nhau.</p>
        <Reveal preset="stagger" childSelector="> *" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 20 }}>
          {(['thesis_defense', 'class_presentation'] as PresentationMode[]).map((tid) => (
            <ModeChooserCard key={tid} mode={tid} onPick={() => startSession(tid)} />
          ))}
        </Reveal>
      </Reveal>

      {/* HOW IT WORKS — Bento grid + giant 01–04 second-read numbers */}
      <Reveal as="section" preset="fadeUp" style={{ padding: `${sp.sectionY} ${sp.gutter} ${fluid(40, 56)}` }}>
        <div style={{ maxWidth: 1040, margin: '0 auto' }}>
          <h2 style={{ fontSize: fz.display, fontWeight: 800, textAlign: 'center', margin: '0 0 8px', letterSpacing: '-0.02em' }}>Cách hoạt động</h2>
          <p style={{ textAlign: 'center', color: 'var(--tc-text-3)', margin: `0 auto ${fluid(28, 44)}`, fontSize: fz.lead, maxWidth: 560 }}>Quy trình giống nhau cho mọi bối cảnh, luôn chấm trên 2 kỹ năng: thuyết trình & phản biện.</p>
          <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,210px),1fr))', gap: 28 }}>
            {/* Vertical Rhythm Line — thin connector through the icon row (desktop only) */}
            {!phone && (
              <div aria-hidden style={{ position: 'absolute', top: 32, left: '12%', right: '12%', height: 2, background: 'linear-gradient(90deg,transparent,var(--tc-border-strong) 20%,var(--tc-border-strong) 80%,transparent)', zIndex: 0, pointerEvents: 'none' }} />
            )}
            {HOW_STEPS.map((step, i) => (
              <HowStep key={step.num} step={step} index={i} reduce={!!reduce} />
            ))}
          </div>
        </div>
      </Reveal>

      {/* CTA — full-bleed brand gradient, single decisive action */}
      <Reveal as="section" preset="fadeUp" style={{ padding: `0 ${sp.gutter} ${sp.sectionY}` }}>
        <div style={{ maxWidth: 920, margin: '0 auto', padding: fluid(28, 48), borderRadius: 28, background: 'var(--tc-gradient-hero)', textAlign: 'center', position: 'relative', overflow: 'hidden', boxShadow: '0 30px 60px -20px rgba(37,99,235,.45)' }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ position: 'absolute', top: '50%', left: '50%', width: 180 + i * 110, height: 180 + i * 110, border: '1px solid rgba(255,255,255,.10)', borderRadius: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none' }} />
          ))}
          <h2 style={{ fontSize: fz.display, fontWeight: 800, color: '#fff', margin: '0 0 12px', letterSpacing: '-0.02em', position: 'relative' }}>Sẵn sàng cho buổi thuyết trình tiếp theo?</h2>
          <p style={{ fontSize: fz.lead, color: 'rgba(219,234,254,.95)', margin: '0 0 28px', position: 'relative' }}>Tạo tài khoản, nhận credits miễn phí và thử ngay với buổi của bạn.</p>
          <div style={{ display: 'flex', justifyContent: 'center', position: 'relative' }}>
            <button onClick={() => startSession()} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '16px 32px', width: phone ? '100%' : undefined, justifyContent: 'center', background: '#fff', color: '#1D4ED8', fontWeight: 700, fontSize: 15, border: 0, borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-xl)' }}>
              {isLoggedIn ? 'Tạo buổi mới' : 'Tạo buổi đầu tiên'}<TCIcon name="arrow" size={17} />
            </button>
          </div>
        </div>
      </Reveal>
    </div>
  );
}

/* ── Demo video ───────────────────────────────────────────────────────────
   Native <video>, poster-first with a play overlay so nothing autoplays. */
function DemoVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  return (
    <div
      style={{
        position: 'relative', borderRadius: 24, overflow: 'hidden', background: '#0B1120',
        border: '1px solid var(--tc-border-soft)', boxShadow: 'var(--tc-shadow-xl)', aspectRatio: '16/9',
      }}
    >
      <video
        ref={videoRef}
        src="/videos/demo.mp4"
        poster="/videos/demo-poster.jpg"
        controls={playing}
        preload="metadata"
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        style={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover' }}
      />
      {!playing && (
        <button
          type="button"
          aria-label="Phát video giới thiệu"
          onClick={() => videoRef.current?.play()}
          className="tc-focus"
          style={{
            position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', width: '100%', height: '100%',
            background: 'rgba(11,17,32,.25)', border: 0, cursor: 'pointer', padding: 0,
          }}
        >
          <span
            style={{
              width: 76, height: 76, borderRadius: '50%', background: '#fff', display: 'grid', placeItems: 'center',
              boxShadow: '0 20px 40px -12px rgba(0,0,0,.5)', transition: 'transform .2s var(--tc-ease-out)',
            }}
          >
            <Play size={30} style={{ color: '#1D4ED8', marginLeft: 4 }} fill="#1D4ED8" />
          </span>
        </button>
      )}
    </div>
  );
}

/* ── Hero Product UI Panel Stack ─────────────────────────────────────────
   A code-built "image": mock of the AI scoring result card. Two score bars +
   an AI comment line, with a subtly offset back panel for depth (the "stack"). */
function HeroScorePanel({ phone }: { phone: boolean }) {
  const rows = [
    { label: 'Thuyết trình', icon: 'presentation', score: '8.5', pct: 85, grad: 'linear-gradient(90deg,#2563EB,#6366F1)', fg: '#1D4ED8' },
    { label: 'Phản biện', icon: 'message', score: '7.0', pct: 70, grad: 'var(--tc-gradient-coral)', fg: '#DB2777' },
  ];
  return (
    <div style={{ position: 'relative' }}>
      {/* Back panel — offset & rotated for a stacked-card feel */}
      <div
        aria-hidden
        style={{ position: 'absolute', inset: 0, borderRadius: 24, background: '#fff', border: '1px solid var(--tc-border-soft)', boxShadow: 'var(--tc-shadow-card)', transform: 'rotate(3.2deg) translate(10px,12px)', opacity: 0.55, zIndex: 0 }}
      />
      {/* Front panel — the result card */}
      <div
        style={{ position: 'relative', zIndex: 1, background: '#fff', borderRadius: 24, border: '1px solid var(--tc-border-soft)', boxShadow: 'var(--tc-shadow-xl)', padding: fluid(18, 24), transform: phone ? 'none' : 'rotate(-1.6deg)' }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--tc-gradient-brand)', display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0, boxShadow: 'var(--tc-shadow-blue)' }}>
              <TCIcon name="spark" size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--tc-text-1)', lineHeight: 1.2 }}>Kết quả buổi luyện</div>
              <div style={{ fontSize: 11.5, color: 'var(--tc-text-4)', fontWeight: 600 }}>Bảo vệ đồ án · vừa chấm xong</div>
            </div>
          </div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 999, background: '#F0FDF4', color: '#15803D', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
            <CheckCircle size={12} />AI đã chấm
          </span>
        </div>

        {/* Score rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          {rows.map((r) => (
            <div key={r.label}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 700, color: 'var(--tc-text-2)' }}>
                  <TCIcon name={r.icon} size={14} style={{ color: r.fg }} />{r.label}
                </span>
                <span style={{ fontSize: 15, fontWeight: 800, color: r.fg }} className="tabular-nums">
                  {r.score}<span style={{ fontSize: 11, color: 'var(--tc-text-4)', fontWeight: 700 }}>/10</span>
                </span>
              </div>
              <TCProgressBar value={r.pct} gradient={r.grad} height={9} track="#F1EFEA" />
            </div>
          ))}
        </div>

        {/* AI comment */}
        <div style={{ marginTop: 18, background: '#FBF9F6', border: '1px solid var(--tc-border-soft)', borderRadius: 14, padding: '13px 14px' }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--tc-text-4)', marginBottom: 5 }}>Nhận xét AI</div>
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: 'var(--tc-text-3)' }}>
            Mở đầu cuốn hút, luận điểm mạch lạc. Khi bị hỏi dồn, hãy giữ nhịp thở và bám sát trọng tâm để phần phản biện chắc hơn.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── How it works step ────────────────────────────────────────────────── */
interface HowStepData {
  icon: string; num: string; title: string; desc: string; grad: string; shadow: string; numColor: string;
}
const HOW_STEPS: HowStepData[] = [
  { icon: 'target', num: '01', title: 'Chọn bối cảnh', desc: 'Bảo vệ đồ án hay thuyết trình trên lớp, app tự điều chỉnh câu hỏi phản biện.', grad: 'var(--tc-gradient-brand)', shadow: 'var(--tc-shadow-blue)', numColor: '#3B82F6' },
  { icon: 'upload', num: '02', title: 'Tải tài liệu', desc: 'Upload slide, báo cáo hoặc video buổi tập của bạn.', grad: 'linear-gradient(135deg,#7C3AED,#DB2777)', shadow: '0 14px 32px -10px rgba(124,58,237,.45)', numColor: '#A855F7' },
  { icon: 'presentation', num: '03', title: 'AI chấm 2 kỹ năng', desc: 'Nhận điểm riêng cho thuyết trình & phản biện, kèm nhận xét.', grad: 'var(--tc-gradient-coral)', shadow: 'var(--tc-shadow-coral)', numColor: '#FB6F5A' },
  { icon: 'trend', num: '04', title: 'Theo dõi tiến bộ', desc: 'Mọi buổi góp vào tiến trình chung, xem 2 kỹ năng khá lên theo thời gian.', grad: 'var(--tc-gradient-teal)', shadow: 'var(--tc-shadow-teal)', numColor: '#14B8A6' },
];

function HowStep({ step, index, reduce }: { step: HowStepData; index: number; reduce: boolean }) {
  // Giant number drifts on scroll — alternate direction for rhythm. Reduced-motion safe (useParallax guards it).
  const numRef = useParallax<HTMLSpanElement>(index % 2 === 0 ? 16 : -16);
  return (
    <motion.div
      style={{ position: 'relative', textAlign: 'center' }}
      initial={reduce ? false : { opacity: 0, y: 22 }}
      whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5, delay: index * 0.09, ease: EASE }}
    >
      {/* Second-read moment: oversized faded step number behind the icon */}
      <div aria-hidden style={{ position: 'absolute', inset: '-26px 0 auto 0', display: 'grid', placeItems: 'center', zIndex: 0, pointerEvents: 'none' }}>
        <span ref={numRef} className="tabular-nums" style={{ fontSize: fluid(96, 148), fontWeight: 800, lineHeight: 1, color: step.numColor, opacity: 0.08, letterSpacing: '-0.04em' }}>{step.num}</span>
      </div>

      <motion.div
        whileHover={{ y: -4, rotate: -3 }}
        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
        style={{ position: 'relative', zIndex: 1, width: 64, height: 64, margin: '0 auto 16px', background: step.grad, color: '#fff', borderRadius: 20, display: 'grid', placeItems: 'center', boxShadow: step.shadow }}
      >
        <TCIcon name={step.icon} size={26} />
      </motion.div>
      <div className="tabular-nums" style={{ position: 'relative', zIndex: 1, fontSize: 11, fontWeight: 800, color: step.numColor, letterSpacing: '0.14em', marginBottom: 6 }}>{step.num}</div>
      <h3 style={{ position: 'relative', zIndex: 1, fontSize: fz.h3, fontWeight: 700, margin: '0 0 6px' }}>{step.title}</h3>
      <p style={{ position: 'relative', zIndex: 1, fontSize: fz.small, color: 'var(--tc-text-3)', lineHeight: 1.5, margin: 0 }}>{step.desc}</p>
    </motion.div>
  );
}

function SkillIntroCard({ skill, style }: { skill: SkillDef; style?: CSSProperties }) {
  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      style={{ display: 'flex', gap: 16, padding: sp.cardPad, background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 20, boxShadow: 'var(--tc-shadow-card)', borderTop: `3px solid ${skill.accent}`, ...style }}
    >
      <div style={{ width: 52, height: 52, borderRadius: 15, background: `linear-gradient(135deg,${skill.ring1},${skill.ring2})`, display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0, boxShadow: `0 10px 22px -8px ${skill.glow}` }}>
        <TCIcon name={skill.icon} size={26} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
          <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0, letterSpacing: '-0.01em' }}>Kỹ năng {skill.name}</h3>
          <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 999, background: skill.soft, color: skill.chipFg }}>{skill.criteria.length} tiêu chí</span>
        </div>
        <p style={{ fontSize: fz.small, color: 'var(--tc-text-3)', lineHeight: 1.55, margin: '0 0 12px' }}>{skill.blurb}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
          {skill.criteria.map((c) => (
            <span key={c.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', background: skill.soft, color: skill.chipFg, borderRadius: 999, fontSize: 11.5, fontWeight: 600 }}>
              <TCIcon name={c.icon} size={11} />{c.name}
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function ModeChooserCard({ mode, onPick }: { mode: PresentationMode; onPick: () => void }) {
  const type = SESSION_TYPES[mode];
  const theme = getModeTheme(mode);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Bắt đầu buổi luyện: ${type.name}`}
      className="tc-focus"
      onClick={onPick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } }}
      onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-6px)'; e.currentTarget.style.boxShadow = `0 26px 50px -16px ${theme.glow}`; e.currentTarget.style.borderColor = theme.accent; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = 'var(--tc-shadow-card)'; e.currentTarget.style.borderColor = 'var(--tc-border-soft)'; }}
      style={{ cursor: 'pointer', background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 22, padding: sp.cardPad, boxShadow: 'var(--tc-shadow-card)', transition: 'all .25s var(--tc-ease-out)', position: 'relative', overflow: 'hidden' }}
    >
      <div style={{ position: 'absolute', top: -60, right: -40, width: 180, height: 180, background: theme.soft, borderRadius: '50%', opacity: 0.6, pointerEvents: 'none' }} />
      <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 16 }}>
        <div style={{ width: 52, height: 52, borderRadius: 15, background: theme.gradient, display: 'grid', placeItems: 'center', color: '#fff', boxShadow: `0 10px 22px -8px ${theme.glow}`, flexShrink: 0 }}>
          <TCIcon name={type.icon} size={26} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, paddingTop: 2, flex: 1, minWidth: 0 }}>
          <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0, color: 'var(--tc-text-1)', letterSpacing: '-0.01em', lineHeight: 1.2 }}>{type.name}</h3>
          <p style={{ fontSize: 12.5, color: theme.accent, fontWeight: 600, margin: 0, lineHeight: 1.3 }}>2 kỹ năng · {type.qaPersona}</p>
        </div>
      </div>
      <p style={{ position: 'relative', fontSize: fz.body, color: 'var(--tc-text-3)', lineHeight: 1.55, margin: '0 0 16px', minHeight: 44 }}>{type.blurb}</p>
      <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {type.examples.map((ex) => (
          <span key={ex} style={{ padding: '5px 11px', background: theme.soft, color: theme.chipFg, borderRadius: 999, fontSize: 11.5, fontWeight: 600 }}>{ex}</span>
        ))}
      </div>
      <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, color: theme.accent, fontWeight: 700, fontSize: 14 }}>
        Tạo buổi {type.short.toLowerCase()}<TCIcon name="arrow" size={15} />
      </div>
    </div>
  );
}

export default HomePage;
