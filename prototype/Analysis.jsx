/* global React, Icon, SESSION_TYPES, getModeTheme, SKILLS, SKILL_ORDER, DOC_FEEDBACK,
   OVERALL_VERDICT, subScores, Chip, Card, ScoreRing, ProgressBar, PrimaryButton */
const { createElement: h, useState } = React;

// Per-document feedback. The document is scored on the TWO skills; each skill has
// its own nhận xét (sub-criteria + strengths + suggestions). An overall verdict
// (đánh giá chung) blends them at the bottom.
function Analysis({ project, distinct, onBack, onQA }) {
  const [tab, setTab] = useState('present');
  const type = SESSION_TYPES[project.type];
  const theme = getModeTheme(project.type, distinct);
  const seed = project.id.charCodeAt(1);

  const gradFor = (s, sk) => s >= 8 ? 'linear-gradient(90deg,#4ADE80,#22C55E)' : s >= 7 ? `linear-gradient(90deg,${sk.ring1},${sk.ring2})` : 'linear-gradient(90deg,#FCD34D,#F59E0B)';

  return h(
    'div',
    { style: { maxWidth: 1080, margin: '0 auto', padding: '32px 24px 80px' } },

    h('button', { onClick: onBack, style: { display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: 0, color: 'var(--tc-text-3)', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 14, padding: 0 } }, h(Icon, { name: 'chevleft', size: 15 }), 'Quay về bảng điều khiển'),

    // title row
    h(
      'div',
      { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20, marginBottom: 22, flexWrap: 'wrap' } },
      h('div', { style: { display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 } },
        h('div', { style: { width: 48, height: 48, borderRadius: 14, background: theme.gradient, display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0 } }, h(Icon, { name: 'brain', size: 22 })),
        h('div', { style: { minWidth: 0 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 } }, h('h1', { style: { fontSize: 22, fontWeight: 800, margin: 0, letterSpacing: '-0.02em', whiteSpace: 'nowrap' } }, 'Nhận xét tài liệu'), h(Chip, { bg: theme.chipBg, fg: theme.chipFg, icon: type.icon }, type.name)),
          h('p', { style: { fontSize: 13, color: 'var(--tc-text-4)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, project.file + ' · ' + project.title)
        )
      ),
      h(PrimaryButton, { onClick: () => onQA(project), gradient: 'linear-gradient(135deg,#7C3AED,#DB2777)', glow: '0 10px 22px -8px rgba(124,58,237,.4)', icon: 'message' }, 'Luyện phản biện')
    ),

    // TWO SKILL SUMMARY CARDS
    h('p', { style: { fontSize: 12.5, fontWeight: 700, color: 'var(--tc-text-4)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 12px' } }, 'Điểm 2 kỹ năng'),
    h(
      'div',
      { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 26 } },
      SKILL_ORDER.map((id) => {
        const sk = SKILLS[id];
        const val = id === 'present' ? project.present : project.rebuttal;
        const active = tab === id;
        return h(
          'div',
          {
            key: id, onClick: () => setTab(id),
            style: { cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 16, padding: 18, borderRadius: 16, background: '#fff', border: '2px solid ' + (active ? sk.accent : 'var(--tc-border-soft)'), boxShadow: active ? `0 14px 30px -14px ${sk.glow}` : 'var(--tc-shadow-card)', transition: 'all .2s var(--tc-ease-out)' },
          },
          h(ScoreRing, { value: val, max: 10, size: 76, ring1: sk.ring1, ring2: sk.ring2, id: 'as-' + id }),
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 } },
              h('div', { style: { width: 26, height: 26, borderRadius: 8, background: sk.soft, color: sk.accent, display: 'grid', placeItems: 'center' } }, h(Icon, { name: sk.icon, size: 15 })),
              h('h3', { style: { fontSize: 16, fontWeight: 800, margin: 0 } }, sk.name)
            ),
            h('p', { style: { fontSize: 12.5, color: 'var(--tc-text-3)', lineHeight: 1.45, margin: 0 } }, sk.blurb),
            h('p', { style: { fontSize: 11.5, fontWeight: 700, color: active ? sk.accent : 'var(--tc-text-4)', margin: '8px 0 0', display: 'inline-flex', alignItems: 'center', gap: 5 } }, active ? 'Đang xem nhận xét' : 'Xem nhận xét', h(Icon, { name: 'chevr', size: 12 }))
          )
        );
      })
    ),

    // PER-SKILL FEEDBACK (nhận xét riêng từng kỹ năng)
    SKILL_ORDER.filter((id) => id === tab).map((id) => {
      const sk = SKILLS[id];
      const base = id === 'present' ? project.present : project.rebuttal;
      const scores = subScores(base, sk.criteria, seed + (id === 'rebuttal' ? 5 : 0));
      const copy = DOC_FEEDBACK[id][project.type];
      return h(
        'div',
        { key: id },
        // criteria breakdown
        h(
          Card,
          { style: { padding: 24, marginBottom: 20, borderTop: '3px solid ' + sk.accent } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 } },
            h('div', { style: { width: 32, height: 32, borderRadius: 9, background: sk.soft, color: sk.accent, display: 'grid', placeItems: 'center' } }, h(Icon, { name: sk.icon, size: 17 })),
            h('h3', { style: { fontSize: 16, fontWeight: 800, margin: 0 } }, 'Nhận xét kỹ năng ' + sk.name)
          ),
          h('p', { style: { fontSize: 13.5, color: 'var(--tc-text-3)', margin: '10px 0 20px', lineHeight: 1.55 } }, copy.summary),
          h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 } },
            scores.map((r) => h('div', { key: r.key, style: { padding: 14, background: '#FAFAFE', borderRadius: 13, border: '1px solid var(--tc-border-soft)' } },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 9 } },
                h('div', { style: { width: 30, height: 30, borderRadius: 8, background: sk.soft, color: sk.accent, display: 'grid', placeItems: 'center', flexShrink: 0 } }, h(Icon, { name: r.icon, size: 14 })),
                h('span', { style: { flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--tc-text-2)' } }, r.name),
                h('strong', { style: { fontSize: 16, fontWeight: 800 } }, r.score)
              ),
              h(ProgressBar, { value: r.score * 10, gradient: gradFor(r.score, sk), height: 6 })
            ))
          )
        ),
        // strengths + suggestions
        h(
          'div',
          { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 26 } },
          h(InsightCard, { icon: 'check', iconBg: '#F0FDF4', iconFg: '#16A34A', title: 'Điểm mạnh', items: copy.strengths, dot: '#22C55E' }),
          h(InsightCard, { icon: 'lightbulb', iconBg: '#FFFBEB', iconFg: '#B45309', title: 'Gợi ý cải thiện', items: copy.improvements, dot: '#F59E0B' })
        )
      );
    }),

    // OVERALL VERDICT — đánh giá chung
    h(
      'div',
      { style: { borderRadius: 20, padding: 28, background: 'var(--tc-gradient-hero)', color: '#fff', position: 'relative', overflow: 'hidden', boxShadow: 'var(--tc-shadow-blue)' } },
      h('div', { style: { position: 'absolute', right: -90, bottom: -110, width: 260, height: 260, background: 'rgba(255,255,255,.06)', borderRadius: '50%' } }),
      h(
        'div',
        { style: { position: 'relative', display: 'flex', alignItems: 'center', gap: 26, flexWrap: 'wrap' } },
        h('div', { style: { textAlign: 'center', flexShrink: 0 } },
          h('div', { style: { fontSize: 52, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1 } }, project.score),
          h('div', { style: { fontSize: 13, color: 'rgba(219,234,254,.9)', marginTop: 4, fontWeight: 600 } }, 'Đánh giá chung /10')
        ),
        h('div', { style: { width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,.18)' } }),
        h('div', { style: { flex: 1, minWidth: 280 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 } },
            h('h3', { style: { fontSize: 17, fontWeight: 800, margin: 0 } }, 'Đánh giá chung'),
            h('span', { style: { fontSize: 11.5, fontWeight: 700, padding: '3px 10px', borderRadius: 999, background: 'rgba(255,255,255,.18)' } }, '↑ +0.4 so với lần trước')
          ),
          h('p', { style: { fontSize: 14, color: 'rgba(255,255,255,.92)', lineHeight: 1.6, margin: '0 0 14px' } }, OVERALL_VERDICT[project.type]),
          h('div', { style: { display: 'flex', gap: 12, flexWrap: 'wrap' } },
            SKILL_ORDER.map((id) => {
              const sk = SKILLS[id]; const val = id === 'present' ? project.present : project.rebuttal;
              return h('div', { key: id, style: { display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: 'rgba(255,255,255,.14)', backdropFilter: 'blur(6px)' } },
                h(Icon, { name: sk.icon, size: 14 }),
                h('span', { style: { fontSize: 13, fontWeight: 600 } }, sk.name),
                h('strong', { style: { fontSize: 14, fontWeight: 800 } }, val)
              );
            })
          )
        )
      )
    )
  );
}

function InsightCard({ icon, iconBg, iconFg, title, items, dot }) {
  return h(
    Card,
    { style: { padding: 22 } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 } }, h('div', { style: { width: 32, height: 32, borderRadius: 10, background: iconBg, color: iconFg, display: 'grid', placeItems: 'center' } }, h(Icon, { name: icon, size: 16 })), h('h3', { style: { fontSize: 15, fontWeight: 700, margin: 0 } }, title)),
    h('ul', { style: { listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 11 } }, items.map((s, i) => h('li', { key: i, style: { display: 'flex', gap: 10, fontSize: 13.5, color: 'var(--tc-text-2)', lineHeight: 1.5 } }, h('span', { style: { width: 6, height: 6, borderRadius: '50%', background: dot, marginTop: 7, flexShrink: 0 } }), s)))
  );
}

window.Analysis = Analysis;
