import { motion } from 'motion/react';
import { CheckCircle } from 'lucide-react';
import { PageType } from '@/app/App';
import {
  SKILLS, SKILL_ORDER, SESSION_TYPES, getModeTheme, type PresentationMode, type SkillDef,
} from '@/app/components/thesiscore/tokens';
import { Chip, PrimaryButton, TCIcon } from '@/app/components/thesiscore/primitives';
import { Reveal, useParallax } from '@/app/lib/motion';
import { fluid, fz, sp, usePhone } from '@/app/lib/responsive';

interface HomePageProps {
  onNavigate: (page: PageType) => void;
  isLoggedIn: boolean;
}

// Landing — markets the product around the two skills, with a context chooser.
export function HomePage({ onNavigate, isLoggedIn }: HomePageProps) {
  const blobA = useParallax(50);
  const blobB = useParallax(-40);
  const phone = usePhone();

  const startSession = (mode?: PresentationMode) => {
    if (mode) localStorage.setItem('createSessionType', mode);
    onNavigate(isLoggedIn ? 'create' : 'register');
  };

  const blob = (s: { top?: string; left?: string; right?: string; bottom?: string; size: number; color: string }) => ({
    position: 'absolute' as const, top: s.top, left: s.left, right: s.right, bottom: s.bottom, width: s.size, height: s.size,
    background: s.color, borderRadius: '50%', filter: 'blur(72px)', pointerEvents: 'none' as const,
  });

  return (
    <div>
      {/* HERO */}
      <section style={{ position: 'relative', overflow: 'hidden', padding: `${fluid(60, 96)} ${sp.gutter} ${fluid(44, 60)}`, textAlign: 'center' }}>
        <div ref={blobA} className="tc-float" style={blob({ top: '4%', left: '10%', size: 380, color: 'rgba(37,99,235,.14)' })} />
        <div ref={blobB} className="tc-float" style={{ ...blob({ top: '2%', right: '8%', size: 340, color: 'rgba(124,58,237,.13)' }), animationDelay: '-3s' }} />
        <div className="tc-float" style={{ ...blob({ bottom: '0%', right: '24%', size: 300, color: 'rgba(251,111,90,.12)' }), animationDelay: '-5s' }} />
        <div className="tc-float" style={{ ...blob({ bottom: '6%', left: '18%', size: 280, color: 'rgba(20,184,166,.12)' }), animationDelay: '-1.5s' }} />
        <motion.div
          style={{ maxWidth: 800, margin: '0 auto', position: 'relative' }}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <Chip icon="spark" style={{ marginBottom: 20 }}>AI luyện thuyết trình · Cho sinh viên Việt Nam</Chip>
          <h1 style={{ fontSize: fz.hero, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.03em', margin: '0 0 18px', color: 'var(--tc-text-1)', textWrap: 'balance' as const }}>
            Rèn 2 kỹ năng quyết định: <span className="tc-text-gradient">thuyết trình</span> & <span className="tc-text-gradient-sunset">phản biện</span>
          </h1>
          <p style={{ fontSize: fz.lead, color: 'var(--tc-text-3)', lineHeight: 1.6, margin: '0 0 32px', maxWidth: 600, marginLeft: 'auto', marginRight: 'auto' }}>
            Tải tài liệu, AI chấm riêng từng kỹ năng sau mỗi buổi luyện, theo dõi tiến bộ và mô phỏng hỏi đáp phản biện cho mọi loại buổi nói trước đám đông.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', flexDirection: phone ? 'column' : 'row', alignItems: 'center' }}>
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
      </section>

      {/* TRUST STRIP — moved out of the hero (Hero Stack Discipline: max 4 elements) */}
      <Reveal as="section" preset="fadeUp" style={{ padding: `0 ${sp.gutter} 4px` }}>
        <div style={{ maxWidth: 800, margin: '0 auto', display: 'flex', gap: 20, justifyContent: 'center', fontSize: fz.small, color: 'var(--tc-text-4)', flexWrap: 'wrap' }}>
          {['Tặng credits khi đăng ký', 'Phản hồi AI tức thì', 'Tiêu chí riêng cho từng loại buổi'].map((s) => (
            <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle size={14} style={{ color: '#22C55E' }} />{s}
            </span>
          ))}
        </div>
      </Reveal>

      {/* TWO SKILLS — the product spine */}
      <Reveal as="section" preset="fadeUp" style={{ maxWidth: 1040, margin: '0 auto', padding: `8px ${sp.gutter}` }}>
        <Reveal preset="stagger" childSelector="> *" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 20 }}>
          {SKILL_ORDER.map((id) => <SkillIntroCard key={id} skill={SKILLS[id]} />)}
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

      {/* HOW IT WORKS */}
      <Reveal as="section" preset="fadeUp" style={{ padding: `${sp.sectionY} ${sp.gutter} ${fluid(40, 56)}` }}>
        <div style={{ maxWidth: 1040, margin: '0 auto' }}>
          <h2 style={{ fontSize: fz.display, fontWeight: 800, textAlign: 'center', margin: '0 0 8px', letterSpacing: '-0.02em' }}>Cách hoạt động</h2>
          <p style={{ textAlign: 'center', color: 'var(--tc-text-3)', margin: `0 auto ${fluid(28, 44)}`, fontSize: fz.lead, maxWidth: 560 }}>Quy trình giống nhau cho mọi bối cảnh, luôn chấm trên 2 kỹ năng: thuyết trình & phản biện.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,210px),1fr))', gap: 28, position: 'relative' }}>
            {([
              ['target', '01', 'Chọn bối cảnh', 'Bảo vệ đồ án hay thuyết trình trên lớp, app tự điều chỉnh câu hỏi phản biện.', 'var(--tc-gradient-brand)', 'var(--tc-shadow-blue)', '#3B82F6'],
              ['upload', '02', 'Tải tài liệu', 'Upload slide, báo cáo hoặc video buổi tập của bạn.', 'linear-gradient(135deg,#7C3AED,#DB2777)', '0 14px 32px -10px rgba(124,58,237,.45)', '#A855F7'],
              ['presentation', '03', 'AI chấm 2 kỹ năng', 'Nhận điểm riêng cho thuyết trình & phản biện, kèm nhận xét.', 'var(--tc-gradient-coral)', 'var(--tc-shadow-coral)', '#FB6F5A'],
              ['trend', '04', 'Theo dõi tiến bộ', 'Mọi buổi góp vào tiến trình chung, xem 2 kỹ năng khá lên theo thời gian.', 'var(--tc-gradient-teal)', 'var(--tc-shadow-teal)', '#14B8A6'],
            ] as const).map(([icon, num, title, desc, grad, shadow, numColor], i) => (
              <motion.div
                key={num}
                style={{ textAlign: 'center', position: 'relative' }}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.5, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <motion.div
                  whileHover={{ y: -4, rotate: -3 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                  style={{ width: 64, height: 64, margin: '0 auto 16px', background: grad, color: '#fff', borderRadius: 20, display: 'grid', placeItems: 'center', boxShadow: shadow }}
                >
                  <TCIcon name={icon} size={26} />
                </motion.div>
                <div className="tabular-nums" style={{ fontSize: 11, fontWeight: 800, color: numColor, letterSpacing: '0.14em', marginBottom: 6 }}>{num}</div>
                <h3 style={{ fontSize: fz.h3, fontWeight: 700, margin: '0 0 6px' }}>{title}</h3>
                <p style={{ fontSize: fz.small, color: 'var(--tc-text-3)', lineHeight: 1.5, margin: 0 }}>{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </Reveal>

      {/* CTA */}
      <Reveal as="section" preset="fadeUp" style={{ padding: `0 ${sp.gutter} ${sp.sectionY}` }}>
        <div style={{ maxWidth: 920, margin: '0 auto', padding: fluid(28, 48), borderRadius: 28, background: 'var(--tc-gradient-hero)', textAlign: 'center', position: 'relative', overflow: 'hidden', boxShadow: '0 30px 60px -20px rgba(37,99,235,.45)' }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} style={{ position: 'absolute', top: '50%', left: '50%', width: 140 + i * 90, height: 140 + i * 90, border: '1px solid rgba(255,255,255,.10)', borderRadius: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none' }} />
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

function SkillIntroCard({ skill }: { skill: SkillDef }) {
  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      style={{ display: 'flex', gap: 16, padding: sp.cardPad, background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 20, boxShadow: 'var(--tc-shadow-card)', borderTop: `3px solid ${skill.accent}` }}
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
