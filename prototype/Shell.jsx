/* global React, Icon */
const { createElement: h } = React;

// Top app shell — sticky glass header with logo, nav, and a "new session" CTA.
function Shell({ page, onNavigate, onNew, children }) {
  const loggedIn = page !== 'landing';
  const nav = loggedIn
    ? [['dashboard', 'Bảng điều khiển', 'layout'], ['create', 'Tạo buổi mới', 'plus']]
    : [['features', 'Tính năng', null], ['pricing', 'Bảng giá', null]];

  return h(
    'div',
    { style: { minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#fff' } },
    h(
      'header',
      { style: { position: 'sticky', top: 0, zIndex: 40, background: 'rgba(255,255,255,.82)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', borderBottom: '1px solid rgba(0,0,0,.06)' } },
      h(
        'div',
        { style: { maxWidth: 1280, margin: '0 auto', padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
        h(
          'button',
          { onClick: () => onNavigate(loggedIn ? 'dashboard' : 'landing'), style: { display: 'flex', alignItems: 'center', gap: 10, background: 'transparent', border: 0, cursor: 'pointer', padding: 0 } },
          h('img', { src: '../assets/thesiscore-logo.png', alt: '', style: { width: 38, height: 38, objectFit: 'contain' } }),
          h('span', { style: { fontSize: 20, fontWeight: 800, background: 'var(--tc-gradient-headline)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', letterSpacing: '-0.02em' } }, 'ThesisCore')
        ),
        h(
          'nav',
          { style: { display: 'flex', alignItems: 'center', gap: 4 } },
          nav.map(([key, label, icon]) => {
            const active = page === key;
            return h(
              'button',
              {
                key, onClick: () => onNavigate(key),
                style: {
                  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 13px', borderRadius: 9,
                  background: active ? '#EFF6FF' : 'transparent', color: active ? '#1D4ED8' : 'var(--tc-text-2)',
                  fontWeight: 500, fontSize: 13.5, border: 0, cursor: 'pointer', fontFamily: 'inherit',
                  transition: 'all .2s var(--tc-ease-out)',
                },
                onMouseEnter: (e) => { if (!active) { e.currentTarget.style.background = 'rgba(37,99,235,.06)'; e.currentTarget.style.color = '#2563EB'; } },
                onMouseLeave: (e) => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--tc-text-2)'; } },
              },
              icon && h(Icon, { name: icon, size: 14 }),
              label
            );
          })
        ),
        loggedIn
          ? h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 12 } },
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 7, padding: '6px 12px', background: '#F3F4F6', borderRadius: 999, fontSize: 12.5, fontWeight: 600, color: 'var(--tc-text-2)' } },
                h(Icon, { name: 'flame', size: 13, style: { color: '#FB923C' } }),
                '12 ngày'
              ),
              h('div', { style: { width: 34, height: 34, borderRadius: '50%', background: 'var(--tc-gradient-brand)', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 700, fontSize: 13 } }, 'LN')
            )
          : h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 10 } },
              h('button', { onClick: () => onNavigate('dashboard'), style: { background: 'transparent', border: 0, color: 'var(--tc-text-2)', fontWeight: 500, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' } }, 'Đăng nhập'),
              h('button', { onClick: () => onNavigate('dashboard'), style: { padding: '9px 18px', background: 'var(--tc-gradient-brand)', color: '#fff', border: 0, borderRadius: 10, fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-blue)' } }, 'Bắt đầu miễn phí')
            )
      )
    ),
    h('main', { style: { flex: 1 } }, children)
  );
}

window.Shell = Shell;
