/**
 * ThesisCore presentational primitives — typed TSX port of prototype/Shared.jsx.
 * Pure UI, no data fetching. Prefixed `TC` where they would collide with shadcn.
 */
import type { CSSProperties, ReactNode, SyntheticEvent } from 'react';
import { iconMap } from './tokens';

function TCIcon({ name, size = 14, style }: { name?: string; size?: number; style?: CSSProperties }) {
  if (!name) return null;
  const Cmp = iconMap[name];
  if (!Cmp) return null;
  return <Cmp size={size} style={style} />;
}

export function Chip({
  children, bg = '#EFF6FF', fg = '#1D4ED8', icon, style, border,
}: {
  children: ReactNode; bg?: string; fg?: string; icon?: string; style?: CSSProperties; border?: string;
}) {
  return (
    <span
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px',
        borderRadius: 999, background: bg, color: fg, fontSize: 12, fontWeight: 600,
        border: border || '0', whiteSpace: 'nowrap', ...style,
      }}
    >
      <TCIcon name={icon} size={12} />
      {children}
    </span>
  );
}

export function TCProgressBar({
  value = 0, gradient = 'linear-gradient(90deg,#2563EB,#7C3AED)', height = 8, track = '#F3F4F6',
}: { value?: number; gradient?: string; height?: number; track?: string }) {
  return (
    <div style={{ height, background: track, borderRadius: 999, overflow: 'hidden' }}>
      <div
        style={{
          height: '100%', width: `${Math.max(0, Math.min(100, value))}%`, background: gradient,
          borderRadius: 999, transition: 'width .9s var(--tc-ease-out)',
        }}
      />
    </div>
  );
}

export function ScoreRing({
  value, max = 10, size = 84, ring1 = '#2563EB', ring2 = '#7C3AED', id = 'rg',
}: { value: number; max?: number; size?: number; ring1?: string; ring2?: string; id: string }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(value, max)) / max);
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 80 80" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={40} cy={40} r={r} stroke="#E5E7EB" strokeWidth={8} fill="none" />
        <circle
          cx={40} cy={40} r={r} stroke={`url(#${id})`} strokeWidth={8} fill="none"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off}
          style={{ transition: 'stroke-dashoffset 1.1s var(--tc-ease-out)' }}
        />
        <defs>
          <linearGradient id={id} x1={0} x2={1}>
            <stop offset={0} stopColor={ring1} />
            <stop offset={1} stopColor={ring2} />
          </linearGradient>
        </defs>
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: size * 0.26, fontWeight: 800, color: 'var(--tc-text-1)', lineHeight: 1 }}>{value}</div>
          <div style={{ fontSize: size * 0.12, color: 'var(--tc-text-4)' }}>/{max}</div>
        </div>
      </div>
    </div>
  );
}

export function TCCard({
  children, style, hover, onClick,
}: { children: ReactNode; style?: CSSProperties; hover?: boolean; onClick?: () => void }) {
  const interactive = Boolean(onClick);
  // Áp/hủy hiệu ứng nâng cho cả hover (chuột) lẫn focus (bàn phím).
  const lift = (e: SyntheticEvent<HTMLDivElement>) => {
    e.currentTarget.style.transform = 'translateY(-4px)';
    e.currentTarget.style.boxShadow = '0 20px 40px -12px rgba(37,99,235,.16)';
  };
  const reset = (e: SyntheticEvent<HTMLDivElement>) => {
    e.currentTarget.style.transform = '';
    e.currentTarget.style.boxShadow = 'var(--tc-shadow-card)';
  };
  return (
    <div
      onClick={onClick}
      // Thẻ bấm được → cho phép focus + kích hoạt bằng Enter/Space (bàn phím / screen reader).
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      className={interactive ? 'tc-focus' : undefined}
      onKeyDown={interactive ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(); } } : undefined}
      onMouseEnter={hover ? lift : undefined}
      onMouseLeave={hover ? reset : undefined}
      onFocus={hover ? lift : undefined}
      onBlur={hover ? reset : undefined}
      style={{
        background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 16,
        boxShadow: 'var(--tc-shadow-card)', transition: 'all .25s var(--tc-ease-out)', ...style,
      }}
    >
      {children}
    </div>
  );
}

export function PrimaryButton({
  children, onClick, icon = 'arrow', size = 'md', gradient = 'var(--tc-gradient-brand)',
  glow = 'var(--tc-shadow-blue)', style, disabled,
}: {
  children: ReactNode; onClick?: () => void; icon?: string | null; size?: 'sm' | 'md' | 'lg';
  gradient?: string; glow?: string; style?: CSSProperties; disabled?: boolean;
}) {
  const sz = {
    sm: { padding: '9px 16px', fontSize: 13 },
    md: { padding: '13px 24px', fontSize: 14 },
    lg: { padding: '15px 30px', fontSize: 15 },
  }[size];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={(e) => { if (!disabled) { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.filter = 'saturate(1.12) brightness(1.04)'; } }}
      onMouseDown={(e) => { if (!disabled) e.currentTarget.style.transform = 'translateY(0) scale(0.97)'; }}
      onMouseUp={(e) => { if (!disabled) e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.filter = ''; }}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, ...sz,
        background: disabled ? '#E5E7EB' : gradient, color: disabled ? 'var(--tc-text-4)' : '#fff',
        fontWeight: 700, borderRadius: 14, border: 0, cursor: disabled ? 'default' : 'pointer',
        fontFamily: 'inherit', boxShadow: disabled ? 'none' : glow,
        transition: 'transform .2s var(--tc-spring), filter .2s var(--tc-ease-out), box-shadow .2s var(--tc-ease-out)', ...style,
      }}
    >
      {children}
      {icon ? <TCIcon name={icon} size={size === 'lg' ? 18 : 15} /> : null}
    </button>
  );
}

export { TCIcon };
