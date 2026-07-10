import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Reveal } from '@/app/lib/motion';
import {
  Mic, Send, ThumbsUp, ThumbsDown, Sparkles, Upload,
  User, Bot, Trophy, RotateCcw, ChevronRight, PlayCircle, Eye,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { qaAPI, sessionAPI } from '@/services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Textarea } from '@/app/components/ui/textarea';
import { EmptyState } from '@/app/components/EmptyState';
import { ErrorState } from '@/app/components/ErrorState';
import { SubjectSelector, SubjectSelection } from '@/app/components/SubjectSelector';
import { FeedbackLanguageToggle, FeedbackLanguage } from '@/app/components/FeedbackLanguageToggle';
import { SESSION_TYPES, getModeTheme, type PresentationMode } from '@/app/components/thesiscore/tokens';
import { Chip, TCIcon, PrimaryButton } from '@/app/components/thesiscore/primitives';
import { notify } from '@/app/lib/notify';

interface QASimulatorPageProps {
  onNavigate: (page: PageType) => void;
}

interface CriterionScore {
  key: string;
  label: string;
  sublabel: string;
  score: number;
  evidence?: string;
  reasoning?: string;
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
  asker?: string;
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
      {criterion.reasoning && (
        <p className="mt-1 text-xs text-gray-500 leading-relaxed">{criterion.reasoning}</p>
      )}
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
  const currentSessionId = typeof localStorage !== 'undefined' ? localStorage.getItem('currentSessionId') : null;
  const [sessionTitle, setSessionTitle] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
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
  const [pendingAnswer, setPendingAnswer] = useState<string | null>(null);
  const [reviewSession, setReviewSession] = useState<any>(null);
  const [finished, setFinished]         = useState(false);
  const [loadingQuestions, setLoadingQuestions] = useState(true);
  const [hasStarted, setHasStarted] = useState(false);
  const [subject, setSubject] = useState<SubjectSelection>({});
  const [feedbackLanguage, setFeedbackLanguage] = useState<FeedbackLanguage>('vi');
  const [setupError, setSetupError] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');

  // Q&A tách theo buổi: chỉ nạp tài liệu + lịch sử của buổi đang mở.
  const load = async () => {
    if (!currentSessionId) { setLoadingQuestions(false); return; }
    setLoadingQuestions(true);
    setLoadFailed(false);
    try {
      const [detail, sessions] = await Promise.all([
        sessionAPI.get(currentSessionId),
        qaAPI.getSessions(currentSessionId).catch(() => []),
      ]);
      setSessionTitle(detail.title || '');
      const docs: SourceDocument[] = (detail.files || []).map(
        (f: { documentId: string; name: string; type: string; status: string; uploadedAt: string }) => ({
          _id: f.documentId,
          name: f.name,
          type: f.type,
          status: f.status,
          createdAt: f.uploadedAt,
        }),
      );
      setDocuments(docs);
      setRecentSessions(sessions);
      // Preselect tài liệu khi vào từ nút "Luyện phản biện".
      const preselectId = localStorage.getItem('qaPreselectDocumentId');
      if (preselectId) localStorage.removeItem('qaPreselectDocumentId');
      const preselect = preselectId && docs.find((doc) => doc._id === preselectId);
      const latestDone = preselect || docs.find((doc) => doc.status === 'done') || docs[0];
      setSelectedDocumentId(latestDone?._id || '');
    } catch {
      setLoadFailed(true);
    }
    setLoadingQuestions(false);
  };

  useEffect(() => {
    load();
    // currentSessionId đọc 1 lần lúc mount; trang được mount lại mỗi lần điều hướng nên giá trị luôn mới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => {
    recognitionRef.current?.stop();
  }, []);

  // Auto-scroll the chat transcript to the latest turn.
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [answers.length, showResult, currentIndex, isSubmitting, pendingAnswer]);

  const mapQuestions = (items: any[]) => items.map((q: any, i: number) => ({
    id: String(i),
    question: q.question,
    difficulty: q.difficulty || 'medium',
    category: q.category || 'General',
    asker: q.asker,
  }));

  const generateSession = async () => {
    if (!selectedDocumentId) {
      setSetupError('Vui lòng chọn tài liệu trước khi tạo câu hỏi.');
      return;
    }

    setLoadingQuestions(true);
    setSetupError('');
    try {
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject, currentSessionId || undefined, feedbackLanguage);
      setSessionId(session._id);
      setQuestions(mapQuestions(session.questions));
      setAnswers([]);
      setCurrentIndex(0);
      setUserAnswer('');
      setShowResult(false);
      setFinished(false);
      setHasStarted(true);
      notify.success('Đã tạo bộ câu hỏi');
    } catch (e) {
      setSetupError('Không tạo được câu hỏi Q&A. Vui lòng thử lại.');
      notify.error(e, 'Không tạo được câu hỏi Q&A. Vui lòng thử lại.');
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
        asker: q.asker,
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
    } catch (e) {
      setSetupError('Không thể tải phiên Q&A. Vui lòng thử lại.');
      notify.error(e, 'Không thể tải phiên Q&A. Vui lòng thử lại.');
    } finally {
      setLoadingQuestions(false);
    }
  };

  // Mở lại phiên Q&A cũ khi điều hướng từ lịch sử luyện tập trên Dashboard.
  useEffect(() => {
    const openId = localStorage.getItem('qaOpenSessionId');
    if (openId) {
      localStorage.removeItem('qaOpenSessionId');
      resumeSession(openId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Read-only review of a completed session: see the questions and the answers given.
  const openReview = async (id: string) => {
    setLoadingQuestions(true);
    setSetupError('');
    try {
      const session = await qaAPI.getSession(id);
      setReviewSession(session);
    } catch (e) {
      setSetupError('Không thể tải lại phiên Q&A. Vui lòng thử lại.');
      notify.error(e, 'Không thể tải lại phiên Q&A. Vui lòng thử lại.');
    } finally {
      setLoadingQuestions(false);
    }
  };

  const currentQ = questions[currentIndex];
  const qaMode: PresentationMode = user?.presentationMode === 'class_presentation' ? 'class_presentation' : 'thesis_defense';
  const copy = qaModeCopy[qaMode];
  const qaSessionType = SESSION_TYPES[qaMode];
  const qaTheme = getModeTheme(qaMode);
  const progress = questions.length > 0 ? ((currentIndex + (showResult ? 1 : 0)) / questions.length) * 100 : 0;

  const handleSubmit = async () => {
    if (!userAnswer.trim() || !sessionId) return;
    // Show the user's answer in the chat immediately (realtime), then wait for grading.
    const sentAnswer = userAnswer.trim();
    setPendingAnswer(sentAnswer);
    setUserAnswer('');
    setInterimTranscript('');
    setIsSubmitting(true);
    try {
      const result = await qaAPI.submitAnswer(sessionId, currentIndex, sentAnswer);
      const grading = result.grading;
      const answer: Answer = {
        questionId: currentQ.id,
        userAnswer: sentAnswer,
        aiScore: grading.aiScore,
        criteria: grading.criteria,
        aiFeedback: grading.aiFeedback,
        betterAnswer: grading.betterAnswer,
      };
      setAnswers((prev) => [...prev, answer]);
      setShowResult(true);
      setPendingAnswer(null);
    } catch (e) {
      // Grading failed: restore the draft so the user can retry.
      setUserAnswer(sentAnswer);
      setPendingAnswer(null);
      notify.error(e, 'Không chấm được câu trả lời. Vui lòng thử lại.');
    }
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
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject, currentSessionId || undefined, feedbackLanguage);
      setSessionId(session._id);
      setQuestions(mapQuestions(session.questions));
      notify.success('Đã tạo bộ câu hỏi mới');
    } catch (e) {
      notify.error(e, 'Không tạo lại được câu hỏi. Vui lòng thử lại.');
    }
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

  if (!currentSessionId) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          icon={<Upload className="w-7 h-7" />}
          title="Chưa chọn buổi luyện tập"
          description="Q&A được tách theo từng buổi. Hãy mở một buổi từ bảng điều khiển rồi bấm 'Luyện phản biện'."
          actionLabel="Về bảng điều khiển"
          onAction={() => onNavigate('dashboard')}
          gradient="from-blue-500 to-purple-600"
        />
      </div>
    );
  }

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

  // Chỉ chặn màn setup: nếu resumeSession/openReview đã có dữ liệu thì không che màn đó.
  if (loadFailed && !reviewSession && !hasStarted) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <ErrorState onRetry={load} message="Không tải được tài liệu của buổi. Vui lòng thử lại." minHeight={280} />
      </div>
    );
  }

  // ── Read-only review of a completed session ──────────────────────────────────
  if (reviewSession) {
    const rqs: any[] = reviewSession.questions || [];
    const answered = rqs.filter((q) => q.userAnswer);
    const personaInitial = (qaSessionType.qaPersona || 'AI').trim()[0];
    return (
      <div style={{ maxWidth: 880, margin: '0 auto', padding: '24px 24px 40px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <button aria-label="Quay lại danh sách phiên" className="tc-focus" onClick={() => setReviewSession(null)} style={{ width: 38, height: 38, borderRadius: 11, border: '1px solid var(--tc-border-strong)', background: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', color: 'var(--tc-text-2)', flexShrink: 0 }}>
              <TCIcon name="chevleft" size={16} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontSize: 19, fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>Xem lại phiên Q&A</h1>
              <p style={{ fontSize: 12.5, color: 'var(--tc-text-4)', margin: '2px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {reviewSession.documentId?.name || 'Tài liệu'} · {new Date(reviewSession.createdAt).toLocaleDateString('vi-VN')}
              </p>
            </div>
          </div>
          <Chip bg={qaTheme.chipBg} fg={qaTheme.chipFg} icon="message">Điểm TB {reviewSession.averageScore}/10</Chip>
        </div>

        <div style={{ background: '#FAFAFE', borderRadius: 18, border: '1px solid var(--tc-border-soft)', padding: 22, display: 'flex', flexDirection: 'column', gap: 18 }}>
          {answered.length === 0 && (
            <p style={{ textAlign: 'center', fontSize: 13.5, color: 'var(--tc-text-4)', margin: 0 }}>Phiên này chưa có câu trả lời nào.</p>
          )}
          {rqs.map((q, i) => {
            if (!q.userAnswer) return null;
            const fbScore = q.aiScore || 0;
            const scoreColor = fbScore >= 8 ? '#15803D' : fbScore >= 6 ? '#1D4ED8' : '#C2410C';
            const scoreBg = fbScore >= 8 ? '#F0FDF4' : fbScore >= 6 ? '#EFF6FF' : '#FFF7ED';
            return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Question */}
                <div style={{ display: 'flex', gap: 12, maxWidth: '90%' }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: qaTheme.gradient, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{personaInitial}</div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--tc-text-1)' }}>Câu {i + 1} · {qaSessionType.qaPersona}</span>
                      {q.category && <span style={{ fontSize: 11, color: 'var(--tc-text-4)' }}>{q.category}</span>}
                    </div>
                    <div style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: '4px 16px 16px 16px', padding: '13px 16px', fontSize: 14, color: 'var(--tc-text-1)', lineHeight: 1.55, boxShadow: 'var(--tc-shadow-xs)' }}>{q.question}</div>
                  </div>
                </div>
                {/* User answer */}
                <div style={{ alignSelf: 'flex-end', maxWidth: '85%' }}>
                  <div style={{ background: qaTheme.gradient, color: '#fff', borderRadius: '16px 4px 16px 16px', padding: '13px 16px', fontSize: 14, lineHeight: 1.55, boxShadow: `0 8px 18px -8px ${qaTheme.glow}`, whiteSpace: 'pre-wrap' }}>{q.userAnswer}</div>
                </div>
                {/* Feedback */}
                <div style={{ display: 'flex', gap: 12, maxWidth: '92%' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: '#F0FDF4', color: '#16A34A', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    <Sparkles size={17} />
                  </div>
                  <div style={{ background: '#fff', border: '1px solid #DCFCE7', borderRadius: 14, padding: '14px 16px', flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: '#15803D' }}>AI nhận xét câu trả lời</span>
                      <span style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: scoreBg, color: scoreColor }}>{fbScore}/10</span>
                    </div>
                    {q.aiFeedback && <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--tc-text-2)', lineHeight: 1.55 }}>{q.aiFeedback}</p>}
                    {Array.isArray(q.criteria) && q.criteria.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 11, padding: 12, background: '#FAFAFE', borderRadius: 12, border: '1px solid var(--tc-border-soft)' }}>
                        {q.criteria.map((c: CriterionScore, ci: number) => (
                          <CriterionBar key={c.key} criterion={c} delay={ci * 0.04} />
                        ))}
                      </div>
                    )}
                    {q.betterAnswer && (
                      <details style={{ marginTop: 12 }}>
                        <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: '#15803D', listStyle: 'none' }}>✨ Xem gợi ý câu trả lời tốt hơn</summary>
                        <div style={{ marginTop: 10, padding: 12, background: '#F0FDF4', borderRadius: 12, border: '1px solid #DCFCE7', maxHeight: 320, overflowY: 'auto' }}>
                          <BetterAnswerContent content={q.betterAnswer} />
                        </div>
                      </details>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={() => setReviewSession(null)} className="tc-focus" style={{ padding: '11px 20px', background: '#fff', color: 'var(--tc-text-2)', fontWeight: 600, fontSize: 14, border: '1px solid var(--tc-border-strong)', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
            Quay lại
          </button>
        </div>
      </div>
    );
  }

  if (!hasStarted) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Reveal preset="fadeUp" className="mb-6">
          <h1 className="text-3xl font-bold text-gray-800 mb-1">{copy.title}</h1>
          <p className="text-gray-500">{copy.subtitle}</p>
          {sessionTitle && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600">
              Buổi: {sessionTitle}
            </p>
          )}
        </Reveal>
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
            <div>
              <p className="mb-1.5 text-sm font-medium text-gray-700">Ngôn ngữ câu hỏi & nhận xét</p>
              <FeedbackLanguageToggle
                value={feedbackLanguage}
                onChange={setFeedbackLanguage}
                disabled={loadingQuestions}
                hint="Câu hỏi, đáp án mẫu và nhận xét sẽ dùng ngôn ngữ này."
              />
            </div>
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => onNavigate('upload')} className="max-md:min-h-[44px]">Tải tài liệu</Button>
              <Button onClick={generateSession} disabled={!selectedDocumentId} className="bg-gradient-to-r from-blue-600 to-purple-600 max-md:min-h-[44px]">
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
                      <Reveal preset="stagger" childSelector="> *" deps={[recentSessions]} className="space-y-2">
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
                      </Reveal>
                    </div>
                  )}

                  {completed.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-700 mb-2">Lịch sử Q&A</h3>
                      <Reveal preset="stagger" childSelector="> *" deps={[recentSessions]} className="space-y-2">
                        {completed.slice(0, 5).map((session: any) => (
                          <button
                            key={session._id}
                            onClick={() => openReview(session._id)}
                            className="w-full flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm text-left hover:border-blue-200 hover:bg-blue-50/40 transition-colors tc-focus"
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
                            <span className="flex items-center gap-2 flex-shrink-0">
                              <span className="font-semibold text-blue-600">{session.averageScore}/10</span>
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500">
                                <Eye size={13} /> Xem lại
                              </span>
                            </span>
                          </button>
                        ))}
                      </Reveal>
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

          <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mb-8">
            <div className="bg-blue-50 rounded-2xl p-3 sm:p-5 border border-blue-100">
              <p className="text-2xl sm:text-3xl font-bold text-blue-700 mb-1">{avgScore}</p>
              <p className="text-xs text-blue-500">Điểm trung bình</p>
            </div>
            <div className="bg-purple-50 rounded-2xl p-3 sm:p-5 border border-purple-100">
              <p className="text-2xl sm:text-3xl font-bold text-purple-700 mb-1">{answers.length}</p>
              <p className="text-xs text-purple-500">Câu đã trả lời</p>
            </div>
            <div className="bg-green-50 rounded-2xl p-3 sm:p-5 border border-green-100">
              <p className="text-2xl sm:text-3xl font-bold text-green-700 mb-1">{answers.filter((a) => a.aiScore >= 8).length}</p>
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
                  {/* Criteria breakdown — full labels + sublabel + bar (not just one word) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                    {a.criteria.map((c) => (
                      <div key={c.key} className="rounded-lg bg-gray-50 border border-gray-100 px-3 py-2">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-gray-700 leading-tight">{c.label}</span>
                          <span className={`text-xs font-bold flex-shrink-0 ${c.score >= 80 ? 'text-green-600' : c.score >= 65 ? 'text-blue-600' : 'text-orange-500'}`}>{c.score}/100</span>
                        </div>
                        {c.sublabel && <p className="text-[11px] text-gray-400 leading-tight mb-1.5">{c.sublabel}</p>}
                        <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${c.score >= 80 ? 'bg-green-500' : c.score >= 65 ? 'bg-blue-500' : 'bg-orange-400'}`} style={{ width: `${c.score}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  {a.aiFeedback && (
                    <div className="rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
                      <p className="text-xs font-semibold text-blue-700 mb-0.5">Nhận xét của giám khảo</p>
                      <p className="text-xs text-gray-600 leading-relaxed">{a.aiFeedback}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3 justify-center">
            <Button variant="outline" onClick={handleRestart} className="flex items-center gap-2 max-md:min-h-[44px]">
              <RotateCcw size={16} /> Luyện lại
            </Button>
            <Button variant="outline" onClick={() => onNavigate('defense')} className="flex items-center gap-2 max-md:min-h-[44px]">
              Thử Mock Defense bằng giọng nói →
            </Button>
            <Button onClick={() => onNavigate('dashboard')} className="bg-gradient-to-r from-blue-600 to-purple-600 flex items-center gap-2 max-md:min-h-[44px]">
              Về Dashboard <ChevronRight size={16} />
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  // ── Main screen (chat transcript) ────────────────────────────────────────────
  const transcript: Array<
    | { kind: 'q'; q: Question; i: number }
    | { kind: 'a'; text: string }
    | { kind: 'fb'; ans: Answer }
  > = [];
  questions.forEach((q, i) => {
    if (i > currentIndex) return;
    transcript.push({ kind: 'q', q, i });
    const ans = answers.find((a) => a.questionId === q.id);
    if (ans) {
      transcript.push({ kind: 'a', text: ans.userAnswer });
      transcript.push({ kind: 'fb', ans });
    }
  });

  const handleRetry = () => {
    setAnswers((prev) => prev.slice(0, -1));
    setShowResult(false);
    setInterimTranscript('');
  };

  const personaInitial = (qaSessionType.qaPersona || 'AI').trim()[0];

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: '24px 24px 32px', display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 64px)' }}>
      {/* Header */}
      <Reveal preset="fadeUp" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <button aria-label="Về Dashboard" className="tc-focus" onClick={() => onNavigate('dashboard')} style={{ width: 38, height: 38, borderRadius: 11, border: '1px solid var(--tc-border-strong)', background: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', color: 'var(--tc-text-2)', flexShrink: 0 }}>
            <TCIcon name="chevleft" size={16} />
          </button>
          <div style={{ width: 44, height: 44, borderRadius: 13, background: qaTheme.gradient, display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0, boxShadow: `0 10px 22px -8px ${qaTheme.glow}` }}>
            <TCIcon name="message" size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 19, fontWeight: 800, margin: 0, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>{qaSessionType.qaPersona}</h1>
              <Chip bg={qaTheme.chipBg} fg={qaTheme.chipFg} icon={qaSessionType.icon}>{qaSessionType.name}</Chip>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--tc-text-4)', margin: '2px 0 0' }}>{qaSessionType.qaPersonaDesc}</p>
          </div>
        </div>
        <Chip bg="#F3F4F6" fg="var(--tc-text-2)" icon="message">{Math.min(currentIndex + 1, questions.length)}/{questions.length} câu hỏi</Chip>
      </Reveal>

      {/* Panelist roster — one chip per question */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        {questions.map((q, i) => {
          const answered = answers.some((a) => a.questionId === q.id);
          const isCurrent = i === currentIndex;
          return (
            <div key={q.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 12px', borderRadius: 999, background: isCurrent ? qaTheme.soft : '#F9FAFB', border: `1px solid ${isCurrent ? qaTheme.accent : 'var(--tc-border-soft)'}`, opacity: answered || isCurrent ? 1 : 0.55, transition: 'all .25s' }}>
              <div style={{ width: 22, height: 22, borderRadius: '50%', background: answered ? '#22C55E' : qaTheme.gradient, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700 }}>{i + 1}</div>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--tc-text-2)' }}>
                {q.asker ? `${q.asker} · ` : ''}{q.category || `Câu ${i + 1}`}
              </span>
            </div>
          );
        })}
      </div>

      {/* Chat transcript */}
      <div style={{ flex: 1, overflowY: 'auto', background: '#FAFAFE', borderRadius: 18, border: '1px solid var(--tc-border-soft)', padding: 22, display: 'flex', flexDirection: 'column', gap: 16, minHeight: 320 }}>
        {transcript.map((t, ti) => {
          if (t.kind === 'q') {
            const cfg = difficultyConfig[t.q.difficulty];
            const isActive = t.i === currentIndex && !showResult;
            return (
              <div key={`q-${t.i}`} style={{ display: 'flex', gap: 12, maxWidth: '90%' }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', background: qaTheme.gradient, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{personaInitial}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--tc-text-1)' }}>{qaSessionType.qaPersona}</span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>
                    <span style={{ fontSize: 11, color: 'var(--tc-text-4)' }}>{t.q.category}</span>
                  </div>
                  <div style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: '4px 16px 16px 16px', padding: '13px 16px', fontSize: 14, color: 'var(--tc-text-1)', lineHeight: 1.55, boxShadow: 'var(--tc-shadow-xs)' }}>
                    {t.q.question}
                    {t.q.quote && (
                      <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--tc-border-soft)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--tc-text-4)' }}>Trích dẫn từ tài liệu</span>
                          {t.q.quoteVerified === false && (
                            <span style={{ fontSize: 10.5, padding: '1px 7px', borderRadius: 999, background: '#FEF3C7', color: '#B45309', fontWeight: 600 }}>AI chưa xác thực</span>
                          )}
                        </div>
                        <p style={{ margin: 0, fontSize: 13, fontStyle: 'italic', color: 'var(--tc-text-3)', lineHeight: 1.5 }}>"{t.q.quote}"</p>
                      </div>
                    )}
                  </div>
                  {isActive && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, color: 'var(--tc-text-4)' }}>Gợi ý cấu trúc:</span>
                      {copy.hint.map((step, hi) => (
                        <span key={step} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {hi > 0 && <span style={{ color: '#D1D5DB', fontSize: 11 }}>→</span>}
                          <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: '#F3F4F6', color: 'var(--tc-text-3)' }}>{step}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          }
          if (t.kind === 'a') {
            return (
              <div key={`a-${ti}`} style={{ alignSelf: 'flex-end', maxWidth: '85%' }}>
                <div style={{ background: qaTheme.gradient, color: '#fff', borderRadius: '16px 4px 16px 16px', padding: '13px 16px', fontSize: 14, lineHeight: 1.55, boxShadow: `0 8px 18px -8px ${qaTheme.glow}`, whiteSpace: 'pre-wrap' }}>{t.text}</div>
              </div>
            );
          }
          // feedback
          const fbScore = t.ans.aiScore;
          const scoreColor = fbScore >= 8 ? '#15803D' : fbScore >= 6 ? '#1D4ED8' : '#C2410C';
          const scoreBg = fbScore >= 8 ? '#F0FDF4' : fbScore >= 6 ? '#EFF6FF' : '#FFF7ED';
          return (
            <div key={`fb-${ti}`} style={{ display: 'flex', gap: 12, maxWidth: '92%' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#F0FDF4', color: '#16A34A', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                <Sparkles size={17} />
              </div>
              <div style={{ background: '#fff', border: '1px solid #DCFCE7', borderRadius: 14, padding: '14px 16px', flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#15803D' }}>AI nhận xét câu trả lời</span>
                  <span style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: scoreBg, color: scoreColor }}>{fbScore}/10</span>
                </div>
                {t.ans.aiFeedback && (
                  <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--tc-text-2)', lineHeight: 1.55 }}>{t.ans.aiFeedback}</p>
                )}
                {t.ans.criteria.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 11, padding: 12, background: '#FAFAFE', borderRadius: 12, border: '1px solid var(--tc-border-soft)' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--tc-text-4)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Điểm theo tiêu chí phản biện</span>
                    {t.ans.criteria.map((c, ci) => (
                      <CriterionBar key={c.key} criterion={c} delay={ci * 0.05} />
                    ))}
                  </div>
                )}
                {t.ans.betterAnswer && (
                  <details style={{ marginTop: 12 }}>
                    <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: '#15803D', listStyle: 'none' }}>✨ Xem gợi ý câu trả lời tốt hơn</summary>
                    <div style={{ marginTop: 10, padding: 12, background: '#F0FDF4', borderRadius: 12, border: '1px solid #DCFCE7', maxHeight: 320, overflowY: 'auto' }}>
                      <BetterAnswerContent content={t.ans.betterAnswer} />
                    </div>
                  </details>
                )}
              </div>
            </div>
          );
        })}
        {pendingAnswer && (
          <div style={{ alignSelf: 'flex-end', maxWidth: '85%' }}>
            <div style={{ background: qaTheme.gradient, color: '#fff', borderRadius: '16px 4px 16px 16px', padding: '13px 16px', fontSize: 14, lineHeight: 1.55, boxShadow: `0 8px 18px -8px ${qaTheme.glow}`, whiteSpace: 'pre-wrap' }}>{pendingAnswer}</div>
          </div>
        )}
        {isSubmitting && (
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: '#F0FDF4', color: '#16A34A', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
              <Sparkles size={17} />
            </div>
            <div style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 14, padding: '13px 16px', fontSize: 13, color: 'var(--tc-text-3)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span className="w-4 h-4 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
              AI đang chấm câu trả lời…
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Composer / advance */}
      {showResult ? (
        <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <button onClick={handleRetry} className="tc-focus" style={{ padding: '12px 20px', background: '#fff', color: 'var(--tc-text-2)', fontWeight: 600, fontSize: 14, border: '1px solid var(--tc-border-strong)', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
            Trả lời lại
          </button>
          <PrimaryButton onClick={handleNext} gradient={qaTheme.gradient} icon={currentIndex < questions.length - 1 ? 'arrow' : 'check'}>
            {currentIndex < questions.length - 1 ? 'Câu tiếp theo' : 'Hoàn thành'}
          </PrimaryButton>
        </div>
      ) : (
        <>
          {(interimTranscript || speechError) && (
            <div style={{ marginTop: 12 }}>
              {interimTranscript && <p style={{ margin: 0, borderRadius: 10, background: '#EFF6FF', padding: '8px 12px', fontSize: 13, color: '#1D4ED8' }}>Đang nhận dạng: {interimTranscript}</p>}
              {speechError && <p style={{ margin: '6px 0 0', borderRadius: 10, background: '#FEF2F2', padding: '8px 12px', fontSize: 13, color: '#DC2626' }}>{speechError}</p>}
            </div>
          )}
          <div style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'flex-end' }}>
            <div style={{ flex: 1, position: 'relative' }}>
              <textarea
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit(); }}
                aria-label="Câu trả lời của bạn"
                placeholder="Nhập câu trả lời của bạn… (Ctrl/⌘ + Enter để gửi, hoặc bấm mic để trả lời bằng giọng nói)"
                rows={2}
                style={{ width: '100%', resize: 'none', padding: '13px 48px 13px 16px', border: '1px solid var(--tc-border-strong)', borderRadius: 14, fontSize: 14, fontFamily: 'inherit', color: 'var(--tc-text-1)', outline: 'none', lineHeight: 1.5 }}
              />
              <button
                onClick={toggleRecording}
                title="Trả lời bằng giọng nói"
                aria-label={isRecording ? 'Dừng ghi âm câu trả lời' : 'Trả lời bằng giọng nói'}
                aria-pressed={isRecording}
                className="tc-focus"
                style={{ position: 'absolute', right: 10, bottom: 12, width: 32, height: 32, borderRadius: 9, border: 0, cursor: 'pointer', background: isRecording ? '#FEE2E2' : qaTheme.soft, color: isRecording ? '#DC2626' : qaTheme.accent, display: 'grid', placeItems: 'center' }}
              >
                <Mic size={16} aria-hidden="true" />
              </button>
            </div>
            <button
              onClick={handleSubmit}
              disabled={!userAnswer.trim() || isSubmitting}
              aria-label="Gửi câu trả lời"
              className="tc-focus"
              style={{ width: 48, height: 48, borderRadius: 14, border: 0, cursor: userAnswer.trim() && !isSubmitting ? 'pointer' : 'default', background: userAnswer.trim() && !isSubmitting ? qaTheme.gradient : '#E5E7EB', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: userAnswer.trim() && !isSubmitting ? `0 8px 18px -6px ${qaTheme.glow}` : 'none', flexShrink: 0 }}
            >
              <Send size={18} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
