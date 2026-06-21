import { motion } from 'motion/react';
import {
  Upload, Sparkles, Mic, BookOpen, Zap, LayoutDashboard,
  ArrowLeft, ArrowRight, ChevronDown, ShieldCheck,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { Chip, PrimaryButton } from '@/app/components/thesiscore/primitives';
import { Reveal, useParallax } from '@/app/lib/motion';
import { fluid, fz, sp, usePhone } from '@/app/lib/responsive';

interface GuidePageProps {
  onNavigate: (page: PageType) => void;
  isLoggedIn: boolean;
}

const STEPS = [
  { num: '01', title: 'Tạo tài khoản', desc: 'Đăng ký miễn phí trong 1 phút và nhận credits khởi đầu để dùng thử mọi tính năng.', grad: 'var(--tc-gradient-brand)', glow: 'var(--tc-shadow-blue)', color: '#3B82F6' },
  { num: '02', title: 'Chọn bối cảnh & tải tài liệu', desc: 'Bảo vệ đồ án hay thuyết trình trên lớp — tải slide, báo cáo hoặc video buổi tập của bạn.', grad: 'linear-gradient(135deg,#7C3AED,#DB2777)', glow: '0 14px 32px -10px rgba(124,58,237,.45)', color: '#A855F7' },
  { num: '03', title: 'Luyện tập & AI chấm điểm', desc: 'Trình bày và trả lời câu hỏi phản biện. AI chấm riêng kỹ năng thuyết trình & phản biện kèm nhận xét.', grad: 'var(--tc-gradient-coral)', glow: 'var(--tc-shadow-coral)', color: '#FB6F5A' },
  { num: '04', title: 'Theo dõi tiến bộ', desc: 'Mọi buổi góp vào tiến trình chung — xem 2 kỹ năng khá lên theo thời gian trên Dashboard.', grad: 'var(--tc-gradient-teal)', glow: 'var(--tc-shadow-teal)', color: '#14B8A6' },
] as const;

const FEATURES: { Icon: typeof Upload; title: string; desc: string; page: PageType; grad: string; glow: string }[] = [
  { Icon: Upload, title: 'Tải tài liệu', desc: 'Upload slide, báo cáo hoặc video buổi tập để AI có ngữ cảnh chấm điểm chính xác.', page: 'upload', grad: 'var(--tc-gradient-brand)', glow: 'var(--tc-shadow-blue)' },
  { Icon: Sparkles, title: 'AI phân tích 2 kỹ năng', desc: 'Nhận điểm riêng cho thuyết trình & phản biện, kèm nhận xét cụ thể từng tiêu chí.', page: 'analysis', grad: 'linear-gradient(135deg,#7C3AED,#DB2777)', glow: '0 14px 32px -10px rgba(124,58,237,.45)' },
  { Icon: Mic, title: 'Bảo vệ thử & Hỏi đáp', desc: 'Mô phỏng hội đồng đặt câu hỏi phản biện theo đúng bối cảnh buổi của bạn.', page: 'defense', grad: 'var(--tc-gradient-coral)', glow: 'var(--tc-shadow-coral)' },
  { Icon: BookOpen, title: 'Tiếng Anh chuyên ngành', desc: 'Luyện từ vựng và mẫu câu học thuật để trình bày tự tin bằng tiếng Anh.', page: 'english', grad: 'var(--tc-gradient-teal)', glow: 'var(--tc-shadow-teal)' },
  { Icon: LayoutDashboard, title: 'Theo dõi tiến bộ', desc: 'Dashboard tổng hợp điểm qua các buổi để thấy bạn tiến bộ theo thời gian.', page: 'dashboard', grad: 'linear-gradient(135deg,#0EA5E9,#2563EB)', glow: '0 14px 32px -10px rgba(14,165,233,.4)' },
  { Icon: Zap, title: 'Credits & Bảng giá', desc: 'Mỗi lượt dùng AI tiêu một ít credits. Xem các gói và số dư tại trang Bảng giá.', page: 'pricing', grad: 'var(--tc-gradient-sunset)', glow: '0 14px 32px -10px rgba(245,158,11,.4)' },
];

const FAQS = [
  { q: 'ThesisCore là gì?', a: 'ThesisCore là nền tảng AI giúp sinh viên Việt Nam luyện 2 kỹ năng quyết định khi nói trước đám đông: thuyết trình và phản biện. Bạn tải tài liệu, AI chấm điểm sau mỗi buổi luyện và mô phỏng hỏi đáp phản biện.' },
  { q: 'Tôi có phải trả phí không?', a: 'Bạn được tặng credits miễn phí khi đăng ký để dùng thử các tính năng AI. Khi cần thêm, có thể nạp credits qua các gói trên trang Bảng giá.' },
  { q: 'Credits hoạt động thế nào?', a: 'Mỗi lượt sử dụng AI (phân tích buổi luyện, tạo câu hỏi phản biện…) sẽ tiêu một lượng credits nhất định. Số dư hiển thị trên thanh điều hướng và trong hồ sơ của bạn.' },
  { q: 'Dữ liệu của tôi có được bảo mật không?', a: 'Có. Tài liệu bạn tải lên chỉ dùng để phục vụ việc chấm điểm và luyện tập của chính bạn. Xem chi tiết tại trang Chính sách bảo mật.' },
  { q: 'AI chấm điểm dựa trên gì?', a: 'AI đánh giá theo bộ tiêu chí riêng cho từng kỹ năng và từng bối cảnh buổi (bảo vệ đồ án hoặc thuyết trình trên lớp), rồi đưa ra điểm và nhận xét để bạn cải thiện.' },
] as const;

export function GuidePage({ onNavigate, isLoggedIn }: GuidePageProps) {
  const phone = usePhone();
  const blobA = useParallax(40);

  const startCta = () => onNavigate(isLoggedIn ? 'create' : 'register');

  return (
    <div>
      {/* HERO */}
      <section style={{ position: 'relative', overflow: 'hidden', padding: `${fluid(40, 64)} ${sp.gutter} ${fluid(20, 32)}`, textAlign: 'center' }}>
        <div ref={blobA} className="tc-float" style={{ position: 'absolute', top: '4%', left: '14%', width: 320, height: 320, background: 'rgba(37,99,235,.12)', borderRadius: '50%', filter: 'blur(72px)', pointerEvents: 'none' }} />
        <motion.div
          style={{ maxWidth: 720, margin: '0 auto', position: 'relative' }}
          initial={{ opacity: 0, y: 18 }}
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
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
            <Chip icon="lightbulb">Hướng dẫn sử dụng</Chip>
          </div>
          <h1 style={{ fontSize: fz.hero, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.03em', margin: '0 0 16px', color: 'var(--tc-text-1)', textWrap: 'balance' }}>
            Bắt đầu với <span className="tc-text-gradient">ThesisCore</span> trong vài phút
          </h1>
          <p style={{ fontSize: fz.lead, color: 'var(--tc-text-3)', lineHeight: 1.6, margin: 0, maxWidth: 560, marginLeft: 'auto', marginRight: 'auto' }}>
            Tất cả những gì bạn cần biết để luyện thuyết trình và phản biện hiệu quả — từ tạo buổi đầu tiên đến theo dõi tiến bộ.
          </p>
        </motion.div>
      </section>

      {/* STEPS */}
      <Reveal as="section" preset="fadeUp" style={{ maxWidth: 1040, margin: '0 auto', padding: `${fluid(20, 32)} ${sp.gutter}` }}>
        <h2 style={{ fontSize: fz.h2, fontWeight: 800, textAlign: 'center', margin: '0 0 6px', letterSpacing: '-0.02em' }}>Bắt đầu trong 4 bước</h2>
        <p style={{ textAlign: 'center', color: 'var(--tc-text-3)', margin: '0 0 28px', fontSize: fz.body }}>Quy trình giống nhau cho mọi bối cảnh buổi.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))', gap: 18 }}>
          {STEPS.map((s, i) => (
            <motion.div
              key={s.num}
              style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 18, padding: sp.cardPad, boxShadow: 'var(--tc-shadow-card)' }}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.45, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              <div style={{ width: 48, height: 48, borderRadius: 14, background: s.grad, color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 16, boxShadow: s.glow, marginBottom: 14 }} className="tabular-nums">{s.num}</div>
              <h3 style={{ fontSize: fz.h3, fontWeight: 700, margin: '0 0 6px' }}>{s.title}</h3>
              <p style={{ fontSize: fz.small, color: 'var(--tc-text-3)', lineHeight: 1.55, margin: 0 }}>{s.desc}</p>
            </motion.div>
          ))}
        </div>
      </Reveal>

      {/* FEATURES */}
      <Reveal as="section" preset="fadeUp" style={{ maxWidth: 1040, margin: '0 auto', padding: `${fluid(28, 44)} ${sp.gutter}` }}>
        <h2 style={{ fontSize: fz.h2, fontWeight: 800, textAlign: 'center', margin: '0 0 6px', letterSpacing: '-0.02em' }}>Khám phá các tính năng</h2>
        <p style={{ textAlign: 'center', color: 'var(--tc-text-3)', margin: '0 0 28px', fontSize: fz.body }}>Bấm vào từng thẻ để mở tính năng tương ứng.</p>
        <Reveal preset="stagger" childSelector="> *" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))', gap: 18 }}>
          {FEATURES.map(({ Icon, title, desc, page, grad, glow }) => (
            <button
              key={title}
              onClick={() => onNavigate(page)}
              className="tc-focus"
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = 'var(--tc-shadow-lg)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = 'var(--tc-shadow-card)'; }}
              style={{ textAlign: 'left', cursor: 'pointer', background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 18, padding: sp.cardPad, boxShadow: 'var(--tc-shadow-card)', transition: 'all .25s var(--tc-ease-out)', fontFamily: 'inherit', display: 'flex', flexDirection: 'column' }}
            >
              <div style={{ width: 48, height: 48, borderRadius: 14, background: grad, color: '#fff', display: 'grid', placeItems: 'center', boxShadow: glow, marginBottom: 14 }}>
                <Icon size={22} />
              </div>
              <h3 style={{ fontSize: fz.h3, fontWeight: 700, margin: '0 0 6px', color: 'var(--tc-text-1)' }}>{title}</h3>
              <p style={{ fontSize: fz.small, color: 'var(--tc-text-3)', lineHeight: 1.55, margin: '0 0 14px', flex: 1 }}>{desc}</p>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: fz.small, fontWeight: 700, color: 'var(--tc-brand-1)' }}>
                Mở tính năng <ArrowRight size={14} />
              </span>
            </button>
          ))}
        </Reveal>
      </Reveal>

      {/* FAQ */}
      <Reveal as="section" preset="fadeUp" style={{ maxWidth: 760, margin: '0 auto', padding: `${fluid(28, 44)} ${sp.gutter}` }}>
        <h2 style={{ fontSize: fz.h2, fontWeight: 800, textAlign: 'center', margin: '0 0 24px', letterSpacing: '-0.02em' }}>Câu hỏi thường gặp</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {FAQS.map(({ q, a }) => (
            <details
              key={q}
              className="tc-faq"
              style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 14, boxShadow: 'var(--tc-shadow-card)', overflow: 'hidden' }}
            >
              <summary
                className="tc-focus"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 18px', cursor: 'pointer', fontWeight: 700, fontSize: fz.body, color: 'var(--tc-text-1)', listStyle: 'none' }}
              >
                {q}
                <ChevronDown size={18} style={{ flexShrink: 0, color: 'var(--tc-text-4)' }} className="tc-faq-chev" />
              </summary>
              <div style={{ padding: '0 18px 16px', fontSize: fz.small, color: 'var(--tc-text-3)', lineHeight: 1.6 }}>{a}</div>
            </details>
          ))}
        </div>
        <p style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, fontSize: fz.small, color: 'var(--tc-text-3)' }}>
          <ShieldCheck size={15} style={{ color: 'var(--tc-teal)' }} />
          Còn thắc mắc?{' '}
          <button onClick={() => onNavigate('contact')} className="tc-focus" style={{ background: 'none', border: 0, padding: 0, color: 'var(--tc-brand-1)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: fz.small, textDecoration: 'underline' }}>
            Liên hệ với chúng tôi
          </button>
        </p>
      </Reveal>

      {/* CTA */}
      <Reveal as="section" preset="fadeUp" style={{ padding: `${fluid(20, 32)} ${sp.gutter} ${sp.sectionY}` }}>
        <div style={{ maxWidth: 920, margin: '0 auto', padding: fluid(28, 48), borderRadius: 28, background: 'var(--tc-gradient-hero)', textAlign: 'center', position: 'relative', overflow: 'hidden', boxShadow: '0 30px 60px -20px rgba(37,99,235,.45)' }}>
          <h2 style={{ fontSize: fz.display, fontWeight: 800, color: '#fff', margin: '0 0 12px', letterSpacing: '-0.02em' }}>Sẵn sàng luyện tập?</h2>
          <p style={{ fontSize: fz.lead, color: 'rgba(219,234,254,.95)', margin: '0 0 28px' }}>Tạo tài khoản, nhận credits miễn phí và thử ngay với buổi của bạn.</p>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <button onClick={startCta} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '16px 32px', width: phone ? '100%' : undefined, justifyContent: 'center', background: '#fff', color: '#1D4ED8', fontWeight: 700, fontSize: 15, border: 0, borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-xl)' }}>
              {isLoggedIn ? 'Tạo buổi mới' : 'Bắt đầu miễn phí'}<ArrowRight size={17} />
            </button>
          </div>
        </div>
      </Reveal>
    </div>
  );
}

export default GuidePage;
