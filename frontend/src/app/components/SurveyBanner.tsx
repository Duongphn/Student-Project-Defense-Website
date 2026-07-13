import { useState } from 'react';
import { ClipboardList, ArrowRight, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { fluid, fz, usePhone } from '@/app/lib/responsive';
import { SURVEY_URL } from '@/app/lib/survey';

// Khoá lưu theo user để đã đóng thì không nhắc lại. Bump "_v1" nếu sau này muốn
// mời lại toàn bộ người dùng cho một khảo sát mới.
const dismissKey = (userId: string) => `thesiscore_survey_dismissed_v1_${userId}`;

// Banner mời làm khảo sát, đặt ngay dưới banner "Xin chào" của Dashboard.
// Nổi bật vừa phải (gradient tím → hồng, tương phản với hero xanh) và có thể đóng.
export function SurveyBanner() {
  const { user } = useAuth();
  const phone = usePhone();
  const [dismissed, setDismissed] = useState(() => {
    if (!user) return true;
    try {
      return localStorage.getItem(dismissKey(user.id)) === '1';
    } catch {
      return false;
    }
  });

  if (!user || dismissed) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(dismissKey(user.id), '1');
    } catch {
      /* localStorage bị chặn → vẫn ẩn trong phiên này */
    }
    setDismissed(true);
  };

  return (
    <div
      style={{
        position: 'relative',
        background: 'linear-gradient(135deg, #7C3AED 0%, #EC4899 100%)',
        borderRadius: 20,
        padding: fluid(18, 24),
        marginBottom: 16,
        color: '#fff',
        overflow: 'hidden',
        boxShadow: '0 10px 30px -10px rgba(124,58,237,.5)',
      }}
    >
      <div style={{ position: 'absolute', right: -90, bottom: -90, width: 220, height: 220, background: 'rgba(255,255,255,.08)', borderRadius: '50%' }} />

      <button
        onClick={dismiss}
        aria-label="Đóng lời mời khảo sát"
        className="tc-focus"
        style={{ position: 'absolute', top: 12, right: 12, zIndex: 2, display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: 8, border: 0, background: 'rgba(255,255,255,.15)', color: '#fff', cursor: 'pointer' }}
      >
        <X size={16} aria-hidden="true" />
      </button>

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', paddingRight: 36 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <div style={{ flexShrink: 0, display: 'grid', placeItems: 'center', width: 44, height: 44, borderRadius: 12, background: 'rgba(255,255,255,.18)' }}>
            <ClipboardList size={22} aria-hidden="true" />
          </div>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: fz.h3, fontWeight: 800, margin: '0 0 4px', letterSpacing: '-0.01em' }}>Giúp ThesisCore tốt hơn 💜</h2>
            <p style={{ color: 'rgba(255,255,255,.9)', fontSize: fz.body, margin: 0 }}>
              Dành 1 phút làm khảo sát ngắn — ý kiến của bạn giúp chúng tôi cải thiện sản phẩm.
            </p>
          </div>
        </div>

        <a
          href={SURVEY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="tc-focus"
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px 20px', width: phone ? '100%' : undefined, background: '#fff', color: '#7C3AED', fontWeight: 700, fontSize: 14, borderRadius: 12, textDecoration: 'none', boxShadow: 'var(--tc-shadow-lg)' }}
        >
          Tham gia khảo sát
          <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
