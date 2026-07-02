// Pure flow logic for Mock Defense multi-turn conversation.
// NO env/SDK imports — must stay unit-testable (see tests/tts.helpers.test.ts).

export const FOLLOWUP_SCORE_THRESHOLD = 7;

export type DefenseTurnDecision =
  | { kind: 'await_existing'; index: number }
  | { kind: 'serve_followup'; parentIndex: number }
  | { kind: 'serve_root' }
  | { kind: 'done' };

interface FlowQuestion {
  isFollowUp?: boolean;
  aiScore: number;
  gradingStatus?: string;
}

// Decide the next turn from session state. Pure — the controller maps the
// decision onto DB reads/writes.
export function decideNextTurn(state: {
  questions: FlowQuestion[];
  rootQueueLength: number;
  maxTurns: number;
}): DefenseTurnDecision {
  const { questions, rootQueueLength, maxTurns } = state;
  const turns = questions.length;
  const last = turns > 0 ? questions[turns - 1] : undefined;

  // Last served question hasn't been answered/graded yet → re-serve it.
  if (last && (last.gradingStatus === 'pending' || last.gradingStatus === 'grading')) {
    return { kind: 'await_existing', index: turns - 1 };
  }

  // Follow-up only on a graded ROOT that scored below threshold, within the turn cap.
  // We only ever consider the LAST turn, so "root has no follow-up yet" is implied
  // (a follow-up, once appended, becomes the new last turn and fails !isFollowUp).
  const canFollowUp =
    !!last &&
    last.isFollowUp === false &&
    last.gradingStatus === 'done' &&
    last.aiScore < FOLLOWUP_SCORE_THRESHOLD &&
    turns < maxTurns;
  if (canFollowUp) return { kind: 'serve_followup', parentIndex: turns - 1 };

  // serve_root cũng phải tôn trọng maxTurns — nếu không, tổng số lượt vượt quá cap người
  // dùng chọn (FE chỉ render maxTurns chấm tiến độ → lượt dư mất chấm active).
  if (rootQueueLength > 0 && turns < maxTurns) return { kind: 'serve_root' };
  return { kind: 'done' };
}

// Pull the criteria the student did worst on (stored 0-100), ascending, for the prompt.
export function extractWeakCriteria(
  criteria: { label?: string; name?: string; score: number }[] = [],
): { name: string; score: number }[] {
  return criteria
    .filter((c) => typeof c.score === 'number' && c.score < 70)
    .map((c) => ({ name: c.label || c.name || 'Tiêu chí', score: c.score }))
    .sort((a, b) => a.score - b.score);
}

// Build the grounded follow-up prompt. Mirrors generateQuestions' constraints
// (verbatim quote, category enum, language rule) but targets the weak answer.
export function buildFollowUpPrompt(args: {
  history: { question: string; asker?: string; transcript?: string }[];
  lastTranscript: string;
  weakCriteria: { name: string; score: number }[];
  aiFeedback: string;
  documentText: string;
  subjectBlock: string;
  categories: readonly string[];
  language: 'vi' | 'en';
}): string {
  const { history, lastTranscript, weakCriteria, aiFeedback, documentText, subjectBlock, categories, language } = args;

  const historyBlock = history.length
    ? history
        .map((h, i) => `${i + 1}. [${h.asker || 'Giảng viên'}] Hỏi: ${h.question}\n   Trả lời: ${h.transcript || '(không có)'}`)
        .join('\n')
    : '(Chưa có lượt nào trước đó.)';

  const weakBlock = weakCriteria.length
    ? weakCriteria.map((w) => `- ${w.name} (${w.score}/100)`).join('\n')
    : '- (Không có tiêu chí yếu rõ rệt — đào sâu điểm mơ hồ nhất trong câu trả lời.)';

  const languageRule =
    language === 'vi'
      ? 'Write the follow-up question in Vietnamese.'
      : 'Write the follow-up question in English.';

  // Phiên có tài liệu (Mock Defense) → follow-up phải bám quote verbatim.
  // Phiên KHÔNG có tài liệu (Luyện nói theo chủ đề) → bám vào chính câu trả lời.
  const hasDocument = documentText.trim().length > 0;
  const groundingRule = hasDocument
    ? 'Include a "quote" field with EXACT VERBATIM text from the document (≥ 8 words), copied character-for-character. Do NOT paraphrase.'
    : 'There is NO document. Leave "quote" empty. Ground the follow-up in a specific phrase or claim from the student\'s own answer above.';
  const documentBlock = hasDocument
    ? `\n\nDocument:\n"""\n${documentText}\n"""`
    : '';

  return `SYSTEM: You are a lecturer in a class presentation. The student just gave a SPOKEN answer that was weak or unclear. Ask ONE deeper follow-up question that probes the specific weakness${hasDocument ? ', staying grounded in the document' : ''}.

CONVERSATION SO FAR:
${historyBlock}

THE ANSWER YOU ARE PROBING (verbatim transcript):
"""
${lastTranscript || '(empty)'}
"""

WEAK POINTS DETECTED BY GRADING:
${weakBlock}
Grader note: ${aiFeedback || '(none)'}
${subjectBlock}
RULES:
1. Output a SINGLE follow-up question that drills into the weakest/unclear point above.
2. ${groundingRule}
3. Do not repeat an earlier question. Do not ask generic theory — tie it to a specific claim, limit, assumption, or data point.
4. ${languageRule}
5. category MUST be one of: ${categories.join(', ')}.${documentBlock}`;
}
