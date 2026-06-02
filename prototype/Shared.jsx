/* global React, Icon */
const { createElement: h } = React;

// Shared primitives used across screens.

function Chip({ children, bg = '#EFF6FF', fg = '#1D4ED8', icon, style, border }) {
  return h(
    'span',
    {
      style: {
        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px',
        borderRadius: 999, background: bg, color: fg, fontSize: 12, fontWeight: 600,
        border: border || '0', whiteSpace: 'nowrap', ...style,
      },
    },
    icon && h(Icon, { name: icon, size: 12 }),
    children
  );
}

function ProgressBar({ value = 0, gradient = 'linear-gradient(90deg,#2563EB,#7C3AED)', height = 8, track = '#F3F4F6' }) {
  return h(
    'div',
    { style: { height, background: track, borderRadius: 999, overflow: 'hidden' } },
    h('div', { style: { height: '100%', width: Math.max(0, Math.min(100, value)) + '%', background: gradient, borderRadius: 999, transition: 'width .9s var(--tc-ease-out)' } })
  );
}

function ScoreRing({ value, max = 10, size = 84, ring1 = '#2563EB', ring2 = '#7C3AED', id = 'rg' }) {
  const r = 34, c = 2 * Math.PI * r, off = c * (1 - value / max);
  return h(
    'div',
    { style: { position: 'relative', width: size, height: size } },
    h(
      'svg',
      { width: size, height: size, viewBox: '0 0 80 80', style: { transform: 'rotate(-90deg)' } },
      h('circle', { cx: 40, cy: 40, r, stroke: '#E5E7EB', strokeWidth: 8, fill: 'none' }),
      h('circle', { cx: 40, cy: 40, r, stroke: `url(#${id})`, strokeWidth: 8, fill: 'none', strokeLinecap: 'round', strokeDasharray: c, strokeDashoffset: off, style: { transition: 'stroke-dashoffset 1.1s var(--tc-ease-out)' } }),
      h('defs', null, h('linearGradient', { id, x1: 0, x2: 1 }, h('stop', { offset: 0, stopColor: ring1 }), h('stop', { offset: 1, stopColor: ring2 })))
    ),
    h(
      'div',
      { style: { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' } },
      h(
        'div',
        { style: { textAlign: 'center' } },
        h('div', { style: { fontSize: size * 0.26, fontWeight: 800, color: 'var(--tc-text-1)', lineHeight: 1 } }, value),
        h('div', { style: { fontSize: size * 0.12, color: 'var(--tc-text-4)' } }, '/' + max)
      )
    )
  );
}

function Card({ children, style, hover, onClick }) {
  return h(
    'div',
    {
      onClick,
      onMouseEnter: hover ? (e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 20px 40px -12px rgba(37,99,235,.16)'; } : undefined,
      onMouseLeave: hover ? (e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = 'var(--tc-shadow-card)'; } : undefined,
      style: { background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 16, boxShadow: 'var(--tc-shadow-card)', transition: 'all .25s var(--tc-ease-out)', ...style },
    },
    children
  );
}

function PrimaryButton({ children, onClick, icon = 'arrow', size = 'md', gradient = 'var(--tc-gradient-brand)', glow = 'var(--tc-shadow-blue)', style, disabled }) {
  const sz = { sm: { padding: '9px 16px', fontSize: 13 }, md: { padding: '13px 24px', fontSize: 14 }, lg: { padding: '15px 30px', fontSize: 15 } }[size];
  return h(
    'button',
    {
      onClick, disabled,
      onMouseDown: (e) => !disabled && (e.currentTarget.style.transform = 'scale(0.97)'),
      onMouseUp: (e) => (e.currentTarget.style.transform = ''),
      onMouseLeave: (e) => (e.currentTarget.style.transform = ''),
      style: {
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, ...sz,
        background: disabled ? '#E5E7EB' : gradient, color: disabled ? 'var(--tc-text-4)' : '#fff',
        fontWeight: 700, borderRadius: 12, border: 0, cursor: disabled ? 'default' : 'pointer',
        fontFamily: 'inherit', boxShadow: disabled ? 'none' : glow,
        transition: 'transform .15s var(--tc-ease-out)', ...style,
      },
    },
    children,
    icon && h(Icon, { name: icon, size: size === 'lg' ? 18 : 15 })
  );
}

function TypeBadge({ type, theme, size = 'md' }) {
  // type = SESSION_TYPES entry
  const sm = size === 'sm';
  return h(
    Chip,
    { bg: theme.chipBg, fg: theme.chipFg, icon: type.icon, style: sm ? { fontSize: 11, padding: '3px 9px' } : {} },
    type.name
  );
}

Object.assign(window, { Chip, ProgressBar, ScoreRing, Card, PrimaryButton, TypeBadge });
