import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mic, Send, ThumbsUp, ThumbsDown, Sparkles, Upload,
  User, Bot, Trophy, RotateCcw, ChevronRight, PlayCircle,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { documentAPI, qaAPI } from '@/services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Textarea } from '@/app/components/ui/textarea';
import { EmptyState } from '@/app/components/EmptyState';
import { SubjectSelector, SubjectSelection } from '@/app/components/SubjectSelector';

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
  quote?: string;
  quoteVerified?: boolean;
}

interface SourceDocument {
  _id: string;
  name: string;
  type: string;
  status: string;
  createdAt: string;
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: any) => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

// ── Rubric criteria ────────────────────────────────────────────────────────────
const CRITERIA_RUBRIC = [
  { key: 'understanding', label: 'Understanding question', sublabel: 'Trả lời đúng trọng tâm câu hỏi' },
  { key: 'argument',      label: 'Argument structure',     sublabel: 'Claim → Evidence → Reasoning'    },
  { key: 'critical',      label: 'Critical thinking',      sublabel: 'Phản biện logic, có chiều sâu'   },
  { key: 'language',      label: 'Academic language',      sublabel: 'Formal tone, từ vựng học thuật'  },
];

// Questions are loaded from API

const difficultyConfig: Record<string, { label: string; color: string; bg: string }> = {
  easy:   { label: 'Dễ',        color: 'text-green-700',  bg: 'bg-green-100'  },
  medium: { label: 'Trung bình', color: 'text-yellow-700', bg: 'bg-yellow-100' },
  hard:   { label: 'Khó',       color: 'text-red-700',    bg: 'bg-red-100'    },
};

const qaModeCopy = {
  thesis_defense: {
    title: 'Giả lập Hội đồng chấm đồ án',
    subtitle: 'Luyện tập trả lời câu hỏi phản biện với AI đóng vai hội đồng',
    asker: 'Hội đồng hỏi:',
    hint: ['Claim', 'Evidence', 'Reasoning'],
  },
  class_presentation: {
    title: 'Giả lập Giảng viên & Lớp học',
    subtitle: 'Luyện giải thích, bảo vệ nguồn dữ liệu và liên hệ thực tế sau bài thuyết trình',
    asker: 'Giảng viên / lớp hỏi:',
    hint: ['Giải thích', 'Ví dụ', 'Liên hệ thực tế'],
  },
  competition: {
    title: 'Giả lập Ban Giám khảo Cuộc thi',
    subtitle: 'Luyện trả lời câu hỏi về khả thi, đối thủ, triển khai và impact',
    asker: 'Ban giám khảo hỏi:',
    hint: ['Vấn đề', 'Giải pháp', 'Bằng chứng', 'Impact'],
  },
} as const;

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
  const { user } = useAuth();
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [documents, setDocuments]       = useState<SourceDocument[]>([]);
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState('');
  const [questions, setQuestions]       = useState<Question[]>([]);
  const [sessionId, setSessionId]      = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswer, setUserAnswer]     = useState('');
  const [answers, setAnswers]           = useState<Answer[]>([]);
  const [isRecording, setIsRecording]   = useState(false);
  const [showResult, setShowResult]     = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [finished, setFinished]         = useState(false);
  const [loadingQuestions, setLoadingQuestions] = useState(true);
  const [hasStarted, setHasStarted] = useState(false);
  const [subject, setSubject] = useState<SubjectSelection>({});
  const [setupError, setSetupError] = useState('');
  const [speechError, setSpeechError] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');

  // Load documents from API on mount. Questions are generated after the user chooses a document.
  useEffect(() => {
    const load = async () => {
      try {
        const [docs, sessions] = await Promise.all([
          documentAPI.list(),
          qaAPI.getSessions().catch(() => []),
        ]);
        setDocuments(docs);
        setRecentSessions(sessions);
        const latestDone = docs.find((doc: SourceDocument) => doc.status === 'done') || docs[0];
        setSelectedDocumentId(latestDone?._id || '');
      } catch {
        setSetupError('Không tải được danh sách tài liệu.');
      }
      setLoadingQuestions(false);
    };
    load();
  }, []);

  useEffect(() => () => {
    recognitionRef.current?.stop();
  }, []);

  const mapQuestions = (items: any[]) => items.map((q: any, i: number) => ({
    id: String(i),
    question: q.question,
    difficulty: q.difficulty || 'medium',
    category: q.category || 'General',
  }));

  const generateSession = async () => {
    if (!selectedDocumentId) {
      setSetupError('Vui lòng chọn tài liệu trước khi tạo câu hỏi.');
      return;
    }

    setLoadingQuestions(true);
    setSetupError('');
    try {
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject);
      setSessionId(session._id);
      setQuestions(mapQuestions(session.questions));
      setAnswers([]);
      setCurrentIndex(0);
      setUserAnswer('');
      setShowResult(false);
      setFinished(false);
      setHasStarted(true);
    } catch {
      setSetupError('Không tạo được câu hỏi Q&A. Vui lòng thử lại.');
    } finally {
      setLoadingQuestions(false);
    }
  };

  const resumeSession = async (id: string) => {
    setLoadingQuestions(true);
    setSetupError('');
    try {
      const session = await qaAPI.getSession(id);
      setSessionId(session._id);

      const qs: Question[] = session.questions.map((q: any, i: number) => ({
        id: String(i),
        question: q.question,
        difficulty: q.difficulty || 'medium',
        category: q.category || 'General',
        quote: q.quote,
        quoteVerified: q.quoteVerified,
      }));
      setQuestions(qs);

      const restored: Answer[] = [];
      let firstUnanswered = qs.length;
      for (let i = 0; i < session.questions.length; i++) {
        const q = session.questions[i];
        if (q.userAnswer) {
          restored.push({
            questionId: String(i),
            userAnswer: q.userAnswer,
            aiScore: q.aiScore,
            criteria: q.criteria || [],
            aiFeedback: q.aiFeedback || '',
            betterAnswer: q.betterAnswer || '',
          });
        } else if (firstUnanswered === qs.length) {
          firstUnanswered = i;
        }
      }
      setAnswers(restored);
      setCurrentIndex(firstUnanswered < qs.length ? firstUnanswered : 0);
      setUserAnswer('');
      setShowResult(false);
      setFinished(firstUnanswered >= qs.length);
      setHasStarted(true);
    } catch {
      setSetupError('Không thể tải phiên Q&A. Vui lòng thử lại.');
    } finally {
      setLoadingQuestions(false);
    }
  };

  const currentQ = questions[currentIndex];
  const copy = qaModeCopy[user?.presentationMode || 'thesis_defense'];
  const progress = questions.length > 0 ? ((currentIndex + (showResult ? 1 : 0)) / questions.length) * 100 : 0;

  const handleSubmit = async () => {
    if (!userAnswer.trim() || !sessionId) return;
    setIsSubmitting(true);
    try {
      const result = await qaAPI.submitAnswer(sessionId, currentIndex, userAnswer);
      const grading = result.grading;
      const answer: Answer = {
        questionId: currentQ.id,
        userAnswer,
        aiScore: grading.aiScore,
        criteria: grading.criteria,
        aiFeedback: grading.aiFeedback,
        betterAnswer: grading.betterAnswer,
      };
      setAnswers((prev) => [...prev, answer]);
      setShowResult(true);
    } catch { /* ignore */ }
    setIsSubmitting(false);
  };

  const handleNext = () => {
    setUserAnswer('');
    setShowResult(false);
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      setFinished(true);
    }
  };

  const handleRestart = async () => {
    setCurrentIndex(0);
    setAnswers([]);
    setShowResult(false);
    setFinished(false);
    setUserAnswer('');
    setLoadingQuestions(true);
    try {
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject);
      setSessionId(session._id);
      setQuestions(mapQuestions(session.questions));
    } catch { /* ignore */ }
    setLoadingQuestions(false);
  };

  const toggleRecording = () => {
    setSpeechError('');
    const SpeechRecognition = ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) as
      | SpeechRecognitionConstructor
      | undefined;
    if (!SpeechRecognition) {
      setSpeechError('Trình duyệt không hỗ trợ chuyển giọng nói thành văn bản. Hãy dùng Chrome hoặc Edge.');
      return;
    }

    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      setInterimTranscript('');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'vi-VN';
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }
      if (finalTranscript) {
        setUserAnswer((prev) => `${prev}${prev ? ' ' : ''}${finalTranscript}`.trim());
      }
      setInterimTranscript(interim.trim());
    };
    recognition.onend = () => {
      setIsRecording(false);
      setInterimTranscript('');
    };
    recognition.onerror = (event: any) => {
      setIsRecording(false);
      setInterimTranscript('');
      const message = event?.error === 'not-allowed'
        ? 'Bạn cần cấp quyền microphone để ghi âm câu trả lời.'
        : 'Không thể nhận dạng giọng nói. Vui lòng thử lại hoặc nhập bằng bàn phím.';
      setSpeechError(message);
    };
    recognitionRef.current = recognition;
    setIsRecording(true);
    try {
      recognition.start();
    } catch {
      setIsRecording(false);
      setSpeechError('Không thể bắt đầu ghi âm. Vui lòng thử lại.');
    }
  };

  const avgScore = answers.length > 0
    ? (answers.reduce((s, a) => s + a.aiScore, 0) / answers.length).toFixed(1)
    : '—';

  if (loadingQuestions) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="space-y-6">
          <div>
            <div className="h-8 w-48 bg-gray-200 rounded-lg animate-pulse mb-2" />
            <div className="h-4 w-72 bg-gray-100 rounded animate-pulse" />
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-full animate-pulse" />
              <div>
                <div className="h-4 w-56 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-3 w-40 bg-gray-100 rounded animate-pulse" />
              </div>
            </div>
            <div className="h-24 bg-gray-50 rounded-xl animate-pulse" />
            <div className="flex justify-end">
              <div className="h-10 w-28 bg-gray-200 rounded-xl animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!hasStarted) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-800 mb-1">{copy.title}</h1>
          <p className="text-gray-500">{copy.subtitle}</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Chọn tài liệu để luyện Q&A</CardTitle>
            <CardDescription>AI sẽ tạo câu hỏi dựa trên nội dung của tài liệu bạn chọn.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {setupError && <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">{setupError}</div>}
            {documents.length > 0 ? (
              <select
                value={selectedDocumentId}
                onChange={(event) => setSelectedDocumentId(event.target.value)}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              >
                {documents.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.name} - {doc.type.toUpperCase()} - {doc.status}
                  </option>
                ))}
              </select>
            ) : (
              <EmptyState
                compact
                icon={<Upload className="w-6 h-6" />}
                title="Chưa có tài liệu"
                description="Hãy upload file thuyết trình trước để AI tạo câu hỏi phản biện dựa trên nội dung của bạn."
                actionLabel="Tải tài liệu lên"
                onAction={() => onNavigate('upload')}
                gradient="from-indigo-500 to-blue-600"
              />
            )}
            <div>
              <p className="mb-1.5 text-sm font-medium text-gray-700">Ngành / Môn học (tùy chọn)</p>
              <SubjectSelector value={subject} onChange={setSubject} disabled={loadingQuestions} />
            </div>
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => onNavigate('upload')}>Tải tài liệu</Button>
              <Button onClick={generateSession} disabled={!selectedDocumentId} className="bg-gradient-to-r from-blue-600 to-purple-600">
                Tạo câu hỏi
              </Button>
            </div>
            {recentSessions.length > 0 && (() => {
              const isIncomplete = (s: any) => {
                if (s.totalQuestions <= 0) return false;
                if (typeof s.answeredCount === 'number') return s.answeredCount < s.totalQuestions;
                return s.averageScore === 0;
              };
              const incomplete = recentSessions.filter(isIncomplete);
              const completed = recentSessions.filter((s: any) => !isIncomplete(s) && s.totalQuestions > 0);

              return (
                <div className="border-t pt-4 space-y-4">
                  {incomplete.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5">
                        <PlayCircle size={15} className="text-amber-500" />
                        Phiên chưa hoàn thành
                      </h3>
                      <div className="space-y-2">
                        {incomplete.slice(0, 3).map((session: any) => {
                          const answered = typeof session.answeredCount === 'number' ? session.answeredCount : 0;
                          const total = session.totalQuestions;
                          return (
                            <div
                              key={session._id}
                              className="flex items-center justify-between rounded-xl border-2 border-amber-200 bg-amber-50/50 px-4 py-3 text-sm"
                            >
                              <div className="flex-1 min-w-0 mr-3">
                                <p className="font-medium text-gray-800 truncate">
                                  {session.documentId?.name || 'Tài liệu cũ'}
                                </p>
                                <p className="text-xs text-amber-600 mt-0.5">
                                  {answered}/{total} câu đã trả lời · {new Date(session.createdAt).toLocaleDateString('vi-VN')}
                                </p>
                                {session.subjectLabel && (
                                  <span className="mt-1 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                                    {session.subjectLabel}
                                  </span>
                                )}
                              </div>
                              <motion.button
                                onClick={() => resumeSession(session._id)}
                                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-semibold rounded-lg shadow-sm"
                                whileHover={{ scale: 1.04 }}
                                whileTap={{ scale: 0.96 }}
                              >
                                <PlayCircle size={13} />
                                Tiếp tục
                              </motion.button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {completed.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-700 mb-2">Lịch sử Q&A</h3>
                      <div className="space-y-2">
                        {completed.slice(0, 5).map((session: any) => (
                          <div
                            key={session._id}
                            className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm"
                          >
                            <div className="flex-1 min-w-0 mr-2">
                              <span className="text-gray-600 truncate block">
                                {session.documentId?.name || 'Tài liệu cũ'} -{' '}
                                {new Date(session.createdAt).toLocaleDateString('vi-VN')}
                              </span>
                              {session.subjectLabel && (
                                <span className="mt-0.5 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                                  {session.subjectLabel}
                                </span>
                              )}
                            </div>
                            <span className="font-semibold text-blue-600 flex-shrink-0">
                              {session.averageScore}/10
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!currentQ) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <p className="text-gray-500">Không có câu hỏi nào. Vui lòng thử lại.</p>
        <Button className="mt-4" onClick={handleRestart}>Thử lại</Button>
      </div>
    );
  }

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
          <p className="text-gray-500 mb-8">Bạn đã trả lời xong {questions.length} câu hỏi phản biện</p>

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
              const q   = questions.find((q) => q.id === a.questionId);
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
        <h1 className="text-3xl font-bold text-gray-800 mb-1">{copy.title}</h1>
        <p className="text-gray-500">{copy.subtitle}</p>
      </div>

      {/* Progress */}
      <motion.div layout className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-6">
        <div className="flex items-center justify-between mb-3 text-sm">
          <span className="font-medium text-gray-700">
            Câu hỏi {currentIndex + 1} / {questions.length}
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
          {questions.map((q, i) => {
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
                  <CardTitle className="text-base text-gray-800">{copy.asker}</CardTitle>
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
                {currentQ.quote && (
                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-gray-500">Trích dẫn từ tài liệu:</span>
                      {currentQ.quoteVerified === false && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">
                          ⚠ AI chưa xác thực trích dẫn
                        </span>
                      )}
                    </div>
                    <p className="text-sm italic text-gray-600 leading-relaxed">"{currentQ.quote}"</p>
                  </div>
                )}
              </div>

              {/* Hint: Claim → Evidence → Reasoning */}
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <span className="text-xs text-gray-400">Gợi ý cấu trúc:</span>
                {copy.hint.map((step, i) => (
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
              {interimTranscript && (
                <p className="mb-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-700">
                  Đang nhận dạng: {interimTranscript}
                </p>
              )}
              {speechError && (
                <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                  {speechError}
                </p>
              )}
              <div className="flex items-center justify-between">
                <motion.button
                  onClick={toggleRecording}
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
                      {currentIndex < questions.length - 1 ? 'Câu tiếp theo' : 'Hoàn thành'}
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
          <CardDescription>AI tạo {questions.length} câu hỏi phản biện dựa trên tài liệu của bạn</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2.5">
            {questions.map((q, i) => {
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
