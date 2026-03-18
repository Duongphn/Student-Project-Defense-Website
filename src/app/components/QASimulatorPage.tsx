import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mic, Send, ThumbsUp, ThumbsDown, Sparkles,
  User, Bot, Trophy, RotateCcw, ChevronRight,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Textarea } from '@/app/components/ui/textarea';

interface QASimulatorPageProps {
  onNavigate: (page: PageType) => void;
}

interface CriterionScore {
  key: string;
  label: string;
  sublabel: string;
  score: number;
}

interface Answer {
  questionId: string;
  userAnswer: string;
  aiScore: number;
  criteria: CriterionScore[];
  aiFeedback: string;
  betterAnswer: string;
}

interface Question {
  id: string;
  question: string;
  difficulty: 'easy' | 'medium' | 'hard';
  category: string;
}

// ── Rubric criteria ────────────────────────────────────────────────────────────
const CRITERIA_RUBRIC = [
  { key: 'understanding', label: 'Understanding question', sublabel: 'Trả lời đúng trọng tâm câu hỏi' },
  { key: 'argument',      label: 'Argument structure',     sublabel: 'Claim → Evidence → Reasoning'    },
  { key: 'critical',      label: 'Critical thinking',      sublabel: 'Phản biện logic, có chiều sâu'   },
  { key: 'language',      label: 'Academic language',      sublabel: 'Formal tone, từ vựng học thuật'  },
];

const mockQuestions: Question[] = [
  {
    id: '1',
    question: 'Why does Article 22 of UCP 600 require a Charter Party Bill of Lading to be signed by the Master, Owner, or their Agent, rather than accepting the signature of the Carrier as with a standard ocean bill of lading?',
    difficulty: 'hard',
    category: 'Pháp lý',
  },
  {
    id: '2',
    question: 'In cases where there is a discrepancy in the demurrage payment terms between the Charter Party Bill of Lading (CPBL) and the Charter Party agreement, which document will the bank rely on when deciding to process the L/C payment?',
    difficulty: 'hard',
    category: 'Thanh toán',
  },
  {
    id: '3',
    question: 'How do you explain the "non-negotiable" nature of a Courier Receipt compared to the "negotiable" nature of a CPBL in terms of transferring title/ownership of goods?',
    difficulty: 'medium',
    category: 'So sánh',
  },
  {
    id: '4',
    question: "Under ISBP 745 standards, if a Courier Receipt does not specify an explicit pick-up date but only bears the courier company's stamp, which date will be considered the shipment date for calculating the document presentation deadline?",
    difficulty: 'medium',
    category: 'ISBP 745',
  },
  {
    id: '5',
    question: 'Why are importers/exporters dealing in large-volume bulk cargo required to use a CPBL instead of a Liner Bill of Lading, and what is the greatest risk an importer faces when accepting this type of bill of lading?',
    difficulty: 'hard',
    category: 'Thực tiễn',
  },
];

const difficultyConfig: Record<string, { label: string; color: string; bg: string }> = {
  easy:   { label: 'Dễ',        color: 'text-green-700',  bg: 'bg-green-100'  },
  medium: { label: 'Trung bình', color: 'text-yellow-700', bg: 'bg-yellow-100' },
  hard:   { label: 'Khó',       color: 'text-red-700',    bg: 'bg-red-100'    },
};

// ── Helpers ────────────────────────────────────────────────────────────────────
function CriterionBar({ criterion, delay = 0 }: { criterion: CriterionScore; delay?: number }) {
  const s = criterion.score;
  const color   = s >= 80 ? 'from-green-400 to-green-500'  : s >= 65 ? 'from-blue-400 to-blue-500' : 'from-orange-400 to-orange-500';
  const textCol = s >= 80 ? 'text-green-600' : s >= 65 ? 'text-blue-600' : 'text-orange-600';
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div>
          <span className="text-sm font-medium text-gray-700">{criterion.label}</span>
          <span className="ml-2 text-xs text-gray-400 italic">{criterion.sublabel}</span>
        </div>
        <span className={`text-sm font-bold ${textCol}`}>{s}/100</span>
      </div>
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full bg-gradient-to-r ${color}`}
          initial={{ width: 0 }}
          animate={{ width: `${s}%` }}
          transition={{ duration: 0.8, delay, ease: 'easeOut' }}
        />
      </div>
    </div>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const bg = score >= 8 ? 'bg-green-100 text-green-700' : score >= 6 ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${bg}`}>
      {score >= 8 ? '✓' : score >= 6 ? '~' : '!'} {score}/10
    </span>
  );
}

function BetterAnswerContent({ content }: { content: string }) {
  const lines = content
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5">
      {lines.map((line, idx) => {
        const numbered = line.match(/^(\d+)\.\s*(.*)$/);
        if (numbered) {
          return (
            <div key={`num-${idx}`} className="flex items-start gap-2.5 rounded-lg bg-white/90 p-3 border border-green-100">
              <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-green-100 px-1 text-[11px] font-bold text-green-700">
                {numbered[1]}
              </span>
              <p className="text-sm text-gray-700 leading-relaxed">{numbered[2]}</p>
            </div>
          );
        }

        if (line.includes('•')) {
          const parts = line.split('•').map((part) => part.trim()).filter(Boolean);
          const lead = line.startsWith('•') ? '' : parts.shift();
          return (
            <div key={`bullet-${idx}`} className="rounded-lg bg-white/90 p-3 border border-green-100">
              {lead && <p className="text-sm text-gray-700 mb-2">{lead}</p>}
              <ul className="space-y-1.5">
                {parts.map((part, bIdx) => (
                  <li key={`li-${idx}-${bIdx}`} className="flex items-start gap-2 text-sm text-gray-700 leading-relaxed">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-green-500" />
                    <span>{part}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        }

        if (line.startsWith('➡')) {
          return (
            <div key={`sum-${idx}`} className="rounded-lg border border-emerald-200 bg-emerald-100/70 p-3">
              <p className="text-sm font-medium text-emerald-800 leading-relaxed">{line.replace(/^➡\s*/, '')}</p>
            </div>
          );
        }

        return (
          <p key={`p-${idx}`} className="text-sm text-gray-700 leading-relaxed">
            {line}
          </p>
        );
      })}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export function QASimulatorPage({ onNavigate }: QASimulatorPageProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswer, setUserAnswer]     = useState('');
  const [answers, setAnswers]           = useState<Answer[]>([]);
  const [isRecording, setIsRecording]   = useState(false);
  const [showResult, setShowResult]     = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [finished, setFinished]         = useState(false);

  const currentQ = mockQuestions[currentIndex];
  const progress = ((currentIndex + (showResult ? 1 : 0)) / mockQuestions.length) * 100;

  const handleSubmit = async () => {
    if (!userAnswer.trim()) return;
    setIsSubmitting(true);
    await new Promise((r) => setTimeout(r, 1600));

    // Generate mock per-criterion scores
    const criteria: CriterionScore[] = CRITERIA_RUBRIC.map((c) => ({
      ...c,
      score: Math.floor(Math.random() * 25) + 60, // 60–84
    }));
    const aiScore = Math.round(criteria.reduce((s, c) => s + c.score, 0) / criteria.length / 10);

    const answer: Answer = {
      questionId: currentQ.id,
      userAnswer,
      aiScore,
      criteria,
      aiFeedback:
        'The answer is on the right track and demonstrates a basic understanding. However, please add specific data and factual evidence to increase its persuasiveness with the grading committee.',
      betterAnswer:
        currentQ.id === '1'
          ? `1. Claim:
Article 22 of UCP 600 requires that the Charter Party Bill of Lading be signed by the Master, the Owner, or their agent.
In charter party transport, the parties legally responsible for the goods are the shipowner or the Master, not the "carrier" in the conventional sense.
Therefore, the carrier's signature does not guarantee the correct identification of the party responsible for transport.

2. Evidence:
According to Article 22 of UCP 600, a Charter Party Bill of Lading must:
• Indicate that it is subject to a charter party.
• Be signed by the Master, Owner, Charterer, or Agent acting on behalf of these parties.
Meanwhile, Article 20 of UCP 600 for a regular Bill of Lading allows signatures by the Carrier, Master, or Agent of the carrier or master.
This shows that the regulations regarding the signatory differ between the two types of bills of lading.

3. Reasoning:
This difference stems from the legal nature of charter party shipping:
• The carrier in a charter party can be unclear, because the charterer may charter the entire vessel or control its operation.
• The bank must identify the entity legally authorized to issue the bill of lading, since in L/C payment the bank checks documents, not the transport contract.
• The Master/Owner is the party with the clearest authority: the Master represents the vessel, the Owner controls the means of transport, and their Agent can prove representative capacity.

➡ Therefore, UCP 600 requires signatures from entities directly associated with the vessel to reduce the risk of invalid documents in an L/C transaction.`
          : 'Câu trả lời cần bám sát câu hỏi, đưa ra luận điểm rõ ràng, dẫn chứng cụ thể từ điều khoản hoặc thực tiễn, và lý giải logic để thuyết phục hội đồng.',
    };

    setAnswers((prev) => [...prev, answer]);
    setIsSubmitting(false);
    setShowResult(true);
  };

  const handleNext = () => {
    setUserAnswer('');
    setShowResult(false);
    if (currentIndex < mockQuestions.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      setFinished(true);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setAnswers([]);
    setShowResult(false);
    setFinished(false);
    setUserAnswer('');
  };

  const avgScore = answers.length > 0
    ? (answers.reduce((s, a) => s + a.aiScore, 0) / answers.length).toFixed(1)
    : '—';

  // ── Finished screen ──────────────────────────────────────────────────────────
  if (finished) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <motion.div
          className="text-center"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
        >
          <div className="w-24 h-24 bg-gradient-to-br from-blue-600 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-xl shadow-blue-200">
            <Trophy className="w-12 h-12 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Hoàn thành xuất sắc! 🎉</h1>
          <p className="text-gray-500 mb-8">Bạn đã trả lời xong {mockQuestions.length} câu hỏi phản biện</p>

          <div className="grid grid-cols-3 gap-4 mb-8">
            <div className="bg-blue-50 rounded-2xl p-5 border border-blue-100">
              <p className="text-3xl font-bold text-blue-700 mb-1">{avgScore}</p>
              <p className="text-xs text-blue-500">Điểm trung bình</p>
            </div>
            <div className="bg-purple-50 rounded-2xl p-5 border border-purple-100">
              <p className="text-3xl font-bold text-purple-700 mb-1">{answers.length}</p>
              <p className="text-xs text-purple-500">Câu đã trả lời</p>
            </div>
            <div className="bg-green-50 rounded-2xl p-5 border border-green-100">
              <p className="text-3xl font-bold text-green-700 mb-1">{answers.filter((a) => a.aiScore >= 8).length}</p>
              <p className="text-xs text-green-500">Câu xuất sắc (≥8)</p>
            </div>
          </div>

          {/* Per-answer summary */}
          <div className="space-y-3 mb-8 text-left">
            {answers.map((a, i) => {
              const q   = mockQuestions.find((q) => q.id === a.questionId);
              const cfg = difficultyConfig[q?.difficulty || 'easy'];
              return (
                <div key={i} className="p-4 bg-white rounded-xl border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex-1 mr-4">
                      <p className="text-sm font-medium text-gray-700 line-clamp-1">Câu {i + 1}: {q?.question}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color} mt-1 inline-block`}>{cfg.label}</span>
                    </div>
                    <ScoreBadge score={a.aiScore} />
                  </div>
                  {/* Mini criteria grid */}
                  <div className="grid grid-cols-5 gap-1.5">
                    {a.criteria.map((c) => (
                      <div key={c.key} className="text-center">
                        <div className={`text-xs font-bold mb-0.5 ${c.score >= 80 ? 'text-green-600' : c.score >= 65 ? 'text-blue-600' : 'text-orange-500'}`}>{c.score}</div>
                        <div className="text-[10px] text-gray-400 leading-tight">{c.label.split(' ')[0]}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex gap-3 justify-center">
            <Button variant="outline" onClick={handleRestart} className="flex items-center gap-2">
              <RotateCcw size={16} /> Luyện lại
            </Button>
            <Button onClick={() => onNavigate('dashboard')} className="bg-gradient-to-r from-blue-600 to-purple-600 flex items-center gap-2">
              Về Dashboard <ChevronRight size={16} />
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  // ── Main screen ──────────────────────────────────────────────────────────────
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-800 mb-1">Giả lập Hội đồng chấm đồ án</h1>
        <p className="text-gray-500">Luyện tập trả lời câu hỏi phản biện với AI đóng vai giám khảo</p>
      </div>

      {/* Progress */}
      <motion.div layout className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-6">
        <div className="flex items-center justify-between mb-3 text-sm">
          <span className="font-medium text-gray-700">
            Câu hỏi {currentIndex + 1} / {mockQuestions.length}
          </span>
          <div className="flex items-center gap-3">
            <span className="text-gray-500">{answers.length} đã trả lời</span>
            {answers.length > 0 && (
              <span className="font-semibold text-blue-600">Điểm TB: {avgScore}/10</span>
            )}
          </div>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
          <motion.div
            className="bg-gradient-to-r from-blue-600 to-purple-600 h-2.5 rounded-full"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        </div>
        <div className="flex gap-2 mt-3">
          {mockQuestions.map((q, i) => {
            const answered  = answers.some((a) => a.questionId === q.id);
            const isCurrent = i === currentIndex;
            return (
              <div
                key={q.id}
                className={`flex-1 h-1.5 rounded-full transition-all ${
                  answered ? 'bg-green-500' : isCurrent ? 'bg-blue-600' : 'bg-gray-200'
                }`}
              />
            );
          })}
        </div>
      </motion.div>

      {/* Question Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentIndex}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.3 }}
        >
          <Card className="mb-5 border-blue-100 bg-gradient-to-br from-blue-50/50 to-white">
            <CardHeader>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Bot className="w-5 h-5 text-white" />
                </div>
                <div>
                  <CardTitle className="text-base text-gray-800">Hội đồng hỏi:</CardTitle>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${difficultyConfig[currentQ.difficulty].bg} ${difficultyConfig[currentQ.difficulty].color}`}>
                      {difficultyConfig[currentQ.difficulty].label}
                    </span>
                    <span className="text-xs text-gray-400 px-2 py-0.5 bg-gray-100 rounded-full">{currentQ.category}</span>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="bg-white p-5 rounded-xl border-l-4 border-blue-500 shadow-sm">
                <p className="text-gray-800 leading-relaxed">{currentQ.question}</p>
              </div>

              {/* Hint: Claim → Evidence → Reasoning */}
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <span className="text-xs text-gray-400">Gợi ý cấu trúc:</span>
                {['Claim', 'Evidence', 'Reasoning'].map((step, i) => (
                  <span key={step} className="flex items-center gap-1">
                    {i > 0 && <span className="text-gray-300 text-xs">→</span>}
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{step}</span>
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </AnimatePresence>

      {/* Answer area */}
      {!showResult && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="mb-5">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center">
                  <User className="w-4 h-4 text-gray-600" />
                </div>
                <div>
                  <CardTitle className="text-base">Câu trả lời của bạn</CardTitle>
                  <CardDescription>Trả lời bằng văn bản hoặc giọng nói</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Textarea
                placeholder="Nhập câu trả lời của bạn... Hãy trả lời rõ ràng, có số liệu cụ thể nếu có thể."
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
                className="min-h-[140px] resize-none mb-4"
              />
              <div className="flex items-center justify-between">
                <motion.button
                  onClick={() => setIsRecording(!isRecording)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-all ${
                    isRecording
                      ? 'bg-red-50 text-red-600 border-red-200'
                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-blue-300 hover:text-blue-600'
                  }`}
                  whileTap={{ scale: 0.97 }}
                >
                  <motion.div animate={isRecording ? { scale: [1, 1.2, 1] } : {}} transition={{ duration: 1, repeat: Infinity }}>
                    <Mic className="w-4 h-4" />
                  </motion.div>
                  {isRecording ? 'Đang ghi âm...' : 'Ghi âm trả lời'}
                </motion.button>

                <motion.button
                  onClick={handleSubmit}
                  disabled={!userAnswer.trim() || isSubmitting}
                  className="flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-lg shadow-md shadow-blue-200 hover:shadow-lg transition-all disabled:opacity-50"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      AI đang chấm...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Gửi câu trả lời
                    </>
                  )}
                </motion.button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* AI Feedback */}
      <AnimatePresence>
        {showResult && answers.length > 0 && (
          <motion.div
            key="feedback"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="space-y-5 mb-6"
          >
            <Card className="border-purple-100 overflow-hidden">
              {/* Header with overall score */}
              <div className="bg-gradient-to-r from-purple-600 to-blue-600 px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-white">
                    <Sparkles className="w-5 h-5" />
                    <span className="font-semibold">Đánh giá từ AI Giám khảo</span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-white/20 rounded-xl px-4 py-2">
                    <span className="text-white text-2xl font-bold">{answers[answers.length - 1].aiScore}</span>
                    <span className="text-white/70 text-sm">/10</span>
                  </div>
                </div>
              </div>

              <CardContent className="pt-5 space-y-5">
                {/* User answer */}
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <User size={15} className="text-gray-500" />
                    <h4 className="text-sm font-semibold text-gray-700">Câu trả lời của bạn:</h4>
                  </div>
                  <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-sm text-gray-700 leading-relaxed">
                    {answers[answers.length - 1].userAnswer}
                  </div>
                </div>

                {/* ── Criteria breakdown ── */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                    <span className="w-5 h-5 bg-purple-100 rounded-full flex items-center justify-center text-purple-600 text-xs">📊</span>
                    Điểm theo tiêu chí chấm điểm phản biện:
                  </h4>
                  <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                    {answers[answers.length - 1].criteria.map((c, i) => (
                      <CriterionBar key={c.key} criterion={c} delay={i * 0.07} />
                    ))}
                  </div>
                </div>

                {/* Feedback */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">📝 Nhận xét của giám khảo:</h4>
                  <div className="p-4 bg-blue-50 rounded-xl border-l-4 border-blue-500 text-sm text-gray-700 leading-relaxed">
                    {answers[answers.length - 1].aiFeedback}
                  </div>
                </div>

                {/* Better answer */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">✨ Gợi ý câu trả lời tốt hơn:</h4>
                  <div className="p-4 bg-green-50 rounded-xl border-l-4 border-green-500 max-h-[340px] overflow-y-auto">
                    <BetterAnswerContent content={answers[answers.length - 1].betterAnswer} />
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">Đánh giá hữu ích?</span>
                    <button className="p-2 hover:bg-green-50 rounded-lg transition-colors">
                      <ThumbsUp size={16} className="text-gray-400 hover:text-green-600" />
                    </button>
                    <button className="p-2 hover:bg-red-50 rounded-lg transition-colors">
                      <ThumbsDown size={16} className="text-gray-400 hover:text-red-500" />
                    </button>
                  </div>
                  <div className="flex gap-3">
                    <Button variant="outline" size="sm" onClick={() => setShowResult(false)}>
                      Trả lời lại
                    </Button>
                    <motion.button
                      onClick={handleNext}
                      className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-lg shadow-md"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      {currentIndex < mockQuestions.length - 1 ? 'Câu tiếp theo' : 'Hoàn thành'}
                      <ChevronRight size={16} />
                    </motion.button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Question list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách câu hỏi</CardTitle>
          <CardDescription>AI tạo {mockQuestions.length} câu hỏi phản biện dựa trên tài liệu của bạn</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2.5">
            {mockQuestions.map((q, i) => {
              const answered  = answers.some((a) => a.questionId === q.id);
              const isCurrent = i === currentIndex;
              const cfg       = difficultyConfig[q.difficulty];
              const ans       = answers.find((a) => a.questionId === q.id);
              return (
                <div
                  key={q.id}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    isCurrent  ? 'border-blue-400 bg-blue-50/50 shadow-sm'
                    : answered ? 'border-green-200 bg-green-50/30'
                    : 'border-gray-100 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-xs font-bold text-gray-400">#{i + 1}</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>
                        <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{q.category}</span>
                      </div>
                      <p className="text-sm text-gray-700 leading-relaxed">{q.question}</p>

                      {/* Mini criteria chips when answered */}
                      {answered && ans && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {ans.criteria.map((c) => (
                            <span
                              key={c.key}
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                c.score >= 80 ? 'bg-green-100 text-green-700'
                                : c.score >= 65 ? 'bg-blue-100 text-blue-700'
                                : 'bg-orange-100 text-orange-600'
                              }`}
                            >
                              {c.label.split(' ')[0]} {c.score}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {answered && ans && (
                      <div className="flex-shrink-0">
                        <ScoreBadge score={ans.aiScore} />
                      </div>
                    )}
                    {isCurrent && !answered && (
                      <div className="flex-shrink-0 text-blue-600 text-xs font-semibold bg-blue-100 px-2.5 py-1 rounded-full">
                        Hiện tại
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-between mt-6">
        <Button variant="outline" onClick={() => onNavigate('analysis')}>← Xem phân tích AI</Button>
        <Button variant="outline" onClick={() => onNavigate('dashboard')}>Về Dashboard</Button>
      </div>
    </div>
  );
}