import { useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import {
  Mail, Phone, MapPin, Clock, Send, ArrowLeft, Copy,
  MessageCircle, BookOpen,
} from 'lucide-react';
import { notify } from '@/app/lib/notify';
import { PageType } from '@/app/App';
import { Chip, PrimaryButton } from '@/app/components/thesiscore/primitives';
import { Reveal, useParallax } from '@/app/lib/motion';
import { fluid, fz, sp, usePhone } from '@/app/lib/responsive';

interface ContactPageProps {
  onNavigate: (page: PageType) => void;
}

const SUPPORT_EMAIL = 'support@thesiscore.vn';

const CONTACT_CARDS = [
  { icon: Mail, label: 'Email', value: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}`, grad: 'var(--tc-gradient-brand)', glow: 'var(--tc-shadow-blue)' },
  { icon: Phone, label: 'Điện thoại', value: '(+84) 0966 426 036', href: 'tel:+84966426036', grad: 'var(--tc-gradient-teal)', glow: 'var(--tc-shadow-teal)' },
  { icon: MapPin, label: 'Địa chỉ', value: 'Hà Nội & TP. Hồ Chí Minh, Việt Nam', href: null, grad: 'var(--tc-gradient-coral)', glow: 'var(--tc-shadow-coral)' },
  { icon: Clock, label: 'Giờ hỗ trợ', value: 'Thứ 2 – Thứ 6, 8:00–18:00 (GMT+7)', href: null, grad: 'linear-gradient(135deg,#7C3AED,#DB2777)', glow: '0 14px 32px -10px rgba(124,58,237,.45)' },
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactPage({ onNavigate }: ContactPageProps) {
  const phone = usePhone();
  const blobA = useParallax(40);
  const blobB = useParallax(-30);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const inputStyle: CSSProperties = {
    width: '100%', padding: '12px 14px', fontSize: fz.body, fontFamily: 'inherit',
    color: 'var(--tc-text-1)', background: '#fff',
    border: '1px solid var(--tc-border-strong)', borderRadius: 12,
  };
  const labelStyle: CSSProperties = {
    display: 'block', fontSize: fz.small, fontWeight: 600, color: 'var(--tc-text-2)', marginBottom: 6,
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { notify.error(null, 'Vui lòng nhập họ tên của bạn'); return; }
    if (!EMAIL_RE.test(email.trim())) { notify.error(null, 'Vui lòng nhập email hợp lệ'); return; }
    if (!message.trim()) { notify.error(null, 'Vui lòng nhập nội dung tin nhắn'); return; }

    const mailSubject = subject.trim() || `Liên hệ từ ${name.trim()}`;
    const body =
      `Họ tên: ${name.trim()}\n` +
      `Email: ${email.trim()}\n\n` +
      `${message.trim()}\n`;
    const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(body)}`;

    // Mở ứng dụng email mặc định. KHÔNG khẳng định "đã gửi" vì máy có thể không có
    // mail client — nhắc người dùng dùng nút sao chép địa chỉ làm phương án dự phòng.
    window.location.href = mailto;
    notify.info(`Đang mở ứng dụng email. Nếu không mở được, hãy sao chép địa chỉ ${SUPPORT_EMAIL} và gửi thủ công.`);
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      notify.success('Đã sao chép địa chỉ hỗ trợ vào clipboard.');
    } catch {
      notify.error(null, `Không sao chép được. Địa chỉ hỗ trợ: ${SUPPORT_EMAIL}`);
    }
  };

  const blob = (s: { top?: string; left?: string; right?: string; size: number; color: string }): CSSProperties => ({
    position: 'absolute', top: s.top, left: s.left, right: s.right, width: s.size, height: s.size,
    background: s.color, borderRadius: '50%', filter: 'blur(72px)', pointerEvents: 'none',
  });

  return (
    <div>
      {/* HERO */}
      <section style={{ position: 'relative', overflow: 'hidden', padding: `${fluid(40, 64)} ${sp.gutter} ${fluid(20, 32)}`, textAlign: 'center' }}>
        <div ref={blobA} className="tc-float" style={blob({ top: '6%', left: '12%', size: 320, color: 'rgba(37,99,235,.13)' })} />
        <div ref={blobB} className="tc-float" style={{ ...blob({ top: '2%', right: '10%', size: 300, color: 'rgba(124,58,237,.12)' }), animationDelay: '-3s' }} />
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
            <Chip icon="message">Chúng tôi luôn sẵn sàng lắng nghe</Chip>
          </div>
          <h1 style={{ fontSize: fz.hero, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.03em', margin: '0 0 16px', color: 'var(--tc-text-1)', textWrap: 'balance' }}>
            Liên hệ với <span className="tc-text-gradient">ThesisCore</span>
          </h1>
          <p style={{ fontSize: fz.lead, color: 'var(--tc-text-3)', lineHeight: 1.6, margin: 0, maxWidth: 560, marginLeft: 'auto', marginRight: 'auto' }}>
            Có câu hỏi về sản phẩm, hợp tác hay cần hỗ trợ kỹ thuật? Gửi tin nhắn cho đội ngũ của chúng tôi — thường phản hồi trong vòng 24 giờ làm việc.
          </p>
        </motion.div>
      </section>

      {/* INFO CARDS */}
      <Reveal as="section" preset="fadeUp" style={{ maxWidth: 1040, margin: '0 auto', padding: `8px ${sp.gutter}` }}>
        <Reveal preset="stagger" childSelector="> *" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,230px),1fr))', gap: 16 }}>
          {CONTACT_CARDS.map(({ icon: Icon, label, value, href, grad, glow }) => {
            const inner = (
              <>
                <div style={{ width: 48, height: 48, borderRadius: 14, background: grad, display: 'grid', placeItems: 'center', color: '#fff', boxShadow: glow, marginBottom: 14 }}>
                  <Icon size={22} />
                </div>
                <div style={{ fontSize: fz.small, fontWeight: 700, color: 'var(--tc-text-4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{label}</div>
                <div style={{ fontSize: fz.body, fontWeight: 600, color: 'var(--tc-text-1)', lineHeight: 1.45 }}>{value}</div>
              </>
            );
            const cardStyle: CSSProperties = { display: 'block', textAlign: 'left', background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 18, padding: sp.cardPad, boxShadow: 'var(--tc-shadow-card)', height: '100%', textDecoration: 'none' };
            return href ? (
              <a key={label} href={href} className="tc-focus" style={cardStyle}>{inner}</a>
            ) : (
              <div key={label} style={cardStyle}>{inner}</div>
            );
          })}
        </Reveal>
      </Reveal>

      {/* FORM + SOCIAL */}
      <Reveal as="section" preset="fadeUp" style={{ maxWidth: 1040, margin: '0 auto', padding: `${fluid(28, 44)} ${sp.gutter} ${sp.sectionY}` }}>
        <div style={{ display: 'grid', gridTemplateColumns: phone ? '1fr' : '1.4fr 1fr', gap: 24, alignItems: 'start' }}>
          {/* Form */}
          <form
            onSubmit={handleSubmit}
            style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 22, padding: fluid(20, 32), boxShadow: 'var(--tc-shadow-card)' }}
          >
            <h2 style={{ fontSize: fz.h2, fontWeight: 800, margin: '0 0 6px', letterSpacing: '-0.01em' }}>Gửi tin nhắn cho chúng tôi</h2>
            <p style={{ fontSize: fz.small, color: 'var(--tc-text-3)', margin: '0 0 20px' }}>Điền thông tin bên dưới, nút gửi sẽ mở sẵn email tới {SUPPORT_EMAIL}.</p>

            <div style={{ display: 'grid', gridTemplateColumns: phone ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
              <div>
                <label htmlFor="contact-name" style={labelStyle}>Họ và tên <span style={{ color: 'var(--tc-coral)' }}>*</span></label>
                <input id="contact-name" className="tc-focus" style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Văn A" autoComplete="name" />
              </div>
              <div>
                <label htmlFor="contact-email" style={labelStyle}>Email <span style={{ color: 'var(--tc-coral)' }}>*</span></label>
                <input id="contact-email" type="email" className="tc-focus" style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@email.com" autoComplete="email" />
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="contact-subject" style={labelStyle}>Chủ đề</label>
              <input id="contact-subject" className="tc-focus" style={inputStyle} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Tôi cần hỗ trợ về…" />
            </div>

            <div style={{ marginBottom: 20 }}>
              <label htmlFor="contact-message" style={labelStyle}>Nội dung <span style={{ color: 'var(--tc-coral)' }}>*</span></label>
              <textarea id="contact-message" className="tc-focus" style={{ ...inputStyle, minHeight: 130, resize: 'vertical' }} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Mô tả câu hỏi hoặc vấn đề của bạn…" rows={5} maxLength={2000} />
              <p style={{ textAlign: 'right', fontSize: 11.5, color: 'var(--tc-text-4)', margin: '4px 0 0' }}>{message.length}/2000</p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <PrimaryButton icon={null} style={{ flex: phone ? '1 1 100%' : undefined }}>
                <Send size={16} /> Mở email để gửi
              </PrimaryButton>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="tc-focus"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '12px 18px', background: '#fff', color: 'var(--tc-text-2)', fontWeight: 600, fontSize: fz.body, border: '1px solid var(--tc-border-strong)', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', flex: phone ? '1 1 100%' : undefined, justifyContent: 'center' }}
              >
                <Copy size={15} aria-hidden="true" /> Sao chép email hỗ trợ
              </button>
            </div>
          </form>

          {/* Aside */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ background: 'var(--tc-gradient-hero)', borderRadius: 22, padding: fluid(20, 28), color: '#fff', boxShadow: 'var(--tc-shadow-blue)' }}>
              <MessageCircle size={26} style={{ marginBottom: 12 }} />
              <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: '0 0 8px' }}>Cần phản hồi nhanh?</h3>
              <p style={{ fontSize: fz.small, color: 'rgba(219,234,254,.95)', lineHeight: 1.55, margin: '0 0 16px' }}>
                Đội ngũ hỗ trợ thường trả lời trong vòng 24 giờ làm việc. Với vấn đề khẩn cấp, hãy gọi trực tiếp số hotline.
              </p>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', background: '#fff', color: '#1D4ED8', fontWeight: 700, fontSize: fz.small, borderRadius: 12, textDecoration: 'none' }}>
                <Mail size={15} /> {SUPPORT_EMAIL}
              </a>
            </div>

            {/* Card mạng xã hội đã gỡ (link đều là href="#" chết) — thay bằng lối tắt
                tới Hướng dẫn sử dụng; thêm lại socials khi có trang chính thức. */}
            <div style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 22, padding: fluid(20, 28), boxShadow: 'var(--tc-shadow-card)' }}>
              <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: '0 0 8px' }}>Tự tìm câu trả lời?</h3>
              <p style={{ fontSize: fz.small, color: 'var(--tc-text-3)', lineHeight: 1.55, margin: '0 0 14px' }}>
                Phần lớn thắc mắc về upload, phân tích AI, Q&A và credits đã có trong trang hướng dẫn.
              </p>
              <button
                onClick={() => onNavigate('guide')}
                className="tc-focus"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', background: 'var(--tc-soft, #F5F4F0)', color: 'var(--tc-text-1)', fontWeight: 700, fontSize: fz.small, borderRadius: 12, border: '1px solid var(--tc-border-soft)', cursor: 'pointer', fontFamily: 'inherit' }}
              >
                <BookOpen size={15} /> Mở hướng dẫn sử dụng
              </button>
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  );
}

export default ContactPage;
