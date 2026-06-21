import { type ReactNode } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ScrollText, Info, Mail } from 'lucide-react';
import { PageType } from '@/app/App';
import { Reveal } from '@/app/lib/motion';
import { fluid, fz, sp, usePhone } from '@/app/lib/responsive';

export interface LegalSection {
  id: string;
  heading: string;
  body: ReactNode;
}

interface LegalPageProps {
  title: string;
  /** Ngày cập nhật, đã định dạng sẵn (vd "21/06/2026"). */
  updatedAt: string;
  intro: ReactNode;
  sections: LegalSection[];
  onNavigate: (page: PageType) => void;
}

/**
 * Khung dùng chung cho các trang pháp lý (Điều khoản, Chính sách bảo mật).
 * Nội dung được truyền vào dưới dạng `sections`; layout này lo phần trình bày,
 * mục lục neo, disclaimer và CTA liên hệ.
 */
export function LegalPage({ title, updatedAt, intro, sections, onNavigate }: LegalPageProps) {
  const phone = usePhone();

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div>
      {/* HERO */}
      <section style={{ position: 'relative', overflow: 'hidden', padding: `${fluid(36, 56)} ${sp.gutter} ${fluid(16, 24)}` }}>
        <div className="tc-float" style={{ position: 'absolute', top: '0%', right: '12%', width: 280, height: 280, background: 'rgba(124,58,237,.10)', borderRadius: '50%', filter: 'blur(72px)', pointerEvents: 'none' }} />
        <motion.div
          style={{ maxWidth: 880, margin: '0 auto', position: 'relative' }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <button
            onClick={() => onNavigate('home')}
            className="tc-focus"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 18, padding: '6px 12px', background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 999, color: 'var(--tc-text-3)', fontSize: fz.small, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
          >
            <ArrowLeft size={14} /> Về trang chủ
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 52, height: 52, borderRadius: 15, background: 'var(--tc-gradient-brand)', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: 'var(--tc-shadow-blue)', flexShrink: 0 }}>
              <ScrollText size={24} />
            </div>
            <div>
              <h1 style={{ fontSize: fz.h1, fontWeight: 800, letterSpacing: '-0.02em', margin: 0, color: 'var(--tc-text-1)' }}>{title}</h1>
              <p style={{ fontSize: fz.small, color: 'var(--tc-text-4)', margin: '4px 0 0' }}>Cập nhật lần cuối: {updatedAt}</p>
            </div>
          </div>
        </motion.div>
      </section>

      {/* BODY */}
      <section style={{ maxWidth: 880, margin: '0 auto', padding: `${fluid(8, 16)} ${sp.gutter} ${sp.sectionY}` }}>
        <div style={{ display: 'grid', gridTemplateColumns: phone ? '1fr' : '230px 1fr', gap: 28, alignItems: 'start' }}>
          {/* TOC */}
          <nav
            aria-label="Mục lục"
            style={{
              position: phone ? 'static' : 'sticky', top: 88,
              background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 16,
              padding: '14px 8px', boxShadow: 'var(--tc-shadow-card)',
            }}
          >
            <p style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--tc-text-4)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '0 10px', margin: '4px 0 8px' }}>Nội dung</p>
            <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: phone ? 'column' : 'column', gap: 2 }}>
              {sections.map((s, i) => (
                <li key={s.id}>
                  <button
                    onClick={() => scrollTo(s.id)}
                    className="tc-focus"
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 10px', borderRadius: 9, background: 'none', border: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: fz.small, color: 'var(--tc-text-3)', lineHeight: 1.4 }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--tc-soft, #F5F4F0)'; e.currentTarget.style.color = 'var(--tc-brand-1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = 'var(--tc-text-3)'; }}
                  >
                    <span className="tabular-nums" style={{ color: 'var(--tc-text-4)', marginRight: 8 }}>{String(i + 1).padStart(2, '0')}</span>
                    {s.heading}
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          {/* Content */}
          <div style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 22, padding: fluid(20, 36), boxShadow: 'var(--tc-shadow-card)' }}>
            <p style={{ fontSize: fz.body, color: 'var(--tc-text-2)', lineHeight: 1.7, margin: '0 0 8px' }}>{intro}</p>

            {/* Disclaimer */}
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: 12, padding: '12px 14px', margin: '16px 0 8px' }}>
              <Info size={16} style={{ color: '#EA580C', marginTop: 2, flexShrink: 0 }} />
              <p style={{ fontSize: fz.small, color: '#9A3412', lineHeight: 1.55, margin: 0 }}>
                Đây là văn bản mẫu phục vụ sản phẩm học tập, không phải tư vấn pháp lý. Với mục đích thương mại thực tế, vui lòng tham vấn chuyên gia pháp lý.
              </p>
            </div>

            {sections.map((s, i) => (
              <Reveal key={s.id} preset="fadeUp" style={{ scrollMarginTop: 88, paddingTop: i === 0 ? 12 : 24 }}>
                <h2 id={s.id} style={{ fontSize: fz.h3, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.01em', margin: '0 0 10px', scrollMarginTop: 88 }}>
                  <span className="tabular-nums" style={{ color: 'var(--tc-brand-1)', marginRight: 8 }}>{String(i + 1).padStart(2, '0')}.</span>
                  {s.heading}
                </h2>
                <div style={{ fontSize: fz.body, color: 'var(--tc-text-2)', lineHeight: 1.7 }}>{s.body}</div>
              </Reveal>
            ))}

            {/* Contact CTA */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 28, paddingTop: 20, borderTop: '1px solid var(--tc-border-soft)' }}>
              <p style={{ fontSize: fz.small, color: 'var(--tc-text-3)', margin: 0 }}>Bạn có câu hỏi về văn bản này?</p>
              <button
                onClick={() => onNavigate('contact')}
                className="tc-focus"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', background: 'var(--tc-gradient-brand)', color: '#fff', fontWeight: 700, fontSize: fz.small, border: 0, borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-blue)' }}
              >
                <Mail size={15} /> Liên hệ với chúng tôi
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default LegalPage;
