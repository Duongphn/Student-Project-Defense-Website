/* global React, Icon, SESSION_TYPES, getModeTheme, SAMPLE_PROJECTS, SKILLS, SKILL_ORDER,
   SKILL_HISTORY, HISTORY_LABELS, Chip, Card, ScoreRing, ProgressBar */
const { createElement: h } = React;

// Dashboard — the product spine is the TWO SKILLS. Two skill cards headline the
// page, an overall-progress strip aggregates them, then the practice-session list
// shows each document's two skill sub-scores + overall.
function Dashboard({ distinct, dashboardLayout, onOpen, onNew }) {
  const projects = SAMPLE_PROJECTS;
  const analyzed = projects.filter((p) => p.status === 'analyzed');

  // current skill level + trend from history
  const levels = {};
  SKILL_ORDER.forEach((id) => {
    const hist = SKILL_HISTORY[id];
    levels[id] = { now: hist[hist.length - 1], prev: hist[hist.length - 2], hist };
  });
  const overallNow = ((levels.present.now + levels.rebuttal.now) / 2).toFixed(1);

  return h(
    'div',
    { style: { maxWidth: 1280, margin: '0 auto', padding: '36px 24px 80px' } },

    // welcome banner
    h(
      'div',
      { style: { background: 'var(--tc-gradient-hero)', borderRadius: 20, padding: 30, marginBottom: 24, color: '#fff', position: 'relative', overflow: 'hidden', boxShadow: 'var(--tc-shadow-blue)' } },
      h('div', { style: { position: 'absolute', right: -110, top: -110, width: 260, height: 260, background: 'rgba(255,255,255,.05)', borderRadius: '50%' } }),
      h(
        'div',
        { style: { position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' } },
        h('div', null,
          h('h1', { style: { fontSize: 28, fontWeight: 800, margin: '0 0 6px', letterSpacing: '-0.02em' } }, 'Xin chào, Lan! 👋'),
          h('p', { style: { color: 'rgba(219,234,254,.95)', fontSize: 14, margin: 0 } }, 'Cùng rèn 2 kỹ năng cốt lõi: thuyết trình & phản biện. Bạn đã luyện ' + analyzed.length + ' buổi.')
        ),
        h('button', { onClick: onNew, style: { display: 'inline-flex', alignItems: 'center', gap: 8, padding: '13px 22px', background: '#fff', color: '#1D4ED8', fontWeight: 700, fontSize: 14, borderRadius: 12, border: 0, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'var(--tc-shadow-lg)' } }, h(Icon, { name: 'plus', size: 16 }), 'Buổi luyện mới')
      )
    ),

    // section label
    h('div', { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', margin: '0 0 14px' } },
      h('h2', { style: { fontSize: 18, fontWeight: 800, margin: 0 } }, '2 kỹ năng của bạn'),
      h('span', { style: { fontSize: 12.5, color: 'var(--tc-text-4)', fontWeight: 600 } }, 'Cập nhật sau mỗi buổi luyện')
    ),

    // TWO SKILL CARDS — the headline metrics
    h(
      'div',
      { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 } },
      SKILL_ORDER.map((id) => h(SkillCard, { key: id, skill: SKILLS[id], level: levels[id] }))
    ),

    // OVERALL PROGRESS — tiến trình luyện tập chung
    h(OverallProgress, { overallNow, sessions: analyzed.length, levels }),

    // PRACTICE SESSION LIST
    h('div', { style: { height: 32 } }),
    dashboardLayout === 'grouped'
      ? h(
          'div',
          null,
          h(ProjectSection, { title: 'Bảo vệ đồ án', icon: 'award', items: projects.filter((p) => p.type === 'defense'), distinct, onOpen }),
          h('div', { style: { height: 28 } }),
          h(ProjectSection, { title: 'Thuyết trình trên lớp', icon: 'presentation', items: projects.filter((p) => p.type === 'presentation'), distinct, onOpen })
        )
      : h(
          'div',
          null,
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 16 } },
            h('h2', { style: { fontSize: 18, fontWeight: 800, margin: 0, whiteSpace: 'nowrap' } }, 'Bài luyện tập'),
            h('div', { style: { display: 'flex', gap: 6 } }, ['Tất cả', 'Đồ án', 'Thuyết trình'].map((f, i) => h('button', { key: f, style: { padding: '6px 13px', borderRadius: 999, border: '1px solid ' + (i === 0 ? 'transparent' : 'var(--tc-border-strong)'), background: i === 0 ? '#EFF6FF' : '#fff', color: i === 0 ? '#1D4ED8' : 'var(--tc-text-3)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' } }, f)))
          ),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 16 } }, projects.map((p) => h(ProjectCard, { key: p.id, p, distinct, onOpen })))
        )
  );
}

// ── Skill summary card ────────────────────────────────────────────
function SkillCard({ skill, level }) {
  const delta = Math.round((level.now - level.prev) * 10) / 10;
  const up = delta >= 0;
  const max = Math.max(...level.hist, 10);
  return h(
    Card,
    { style: { padding: 22, borderTop: '3px solid ' + skill.accent } },
    h('div', { style: { display: 'flex', alignItems: 'flex-start', gap: 16 } },
      // ring
      h(ScoreRing, { value: level.now, max: 10, size: 92, ring1: skill.ring1, ring2: skill.ring2, id: 'sk-' + skill.id }),
      // text
      h('div', { style: { flex: 1, minWidth: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 } },
          h('div', { style: { width: 26, height: 26, borderRadius: 8, background: skill.soft, color: skill.accent, display: 'grid', placeItems: 'center', flexShrink: 0 } }, h(Icon, { name: skill.icon, size: 15 })),
          h('h3', { style: { fontSize: 16.5, fontWeight: 800, margin: 0, letterSpacing: '-0.01em' } }, 'Kỹ năng ' + skill.name)
        ),
        h('p', { style: { fontSize: 12.5, color: 'var(--tc-text-3)', lineHeight: 1.5, margin: '0 0 10px' } }, skill.blurb),
        h(Chip, { bg: up ? '#F0FDF4' : '#FEF2F2', fg: up ? '#15803D' : '#DC2626', style: { fontSize: 11.5 } }, (up ? '↑ +' : '↓ ') + Math.abs(delta) + ' so với buổi trước')
      )
    ),
    // sparkline
    h('div', { style: { marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--tc-border-soft)' } },
      h('div', { style: { display: 'flex', alignItems: 'flex-end', gap: 7, height: 52 } },
        level.hist.map((v, i) => {
          const last = i === level.hist.length - 1;
          return h('div', { key: i, style: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, justifyContent: 'flex-end', height: '100%' } },
            h('div', { style: { width: '100%', maxWidth: 26, height: (v / max * 100) + '%', minHeight: 6, borderRadius: 6, background: last ? skill.ring1 : skill.soft, border: last ? '0' : '1px solid ' + skill.soft, opacity: last ? 1 : 0.85, transition: 'height .9s var(--tc-ease-out)' } }),
            h('span', { style: { fontSize: 9.5, color: last ? skill.accent : 'var(--tc-text-4)', fontWeight: last ? 700 : 500 } }, HISTORY_LABELS[i])
          );
        })
      ),
      h('p', { style: { fontSize: 11, color: 'var(--tc-text-4)', margin: '10px 0 0' } }, 'Tiến bộ qua ' + level.hist.length + ' buổi gần nhất')
    )
  );
}

// ── Overall progress strip — tiến trình luyện tập chung ────────────
function OverallProgress({ overallNow, sessions, levels }) {
  const goal = 9.0;
  const pct = Math.min(100, (parseFloat(overallNow) / goal) * 100);
  return h(
    Card,
    { style: { padding: 22 } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 14, minWidth: 220 } },
        h('div', { style: { width: 46, height: 46, borderRadius: 13, background: 'var(--tc-gradient-brand)', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 } }, h(Icon, { name: 'trend', size: 22 })),
        h('div', null,
          h('p', { style: { fontSize: 12.5, color: 'var(--tc-text-4)', margin: '0 0 2px', fontWeight: 600 } }, 'Tiến trình luyện tập chung'),
          h('p', { style: { fontSize: 15, fontWeight: 700, margin: 0 } }, 'Điểm tổng hợp ' + overallNow + '/10')
        )
      ),
      // progress to goal
      h('div', { style: { flex: 1, minWidth: 260 } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--tc-text-3)', marginBottom: 7 } },
          h('span', null, 'Trung bình 2 kỹ năng (Thuyết trình ' + levels.present.now + ' · Phản biện ' + levels.rebuttal.now + ')'),
          h('strong', { style: { color: 'var(--tc-text-2)' } }, 'Mục tiêu ' + goal.toFixed(1))
        ),
        h(ProgressBar, { value: pct, height: 9 })
      ),
      // stats
      h('div', { style: { display: 'flex', gap: 22 } },
        [['Buổi đã luyện', sessions, 'file'], ['Chuỗi ngày', '12', 'flame']].map(([lab, val, ic]) =>
          h('div', { key: lab, style: { textAlign: 'center' } },
            h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } }, h(Icon, { name: ic, size: 15, style: { color: ic === 'flame' ? '#FB923C' : 'var(--tc-text-4)' } }), h('span', { style: { fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' } }, val)),
            h('p', { style: { fontSize: 11, color: 'var(--tc-text-4)', margin: '2px 0 0', fontWeight: 600 } }, lab)
          )
        )
      )
    )
  );
}

// ── Session list ──────────────────────────────────────────────────
function ProjectSection({ title, icon, items, distinct, onOpen }) {
  return h(
    'div',
    null,
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 } }, h(Icon, { name: icon, size: 18, style: { color: 'var(--tc-text-3)' } }), h('h2', { style: { fontSize: 17, fontWeight: 800, margin: 0 } }, title), h('span', { style: { fontSize: 12.5, color: 'var(--tc-text-4)', fontWeight: 600 } }, items.length + ' buổi')),
    h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 16 } }, items.map((p) => h(ProjectCard, { key: p.id, p, distinct, onOpen })))
  );
}

function SkillMini({ skill, value }) {
  return h(
    'div',
    { style: { flex: 1, padding: '9px 12px', borderRadius: 11, background: skill.soft, border: '1px solid ' + skill.soft } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 } },
      h(Icon, { name: skill.icon, size: 12, style: { color: skill.accent } }),
      h('span', { style: { fontSize: 11, fontWeight: 600, color: skill.chipFg } }, skill.name)
    ),
    h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 3 } },
      h('span', { style: { fontSize: 19, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.02em' } }, value),
      h('span', { style: { fontSize: 11, color: 'var(--tc-text-4)' } }, '/10')
    )
  );
}

function ProjectCard({ p, distinct, onOpen }) {
  const type = SESSION_TYPES[p.type];
  const theme = getModeTheme(p.type, distinct);
  const isDraft = p.status === 'draft';
  return h(
    Card,
    { hover: !isDraft, onClick: isDraft ? undefined : () => onOpen(p), style: { padding: 20, cursor: isDraft ? 'default' : 'pointer' } },
    // top row: context chip + overall
    h(
      'div',
      { style: { display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 14 } },
      h('div', { style: { flex: 1, minWidth: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 } },
          h(Chip, { bg: theme.chipBg, fg: theme.chipFg, icon: type.icon, style: { fontSize: 11, padding: '3px 9px' } }, type.name),
          isDraft && h(Chip, { bg: '#F3F4F6', fg: 'var(--tc-text-3)', style: { fontSize: 11, padding: '3px 9px' } }, 'Bản nháp')
        ),
        h('h3', { style: { fontSize: 15.5, fontWeight: 700, margin: '0 0 6px', lineHeight: 1.35, color: 'var(--tc-text-1)' } }, p.title),
        h('p', { style: { fontSize: 12.5, color: 'var(--tc-text-4)', margin: 0, display: 'flex', alignItems: 'center', gap: 12 } },
          h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 5 } }, h(Icon, { name: 'calendar', size: 12 }), p.date),
          !isDraft && h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 5 } }, h(Icon, { name: 'message', size: 12 }), p.sessions + ' phiên Q&A')
        )
      ),
      isDraft
        ? h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 } }, h('div', { style: { width: 52, height: 52, borderRadius: 14, background: '#F9FAFB', border: '1px dashed var(--tc-border-strong)', display: 'grid', placeItems: 'center', color: 'var(--tc-text-4)' } }, h(Icon, { name: 'upload', size: 18 })), h('span', { style: { fontSize: 10, color: 'var(--tc-text-4)', fontWeight: 600 } }, 'Chưa tải'))
        : h('div', { style: { textAlign: 'center', flexShrink: 0 } },
            h('div', { style: { fontSize: 26, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.03em', lineHeight: 1 } }, p.score),
            h('div', { style: { fontSize: 10.5, color: 'var(--tc-text-4)', fontWeight: 600, marginTop: 3 } }, 'Đánh giá chung')
          )
    ),
    // two skill sub-scores
    isDraft
      ? h('div', { style: { padding: '10px 12px', borderRadius: 11, background: '#F9FAFB', border: '1px dashed var(--tc-border-strong)', fontSize: 12, color: 'var(--tc-text-4)', textAlign: 'center', fontWeight: 600 } }, 'Tải tài liệu để bắt đầu chấm 2 kỹ năng')
      : h('div', { style: { display: 'flex', gap: 10 } },
          SKILL_ORDER.map((id) => h(SkillMini, { key: id, skill: SKILLS[id], value: id === 'present' ? p.present : p.rebuttal }))
        )
  );
}

window.Dashboard = Dashboard;
