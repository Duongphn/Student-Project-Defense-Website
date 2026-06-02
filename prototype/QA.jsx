/* global React, Icon, SESSION_TYPES, getModeTheme, QA_BANKS, Chip, Card, PrimaryButton */
const { createElement: h, useState, useRef, useEffect } = React;

// Q&A simulator. Persona + question bank adapt to project type:
//   defense       → formal "Hội đồng phản biện" (3 panelists)
//   presentation  → casual "Câu hỏi từ lớp" (classmates + lecturer)
function QA({ project, distinct, onBack }) {
  const type = SESSION_TYPES[project.type];
  const theme = getModeTheme(project.type, distinct);
  const bank = QA_BANKS[project.type];

  const [turns, setTurns] = useState([{ kind: 'q', ...bank[0], i: 0 }]);
  const [idx, setIdx] = useState(0);
  const [draft, setDraft] = useState('');
  const [recording, setRecording] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [turns]);

  const submitAnswer = () => {
    if (!draft.trim()) return;
    const ans = draft.trim();
    setDraft('');
    setTurns((t) => [...t, { kind: 'a', text: ans }]);
    // AI feedback then next question
    setTimeout(() => {
      setTurns((t) => [...t, { kind: 'fb', ...feedbackFor(project.type, idx) }]);
    }, 500);
    setTimeout(() => {
      const next = idx + 1;
      if (next < bank.length) {
        setIdx(next);
        setTurns((t) => [...t, { kind: 'q', ...bank[next], i: next }]);
      } else {
        setTurns((t) => [...t, { kind: 'done' }]);
      }
    }, 1100);
  };

  const done = turns.some((t) => t.kind === 'done');

  return h(
    'div',
    { style: { maxWidth: 880, margin: '0 auto', padding: '28px 24px 40px', display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)' } },

    // header
    h(
      'div',
      { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 12 } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 } },
        h('button', { onClick: onBack, style: { width: 36, height: 36, borderRadius: 10, border: '1px solid var(--tc-border-strong)', background: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', color: 'var(--tc-text-2)', flexShrink: 0 } }, h(Icon, { name: 'chevleft', size: 16 })),
        h('div', { style: { minWidth: 0 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 9 } }, h('h1', { style: { fontSize: 19, fontWeight: 800, margin: 0, whiteSpace: 'nowrap' } }, type.qaPersona), h(Chip, { bg: theme.chipBg, fg: theme.chipFg, icon: type.icon }, type.name)),
          h('p', { style: { fontSize: 12.5, color: 'var(--tc-text-4)', margin: '2px 0 0' } }, type.qaPersonaDesc)
        )
      ),
      h(Chip, { bg: '#F3F4F6', fg: 'var(--tc-text-2)', icon: 'message' }, Math.min(idx + 1, bank.length) + '/' + bank.length + ' câu hỏi')
    ),

    // panelist roster (defense) / audience (presentation)
    h(
      'div',
      { style: { display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' } },
      bank.map((b, i) => h('div', { key: i, style: { display: 'flex', alignItems: 'center', gap: 8, padding: '7px 12px', borderRadius: 999, background: i === idx ? theme.soft : '#F9FAFB', border: '1px solid ' + (i === idx ? theme.accent : 'var(--tc-border-soft)'), opacity: i <= idx ? 1 : 0.5, transition: 'all .25s' } },
        h('div', { style: { width: 24, height: 24, borderRadius: '50%', background: theme.gradient, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700 } }, b.from[0]),
        h('span', { style: { fontSize: 11.5, fontWeight: 600, color: 'var(--tc-text-2)' } }, b.role)
      ))
    ),

    // chat scroll
    h(
      'div',
      { ref: scrollRef, style: { flex: 1, overflowY: 'auto', background: '#FAFAFE', borderRadius: 18, border: '1px solid var(--tc-border-soft)', padding: 22, display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 } },
      turns.map((t, i) => h(Turn, { key: i, turn: t, theme }))
    ),

    // composer
    done
      ? h('div', { style: { marginTop: 16, display: 'flex', justifyContent: 'center' } }, h(PrimaryButton, { onClick: onBack, gradient: theme.gradient, icon: 'check' }, 'Hoàn thành phiên luyện tập'))
      : h(
          'div',
          { style: { marginTop: 16, display: 'flex', gap: 10, alignItems: 'flex-end' } },
          h('div', { style: { flex: 1, position: 'relative' } },
            h('textarea', {
              value: draft, onChange: (e) => setDraft(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submitAnswer(); },
              placeholder: 'Nhập câu trả lời của bạn… (hoặc bấm mic để trả lời bằng giọng nói)',
              rows: 2,
              style: { width: '100%', resize: 'none', padding: '13px 48px 13px 16px', border: '1px solid var(--tc-border-strong)', borderRadius: 14, fontSize: 14, fontFamily: 'inherit', color: 'var(--tc-text-1)', outline: 'none', lineHeight: 1.5 },
            }),
            h('button', { onClick: () => setRecording((r) => !r), title: 'Trả lời bằng giọng nói', style: { position: 'absolute', right: 10, bottom: 12, width: 32, height: 32, borderRadius: 9, border: 0, cursor: 'pointer', background: recording ? '#FEE2E2' : theme.soft, color: recording ? '#DC2626' : theme.accent, display: 'grid', placeItems: 'center' } }, h(Icon, { name: 'mic', size: 16 }))
          ),
          h('button', { onClick: submitAnswer, disabled: !draft.trim(), style: { width: 48, height: 48, borderRadius: 14, border: 0, cursor: draft.trim() ? 'pointer' : 'default', background: draft.trim() ? theme.gradient : '#E5E7EB', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: draft.trim() ? `0 8px 18px -6px ${theme.glow}` : 'none', flexShrink: 0 } }, h(Icon, { name: 'send', size: 18 }))
        )
  );
}

function Turn({ turn, theme }) {
  if (turn.kind === 'q') {
    return h(
      'div',
      { style: { display: 'flex', gap: 12, maxWidth: '85%' } },
      h('div', { style: { width: 36, height: 36, borderRadius: '50%', background: theme.gradient, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, flexShrink: 0 } }, turn.from[0]),
      h('div', null,
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 5 } }, h('span', { style: { fontSize: 13, fontWeight: 700, color: 'var(--tc-text-1)' } }, turn.from), h('span', { style: { fontSize: 11, color: 'var(--tc-text-4)' } }, turn.role)),
        h('div', { style: { background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: '4px 16px 16px 16px', padding: '13px 16px', fontSize: 14, color: 'var(--tc-text-1)', lineHeight: 1.55, boxShadow: 'var(--tc-shadow-xs)' } }, turn.q)
      )
    );
  }
  if (turn.kind === 'a') {
    return h(
      'div',
      { style: { alignSelf: 'flex-end', maxWidth: '85%' } },
      h('div', { style: { background: theme.gradient, color: '#fff', borderRadius: '16px 4px 16px 16px', padding: '13px 16px', fontSize: 14, lineHeight: 1.55, boxShadow: `0 8px 18px -8px ${theme.glow}` } }, turn.text)
    );
  }
  if (turn.kind === 'fb') {
    return h(
      'div',
      { style: { display: 'flex', gap: 12, maxWidth: '88%' } },
      h('div', { style: { width: 36, height: 36, borderRadius: 10, background: '#F0FDF4', color: '#16A34A', display: 'grid', placeItems: 'center', flexShrink: 0 } }, h(Icon, { name: 'spark', size: 17 })),
      h('div', { style: { background: '#fff', border: '1px solid #DCFCE7', borderRadius: 14, padding: '14px 16px', flex: 1 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 } }, h('span', { style: { fontSize: 12.5, fontWeight: 700, color: '#15803D' } }, 'AI nhận xét câu trả lời'), h('span', { style: { fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#F0FDF4', color: '#15803D' } }, turn.score + '/10')),
        h('p', { style: { margin: '0 0 8px', fontSize: 13, color: 'var(--tc-text-2)', lineHeight: 1.5 } }, turn.good),
        h('p', { style: { margin: 0, fontSize: 13, color: 'var(--tc-text-3)', lineHeight: 1.5 } }, h('strong', { style: { color: '#B45309' } }, 'Gợi ý: '), turn.tip)
      )
    );
  }
  if (turn.kind === 'done') {
    return h(
      'div',
      { style: { textAlign: 'center', padding: '20px 0 8px' } },
      h('div', { style: { width: 52, height: 52, margin: '0 auto 12px', borderRadius: 16, background: theme.gradient, color: '#fff', display: 'grid', placeItems: 'center' } }, h(Icon, { name: 'check', size: 26, stroke: 3 })),
      h('p', { style: { fontSize: 15, fontWeight: 700, margin: '0 0 4px' } }, 'Hoàn thành phiên luyện phản biện!'),
      h('p', { style: { fontSize: 13, color: 'var(--tc-text-3)', margin: 0 } }, 'Điểm kỹ năng phản biện phiên này: 8.1/10 · Kết quả được cộng vào tiến trình chung 💪')
    );
  }
  return null;
}

function feedbackFor(typeId, i) {
  const defense = [
    { score: 8.5, good: 'Bạn nêu rõ đóng góp khoa học và phân biệt được với nghiên cứu trước.', tip: 'Bổ sung 1 con số định lượng để đóng góp thuyết phục hơn.' },
    { score: 7.8, good: 'Trình bày tốt về tập dữ liệu và phương pháp đánh giá.', tip: 'Nên đề cập giới hạn về tính tổng quát để chủ động trước phản biện.' },
    { score: 8.2, good: 'Thẳng thắn thừa nhận hạn chế — hội đồng đánh giá cao sự trung thực.', tip: 'Trình bày hướng phát triển theo lộ trình ngắn hạn / dài hạn.' },
  ];
  const preso = [
    { score: 8.3, good: 'Bạn dẫn nguồn số liệu rõ ràng, tạo niềm tin với khán giả.', tip: 'Thử thêm 1 ví dụ gần gũi để bạn học dễ hình dung hơn.' },
    { score: 7.6, good: 'Câu trả lời có ưu tiên rõ ràng, logic dễ theo dõi.', tip: 'Nói chậm lại 1 chút ở phần lập luận để khán giả kịp nắm ý.' },
    { score: 8.4, good: 'Bạn chốt thông điệp chính rất gọn và đáng nhớ.', tip: 'Kết hợp ánh mắt với cả lớp thay vì chỉ nhìn người hỏi.' },
  ];
  return (typeId === 'defense' ? defense : preso)[i] || { score: 8, good: 'Câu trả lời tốt.', tip: 'Tiếp tục phát huy.' };
}

window.QA = QA;
