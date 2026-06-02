/* global React, Icon, SESSION_TYPES, getModeTheme, SKILLS, SKILL_ORDER, Chip, PrimaryButton, ProgressBar */
const { createElement: h, useState } = React;

// Create-project wizard: (1) pick type → (2) adaptive details + rubric preview → (3) upload.
function CreateProject({ initialType, distinct, typePicker, onDone, onCancel }) {
  const [step, setStep] = useState(initialType ? 1 : 0);
  const [typeId, setTypeId] = useState(initialType || null);
  const [uploaded, setUploaded] = useState(false);
  const type = typeId ? SESSION_TYPES[typeId] : null;
  const theme = typeId ? getModeTheme(typeId, distinct) : getModeTheme('defense', distinct);

  const steps = ['Loại buổi', 'Thông tin', 'Tài liệu'];

  return h(
    'div',
    { style: { maxWidth: 880, margin: '0 auto', padding: '36px 24px 80px' } },

    // header + stepper
    h(
      'div',
      { style: { marginBottom: 28 } },
      h('button', { onClick: onCancel, style: { display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: 0, color: 'var(--tc-text-3)', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 14, padding: 0 } }, h(Icon, { name: 'chevleft', size: 15 }), 'Huỷ'),
      h('h1', { style: { fontSize: 30, fontWeight: 800, margin: '0 0 18px', letterSpacing: '-0.02em' } }, 'Tạo buổi luyện tập mới'),
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 0 } },
        steps.map((s, i) =>
          h(
            React.Fragment,
            { key: s },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 10 } },
              h('div', { style: { width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, background: i <= step ? theme.gradient : '#F3F4F6', color: i <= step ? '#fff' : 'var(--tc-text-4)', transition: 'all .3s var(--tc-ease-out)' } }, i < step ? h(Icon, { name: 'check', size: 15 }) : i + 1),
              h('span', { style: { fontSize: 13.5, fontWeight: i === step ? 700 : 500, color: i <= step ? 'var(--tc-text-1)' : 'var(--tc-text-4)' } }, s)
            ),
            i < steps.length - 1 && h('div', { style: { flex: 1, height: 2, margin: '0 14px', background: i < step ? theme.accent : '#E5E7EB', transition: 'background .3s' } })
          )
        )
      )
    ),

    // STEP 0 — pick type
    step === 0 && h(StepType, { distinct, typePicker, selected: typeId, onSelect: setTypeId, onNext: () => setStep(1) }),

    // STEP 1 — adaptive details
    step === 1 && type && h(StepDetails, { type, theme, onBack: () => setStep(0), onNext: () => setStep(2) }),

    // STEP 2 — upload
    step === 2 && type && h(StepUpload, { type, theme, uploaded, setUploaded, onBack: () => setStep(1), onDone: () => onDone({ type: typeId }) })
  );
}

// ── Step 0 ────────────────────────────────────────────────────────
function StepType({ distinct, typePicker, selected, onSelect, onNext }) {
  const ids = ['defense', 'presentation'];

  if (typePicker === 'segmented') {
    return h(
      'div',
      null,
      h('p', { style: { fontSize: 15, color: 'var(--tc-text-2)', margin: '0 0 18px' } }, 'Bạn đang chuẩn bị cho loại buổi nào?'),
      h(
        'div',
        { style: { display: 'inline-flex', padding: 5, background: '#F3F4F6', borderRadius: 14, gap: 4, marginBottom: 26 } },
        ids.map((tid) => {
          const t = SESSION_TYPES[tid], th = getModeTheme(tid, distinct), active = selected === tid;
          return h('button', {
            key: tid, onClick: () => onSelect(tid),
            style: { display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 22px', borderRadius: 10, border: 0, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 14, background: active ? '#fff' : 'transparent', color: active ? th.accent : 'var(--tc-text-3)', boxShadow: active ? 'var(--tc-shadow-sm)' : 'none', transition: 'all .2s var(--tc-ease-out)' },
          }, h(Icon, { name: t.icon, size: 16 }), t.name);
        })
      ),
      selected && h(SelectedTypePreview, { type: SESSION_TYPES[selected], theme: getModeTheme(selected, distinct) }),
      h('div', { style: { marginTop: 26 } }, h(PrimaryButton, { onClick: onNext, disabled: !selected, gradient: selected ? getModeTheme(selected, distinct).gradient : undefined }, 'Tiếp tục'))
    );
  }

  // card picker (default)
  return h(
    'div',
    null,
    h('p', { style: { fontSize: 15, color: 'var(--tc-text-2)', margin: '0 0 18px' } }, 'Bạn đang chuẩn bị cho loại buổi nào? App sẽ điều chỉnh tiêu chí chấm và câu hỏi Q&A cho phù hợp.'),
    h(
      'div',
      { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 26 } },
      ids.map((tid) => {
        const t = SESSION_TYPES[tid], th = getModeTheme(tid, distinct), active = selected === tid;
        return h(
          'div',
          {
            key: tid, onClick: () => onSelect(tid),
            style: { cursor: 'pointer', borderRadius: 18, padding: 22, border: '2px solid ' + (active ? th.accent : 'var(--tc-border-soft)'), background: active ? th.soft : '#fff', boxShadow: active ? `0 16px 32px -14px ${th.glow}` : 'var(--tc-shadow-card)', transition: 'all .2s var(--tc-ease-out)', position: 'relative' },
          },
          active && h('div', { style: { position: 'absolute', top: 16, right: 16, width: 22, height: 22, borderRadius: '50%', background: th.accent, display: 'grid', placeItems: 'center', color: '#fff' } }, h(Icon, { name: 'check', size: 13, stroke: 3 })),
          h('div', { style: { width: 48, height: 48, borderRadius: 14, background: th.gradient, display: 'grid', placeItems: 'center', color: '#fff', marginBottom: 14 } }, h(Icon, { name: t.icon, size: 24 })),
          h('h3', { style: { fontSize: 17, fontWeight: 800, margin: '0 0 6px' } }, t.name),
          h('p', { style: { fontSize: 12.5, color: 'var(--tc-text-3)', lineHeight: 1.5, margin: 0 } }, t.blurb)
        );
      })
    ),
    selected && h(SelectedTypePreview, { type: SESSION_TYPES[selected], theme: getModeTheme(selected, distinct) }),
    h('div', { style: { marginTop: 24 } }, h(PrimaryButton, { onClick: onNext, disabled: !selected, gradient: selected ? getModeTheme(selected, distinct).gradient : undefined }, 'Tiếp tục'))
  );
}

function SelectedTypePreview({ type, theme }) {
  return h(
    'div',
    { style: { padding: 18, borderRadius: 14, background: theme.soft, border: '1px solid ' + theme.chipBg } },
    h('p', { style: { margin: '0 0 12px', fontSize: 12, fontWeight: 700, color: theme.chipFg, textTransform: 'uppercase', letterSpacing: '0.06em' } }, 'AI sẽ chấm 2 kỹ năng cho buổi này'),
    h(
      'div',
      { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 } },
      SKILL_ORDER.map((id) => {
        const sk = SKILLS[id];
        return h('div', { key: id, style: { display: 'flex', gap: 11, padding: '12px 14px', background: '#fff', borderRadius: 12, border: '1px solid ' + theme.chipBg } },
          h('div', { style: { width: 34, height: 34, borderRadius: 9, background: sk.soft, color: sk.accent, display: 'grid', placeItems: 'center', flexShrink: 0 } }, h(Icon, { name: sk.icon, size: 17 })),
          h('div', { style: { minWidth: 0 } },
            h('p', { style: { margin: '0 0 2px', fontSize: 13.5, fontWeight: 700, color: 'var(--tc-text-1)' } }, sk.name),
            h('p', { style: { margin: 0, fontSize: 11.5, color: 'var(--tc-text-4)', lineHeight: 1.4 } }, sk.criteria.length + ' tiêu chí · ' + (id === 'rebuttal' ? type.qaPersona : 'slide & giọng nói'))
          )
        );
      })
    )
  );
}

// ── Step 1 ────────────────────────────────────────────────────────
function StepDetails({ type, theme, onBack, onNext }) {
  const isDefense = type.id === 'defense';
  const fields = isDefense
    ? [['Tên đề tài', 'VD: Ứng dụng AI trong phân tích tài chính', 'text', true], ['Ngành / chuyên ngành', 'VD: Công nghệ thông tin', 'text'], ['Giảng viên hướng dẫn', 'VD: TS. Nguyễn Văn A', 'text'], ['Ngày bảo vệ', '', 'date'], ['Thời lượng trình bày', '15 phút', 'select']]
    : [['Tên bài thuyết trình', 'VD: Marketing số cho thương hiệu Việt', 'text', true], ['Môn học', 'VD: Marketing căn bản', 'text'], ['Hình thức', '', 'radio'], ['Ngày thuyết trình', '', 'date'], ['Thời lượng trình bày', '10 phút', 'select']];

  return h(
    'div',
    null,
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 } }, h('div', { style: { width: 38, height: 38, borderRadius: 11, background: theme.gradient, display: 'grid', placeItems: 'center', color: '#fff' } }, h(Icon, { name: type.icon, size: 19 })), h('div', null, h('h2', { style: { fontSize: 18, fontWeight: 800, margin: 0 } }, 'Thông tin buổi ' + type.short.toLowerCase()), h('p', { style: { fontSize: 12.5, color: theme.accent, fontWeight: 600, margin: '2px 0 0' } }, type.name))),
    h(
      'div',
      { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 26 } },
      fields.map(([label, ph, kind, full], i) =>
        h(
          'div',
          { key: i, style: { gridColumn: full ? 'span 2' : 'span 1' } },
          h('label', { style: { display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--tc-text-2)', marginBottom: 7 } }, label),
          kind === 'select'
            ? h('select', { defaultValue: ph, style: fieldStyle(theme) }, ['5 phút', '10 phút', '15 phút', '20 phút', '30 phút'].map((o) => h('option', { key: o }, o)))
            : kind === 'radio'
            ? h('div', { style: { display: 'flex', gap: 10 } }, ['Cá nhân', 'Nhóm'].map((o, j) => h('label', { key: o, style: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px', border: '1px solid var(--tc-border-strong)', borderRadius: 10, cursor: 'pointer', fontSize: 13.5, fontWeight: 600, color: 'var(--tc-text-2)', background: j === 1 ? theme.soft : '#fff', borderColor: j === 1 ? theme.accent : 'var(--tc-border-strong)' } }, h(Icon, { name: j === 0 ? 'user' : 'users', size: 15, style: { color: theme.accent } }), o)))
            : h('input', { type: kind === 'date' ? 'date' : 'text', placeholder: ph, style: fieldStyle(theme) })
        )
      )
    ),
    h('div', { style: { display: 'flex', gap: 12 } }, h('button', { onClick: onBack, style: backBtn }, 'Quay lại'), h(PrimaryButton, { onClick: onNext, gradient: theme.gradient }, 'Tiếp tục'))
  );
}

// ── Step 2 ────────────────────────────────────────────────────────
function StepUpload({ type, theme, uploaded, setUploaded, onBack, onDone }) {
  return h(
    'div',
    null,
    h('h2', { style: { fontSize: 18, fontWeight: 800, margin: '0 0 6px' } }, 'Tải tài liệu lên'),
    h('p', { style: { fontSize: 13.5, color: 'var(--tc-text-3)', margin: '0 0 22px' } }, type.id === 'defense' ? 'Tải slide bảo vệ (PPT/PDF) và (tuỳ chọn) video buổi tập để AI phân tích.' : 'Tải slide thuyết trình và video buổi tập — AI sẽ chấm kỹ năng nói và sự tự tin của bạn.'),
    h(
      'div',
      {
        onClick: () => setUploaded(true),
        style: { border: '2px dashed ' + (uploaded ? theme.accent : 'var(--tc-border-strong)'), borderRadius: 18, padding: '44px 24px', textAlign: 'center', cursor: 'pointer', background: uploaded ? theme.soft : '#FAFAFE', transition: 'all .2s var(--tc-ease-out)', marginBottom: 16 },
      },
      uploaded
        ? h('div', null,
            h('div', { style: { width: 56, height: 56, margin: '0 auto 14px', borderRadius: 16, background: theme.gradient, display: 'grid', placeItems: 'center', color: '#fff' } }, h(Icon, { name: 'check', size: 28, stroke: 3 })),
            h('p', { style: { fontWeight: 700, fontSize: 15, margin: '0 0 4px', color: 'var(--tc-text-1)' } }, type.id === 'defense' ? 'DoAn_BaoVe_v3.pptx' : 'Slide_ThuyetTrinh.pptx'),
            h('p', { style: { fontSize: 13, color: theme.accent, margin: 0, fontWeight: 600 } }, '2.4 MB · Đã sẵn sàng phân tích')
          )
        : h('div', null,
            h('div', { style: { width: 56, height: 56, margin: '0 auto 14px', borderRadius: 16, background: '#fff', border: '1px solid var(--tc-border-soft)', display: 'grid', placeItems: 'center', color: theme.accent } }, h(Icon, { name: 'upload', size: 26 })),
            h('p', { style: { fontWeight: 700, fontSize: 15, margin: '0 0 4px' } }, 'Kéo thả hoặc bấm để chọn file'),
            h('p', { style: { fontSize: 13, color: 'var(--tc-text-4)', margin: 0 } }, 'PPT, PDF, MP4 · tối đa 200 MB')
          )
    ),
    h(
      'div',
      { style: { display: 'flex', gap: 10, marginBottom: 26 } },
      [['file', 'Slide / Báo cáo', '3 credits'], ['video', 'Video buổi tập', '5 credits']].map(([ic, lab, cost]) =>
        h('div', { key: lab, style: { flex: 1, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 12 } }, h('div', { style: { width: 34, height: 34, borderRadius: 9, background: theme.soft, color: theme.accent, display: 'grid', placeItems: 'center' } }, h(Icon, { name: ic, size: 16 })), h('div', null, h('p', { style: { margin: 0, fontSize: 13, fontWeight: 600 } }, lab), h('p', { style: { margin: 0, fontSize: 11, color: 'var(--tc-text-4)' } }, cost)))
      )
    ),
    h('div', { style: { display: 'flex', gap: 12 } }, h('button', { onClick: onBack, style: backBtn }, 'Quay lại'), h(PrimaryButton, { onClick: onDone, disabled: !uploaded, gradient: theme.gradient, icon: 'spark' }, 'Tạo & phân tích ngay'))
  );
}

function fieldStyle(theme) {
  return { width: '100%', padding: '12px 14px', border: '1px solid var(--tc-border-strong)', borderRadius: 10, background: '#fff', fontSize: 14, fontFamily: 'inherit', color: 'var(--tc-text-1)', outline: 'none' };
}
const backBtn = { padding: '13px 24px', background: '#fff', color: 'var(--tc-text-2)', fontWeight: 600, fontSize: 14, border: '1px solid var(--tc-border-strong)', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit' };

window.CreateProject = CreateProject;
