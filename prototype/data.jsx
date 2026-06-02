/* global window */

// ─────────────────────────────────────────────────────────────────────────────
// ThesisCore — dual-context data model
// Two session types share one app. Every screen reads SESSION_TYPES[id] +
// getModeTheme() to adapt copy, rubric, Q&A persona and (optionally) accent color.
// ─────────────────────────────────────────────────────────────────────────────

const SESSION_TYPES = {
  defense: {
    id: 'defense',
    name: 'Bảo vệ đồ án',
    short: 'Đồ án',
    icon: 'award',
    blurb: 'Luận văn, đồ án tốt nghiệp, báo cáo nghiên cứu trước hội đồng.',
    examples: ['Đồ án tốt nghiệp', 'Luận văn thạc sĩ', 'Báo cáo NCKH', 'Bảo vệ thực tập'],
    qaPersona: 'Hội đồng phản biện',
    qaPersonaDesc: 'AI đóng vai 3 thành viên hội đồng đặt câu hỏi học thuật, phản biện.',
    // heavier, academic rubric
    rubric: [
      { key: 'content', name: 'Nội dung & lập luận khoa học', weight: 30, icon: 'brain' },
      { key: 'structure', name: 'Cấu trúc & logic trình bày', weight: 20, icon: 'layout' },
      { key: 'slide', name: 'Chất lượng slide', weight: 15, icon: 'image' },
      { key: 'delivery', name: 'Kỹ năng trình bày', weight: 15, icon: 'mic' },
      { key: 'rebuttal', name: 'Phản biện & trả lời hội đồng', weight: 20, icon: 'message' },
    ],
  },
  presentation: {
    id: 'presentation',
    name: 'Thuyết trình trên lớp',
    short: 'Thuyết trình',
    icon: 'presentation',
    blurb: 'Bài tập nhóm, seminar, present trên lớp hay cuộc thi học thuật.',
    examples: ['Thuyết trình nhóm', 'Seminar môn học', 'Present cá nhân', 'Pitch cuộc thi'],
    qaPersona: 'Câu hỏi từ lớp',
    qaPersonaDesc: 'AI đóng vai bạn học & giảng viên đặt câu hỏi đời thường, dễ tiếp cận.',
    // lighter, speaking-focused rubric
    rubric: [
      { key: 'speaking', name: 'Kỹ năng nói & ngôn ngữ cơ thể', weight: 30, icon: 'mic' },
      { key: 'confidence', name: 'Sự tự tin & tương tác', weight: 25, icon: 'smile' },
      { key: 'slide', name: 'Slide trực quan, dễ hiểu', weight: 20, icon: 'image' },
      { key: 'timing', name: 'Quản lý thời gian', weight: 10, icon: 'timer' },
      { key: 'engagement', name: 'Thu hút khán giả', weight: 15, icon: 'users' },
    ],
  },
};

// Accent theme per type. distinct=true → defense blue / presentation warm-amber.
// distinct=false (unified) → both use the ThesisCore brand blue→purple.
function getModeTheme(typeId, distinct) {
  const brand = {
    accent: '#2563EB', accent2: '#7C3AED',
    gradient: 'linear-gradient(135deg,#2563EB 0%,#7C3AED 100%)',
    heroGradient: 'linear-gradient(135deg,#1D4ED8 0%,#2563EB 50%,#6D28D9 100%)',
    soft: '#EFF6FF', chipBg: '#EFF6FF', chipFg: '#1D4ED8',
    ring1: '#2563EB', ring2: '#7C3AED', glow: 'rgba(37,99,235,.30)',
  };
  if (!distinct) return brand;
  if (typeId === 'presentation') {
    return {
      accent: '#EA580C', accent2: '#F97316',
      gradient: 'linear-gradient(135deg,#FB923C 0%,#EA580C 100%)',
      heroGradient: 'linear-gradient(135deg,#EA580C 0%,#F97316 50%,#DB2777 100%)',
      soft: '#FFF7ED', chipBg: '#FFEDD5', chipFg: '#C2410C',
      ring1: '#FB923C', ring2: '#EA580C', glow: 'rgba(234,88,12,.28)',
    };
  }
  // defense (distinct) → blue/indigo
  return {
    accent: '#2563EB', accent2: '#4F46E5',
    gradient: 'linear-gradient(135deg,#2563EB 0%,#4F46E5 100%)',
    heroGradient: 'linear-gradient(135deg,#1D4ED8 0%,#2563EB 50%,#4338CA 100%)',
    soft: '#EFF6FF', chipBg: '#EFF6FF', chipFg: '#1D4ED8',
    ring1: '#2563EB', ring2: '#4F46E5', glow: 'rgba(37,99,235,.30)',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// THE TWO CORE SKILLS — the product's spine.
// Every document is scored on both; the dashboard tracks each skill's progress.
//   present  → how you deliver (slides, voice, structure, timing)
//   rebuttal → how you answer critical / defense questions
// Session TYPE (above) is now just context that flavours the Q&A persona.
// ─────────────────────────────────────────────────────────────────────────────
const SKILLS = {
  present: {
    id: 'present', name: 'Thuyết trình', short: 'Thuyết trình', icon: 'presentation',
    blurb: 'Cách bạn truyền đạt: nội dung, cấu trúc, slide, giọng nói và thời gian.',
    accent: '#2563EB', ring1: '#2563EB', ring2: '#6366F1', soft: '#EFF6FF', chipFg: '#1D4ED8',
    glow: 'rgba(37,99,235,.30)',
    criteria: [
      { key: 'content', name: 'Nội dung & thông điệp', icon: 'brain' },
      { key: 'structure', name: 'Cấu trúc & mạch dẫn dắt', icon: 'layout' },
      { key: 'slide', name: 'Chất lượng slide', icon: 'image' },
      { key: 'voice', name: 'Giọng nói & ngôn ngữ cơ thể', icon: 'mic' },
      { key: 'timing', name: 'Quản lý thời gian', icon: 'timer' },
    ],
  },
  rebuttal: {
    id: 'rebuttal', name: 'Phản biện', short: 'Phản biện', icon: 'message',
    blurb: 'Cách bạn trả lời câu hỏi phản biện: độ chính xác, lập luận và sự bình tĩnh.',
    accent: '#7C3AED', ring1: '#7C3AED', ring2: '#DB2777', soft: '#FAF5FF', chipFg: '#6D28D9',
    glow: 'rgba(124,58,237,.30)',
    criteria: [
      { key: 'accuracy', name: 'Độ chính xác & chiều sâu', icon: 'target' },
      { key: 'reasoning', name: 'Lập luận & bảo vệ quan điểm', icon: 'brain' },
      { key: 'composure', name: 'Bình tĩnh khi bị chất vấn', icon: 'shield' },
      { key: 'coverage', name: 'Bám sát & đúng trọng tâm', icon: 'check' },
    ],
  },
};
const SKILL_ORDER = ['present', 'rebuttal'];

// User-level progress per skill — last value = current level; sparkline = recent sessions.
const SKILL_HISTORY = {
  present:  [7.0, 7.5, 7.4, 7.9, 8.2, 8.4],
  rebuttal: [6.6, 6.9, 7.3, 7.5, 7.6, 7.9],
};
const HISTORY_LABELS = ['T2', 'T3', 'T4', '20/5', '28/5', '02/6'];

// Sample documents/sessions for the dashboard. Each is scored on BOTH skills;
// `score` is the overall (đánh giá chung) = weighted blend of the two.
const SAMPLE_PROJECTS = [
  {
    id: 'p1', type: 'defense', title: 'Ứng dụng AI trong phân tích tài chính sinh viên',
    subject: 'Đồ án tốt nghiệp · CNTT', date: '02/06', status: 'analyzed',
    present: 8.4, rebuttal: 8.0, score: 8.2, sessions: 4, file: 'DoAn_TotNghiep_v3.pptx',
  },
  {
    id: 'p2', type: 'presentation', title: 'Marketing số cho thương hiệu thời trang Việt',
    subject: 'Thuyết trình nhóm · Marketing căn bản', date: '28/05', status: 'analyzed',
    present: 7.8, rebuttal: 7.3, score: 7.6, sessions: 2, file: 'Nhom4_Marketing.pptx',
  },
  {
    id: 'p3', type: 'presentation', title: 'Seminar: Blockchain & ứng dụng thực tế',
    subject: 'Seminar cá nhân · Công nghệ tài chính', date: '20/05', status: 'analyzed',
    present: 9.0, rebuttal: 8.5, score: 8.8, sessions: 3, file: 'Seminar_Blockchain.pdf',
  },
  {
    id: 'p4', type: 'defense', title: 'Báo cáo thực tập tốt nghiệp tại FPT Software',
    subject: 'Báo cáo thực tập · Kỹ thuật phần mềm', date: '10/06', status: 'draft',
    present: null, rebuttal: null, score: null, sessions: 0, file: null,
  },
];

// Per-document feedback, split by skill then flavoured by session type.
// Used by the Analysis screen: each skill gets its own nhận xét, then an overall verdict.
const DOC_FEEDBACK = {
  present: {
    defense: {
      summary: 'Phần trình bày có nền tảng học thuật vững, mạch dẫn dắt rõ. Tinh chỉnh slide và nhịp nói để chạm mốc 9.0+.',
      strengths: ['Lập luận khoa học chặt chẽ, dẫn nguồn 12 paper IEEE', 'Cấu trúc 3 phần rõ ràng, có roadmap dẫn dắt', 'Giọng nói rõ, tốc độ ổn định 142 wpm'],
      improvements: ['Slide 8 và 14 quá nhiều chữ — rút còn 5 ý mỗi slide', 'Bổ sung đơn vị cho trục Y ở biểu đồ kết quả', 'Giảm filler words ("ờ", "à") — xuất hiện 12 lần'],
    },
    presentation: {
      summary: 'Phần trình bày tự nhiên và cuốn hút. Cải thiện quản lý thời gian và slide để bài tròn trịa hơn.',
      strengths: ['Mở đầu thu hút bằng câu chuyện thực tế', 'Tương tác tốt với khán giả, đặt câu hỏi mở', 'Giọng nói truyền cảm, tốc độ phù hợp (138 wpm)'],
      improvements: ['Bài vượt 2 phút so với thời lượng — luyện cắt phần giữa', 'Slide 5 chữ hơi nhỏ, khán giả cuối lớp khó đọc', 'Thêm 1 hình ảnh minh hoạ ở phần số liệu'],
    },
  },
  rebuttal: {
    defense: {
      summary: 'Bạn trả lời phản biện vững vàng, trung thực về hạn chế. Chuẩn bị thêm số liệu để tăng sức thuyết phục.',
      strengths: ['Trả lời tốt 4/5 câu hỏi phản biện thử', 'Thẳng thắn thừa nhận hạn chế — được đánh giá cao', 'Giữ bình tĩnh khi bị truy vấn liên tiếp'],
      improvements: ['Chuẩn bị ví dụ định lượng cho câu hỏi về limitations', 'Một câu trả lời còn lan man — đi thẳng trọng tâm trước', 'Luyện trước câu hỏi về tính tổng quát của mô hình'],
    },
    presentation: {
      summary: 'Bạn phản hồi câu hỏi tự tin và gần gũi. Tăng chiều sâu lập luận để câu trả lời sắc hơn.',
      strengths: ['Dẫn nguồn số liệu rõ ràng khi được hỏi', 'Câu trả lời có ưu tiên, logic dễ theo dõi', 'Thái độ cởi mở, tạo thiện cảm với người hỏi'],
      improvements: ['Một số câu trả lời hơi ngắn — bổ sung lý do "vì sao"', 'Nói chậm lại ở phần lập luận để khán giả kịp nắm', 'Kết hợp ánh mắt với cả lớp thay vì chỉ nhìn người hỏi'],
    },
  },
};

// Overall verdict (đánh giá chung) for a document, after the two per-skill blocks.
const OVERALL_VERDICT = {
  defense: 'Tổng thể đây là một bài bảo vệ chắc tay: nội dung học thuật tốt và khả năng phản biện vững. Ưu tiên gọn slide và bổ sung số liệu cho phần phản biện để sẵn sàng cho hội đồng.',
  presentation: 'Tổng thể bài thuyết trình tự tin và cuốn hút, phản hồi câu hỏi gần gũi. Ưu tiên quản lý thời gian và tăng chiều sâu lập luận để bài hoàn chỉnh hơn.',
};

// Deterministic sub-criterion scores for a skill, anchored to the doc's skill score.
function subScores(base, criteria, seed) {
  return criteria.map((c, i) => {
    const delta = ((seed + i * 7) % 13) / 10 - 0.6; // -0.6..+0.6
    let s = Math.round((base + delta) * 10) / 10;
    s = Math.max(5.5, Math.min(9.7, s));
    return { ...c, score: s };
  });
}

// Q&A question banks per persona.
const QA_BANKS = {
  defense: [
    { from: 'TS. Phạm Văn Hùng', role: 'Chủ tịch hội đồng', q: 'Điểm mới của đề tài so với các nghiên cứu đã có là gì? Em có thể nêu cụ thể đóng góp khoa học không?' },
    { from: 'PGS. Lê Thị Mai', role: 'Phản biện 1', q: 'Mô hình của em được đánh giá trên tập dữ liệu nào? Kết quả có đảm bảo tính tổng quát không?' },
    { from: 'ThS. Trần Quốc Anh', role: 'Uỷ viên', q: 'Hạn chế lớn nhất của giải pháp là gì, và hướng phát triển tiếp theo em đề xuất ra sao?' },
  ],
  presentation: [
    { from: 'Minh (bạn cùng lớp)', role: 'Khán giả', q: 'Phần số liệu thị trường bạn lấy từ đâu vậy? Mình thấy con số tăng trưởng khá ấn tượng.' },
    { from: 'Cô Hương', role: 'Giảng viên môn', q: 'Nếu ngân sách marketing bị cắt một nửa, nhóm sẽ ưu tiên kênh nào trước? Vì sao?' },
    { from: 'Lan (bạn cùng lớp)', role: 'Khán giả', q: 'Slide của nhóm rất đẹp! Cho mình hỏi ý tưởng chính bạn muốn người nghe nhớ nhất là gì?' },
  ],
};

window.SESSION_TYPES = SESSION_TYPES;
window.getModeTheme = getModeTheme;
window.SAMPLE_PROJECTS = SAMPLE_PROJECTS;
window.QA_BANKS = QA_BANKS;
window.SKILLS = SKILLS;
window.SKILL_ORDER = SKILL_ORDER;
window.SKILL_HISTORY = SKILL_HISTORY;
window.HISTORY_LABELS = HISTORY_LABELS;
window.DOC_FEEDBACK = DOC_FEEDBACK;
window.OVERALL_VERDICT = OVERALL_VERDICT;
window.subScores = subScores;
window.vnd = (n) => n.toLocaleString('vi-VN');
