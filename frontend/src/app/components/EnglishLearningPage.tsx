import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Reveal } from '@/app/lib/motion';
import {
  BookOpen, Volume2, Mic, CheckCircle, Star, TrendingUp,
  Brain, Target, Zap, Play, FileText, RefreshCw, Loader2,
  History, FileBarChart, AlertTriangle,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { documentAPI, englishAPI, defenseAPI, SpokenSessionSummary } from '@/services/api';
import { DefenseRoom } from '@/app/components/defense/DefenseRoom';
import { DefenseReport } from '@/app/components/defense/DefenseReport';
import { ensureMicAccess } from '@/app/components/defense/DefenseSetup';
import type { DefenseQuestion } from '@/app/components/defense/MockDefensePage';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Badge } from '@/app/components/ui/badge';
import { notify } from '@/app/lib/notify';
import { EmptyState } from '@/app/components/EmptyState';
import { Skeleton } from '@/app/components/Skeleton';

interface EnglishLearningPageProps {
  onNavigate: (page: PageType) => void;
}

interface Vocabulary {
  word: string;
  phonetic: string;
  type: string;
  meaning: string;
  example: string;
  category: string;
  level: 'basic' | 'intermediate' | 'advanced';
}

interface Phrase {
  english: string;
  vietnamese: string;
  usage: string;
  situation: string;
}

interface PracticeTopic {
  title: string;
  duration: string;
  level: string;
}

interface Specialization {
  id: string;
  label: string;
  description: string;
  practiceTopics: PracticeTopic[];
}

interface DocumentItem {
  _id?: string;
  id?: string;
  name: string;
  type?: string;
}

interface DocumentEnglishSet {
  documentId: string;
  sourceName: string;
  vocabulary: Vocabulary[];
  phrases: Phrase[];
  generatedAt: string;
}

type StatusFilter = 'all' | 'learned' | 'unlearned';
type LevelFilter = 'all' | Vocabulary['level'];
type DocStatus = 'idle' | 'none' | 'loaded';

// Trạng thái phiên luyện nói theo chủ đề (english_speaking) — tái dùng phòng
// và báo cáo của Mock Defense với các endpoint /qa/defense/:id/*.
interface SpeakingState {
  phase: 'idle' | 'room' | 'report';
  id: string;
  questions: DefenseQuestion[];
  timePerQuestion: number;
  maxTurns: number;
  resume: boolean;
}

const SPEAKING_IDLE: SpeakingState = { phase: 'idle', id: '', questions: [], timePerQuestion: 90, maxTurns: 5, resume: false };

const STORAGE_KEY = 'english-learning-specialization';
const DEFAULT_SPECIALIZATION_ID = 'software-engineering';

const levelColors = {
  basic: 'bg-green-100 text-green-700',
  intermediate: 'bg-blue-100 text-blue-700',
  advanced: 'bg-purple-100 text-purple-700',
};

const levelLabels = {
  basic: 'Cơ bản',
  intermediate: 'Trung cấp',
  advanced: 'Nâng cao',
};

const levelOptions: { value: LevelFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả trình độ' },
  { value: 'basic', label: 'Cơ bản' },
  { value: 'intermediate', label: 'Trung cấp' },
  { value: 'advanced', label: 'Nâng cao' },
];

const majorAliases: Record<string, string[]> = {
  'software-engineering': ['ky thuat phan mem', 'cong nghe phan mem', 'software engineering'],
  'information-technology': ['cong nghe thong tin', 'information technology', 'it'],
  'international-business': ['kinh doanh quoc te', 'international business'],
  'logistics-import-export': ['logistics', 'xuat nhap khau', 'xnk', 'import export'],
  marketing: ['marketing', 'tiep thi'],
  finance: ['tai chinh', 'finance'],
  accounting: ['ke toan', 'accounting'],
  'business-administration': ['quan tri kinh doanh', 'business administration'],
};

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function pickInitialSpecialization(specializations: Specialization[], major?: string) {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored && specializations.some((item) => item.id === stored)) return stored;

  const normalizedMajor = normalizeText(major || '');
  const matched = Object.entries(majorAliases).find(([, aliases]) =>
    aliases.some((alias) => normalizedMajor.includes(alias))
  );

  if (matched && specializations.some((item) => item.id === matched[0])) return matched[0];
  if (specializations.some((item) => item.id === DEFAULT_SPECIALIZATION_ID)) return DEFAULT_SPECIALIZATION_ID;
  return specializations[0]?.id || DEFAULT_SPECIALIZATION_ID;
}

function pickModeSpecialization(mode?: string) {
  if (mode === 'competition') return 'competition-pitch';
  if (mode === 'class_presentation') return 'presentation-general';
  return '';
}

function getDocId(doc: DocumentItem): string {
  return doc._id ?? doc.id ?? '';
}

// Mở thẳng report khi được điều hướng từ lịch sử luyện tập trên Dashboard.
const readOpenReportId = (key: string): string => {
  try {
    const id = localStorage.getItem(key);
    if (id) localStorage.removeItem(key);
    return id || '';
  } catch {
    return '';
  }
};

export function EnglishLearningPage({ onNavigate }: EnglishLearningPageProps) {
  const { user } = useAuth();
  const [specializations, setSpecializations] = useState<Specialization[]>([]);
  const [selectedSpecialization, setSelectedSpecialization] = useState(DEFAULT_SPECIALIZATION_ID);
  const [vocabulary, setVocabulary] = useState<Vocabulary[]>([]);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [learnedWords, setLearnedWords] = useState<Set<string>>(new Set());
  const [activeFlashcard, setActiveFlashcard] = useState<string | null>(null);
  const [playingWord, setPlayingWord] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [progressTotal, setProgressTotal] = useState(0);
  const [progressPercent, setProgressPercent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Document-source mode state
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState('');
  const [docSet, setDocSet] = useState<DocumentEnglishSet | null>(null);
  const [docStatus, setDocStatus] = useState<DocStatus>('idle');
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState('');
  // Bump để buộc effect fetch bộ tài liệu chạy lại khi người dùng bấm "Thử lại" trên banner lỗi.
  const [docReloadTick, setDocReloadTick] = useState(0);

  // Ref to track whether we're currently in doc mode so the static effect can guard.
  // We use a ref (not state) so the static effect doesn't need it in its dep array.
  const selectedDocumentIdRef = useRef(selectedDocumentId);
  selectedDocumentIdRef.current = selectedDocumentId;

  // ── Luyện nói theo chủ đề ─────────────────────────────────────────────────
  const [speaking, setSpeaking] = useState<SpeakingState>(() => {
    const id = readOpenReportId('speakingOpenReportId');
    return id ? { ...SPEAKING_IDLE, phase: 'report', id } : SPEAKING_IDLE;
  });
  const [speakingRecordings, setSpeakingRecordings] = useState<Record<number, Blob>>({});
  const [startingTopic, setStartingTopic] = useState('');
  const [speakingError, setSpeakingError] = useState('');
  const [speakingHistory, setSpeakingHistory] = useState<SpokenSessionSummary[]>([]);
  const [resumingSessionId, setResumingSessionId] = useState('');

  const loadSpeakingHistory = useCallback(() => {
    defenseAPI.list('english_speaking').then((items) => setSpeakingHistory(items || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadSpeakingHistory();
  }, [loadSpeakingHistory]);

  const startSpeakingTopic = async (topicTitle: string) => {
    setSpeakingError('');
    const micError = await ensureMicAccess();
    if (micError) {
      setSpeakingError(micError);
      return;
    }
    setStartingTopic(topicTitle);
    try {
      const session = await englishAPI.startSpeaking({ specializationId: selectedSpecialization, topicTitle });
      setSpeakingRecordings({});
      setSpeaking({
        phase: 'room',
        id: session._id,
        questions: (session.questions || []).map((q: any) => ({ question: q.question, difficulty: q.difficulty, category: q.category, asker: q.asker })),
        timePerQuestion: session.timePerQuestion || 90,
        maxTurns: session.maxTurns ?? 5,
        resume: false,
      });
    } catch (e) {
      notify.error(e, 'Không tạo được buổi luyện nói. Vui lòng thử lại.');
    } finally {
      setStartingTopic('');
    }
  };

  // Tiếp tục phiên luyện nói dở (vd sau refresh) từ lịch sử.
  const resumeSpeakingSession = async (id: string) => {
    if (resumingSessionId) return; // chống double-submit khi bấm "Tiếp tục" nhiều lần
    setSpeakingError('');
    const micError = await ensureMicAccess();
    if (micError) {
      setSpeakingError(micError);
      return;
    }
    setResumingSessionId(id);
    try {
      const report = await defenseAPI.getReport(id);
      setSpeakingRecordings({});
      setSpeaking({
        phase: 'room',
        id,
        questions: (report.questions || []).map((q: any) => ({ question: q.question, difficulty: q.difficulty, category: q.category, asker: q.asker })),
        timePerQuestion: report.timePerQuestion || 90,
        maxTurns: report.maxTurns ?? 5,
        resume: true,
      });
    } catch (e) {
      notify.error(e, 'Không tải được phiên luyện nói. Vui lòng thử lại.');
    } finally {
      setResumingSessionId('');
    }
  };

  const openSpeakingReport = (id: string) => {
    setSpeakingRecordings({});
    setSpeaking({ ...SPEAKING_IDLE, phase: 'report', id });
  };

  const exitSpeaking = () => {
    setSpeaking(SPEAKING_IDLE);
    setSpeakingRecordings({});
    loadSpeakingHistory(); // phiên vừa xong/dở xuất hiện ngay trong lịch sử
  };

  // Helper: load progress for a given specialization key and apply to state
  const loadProgress = useCallback(async (specKey: string, vocabLength: number) => {
    try {
      const progressData = await englishAPI.getProgress(specKey).catch(() => ({ learnedWords: [], totalWords: 0, percentage: 0 }));
      setLearnedWords(new Set(progressData.learnedWords || []));
      setProgressTotal(progressData.totalWords || vocabLength);
      setProgressPercent(progressData.percentage || 0);
    } catch {
      // non-critical
    }
  }, []);

  // Helper: load static specialization vocab/phrases/progress
  const loadStaticContent = useCallback(async (specId: string, level: LevelFilter) => {
    setLoading(true);
    setError('');
    try {
      const lvl = level === 'all' ? undefined : level;
      const [vocabData, phraseData, progressData] = await Promise.all([
        englishAPI.getVocabulary(lvl, undefined, specId),
        englishAPI.getPhrases(specId),
        englishAPI.getProgress(specId).catch(() => ({ learnedWords: [], totalWords: 0, percentage: 0 })),
      ]);
      setVocabulary(vocabData);
      setPhrases(phraseData);
      setLearnedWords(new Set(progressData.learnedWords || []));
      setProgressTotal(progressData.totalWords || vocabData.length);
      setProgressPercent(progressData.percentage || 0);
      setActiveFlashcard(null);
    } catch {
      setError('Không tải được dữ liệu học tiếng Anh.');
    } finally {
      setLoading(false);
    }
  }, []);

  // On mount: load documents list (best-effort)
  useEffect(() => {
    documentAPI.list().then((data: DocumentItem[]) => {
      setDocuments(Array.isArray(data) ? data : []);
    }).catch(() => {
      // ignore — document list is optional
    });
  }, []);

  // Load specializations on mount
  useEffect(() => {
    const loadSpecializations = async () => {
      try {
        const data = await englishAPI.getSpecializations();
        setSpecializations(data);
        const modeSpecialization = pickModeSpecialization(user?.presentationMode);
        setSelectedSpecialization(
          modeSpecialization && data.some((item) => item.id === modeSpecialization)
            ? modeSpecialization
            : pickInitialSpecialization(data, user?.major)
        );
      } catch {
        setError('Không tải được danh sách chuyên ngành.');
      }
    };

    loadSpecializations();
  }, [user?.major, user?.presentationMode]);

  // Static content effect — skipped when a document is active
  useEffect(() => {
    if (!selectedSpecialization) return;
    // Guard: if a document is currently selected, don't clobber doc-mode content
    if (selectedDocumentIdRef.current !== '') return;

    localStorage.setItem(STORAGE_KEY, selectedSpecialization);
    loadStaticContent(selectedSpecialization, levelFilter);
  }, [selectedSpecialization, levelFilter, loadStaticContent]);

  // Document selection effect
  useEffect(() => {
    if (selectedDocumentId === '') {
      // Returning to static mode — clear doc state and reload static content
      setDocSet(null);
      setDocStatus('idle');
      setDocError('');
      if (selectedSpecialization) {
        localStorage.setItem(STORAGE_KEY, selectedSpecialization);
        loadStaticContent(selectedSpecialization, levelFilter);
      }
      return;
    }

    // A document is selected — fetch its set
    let active = true; // out-of-order guard: set false on cleanup so stale responses are dropped

    const fetchDocSet = async () => {
      setLoading(true);
      setError('');
      setDocError('');
      try {
        const data: DocumentEnglishSet = await englishAPI.getDocumentSet(selectedDocumentId);
        if (!active) return;
        setDocSet(data);
        setDocStatus('loaded');
        setVocabulary(data.vocabulary);
        setPhrases(data.phrases);
        setActiveFlashcard(null);
        await loadProgress(`doc:${selectedDocumentId}`, data.vocabulary.length);
      } catch (err: any) {
        if (!active) return;
        // 404 → not yet generated; keep static content visible while we wait for generation
        if (err?.status === 404) {
          setDocStatus('none');
        } else {
          setDocStatus('none');
          setDocError(err?.message || 'Không thể tải nội dung tài liệu.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchDocSet();
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // loadProgress and loadStaticContent are stable useCallback refs — safe to omit;
  // docReloadTick is a write-only bump used by retryLoad() to force a re-fetch.
  }, [selectedDocumentId, docReloadTick]);

  // Thử lại khi banner lỗi nền hiện ra — chọn lại đúng nguồn dữ liệu đang active.
  const retryLoad = () => {
    if (selectedDocumentId) {
      setDocReloadTick((t) => t + 1);
    } else if (selectedSpecialization) {
      loadStaticContent(selectedSpecialization, levelFilter);
    }
  };

  // When level filter changes while in doc mode, re-apply locally (no API call needed)
  // The static effect is already guarded; doc vocab is client-side filtered by level via filteredVocabulary.

  const selectedSpecializationInfo = useMemo(
    () => specializations.find((item) => item.id === selectedSpecialization),
    [specializations, selectedSpecialization]
  );

  const filteredVocabulary = useMemo(() => {
    const base = vocabulary.filter((vocab) => {
      if (statusFilter === 'learned') return learnedWords.has(vocab.word);
      if (statusFilter === 'unlearned') return !learnedWords.has(vocab.word);
      return true;
    });
    if (levelFilter === 'all') return base;
    return base.filter((vocab) => vocab.level === levelFilter);
  }, [vocabulary, learnedWords, statusFilter, levelFilter]);

  const toggleLearned = async (word: string) => {
    const wasLearned = learnedWords.has(word);
    const specKey = selectedDocumentId !== '' ? `doc:${selectedDocumentId}` : selectedSpecialization;

    setLearnedWords((prev) => {
      const next = new Set(prev);
      if (wasLearned) next.delete(word);
      else next.add(word);
      setProgressPercent(progressTotal > 0 ? Math.round((next.size / progressTotal) * 100) : 0);
      return next;
    });

    try {
      const progress = await englishAPI.learnWord(word, specKey, !wasLearned);
      setLearnedWords(new Set(progress.learnedWords || []));
      setProgressTotal(progress.totalWords || progressTotal);
      setProgressPercent(progress.percentage || 0);
    } catch (e) {
      setLearnedWords((prev) => {
        const next = new Set(prev);
        if (wasLearned) next.add(word);
        else next.delete(word);
        setProgressPercent(progressTotal > 0 ? Math.round((next.size / progressTotal) * 100) : 0);
        return next;
      });
      setError('Không thể cập nhật tiến độ. Vui lòng thử lại.');
      notify.error(e, 'Không thể cập nhật tiến độ. Vui lòng thử lại.');
    }
  };

  const handleGenerate = async (force: boolean) => {
    if (!selectedDocumentId) return;
    setDocLoading(true);
    setDocError('');
    setError('');
    try {
      const data: DocumentEnglishSet = await englishAPI.generateDocumentSet(selectedDocumentId, force);
      setDocSet(data);
      setDocStatus('loaded');
      setVocabulary(data.vocabulary);
      setPhrases(data.phrases);
      setActiveFlashcard(null);
      await loadProgress(`doc:${selectedDocumentId}`, data.vocabulary.length);
      notify.success('Đã sinh nội dung tiếng Anh');
    } catch (err: any) {
      const msg = err?.status === 422
        ? (err?.message || 'Tài liệu này không đủ nội dung chữ để sinh từ vựng')
        : (err?.message || 'Không thể sinh nội dung. Vui lòng thử lại.');
      setDocError(msg);
      notify.error(err, msg);
      // On 422 or error, keep whatever content is showing (static or previous doc set)
    } finally {
      setDocLoading(false);
    }
  };

  // Nạp sẵn danh sách giọng đọc: lần phát đầu (đặc biệt Chrome) getVoices() có thể
  // rỗng → 'voiceschanged' điền vào sau, tránh phát im hoặc chọn nhầm giọng tiếng Việt.
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const load = () => { voicesRef.current = window.speechSynthesis.getVoices(); };
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, []);

  const playAudio = (text: string) => {
    if (!('speechSynthesis' in window)) {
      setError('Trình duyệt không hỗ trợ phát âm tự động.');
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    const enVoice = voicesRef.current.find((v) => v.lang?.toLowerCase().startsWith('en'));
    if (enVoice) utterance.voice = enVoice;
    utterance.rate = 0.9;
    let done = false;
    const clear = () => { if (!done) { done = true; setPlayingWord(null); } };
    utterance.onend = clear;
    utterance.onerror = clear;

    setPlayingWord(text);
    window.speechSynthesis.speak(utterance);
    // An toàn: vài trình duyệt không bắn onend → tự bỏ highlight sau ước lượng thời lượng.
    setTimeout(clear, Math.max(3000, text.length * 120));
  };

  const practiceTopics = selectedSpecializationInfo?.practiceTopics || [];
  const learnedCount = learnedWords.size;
  const isDocMode = selectedDocumentId !== '';

  // Đang trong phòng luyện nói / xem báo cáo → chiếm toàn trang (cần tập trung).
  if (speaking.phase === 'room') {
    return (
      <DefenseRoom
        defenseId={speaking.id}
        questions={speaking.questions}
        language="en"
        timePerQuestion={speaking.timePerQuestion}
        maxTurns={speaking.maxTurns}
        resume={speaking.resume}
        onFinished={(recs) => {
          setSpeakingRecordings(recs);
          setSpeaking((s) => ({ ...s, phase: 'report' }));
        }}
      />
    );
  }
  if (speaking.phase === 'report') {
    return (
      <DefenseReport
        defenseId={speaking.id}
        recordings={speakingRecordings}
        title="Kết quả luyện nói tiếng Anh"
        onNavigate={onNavigate}
        onRestart={exitSpeaking}
      />
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Reveal preset="fadeUp" className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 mb-1">Tiếng Anh thuyết trình</h1>
          <p className="text-gray-500">
            Học từ vựng và mẫu câu cho mọi loại thuyết trình bằng tiếng Anh:{' '}
            <span className="font-semibold text-blue-600">{user?.presentationTopic || user?.projectTitle || 'Chưa cập nhật'}</span>
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 lg:min-w-[760px]">
          <label className="text-sm font-medium text-gray-700">
            Chuyên ngành
            <select
              value={selectedSpecialization}
              onChange={(event) => setSelectedSpecialization(event.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 shadow-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              {specializations.map((specialization) => (
                <option key={specialization.id} value={specialization.id}>{specialization.label}</option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium text-gray-700">
            Trình độ
            <select
              value={levelFilter}
              onChange={(event) => setLevelFilter(event.target.value as LevelFilter)}
              className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 shadow-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              {levelOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium text-gray-700">
            Tài liệu nguồn
            <select
              value={selectedDocumentId}
              onChange={(event) => setSelectedDocumentId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 shadow-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">— Không dùng tài liệu —</option>
              {documents.map((doc) => (
                <option key={getDocId(doc)} value={getDocId(doc)}>{doc.name}</option>
              ))}
            </select>
          </label>
        </div>
      </Reveal>

      {/* Specialization description — only in static mode */}
      {!isDocMode && selectedSpecializationInfo && (
        <Reveal preset="fadeUp" className="mb-6 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm text-blue-900">
          <span className="font-semibold">{selectedSpecializationInfo.label}:</span>{' '}
          {selectedSpecializationInfo.description}
        </Reveal>
      )}

      {/* Document mode panels */}
      {isDocMode && docStatus === 'none' && !docLoading && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-800">Chưa có nội dung từ tài liệu này</p>
              <p className="text-xs text-amber-600 mt-0.5">Bấm nút bên dưới để AI sinh từ vựng và mẫu câu từ tài liệu.</p>
            </div>
            <button
              type="button"
              onClick={() => handleGenerate(false)}
              disabled={docLoading}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 tc-focus max-md:min-h-[44px]"
            >
              <Zap className="w-4 h-4" aria-hidden="true" />
              Sinh nội dung từ tài liệu
            </button>
          </div>
        </div>
      )}

      {isDocMode && docStatus === 'loaded' && docSet && (
        <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 flex items-center gap-3">
          <FileText className="w-4 h-4 text-blue-600 shrink-0" />
          <span className="text-sm text-blue-900 font-medium flex-1">
            Từ tài liệu: <span className="font-semibold">{docSet.sourceName}</span>
          </span>
          <button
            type="button"
            onClick={() => handleGenerate(true)}
            disabled={docLoading}
            className="shrink-0 inline-flex items-center gap-2 px-3 py-1.5 bg-white hover:bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg border border-blue-200 transition-colors disabled:opacity-60 tc-focus max-md:min-h-[44px]"
          >
            {docLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
            Sinh lại
          </button>
        </div>
      )}

      {/* AI generation loading indicator */}
      {docLoading && (
        <div className="mb-6 rounded-xl border border-blue-100 bg-white px-4 py-4 flex items-center gap-3 shadow-sm">
          <Loader2 className="w-5 h-5 text-blue-600 animate-spin shrink-0" />
          <div>
            <p className="text-sm font-semibold text-gray-700">AI đang sinh nội dung…</p>
            <p className="text-xs text-gray-500 mt-0.5">Quá trình này có thể mất vài giây.</p>
          </div>
        </div>
      )}

      {/* Error banners */}
      {(error || docError) && (
        <div className="mb-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{docError || error}</span>
          <button
            type="button"
            onClick={retryLoad}
            className="shrink-0 text-xs font-semibold text-red-700 underline hover:no-underline tc-focus"
          >
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-3 gap-4 mb-8">
          <Skeleton height={150} />
          <Skeleton height={150} />
          <Skeleton height={150} />
        </div>
      ) : (
        <Reveal preset="stagger" childSelector="> *" className="grid sm:grid-cols-3 gap-4 mb-8" deps={[vocabulary, phrases, learnedCount]}>
          <motion.div whileHover={{ y: -3 }} className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <BookOpen className="w-6 h-6 text-blue-600" />
              <span className="text-2xl font-bold text-gray-800">
                {learnedCount}<span className="text-base text-gray-400">/{progressTotal || vocabulary.length}</span>
              </span>
            </div>
            <p className="text-sm text-gray-500 mb-2">Từ đã học</p>
            <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full"
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.8 }}
              />
            </div>
            <p className="text-xs text-blue-600 font-medium mt-1">{progressPercent}% hoàn thành</p>
          </motion.div>

          <motion.div whileHover={{ y: -3 }} className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <Star className="w-6 h-6 text-purple-600" />
              <span className="text-2xl font-bold text-gray-800">{phrases.length}</span>
            </div>
            <p className="text-sm text-gray-500 mb-2">Mẫu câu thuyết trình</p>
            <p className="text-xs text-purple-600 font-medium">
              {isDocMode ? 'Từ tài liệu đã chọn' : 'Theo chuyên ngành đang chọn'}
            </p>
          </motion.div>

          <motion.div whileHover={{ y: -3 }} className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <TrendingUp className="w-6 h-6 text-green-600" />
              <span className="text-2xl font-bold text-gray-800">
                {user?.englishLevel === 'basic' ? 'Cơ bản' : user?.englishLevel === 'advanced' ? 'Nâng cao' : 'Trung cấp'}
              </span>
            </div>
            <p className="text-sm text-gray-500 mb-2">Trình độ hồ sơ</p>
            <p className="text-xs text-green-600 font-medium">Có thể lọc bài học riêng</p>
          </motion.div>
        </Reveal>
      )}

      <Tabs defaultValue="vocabulary" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 h-11">
          <TabsTrigger value="vocabulary" className="text-sm">Từ vựng</TabsTrigger>
          <TabsTrigger value="phrases" className="text-sm">Mẫu câu</TabsTrigger>
          <TabsTrigger value="practice" className="text-sm">Luyện nói</TabsTrigger>
        </TabsList>

        <TabsContent value="vocabulary" className="space-y-5">
          <Reveal preset="fadeUp" className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-gray-500">Trạng thái:</span>
            {(['all', 'learned', 'unlearned'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setStatusFilter(filter)}
                aria-pressed={statusFilter === filter}
                className={`text-xs px-3 py-1.5 rounded-full border transition-all tc-focus ${
                  statusFilter === filter
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {filter === 'all' ? 'Tất cả' : filter === 'learned' ? 'Đã học' : 'Chưa học'}
              </button>
            ))}
            <span className="ml-auto text-xs text-gray-400">{filteredVocabulary.length} từ</span>
          </Reveal>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="rounded-xl border border-gray-100 bg-white p-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gray-100 rounded-xl animate-pulse" />
                    <div className="flex-1">
                      <div className="h-4 w-28 bg-gray-200 rounded animate-pulse mb-2" />
                      <div className="h-3 w-48 bg-gray-100 rounded animate-pulse" />
                    </div>
                    <div className="h-6 w-16 bg-gray-100 rounded-full animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : vocabulary.length === 0 && levelFilter === 'all' ? (
            // Nguồn dữ liệu thật sự rỗng — không phải do bộ lọc. Lưu ý: ở static mode
            // levelFilter lọc phía SERVER (vocabulary rỗng khi lọc theo level), nên chỉ
            // coi là "rỗng thật" khi levelFilter = all; ngược lại rơi xuống nhánh bộ lọc.
            <EmptyState
              icon={<BookOpen size={28} />}
              title="Chưa có từ vựng"
              description={isDocMode
                ? 'Tài liệu này chưa có bộ từ vựng nào được tạo.'
                : 'Chuyên ngành này chưa có dữ liệu từ vựng.'}
              compact
            />
          ) : filteredVocabulary.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={28} />}
              title="Không có từ nào khớp bộ lọc"
              description="Thử đổi trạng thái hoặc trình độ lọc để xem các từ vựng khác."
              actionLabel="Xem tất cả từ"
              onAction={() => { setStatusFilter('all'); setLevelFilter('all'); }}
              compact
            />
          ) : (
            <div className="grid gap-3">
              <AnimatePresence>
                {filteredVocabulary.map((vocab, index) => (
                  <motion.div
                    key={vocab.word}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: index * 0.03 }}
                    className={`bg-white rounded-xl border-2 transition-all p-5 ${
                      learnedWords.has(vocab.word)
                        ? 'border-green-200'
                        : activeFlashcard === vocab.word
                        ? 'border-blue-400 shadow-md'
                        : 'border-gray-100 hover:border-blue-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center flex-wrap gap-2 mb-2">
                          <h3 className="text-xl font-bold text-gray-800">{vocab.word}</h3>
                          <span className="text-sm text-gray-400 italic">{vocab.phonetic}</span>
                          <Badge variant="secondary" className="text-xs">{vocab.type}</Badge>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${levelColors[vocab.level]}`}>
                            {levelLabels[vocab.level]}
                          </span>
                        </div>
                        <p className="text-gray-700 mb-2 font-medium">{vocab.meaning}</p>
                        <button
                          type="button"
                          aria-expanded={activeFlashcard === vocab.word}
                          className={`block w-full text-left text-sm text-gray-500 italic bg-gray-50 px-3 py-2 rounded-lg border-l-2 border-blue-300 transition-all tc-focus ${
                            activeFlashcard === vocab.word ? '' : 'hover:bg-blue-50/50'
                          }`}
                          onClick={() => setActiveFlashcard(activeFlashcard === vocab.word ? null : vocab.word)}
                        >
                          <span className="font-medium not-italic text-xs text-gray-400 block mb-0.5">Ví dụ:</span>
                          {vocab.example}
                        </button>
                      </div>

                      <div className="flex flex-col items-center gap-2">
                        <motion.button
                          type="button"
                          onClick={() => playAudio(vocab.word)}
                          className={`p-2 rounded-lg transition-colors max-md:min-h-[44px] max-md:min-w-[44px] ${playingWord === vocab.word ? 'bg-blue-100 text-blue-600' : 'bg-gray-50 text-gray-500 hover:bg-blue-50 hover:text-blue-600'}`}
                          whileTap={{ scale: 0.9 }}
                          aria-label={`Nghe phát âm ${vocab.word}`}
                        >
                          <motion.div
                            animate={playingWord === vocab.word ? { scale: [1, 1.2, 1] } : {}}
                            transition={{ duration: 0.5 }}
                          >
                            <Volume2 className="w-5 h-5" />
                          </motion.div>
                        </motion.button>
                        <motion.button
                          type="button"
                          onClick={() => toggleLearned(vocab.word)}
                          className={`p-2 rounded-lg transition-colors max-md:min-h-[44px] max-md:min-w-[44px] ${
                            learnedWords.has(vocab.word)
                              ? 'bg-green-100 text-green-600'
                              : 'bg-gray-50 text-gray-400 hover:bg-gray-100'
                          }`}
                          whileTap={{ scale: 0.85 }}
                          aria-label={learnedWords.has(vocab.word) ? `Bỏ đánh dấu ${vocab.word}` : `Đánh dấu đã học ${vocab.word}`}
                        >
                          <CheckCircle className="w-5 h-5" />
                        </motion.button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </TabsContent>

        <TabsContent value="phrases" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Mẫu câu khi thuyết trình</CardTitle>
              <CardDescription>
                {isDocMode
                  ? 'Mẫu câu được sinh từ tài liệu đã chọn'
                  : 'Các cấu trúc câu phù hợp với mode hoặc chuyên ngành đang chọn'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  <Skeleton height={92} />
                  <Skeleton height={92} />
                  <Skeleton height={92} />
                </div>
              ) : phrases.length === 0 ? (
                <EmptyState
                  icon={<Star size={28} />}
                  title="Chưa có mẫu câu"
                  description={isDocMode ? 'Tài liệu này chưa sinh được mẫu câu nào.' : 'Chưa có mẫu câu cho chuyên ngành đang chọn.'}
                  compact
                />
              ) : (
              <div className="space-y-4">
                {phrases.map((phrase, index) => (
                  <motion.div
                    key={`${phrase.english}-${index}`}
                    className="p-4 bg-gradient-to-r from-blue-50/80 to-indigo-50/50 rounded-xl border border-blue-100 group hover:shadow-sm transition-all"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    whileHover={{ x: 3 }}
                  >
                    <div className="flex items-start justify-between mb-2 gap-4">
                      <div>
                        <h3 className="text-base font-bold text-gray-800 mb-0.5">"{phrase.english}"</h3>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-gray-500">Dùng khi:</span>
                          <span className="text-xs font-medium text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">{phrase.usage}</span>
                          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{phrase.situation}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="p-2 bg-white rounded-lg shadow-sm hover:shadow-md transition-all text-blue-600 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 tc-focus max-md:min-h-[44px] max-md:min-w-[44px]"
                        onClick={() => playAudio(phrase.english)}
                        aria-label={`Nghe mẫu câu ${phrase.english}`}
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-sm text-gray-600 italic bg-white/80 px-3 py-2 rounded-lg">
                      <span className="text-xs text-gray-400 not-italic font-medium block mb-0.5">Nghĩa:</span>
                      {phrase.vietnamese}
                    </p>
                  </motion.div>
                ))}
              </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="practice" className="space-y-6">
          <div className="relative overflow-hidden bg-gradient-to-br from-blue-600 to-purple-700 rounded-xl p-8 text-center">
            <div className="absolute inset-0 opacity-10">
              {[40, 80, 120, 160].map((size) => (
                <div key={size} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white" style={{ width: size, height: size }} />
              ))}
            </div>
            <div className="relative">
              <motion.div
                className="w-20 h-20 bg-white/20 rounded-full mx-auto mb-4 flex items-center justify-center"
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ duration: 3, repeat: Infinity }}
              >
                <Mic className="w-10 h-10 text-white" />
              </motion.div>
              <h3 className="text-2xl font-bold text-white mb-2">Luyện nói thuyết trình với AI</h3>
              <p className="text-blue-100 mb-2 max-w-md mx-auto">
                Chọn một chủ đề bên dưới — AI đặt câu hỏi bằng tiếng Anh, bạn trả lời bằng giọng nói và nhận chấm điểm chi tiết từng câu.
              </p>
              <p className="text-blue-100/90 text-xs">Mỗi buổi gồm 3 câu hỏi + câu hỏi đào sâu · 3 credits/buổi</p>
            </div>
          </div>

          {speakingError && (
            <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{speakingError}</span>
            </div>
          )}

          <div>
            <div className="flex items-center gap-2 mb-4">
              <h3 className="text-lg font-bold text-gray-800">Chủ đề luyện tập</h3>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {practiceTopics.map((topic, index) => {
                const Icon = [Brain, Target, TrendingUp, Zap][index % 4];
                const isStarting = startingTopic === topic.title;

                return (
                  <motion.button
                    key={topic.title}
                    type="button"
                    onClick={() => void startSpeakingTopic(topic.title)}
                    disabled={!!startingTopic}
                    className="text-left bg-white p-5 rounded-xl border border-gray-100 shadow-sm hover:border-blue-300 hover:shadow-md transition-all disabled:opacity-60 tc-focus"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.08 }}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-11 h-11 bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-xl flex items-center justify-center">
                        <Icon size={20} aria-hidden="true" />
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded-full">
                        {isStarting ? (
                          <>
                            <Loader2 size={11} className="animate-spin" aria-hidden="true" /> Đang chuẩn bị...
                          </>
                        ) : (
                          <>
                            <Play size={11} aria-hidden="true" /> Bắt đầu
                          </>
                        )}
                      </span>
                    </div>
                    <h4 className="font-bold text-gray-800 mb-1.5">{topic.title}</h4>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-gray-500 bg-gray-50 px-2 py-1 rounded-full">{topic.duration}</span>
                      <span className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded-full">{topic.level}</span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {speakingHistory.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <History size={16} className="text-gray-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-gray-700">Buổi luyện nói gần đây</h3>
              </div>
              <div className="space-y-2">
                {speakingHistory.slice(0, 5).map((s) => {
                  const done = !!s.conversationComplete;
                  const date = new Date(s.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
                  return (
                    <div key={s._id} className="flex items-center justify-between gap-3 bg-white border border-gray-100 rounded-xl px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{s.topic || 'Buổi luyện nói'}</p>
                        <p className="text-xs text-gray-400">
                          {date}
                          {done ? ` · Điểm ${s.averageScore}/10` : ' · Đang dở'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!done && (
                          <button
                            onClick={() => void resumeSpeakingSession(s._id)}
                            disabled={!!resumingSessionId}
                            style={{ minHeight: 44 }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 text-white text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                          >
                            <Play size={12} aria-hidden="true" /> {resumingSessionId === s._id ? 'Đang tải...' : 'Tiếp tục'}
                          </button>
                        )}
                        <button
                          onClick={() => openSpeakingReport(s._id)}
                          style={{ minHeight: 44 }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-600 font-medium hover:bg-gray-50 transition-colors"
                        >
                          <FileBarChart size={12} aria-hidden="true" /> Báo cáo
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Star className="w-5 h-5 text-yellow-500" />
                Mẹo thuyết trình bằng tiếng Anh
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-4">
                {[
                  { title: 'Nói chậm và rõ', desc: 'Ưu tiên phát âm rõ thuật ngữ chuyên ngành thay vì nói quá nhanh.' },
                  { title: 'Nhấn từ khóa', desc: 'Nhấn mạnh số liệu, tên phương pháp, công nghệ và kết quả chính.' },
                  { title: 'Dừng đúng lúc', desc: 'Dừng ngắn giữa các ý để hội đồng dễ theo dõi và đặt câu hỏi.' },
                ].map((tip, index) => (
                  <motion.div
                    key={tip.title}
                    className="p-4 bg-gradient-to-br from-blue-50 to-white rounded-xl border border-blue-100"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 + index * 0.1 }}
                  >
                    <h4 className="font-bold text-gray-800 mb-1 text-sm">{tip.title}</h4>
                    <p className="text-xs text-gray-500 leading-relaxed">{tip.desc}</p>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="flex justify-between mt-8">
        <Button variant="outline" onClick={() => onNavigate('qa')}>Quay lại Q&A</Button>
        <Button variant="outline" onClick={() => onNavigate('dashboard')}>Về Dashboard</Button>
      </div>
    </div>
  );
}
