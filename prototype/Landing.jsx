/* global React, Icon, SESSION_TYPES, getModeTheme, SKILLS, SKILL_ORDER, Chip, PrimaryButton */
const { createElement: h } = React;

// Landing — markets BOTH contexts. Centerpiece is the two-mode chooser.
function Landing({ onNavigate, onPickType, distinct }) {
  return h(
    'div',
    null,

    // HERO
    h(
      'section',
      { style: { position: 'relative', overflow: 'hidden', padding: '88px 24px 56px', textAlign: 'center' } },
      h('div', { style: blob({ top: '8%', left: '14%', size: 360, color: 'rgba(96,165,250,.10)' }) }),
      h('div', { style: blob({ top: '4%', right: '10%', size: 320, color: 'rgba(168,85,247,.10)' }) }),
      h(
        'div',
        { style: { maxWidth: 800, margin: '0 auto', position: 'relative' } },
        h(Chip, { icon: 'spark', style: { marginBottom: 20 } }, 'AI luyện thuyết trình · Cho sinh viên Việt Nam'),
        h(
          'h1',
          { style: { fontSize: 54, fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.02em', margin: '0 0 18px', color: 'var(--tc-text-1)' } },
          'Rèn 2 kỹ năng quyết định: ',
          h('span', { className: 'tc-text-gradient' }, 'thuyết trình'),
          ' & ',
          h('span', { className: 'tc-text-gradient' }, 'phản biện')
        ),
        h('p', { style: { fontSize: 18, color: 'var(--tc-text-3)', lineHeight: 1.6, margin: '0 0 32px', maxWidth: 600, marginLeft: 'auto', marginRight: 'auto' } }, 'Tải tài liệu, AI chấm riêng từng kỹ năng sau mỗi buổi luyện, theo dõi tiến bộ và mô phỏng hỏi đáp phản biện — cho mọi loại buổi nói trước đám đông.'),
        h(
          'div',
          { style: { display: 'flex', gap: 20, justifyContent: 'center', fontSize: 13.5, color: 'var(--tc-text-4)', flexWrap: 'wrap' } },
          ['Tặng 10 credits khi đăng ký', 'Phản hồi AI tức thì', 'Tiêu chí riêng cho từng loại buổi'].map((s) =>
            h('span', { key: s, style: { display: 'inline-flex', alignItems: 'center', gap: 6 } }, h(Icon, { name: 'check', size: 14, style: { color: '#22C55E' } }), s)
          )
        )
      )
    ),

    // TWO SKILLS — the product spine
    h(
      'section',
      { style: { maxWidth: 1040, margin: '0 auto', padding: '8px 24px 8px' } },
      h(
        'div',
        { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 } },
        SKILL_ORDER.map((id) => h(SkillIntroCard, { key: id, skill: SKILLS[id] }))
      )
    ),

    // CONTEXT CHOOSER — pick a context to start a session
    h(
      'section',
      { style: { maxWidth: 1040, margin: '0 auto', padding: '44px 24px 16px' } },
      h('h2', { style: { fontSize: 24, fontWeight: 800, textAlign: 'center', margin: '0 0 6px', letterSpacing: '-0.02em' } }, 'Bắt đầu — chọn bối cảnh buổi của bạn'),
      h('p', { style: { textAlign: 'center', color: 'var(--tc-text-3)', margin: '0 0 26px', fontSize: 15 } }, 'Bối cảnh quyết định giọng điệu câu hỏi phản biện. Cả hai đều chấm trên 2 kỹ năng như nhau.'),
      h(
        'div',
        { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 } },
        ['defense', 'presentation'].map((tid) => h(ModeChooserCard, { key: tid, type: SESSION_TYPES[tid], theme: getModeTheme(tid, distinct), onPick: () => onPickType(tid) }))
      )
    ),

    // HOW IT WORKS (shared 4 steps)
    h(
      'section',
      { style: { padding: '80px 24px 56px' } },
      h(
        'div',
        { style: { maxWidth: 1040, margin: '0 auto' } },
        h('h2', { style: { fontSize: 32, fontWeight: 800, textAlign: 'center', margin: '0 0 8px', letterSpacing: '-0.02em' } }, 'Cách hoạt động'),
        h('p', { style: { textAlign: 'center', color: 'var(--tc-text-3)', margin: '0 0 44px', fontSize: 16 } }, 'Quy trình giống nhau cho mọi bối cảnh — luôn chấm trên 2 kỹ năng: thuyết trình & phản biện.'),
        h(
          'div',
          { style: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 28, position: 'relative' } },
          h('div', { style: { position: 'absolute', top: 30, left: '12.5%', right: '12.5%', height: 2, background: 'linear-gradient(90deg,#DBEAFE,#E9D5FF,#DBEAFE)' } }),
          [
            ['target', '01', 'Chọn bối cảnh', 'Bảo vệ đồ án hay thuyết trình trên lớp — app tự điều chỉnh câu hỏi phản biện.'],
            ['upload', '02', 'Tải tài liệu', 'Upload slide, báo cáo hoặc video buổi tập của bạn.'],
            ['presentation', '03', 'AI chấm 2 kỹ năng', 'Nhận điểm riêng cho thuyết trình & phản biện, kèm nhận xét.'],
            ['trend', '04', 'Theo dõi tiến bộ', 'Mọi buổi góp vào tiến trình chung — xem 2 kỹ năng khá lên theo thời gian.'],
          ].map(([icon, num, title, desc]) =>
            h(
              'div',
              { key: num, style: { textAlign: 'center', position: 'relative' } },
              h('div', { style: { width: 60, height: 60, margin: '0 auto 16px', background: 'var(--tc-gradient-brand)', color: '#fff', borderRadius: 18, display: 'grid', placeItems: 'center', boxShadow: 'var(--tc-shadow-blue)' } }, h(Icon, { name: icon, size: 24 })),
              h('div', { style: { fontSize: 11, fontWeight: 800, color: '#60A5FA', letterSpacing: '0.12em', marginBottom: 6 } }, num),
              h('h3', { style: { fontSize: 16, fontWeight: 700, margin: '0 0 6px' } }, title),
              h('p', { style: { fontSize: 13, color: 'var(--tc-text-3)', lineHeight: 1.5, margin: 0 } }, desc)
            )
          )
        )
      )
    ),

    // CTA
    h(
      'section',
      { style: { padding: '0 24px 80px' } },
      h(
        'div',
        { style: { maxWidth: 920, margin: '0 auto', padding: '48px', borderRadius: 28, background: 'var(--tc-gradient-hero)', textAlign: 'center', position: 'relative', overflow: 'hidden', boxShadow: '0 30px 60px -20px rgba(37,99,235,.45)' } },
        [0, 1, 2, 3].map((i) => h('div', { key: i, style: { position: 'absolute', top: '50%', left: '50%', width: 140 + i * 90, height: 140 + i * 90, border: '1px solid rgba(255,255,255,.10)', borderRadius: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none' } })),
        h('h2', { style: { fontSize: 36, fontWeight: 800, color: '#fff', margin: '0 0 12px', letterSpacing: '-0.02em', position: 'relative' } }, 'Sẵn sàng cho buổi thuyết trình tiếp theo?'),
        h('p', { style: { fontSize: 17, color: 'rgba(219,234,254,.95)', margin: '0 0 28px', position: 'relative' } }, 'Tạo tài khoản, nhận 10 credits miễn phí và thử ngay với buổi của bạn.'),
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'center', position: 'relative' } },
          h('button', { onClick: () => onNavigate('create'), style: { display: 'inline-flex', alignItems: 'center', gap: 8, padding: '16px 32px', background: '#fff', color: '#1D4ED8', fontWeight: 700, fontSize: 15, border: 0, borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-xl)' } }, 'Tạo buổi đầu tiên', h(Icon, { name: 'arrow', size: 17 }))
        )
      )
    )
  );
}

function SkillIntroCard({ skill }) {
  return h(
    'div',
    { style: { display: 'flex', gap: 16, padding: 24, background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 20, boxShadow: 'var(--tc-shadow-card)', borderTop: '3px solid ' + skill.accent } },
    h('div', { style: { width: 52, height: 52, borderRadius: 15, background: 'linear-gradient(135deg,' + skill.ring1 + ',' + skill.ring2 + ')', display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0, boxShadow: '0 10px 22px -8px ' + skill.glow } }, h(Icon, { name: skill.icon, size: 26 })),
    h('div', { style: { flex: 1, minWidth: 0 } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 } },
        h('h3', { style: { fontSize: 19, fontWeight: 800, margin: 0, letterSpacing: '-0.01em' } }, 'Kỹ năng ' + skill.name),
        h('span', { style: { fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 999, background: skill.soft, color: skill.chipFg } }, skill.criteria.length + ' tiêu chí')
      ),
      h('p', { style: { fontSize: 13.5, color: 'var(--tc-text-3)', lineHeight: 1.55, margin: '0 0 12px' } }, skill.blurb),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 7 } },
        skill.criteria.map((c) => h('span', { key: c.key, style: { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', background: skill.soft, color: skill.chipFg, borderRadius: 999, fontSize: 11.5, fontWeight: 600 } }, h(Icon, { name: c.icon, size: 11 }), c.name))
      )
    )
  );
}

function ModeChooserCard({ type, theme, onPick }) {
  return h(
    'div',
    {
      onClick: onPick,
      onMouseEnter: (e) => { e.currentTarget.style.transform = 'translateY(-6px)'; e.currentTarget.style.boxShadow = `0 26px 50px -16px ${theme.glow}`; e.currentTarget.style.borderColor = theme.accent; },
      onMouseLeave: (e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = 'var(--tc-shadow-card)'; e.currentTarget.style.borderColor = 'var(--tc-border-soft)'; },
      style: { cursor: 'pointer', background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 22, padding: 28, boxShadow: 'var(--tc-shadow-card)', transition: 'all .25s var(--tc-ease-out)', position: 'relative', overflow: 'hidden' },
    },
    h('div', { style: { position: 'absolute', top: -60, right: -40, width: 180, height: 180, background: theme.soft, borderRadius: '50%', opacity: .6, pointerEvents: 'none' } }),
    h(
      'div',
      { style: { position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 16 } },
      h('div', { style: { width: 52, height: 52, borderRadius: 15, background: theme.gradient, display: 'grid', placeItems: 'center', color: '#fff', boxShadow: `0 10px 22px -8px ${theme.glow}`, flexShrink: 0 } }, h(Icon, { name: type.icon, size: 26 })),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, paddingTop: 2, flex: 1, minWidth: 0 } },
        h('h3', { style: { fontSize: 20, fontWeight: 800, margin: 0, color: 'var(--tc-text-1)', letterSpacing: '-0.01em', lineHeight: 1.2 } }, type.name),
        h('p', { style: { fontSize: 12.5, color: theme.accent, fontWeight: 600, margin: 0, lineHeight: 1.3 } }, type.rubric.length + ' tiêu chí chấm · ' + type.qaPersona)
      )
    ),
    h('p', { style: { position: 'relative', fontSize: 14, color: 'var(--tc-text-3)', lineHeight: 1.55, margin: '0 0 16px', minHeight: 44 } }, type.blurb),
    h(
      'div',
      { style: { position: 'relative', display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 } },
      type.examples.map((ex) => h('span', { key: ex, style: { padding: '5px 11px', background: theme.soft, color: theme.chipFg, borderRadius: 999, fontSize: 11.5, fontWeight: 600 } }, ex))
    ),
    h(
      'div',
      { style: { position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, color: theme.accent, fontWeight: 700, fontSize: 14 } },
      'Tạo buổi ' + type.short.toLowerCase(), h(Icon, { name: 'arrow', size: 15 })
    )
  );
}

function blob({ top, left, right, size, color }) {
  return { position: 'absolute', top, left, right, width: size, height: size, background: color, borderRadius: '50%', filter: 'blur(64px)', pointerEvents: 'none' };
}

window.Landing = Landing;
