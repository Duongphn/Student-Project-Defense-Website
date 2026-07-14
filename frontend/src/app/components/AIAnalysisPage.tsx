import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Reveal, useCountUp } from '@/app/lib/motion';
import {
  Brain, FileText, Video, TrendingUp, AlertCircle,
  CheckCircle2, Lightbulb, BarChart2, Star, RefreshCw,
  Info, Mic, Camera, Eye, MessageSquare,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { EmptyState } from '@/app/components/EmptyState';
import { ErrorState } from '@/app/components/ErrorState';
import { analysisAPI } from '@/services/api';
import { SKILLS, SKILL_ORDER, verdictBand, SESSION_TYPES, getModeTheme } from '@/app/components/thesiscore/tokens';
import { ScoreRing, Chip, PrimaryButton, TCIcon } from '@/app/components/thesiscore/primitives';
import { notify } from '@/app/lib/notify';
import { fz, usePhone } from '@/app/lib/responsive';
import { withTransientRetry } from '@/app/lib/loadRetry';

function CountUp({ value, decimals, suffix }: { value: number; decimals?: number; suffix?: string }) {
  const ref = useCountUp(value, { decimals, suffix });
  return <span ref={ref}>0</span>;
}

interface AIAnalysisPageProps {
  onNavigate: (page: PageType) => void;
}

// Two-skill summary (Thuyết trình + Phản biện) shown atop a document's evaluation.
function TwoSkillSummary({ present, rebuttal, hasQA, onPractice }: { present: number; rebuttal: number; hasQA: boolean; onPractice: () => void }) {
  const items = [
    { sk: SKILLS.present, value: present, empty: present <= 0, hint: 'Tổng hợp từ phân tích tài liệu' },
    { sk: SKILLS.rebuttal, value: hasQA ? rebuttal : 0, empty: !hasQA, hint: hasQA ? 'Từ phiên luyện Q&A của bạn' : 'Chưa luyện Q&A · điểm = 0' },
  ];
  return (
    <Reveal preset="stagger" childSelector="> *" className="grid sm:grid-cols-2 gap-4 mb-6" deps={[present, rebuttal, hasQA]}>
      {SKILL_ORDER.map((id) => {
        const it = items[id === 'present' ? 0 : 1];
        const sk = it.sk;
        return (
          <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 18, borderRadius: 16, background: '#fff', border: '2px solid var(--tc-border-soft)', boxShadow: 'var(--tc-shadow-card)' }}>
            <ScoreRing value={it.empty ? 0 : it.value} max={10} size={76} ring1={sk.ring1} ring2={sk.ring2} id={`an-${id}`} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                <div style={{ width: 26, height: 26, borderRadius: 8, background: sk.soft, color: sk.accent, display: 'grid', placeItems: 'center' }}>
                  <TCIcon name={sk.icon} size={15} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>Kỹ năng {sk.name}</h3>
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--tc-text-3)', lineHeight: 1.45, margin: 0 }}>{it.hint}</p>
              {id === 'rebuttal' && !hasQA && (
                <button onClick={onPractice} className="tc-focus" style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: sk.accent, background: 'transparent', border: 0, padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  Luyện phản biện ngay<TCIcon name="arrow" size={12} />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </Reveal>
  );
}

// "Đánh giá chung cho toàn bộ" — aggregate across all documents (from /analysis/overall).
function OverallView({ overall, loading, onBack, onNavigate }: { overall: any; loading: boolean; onBack: () => void; onNavigate: (p: PageType) => void }) {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <button onClick={onBack} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: 0, color: 'var(--tc-text-3)', fontSize: 13, cursor: 'pointer', marginBottom: 14, padding: 0 }}>
        <TCIcon name="chevleft" size={15} />Về đánh giá tài liệu
      </button>
      <h1 className="text-3xl font-bold text-gray-800 mb-1">Đánh giá chung cho toàn bộ</h1>
      <p className="text-gray-500 mb-6">Tổng hợp 2 kỹ năng trên tất cả tài liệu đã phân tích</p>

      {loading ? (
        <div className="h-40 rounded-2xl bg-gray-100 animate-pulse" />
      ) : !overall || overall.documents.length === 0 ? (
        <EmptyState
          icon={<Brain className="w-7 h-7" />}
          title="Chưa có dữ liệu tổng hợp"
          description="Hãy phân tích ít nhất một tài liệu để xem đánh giá chung."
          actionLabel="Tải tài liệu lên"
          onAction={() => onNavigate('upload')}
          gradient="from-purple-500 to-indigo-600"
        />
      ) : (
        <>
          <Reveal preset="fadeUp" deps={[overall]}>
          <div style={{ borderRadius: 20, padding: 28, background: 'var(--tc-gradient-hero)', color: '#fff', position: 'relative', overflow: 'hidden', boxShadow: 'var(--tc-shadow-blue)', marginBottom: 24 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 26, flexWrap: 'wrap' }}>
              <div style={{ textAlign: 'center', flexShrink: 0 }}>
                <div style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1 }}><CountUp value={overall.overall} decimals={1} /></div>
                <div style={{ fontSize: 13, color: 'rgba(219,234,254,.9)', marginTop: 4, fontWeight: 600 }}>Đánh giá chung /10</div>
              </div>
              <div style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,.18)' }} />
              <div style={{ flex: 1, minWidth: 260 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <h3 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Mức {overall.verdict}</h3>
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: 'rgba(255,255,255,.14)' }}>
                    <TCIcon name="presentation" size={14} /><span style={{ fontSize: 13, fontWeight: 600 }}>Thuyết trình</span><strong style={{ fontSize: 14, fontWeight: 800 }}>{overall.present.avg}</strong>
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: 'rgba(255,255,255,.14)' }}>
                    <TCIcon name="message" size={14} /><span style={{ fontSize: 13, fontWeight: 600 }}>Phản biện</span><strong style={{ fontSize: 14, fontWeight: 800 }}>{overall.rebuttal.avg}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </Reveal>

          <h2 className="text-lg font-bold text-gray-800 mb-3">Đánh giá riêng từng tài liệu</h2>
          <Reveal preset="stagger" childSelector="> *" deps={[overall]} className="space-y-3">
            {overall.documents.map((d: any) => (
              <div key={d.documentId} className="flex flex-wrap items-center gap-4 p-4 bg-white rounded-xl border border-gray-100">
                <div className="flex-1 min-w-0">
                  <h4 className="font-semibold text-gray-800 truncate">{d.name}</h4>
                  <p className="text-xs text-gray-400">Đánh giá chung {d.overall}/10 · {verdictBand(d.overall)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Chip bg={SKILLS.present.soft} fg={SKILLS.present.chipFg} icon="presentation">Thuyết trình {d.present}</Chip>
                  {d.hasQAPractice
                    ? <Chip bg={SKILLS.rebuttal.soft} fg={SKILLS.rebuttal.chipFg} icon="message">Phản biện {d.rebuttal}</Chip>
                    : <Chip bg="#F3F4F6" fg="#9CA3AF" icon="message">Phản biện 0 · chưa luyện</Chip>}
                </div>
              </div>
            ))}
          </Reveal>
        </>
      )}
    </div>
  );
}

const analysisModeCopy = {
  thesis_defense: {
    tabs: ['Báo cáo', 'Nội dung', 'Phong thái'],
    weights: ['40%', '25%', '20%', '15%'],
    scaleTitle: 'Thang điểm chấm Report',
    reportTitle: 'Tiêu chí chấm điểm Luận văn (Report)',
    contentTitle: 'Tiêu chí chấm Nội dung thuyết trình',
    performanceTitle: 'Tiêu chí chấm Phong thái trình bày',
    qaTitle: 'Tiêu chí chấm Sẵn sàng phản biện',
  },
  class_presentation: {
    tabs: ['Nội dung', 'Cấu trúc trình bày', 'Slide & Phong thái'],
    weights: ['35%', '25%', '20%', '20%'],
    scaleTitle: 'Thang điểm chấm nội dung bài thuyết trình',
    reportTitle: 'Tiêu chí chấm Nội dung',
    contentTitle: 'Tiêu chí chấm Cấu trúc trình bày',
    performanceTitle: 'Tiêu chí chấm Slide & Phong thái',
    qaTitle: 'Tiêu chí chấm Hỏi đáp & phản biện',
  },
  competition: {
    tabs: ['Ý tưởng & Giải pháp', 'Kỹ năng thuyết phục', 'Slide & Phong thái'],
    weights: ['30%', '25%', '20%', '25%'],
    scaleTitle: 'Thang điểm chấm ý tưởng và giải pháp',
    reportTitle: 'Tiêu chí chấm Ý tưởng & Giải pháp',
    contentTitle: 'Tiêu chí chấm Kỹ năng thuyết phục',
    performanceTitle: 'Tiêu chí chấm Slide & Phong thái',
    qaTitle: 'Tiêu chí chấm Phản biện',
  },
} as const;

// ── Helper components ────────────────────────────────────────────────────────

// Feedback item giờ là { point, evidence }. Vẫn chấp nhận string (analysis cũ trong DB).
type FeedbackItem = string | { point?: string; evidence?: string };
function fbText(item: FeedbackItem): string {
  return typeof item === 'string' ? item : (item?.point || '');
}
function fbEvidence(item: FeedbackItem): string {
  return typeof item === 'string' ? '' : (item?.evidence || '');
}

function ScoreBar({ label, score, sublabel, note, delay = 0 }: { label: string; score: number; sublabel?: string; note?: string; delay?: number }) {
  const color = score >= 80 ? 'from-green-400 to-green-500' : score >= 65 ? 'from-blue-400 to-blue-500' : 'from-orange-400 to-orange-500';
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <div>
          <span className="font-medium text-gray-700 text-sm">{label}</span>
          {sublabel && <span className="ml-2 text-xs text-gray-400 italic">{sublabel}</span>}
        </div>
        <span className={`text-sm font-bold ${score >= 80 ? 'text-green-600' : score >= 65 ? 'text-blue-600' : 'text-orange-600'}`}>{score}/100</span>
      </div>
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full bg-gradient-to-r ${color}`}
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 0.9, delay, ease: 'easeOut' }}
        />
      </div>
      {note ? <p className="mt-1 text-xs text-gray-500 leading-snug">{note}</p> : null}
    </div>
  );
}

function PointItem({ type, text, evidence }: { type: 'success' | 'warning'; text: string; evidence?: string }) {
  const Icon = type === 'success' ? CheckCircle2 : AlertCircle;
  const style = type === 'success' ? 'bg-green-50 border-green-100 text-green-700' : 'bg-orange-50 border-orange-100 text-orange-700';
  const iconStyle = type === 'success' ? 'text-green-500' : 'text-orange-500';
  return (
    <motion.li className={`flex items-start gap-3 p-3 rounded-xl border ${style}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
      <Icon className={`w-4 h-4 ${iconStyle} flex-shrink-0 mt-0.5`} />
      <span className="text-sm leading-relaxed">
        {text}
        {evidence ? <span className="block mt-1 text-xs italic text-gray-500">Dẫn chứng: {evidence}</span> : null}
      </span>
    </motion.li>
  );
}

function SuggestionItem({ text, index }: { text: string; index: number }) {
  return (
    <motion.li
      className="flex items-start gap-3 p-3.5 bg-blue-50 rounded-xl border border-blue-100"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08 }}
    >
      <div className="w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
        <span className="text-white text-[10px] font-bold">{index + 1}</span>
      </div>
      <span className="text-sm text-gray-700 leading-relaxed">{text}</span>
    </motion.li>
  );
}

function ScaleLegend({ items }: { items: { range: string; label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((i) => (
        <span key={i.range} className={`text-xs px-2.5 py-1 rounded-full font-medium ${i.color}`}>
          {i.range} · {i.label}
        </span>
      ))}
    </div>
  );
}

function LevelPill({ level }: { level: string }) {
  const map: Record<string, string> = {
    Excellent: 'bg-green-100 text-green-700',
    Good:      'bg-blue-100 text-blue-700',
    Average:   'bg-yellow-100 text-yellow-700',
    Weak:      'bg-red-100 text-red-700',
  };
  const colorClass = map[level] || 'bg-gray-100 text-gray-700';
  return <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${colorClass}`}>{level}</span>;
}

function formatPercent(value?: number) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'N/A';
  const normalized = value > 1 ? value / 100 : value;
  return `${Math.round(Math.min(1, Math.max(0, normalized)) * 100)}%`;
}

function formatConfidence(value?: number) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'N/A';
  return `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;
}

function MetricTile({ label, value }: { label: string; value?: string | number }) {
  const displayValue = value === undefined || value === null || value === '' ? 'N/A' : value;
  return (
    <div className="p-3 rounded-xl border bg-gray-50 border-gray-200 min-h-[72px]">
      <p className="text-xs text-gray-500 mb-0.5">{label}</p>
      <p className="font-bold text-gray-800 text-sm break-words">{displayValue}</p>
    </div>
  );
}

export function AIAnalysisPage({ onNavigate }: AIAnalysisPageProps) {
  const phone = usePhone();
  const [analysisData, setAnalysisData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [isEmpty, setIsEmpty] = useState(false);
  const [view, setView] = useState<'doc' | 'overall'>('doc');
  const [overall, setOverall] = useState<any>(null);
  const [overallLoading, setOverallLoading] = useState(false);
  // Hủy retry/setState sau khi rời trang giữa lúc chờ backoff.
  const mountedRef = useRef(true);

  const openOverall = async () => {
    setView('overall');
    if (overall) return;
    setOverallLoading(true);
    try { setOverall(await analysisAPI.getOverall()); } catch { /* shown as empty */ }
    setOverallLoading(false);
  };

  const fetchAnalysis = async (isManualRefresh = false, forceLatest = false) => {
    if (isManualRefresh) setIsRefreshing(true);
    else setIsLoading(true);

    const selectedDocumentId = forceLatest ? undefined : (localStorage.getItem('analysisDocumentId') || undefined);
    try {
      // Retry backoff cho lỗi tạm thời (cold start/redeploy/DB chậm); 404 (chưa có
      // phân tích / id cũ) KHÔNG retry mà rơi xuống catch để xử lý self-heal bên dưới.
      const data = await withTransientRetry(
        () => analysisAPI.getLatest(selectedDocumentId),
        { isCancelled: () => !mountedRef.current },
      );
      setAnalysisData(data);
      setError('');
      setIsEmpty(false);
      if (isManualRefresh) notify.success('Đã làm mới phân tích');
    } catch (err: any) {
      // 404 = chưa có phân tích nào (empty hợp lệ); các lỗi khác là lỗi fetch thật cần nút thử lại.
      if (err?.status === 404) {
        if (selectedDocumentId && !forceLatest) {
          // Filter trỏ tới tài liệu đã bị xóa (analysisDocumentId cũ) → bỏ filter và thử lại
          // đúng 1 lần với bản mới nhất thay vì báo sai "chưa có phân tích nào".
          localStorage.removeItem('analysisDocumentId');
          await fetchAnalysis(isManualRefresh, true);
          return;
        }
        setIsEmpty(true);
        setError('');
      } else {
        setError(err.message || 'Không thể tải kết quả phân tích');
      }
      if (isManualRefresh) notify.error(err, 'Không thể tải kết quả phân tích');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    fetchAnalysis();
    return () => { mountedRef.current = false; };
  }, []);

  const handleRefresh = async () => {
    await fetchAnalysis(true);
  };

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          <div className="h-8 w-64 bg-gray-200 rounded-lg animate-pulse" />
          <div className="grid md:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="bg-white rounded-2xl border border-gray-100 p-6">
                <div className="h-4 w-24 bg-gray-200 rounded animate-pulse mb-3" />
                <div className="h-10 w-16 bg-gray-100 rounded-lg animate-pulse mb-4" />
                <div className="h-2.5 bg-gray-100 rounded-full animate-pulse" />
              </div>
            ))}
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-6">
            <div className="h-5 w-40 bg-gray-200 rounded animate-pulse mb-4" />
            <div className="space-y-3">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-3 bg-gray-100 rounded animate-pulse" style={{ width: `${90 - i * 10}%` }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'overall') {
    return <OverallView overall={overall} loading={overallLoading} onBack={() => setView('doc')} onNavigate={onNavigate} />;
  }

  if (isEmpty && !analysisData) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <EmptyState
          icon={<Brain className="w-7 h-7" />}
          title="Chưa có kết quả phân tích"
          description="Hãy tải tài liệu lên trước để AI phân tích và cho nhận xét chi tiết về bài thuyết trình của bạn."
          actionLabel="Tải tài liệu lên"
          onAction={() => onNavigate('upload')}
          gradient="from-purple-500 to-indigo-600"
        />
      </div>
    );
  }

  if (error && !analysisData) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <ErrorState onRetry={() => fetchAnalysis()} message={error} minHeight={320} />
      </div>
    );
  }

  if (!analysisData) return null;

  const { overallScore, report, content, performance, qa, qaScore, previousScore, extraction, selfCheck, documentId } = analysisData;
  const goPracticeQA = () => {
    if (documentId) localStorage.setItem('qaPreselectDocumentId', documentId);
    onNavigate('qa');
  };
  // Bảo vệ thử (trả lời bằng giọng) — chọn sẵn đúng tài liệu đang xem phân tích.
  const goDefense = () => {
    if (documentId) localStorage.setItem('defensePreselectDocumentId', documentId);
    onNavigate('defense');
  };
  const presentScore = analysisData.presentScore ?? 0;
  const rebuttalScore = analysisData.rebuttalScore ?? 0;
  const hasQAPractice = analysisData.hasQAPractice ?? false;
  const mode = analysisData.presentationMode || 'thesis_defense';
  const modeCopy = analysisModeCopy[mode as keyof typeof analysisModeCopy] || analysisModeCopy.thesis_defense;
  const sessionType = SESSION_TYPES[mode as keyof typeof SESSION_TYPES] || SESSION_TYPES.thesis_defense;
  const docTheme = getModeTheme(mode);
  const docName = analysisData.documentName || analysisData.document?.name || '';
  const improvement = previousScore ? (overallScore - previousScore).toFixed(1) : '0';
  const mediaAnalysis = performance?.mediaAnalysis;
  const mediaWarnings: string[] = mediaAnalysis?.warnings || [];

  const weightedCategories = [
    { name: modeCopy.tabs[0], score: report.score, weight: modeCopy.weights[0] },
    { name: modeCopy.tabs[1], score: content.score, weight: modeCopy.weights[1] },
    { name: modeCopy.tabs[2], score: performance.score, weight: modeCopy.weights[2] },
    { name: 'Q&A', score: qaScore, weight: modeCopy.weights[3] },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header — ThesisCore prototype style */}
      <button onClick={() => onNavigate('dashboard')} className="tc-focus" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: 0, color: 'var(--tc-text-3)', fontSize: 13, cursor: 'pointer', marginBottom: 14, padding: 0, fontFamily: 'inherit' }}>
        <TCIcon name="chevleft" size={15} />Quay về bảng điều khiển
      </button>
      <div style={{ display: 'flex', flexDirection: phone ? 'column' : 'row', alignItems: phone ? 'stretch' : 'flex-start', justifyContent: 'space-between', gap: phone ? 14 : 20, marginBottom: 22 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 0 }}>
          <div style={{ width: 48, height: 48, borderRadius: 14, background: docTheme.gradient, display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0 }}>
            <TCIcon name="brain" size={22} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: fz.h2, fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>Nhận xét tài liệu</h1>
              <Chip bg={docTheme.chipBg} fg={docTheme.chipFg} icon={sessionType.icon}>{sessionType.name}</Chip>
            </div>
            <p style={{ fontSize: 13, color: 'var(--tc-text-4)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {docName ? `${docName} · ` : ''}Đánh giá trên 2 kỹ năng: thuyết trình & phản biện
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, width: phone ? '100%' : undefined }}>
          <motion.button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center justify-center gap-2 px-3.5 py-2 border border-gray-200 rounded-xl hover:bg-gray-50 text-sm text-gray-600 transition-colors disabled:opacity-60 disabled:cursor-not-allowed max-md:min-h-[44px]"
            style={phone ? { flex: 1 } : undefined}
            whileTap={{ scale: 0.96 }}
          >
            <motion.div animate={isRefreshing ? { rotate: 360 } : {}} transition={{ duration: 0.8, repeat: isRefreshing ? Infinity : 0, ease: 'linear' }}>
              <RefreshCw size={15} />
            </motion.div>
            {isRefreshing ? 'Đang tải lại...' : 'Làm mới'}
          </motion.button>
          <PrimaryButton onClick={goPracticeQA} gradient="linear-gradient(135deg,#7C3AED,#DB2777)" glow="0 10px 22px -8px rgba(124,58,237,.4)" icon="message" style={phone ? { flex: 1 } : undefined}>
            Luyện phản biện
          </PrimaryButton>
          <PrimaryButton onClick={goDefense} gradient="linear-gradient(135deg,#2563EB,#7C3AED)" glow="0 10px 22px -8px rgba(37,99,235,.4)" icon="mic" style={phone ? { flex: 1 } : undefined}>
            Thực hành Q&A
          </PrimaryButton>
        </div>
      </div>

      {/* View toggle: this document vs overall-across-all */}
      <div className="inline-flex p-1 bg-gray-100 rounded-xl gap-1 mb-6">
        <button onClick={() => setView('doc')} className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all tc-focus ${view === 'doc' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}>Tài liệu này</button>
        <button onClick={openOverall} className="px-4 py-2 rounded-lg text-sm font-semibold text-gray-500 hover:text-gray-700 transition-all tc-focus">Đánh giá chung toàn bộ</button>
      </div>

      {/* Two-skill summary for this document */}
      <Reveal preset="fadeUp" deps={[analysisData]}>
        <TwoSkillSummary present={presentScore} rebuttal={rebuttalScore} hasQA={hasQAPractice} onPractice={goPracticeQA} />
      </Reveal>

      <h2 className="text-sm font-bold uppercase tracking-wide text-gray-400 mb-3">Chi tiết phân tích tài liệu</h2>

      {/* Overall Score Banner */}
      <motion.div
        className="relative overflow-hidden bg-gradient-to-r from-blue-600 to-purple-700 rounded-2xl p-6 md:p-8 mb-3 shadow-lg"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="absolute right-0 top-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/4" />

        <div className="relative flex flex-col sm:flex-row items-start sm:items-center gap-6">
          {/* Big score ring */}
          <div className="flex items-center gap-5">
            <div className="relative">
              <svg width="96" height="96" className="-rotate-90">
                <circle cx="48" cy="48" r="38" stroke="rgba(255,255,255,0.15)" strokeWidth="8" fill="none" />
                <motion.circle
                  cx="48" cy="48" r="38"
                  stroke="white" strokeWidth="8" fill="none"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 38}
                  initial={{ strokeDashoffset: 2 * Math.PI * 38 }}
                  animate={{ strokeDashoffset: 2 * Math.PI * 38 * (1 - overallScore / 10) }}
                  transition={{ duration: 1.5, ease: 'easeOut', delay: 0.2 }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                <span className="text-3xl font-bold">{overallScore}</span>
                <span className="text-white/70 text-xs">/10</span>
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">Điểm tổng quan</h2>
              <p className="text-blue-100 mb-1">Bài bảo vệ đạt mức <strong className="text-white">{verdictBand(overallScore)}</strong></p>
              <p className="text-white/60 text-xs mb-2">
                Gồm {modeCopy.weights[3]} điểm Q&A do AI ước lượng từ tài liệu — khác với điểm Phản biện thực tế từ luyện Q&A.
              </p>
              {previousScore && (
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-green-300" />
                  <span className="text-sm text-green-300 font-medium">Cải thiện +{improvement} so với lần trước</span>
                </div>
              )}
            </div>
          </div>

          {/* Weighted category mini scores */}
          <div className="sm:ml-auto grid grid-cols-2 sm:flex sm:flex-row gap-3 sm:gap-4">
            {weightedCategories.map((cat) => (
              <div key={cat.name} className="text-center">
                <div className="relative inline-block">
                  <svg width="56" height="56" className="-rotate-90">
                    <circle cx="28" cy="28" r="22" stroke="rgba(255,255,255,0.2)" strokeWidth="5" fill="none" />
                    <motion.circle
                      cx="28" cy="28" r="22"
                      stroke="rgba(255,255,255,0.85)" strokeWidth="5" fill="none"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 22}
                      initial={{ strokeDashoffset: 2 * Math.PI * 22 }}
                      animate={{ strokeDashoffset: 2 * Math.PI * 22 * (1 - (cat.score || 0) / 100) }}
                      transition={{ duration: 1.2, ease: 'easeOut', delay: 0.4 }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-white text-xs font-bold">{cat.score || 0}</div>
                </div>
                <p className="text-white/80 text-xs mt-0.5">{cat.name}</p>
                <p className="text-white/50 text-[10px]">{cat.weight}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Disclaimer banner */}
      <motion.div
        className="flex items-center gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 mb-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
      >
        <Info className="w-4 h-4 text-amber-500 flex-shrink-0" />
        <p className="text-sm text-amber-700">
          <span className="font-semibold">Lưu ý:</span> Kết quả được phân tích và đánh giá tự động bằng hệ thống AI. Điểm số chỉ mang tính chất tham khảo.
        </p>
      </motion.div>

      {/* ── 4 Tabs ──────────────────────────────────────────────────────────── */}
      {extraction && (
        <motion.div
          className="bg-white border border-gray-200 rounded-xl px-4 py-3 mb-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-gray-700">
                  Nguồn phân tích: {extraction.sourceType?.toUpperCase?.() || 'N/A'}
                  {typeof extraction.pagesOrSlides === 'number' && extraction.pagesOrSlides > 0 ? ` · ${extraction.pagesOrSlides} trang/slide` : ''}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  AI đang đánh giá dựa trên text trích xuất từ file upload.
                </p>
              </div>
            </div>
            {extraction.warnings?.length > 0 && (
              <div className="sm:max-w-xl space-y-1">
                {extraction.warnings.map((warning: string, index: number) => (
                  <p key={index} className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1">
                    {warning}
                  </p>
                ))}
              </div>
            )}
          </div>
          {extraction.truncated && (
            <div className="mt-2 flex items-start gap-2 px-3 py-2 rounded-lg bg-orange-50 border border-orange-100">
              <AlertCircle className="w-4 h-4 text-orange-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-orange-700">
                Tài liệu dài ({extraction.totalChars?.toLocaleString?.() || '?'} ký tự). AI chỉ đọc 150,000 ký tự đầu, kết quả có thể chưa bao quát phần cuối.
              </p>
            </div>
          )}
        </motion.div>
      )}

      <Tabs defaultValue="report" className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto sm:h-12 gap-1">
          <TabsTrigger value="report"  className="flex items-center gap-1.5 text-xs sm:text-sm max-md:min-h-[44px]">
            <FileText className="w-4 h-4 hidden sm:block" /> {modeCopy.tabs[0]}
          </TabsTrigger>
          <TabsTrigger value="content" className="flex items-center gap-1.5 text-xs sm:text-sm max-md:min-h-[44px]">
            <Brain className="w-4 h-4 hidden sm:block" /> {modeCopy.tabs[1]}
          </TabsTrigger>
          <TabsTrigger value="perf"    className="flex items-center gap-1.5 text-xs sm:text-sm max-md:min-h-[44px]">
            <Video className="w-4 h-4 hidden sm:block" /> {modeCopy.tabs[2]}
          </TabsTrigger>
          <TabsTrigger value="qa"      className="flex items-center gap-1.5 text-xs sm:text-sm max-md:min-h-[44px]">
            <MessageSquare className="w-4 h-4 hidden sm:block" /> Phản biện
          </TabsTrigger>
        </TabsList>

        {/* ══ 1. BÁO CÁO / REPORT ══════════════════════════════════════════ */}
        <TabsContent value="report" className="space-y-5">
          {/* Score scale */}
          <Card className="border-blue-100 bg-blue-50/40">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2 mb-3">
                <Star className="w-4 h-4 text-blue-600" />
                <span className="text-sm font-semibold text-gray-700">{modeCopy.scaleTitle}</span>
              </div>
              <ScaleLegend items={[
                { range: '9–10', label: 'Strong academic research', color: 'bg-green-100 text-green-700'    },
                { range: '7–8',  label: 'Good but minor issues',    color: 'bg-blue-100 text-blue-700'      },
                { range: '5–6',  label: 'Basic but weak analysis',  color: 'bg-yellow-100 text-yellow-700'  },
                { range: '<5',   label: 'Major problems',           color: 'bg-red-100 text-red-700'        },
              ]} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-blue-600" />
                {modeCopy.reportTitle}
              </CardTitle>
              <CardDescription>AI phân tích nội dung học thuật bằng LLM + NLP – trọng số 40% tổng điểm</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {report?.criteria?.map((c: any, index: number) => (
                <ScoreBar key={index} label={c.name} sublabel={c.sublabel} score={c.score} note={c.reasoning} delay={index * 0.07} />
              ))}
            </CardContent>
          </Card>

          <div className="grid md:grid-cols-2 gap-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 className="w-5 h-5 text-green-600" /> Điểm mạnh</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {report?.strengths?.length > 0 ? (
                    report.strengths.map((item: FeedbackItem, index: number) => (
                      <PointItem key={index} type="success" text={fbText(item)} evidence={fbEvidence(item)} />
                    ))
                  ) : (
                    <span className="text-sm text-gray-500">Không có dữ liệu</span>
                  )}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><AlertCircle className="w-5 h-5 text-orange-600" /> Cần cải thiện</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {report?.improvements?.length > 0 ? (
                    report.improvements.map((item: FeedbackItem, index: number) => (
                      <PointItem key={index} type="warning" text={fbText(item)} evidence={fbEvidence(item)} />
                    ))
                  ) : (
                    <span className="text-sm text-gray-500">Không có dữ liệu</span>
                  )}
                </ul>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base"><Lightbulb className="w-5 h-5 text-blue-600" /> Gợi ý cải thiện từ AI</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5">
                {report?.suggestions?.length > 0 ? (
                  report.suggestions.map((item: FeedbackItem, index: number) => (
                    <SuggestionItem key={index} text={fbText(item)} index={index} />
                  ))
                ) : (
                  <span className="text-sm text-gray-500">Không có dữ liệu</span>
                )}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ══ 2. NỘI DUNG THUYẾT TRÌNH ════════════════════════════════════ */}
        <TabsContent value="content" className="space-y-5">
          {/* Level legend */}
          <Card className="border-purple-100 bg-purple-50/40">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2 mb-3">
                <Star className="w-4 h-4 text-purple-600" />
                <span className="text-sm font-semibold text-gray-700">Thang đánh giá Content của Presentation</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <LevelPill level="Excellent" /><span className="text-xs text-gray-500 mr-3">clear, logical, academic</span>
                <LevelPill level="Good"      /><span className="text-xs text-gray-500 mr-3">understandable but limited depth</span>
                <LevelPill level="Average"   /><span className="text-xs text-gray-500 mr-3">simple explanation</span>
                <LevelPill level="Weak"      /><span className="text-xs text-gray-500">vague or off-topic</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-purple-600" />
                {modeCopy.contentTitle}
              </CardTitle>
              <CardDescription>AI sử dụng NLP, semantic analysis, discourse structure – trọng số 25% tổng điểm</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {content?.criteria?.map((c: any, index: number) => (
                <ScoreBar key={index} label={c.name} sublabel={c.sublabel} score={c.score} note={c.reasoning} delay={index * 0.1} />
              ))}
            </CardContent>
          </Card>

          {/* Level assessment per criterion */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Đánh giá mức độ theo tiêu chí</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                {content?.criteria?.map((item: any, i: number) => (
                  <motion.div
                    key={i}
                    className="p-3 bg-gray-50 rounded-xl border border-gray-100"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06 }}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold text-gray-700">{item.name}</span>
                      {item.level && <LevelPill level={item.level} />}
                    </div>
                    {item.note && <p className="text-xs text-gray-500 leading-relaxed">{item.note}</p>}
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid md:grid-cols-2 gap-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 className="w-5 h-5 text-green-600" /> Điểm mạnh</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {content?.strengths?.length > 0 ? (
                    content.strengths.map((item: FeedbackItem, index: number) => (
                      <PointItem key={index} type="success" text={fbText(item)} evidence={fbEvidence(item)} />
                    ))
                  ) : (
                    <span className="text-sm text-gray-500">Không có dữ liệu</span>
                  )}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><Lightbulb className="w-5 h-5 text-blue-600" /> Gợi ý cải thiện</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {content?.suggestions?.length > 0 ? (
                    content.suggestions.map((item: FeedbackItem, index: number) => (
                      <SuggestionItem key={index} text={fbText(item)} index={index} />
                    ))
                  ) : (
                    <span className="text-sm text-gray-500">Không có dữ liệu</span>
                  )}
                </ul>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ══ 3. PHONG THÁI TRÌNH BÀY ══════════════════════════════════════ */}
        <TabsContent value="perf" className="space-y-5">
          {performance?.skipped && (
            <Card className="border-amber-200 bg-amber-50/50">
              <CardContent className="pt-4 pb-4">
                <div className="flex items-start gap-3">
                  <Info className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-amber-800 mb-1">
                      Bạn chưa upload video, phần Phong thái không được tính điểm.
                    </p>
                    <p className="text-xs text-amber-700">
                      Điểm tổng (Overall) đã được tái phân bổ trọng số sang Báo cáo, Nội dung và Q&A. Để được đánh giá phong thái trình bày (giọng nói, body language, eye contact), hãy upload thêm video bài thuyết trình.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
          <div className="grid md:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart2 className="w-5 h-5 text-indigo-600" />
                  {modeCopy.performanceTitle}
                </CardTitle>
                <CardDescription>AI đo bằng Speech Recognition, Webcam Analysis, Gaze Tracking – trọng số 20%</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {performance?.criteria?.map((c: any, index: number) => (
                  <ScoreBar key={index} label={c.name} sublabel={c.sublabel} score={c.score} note={c.reasoning} delay={index * 0.1} />
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Chỉ số AI đo lường</CardTitle>
                <CardDescription>Phân tích bằng AI Computer Vision & Speech</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Speaking speed',      value: performance?.metrics?.speakingSpeed || 'N/A' },
                    { label: 'Pause rate',          value: performance?.metrics?.pauseRate || 'N/A' },
                    { label: 'Filler words',        value: performance?.metrics?.fillerWords || 'N/A' },
                    { label: 'Pronunciation',       value: performance?.metrics?.pronunciation || 'N/A' },
                    { label: 'Body language',       value: performance?.metrics?.bodyLanguage || 'N/A' },
                    { label: 'Voice variation',     value: performance?.metrics?.voiceVariation || 'N/A' },
                    { label: 'Eye contact estimate', value: performance?.metrics?.eyeContact || 'N/A' },
                    { label: 'Lighting quality',     value: performance?.metrics?.lightingQuality || 'N/A' },
                  ].map((stat) => (
                    <MetricTile key={stat.label} label={stat.label} value={stat.value} />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {mediaAnalysis && (
            <div className="grid lg:grid-cols-3 gap-5">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Mic className="w-5 h-5 text-blue-600" />
                    Speech recognition
                  </CardTitle>
                  <CardDescription>
                    Language: {mediaAnalysis.languageDetected || 'unknown'} · Confidence: {formatConfidence(mediaAnalysis.transcriptConfidence)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <MetricTile label="Speed" value={mediaAnalysis.speech?.speakingSpeedWpm ? `${Math.round(mediaAnalysis.speech.speakingSpeedWpm)} WPM` : 'N/A'} />
                    <MetricTile label="Filler count" value={mediaAnalysis.speech?.fillerWordCount ?? 'N/A'} />
                    <MetricTile label="Pause rate" value={mediaAnalysis.speech?.pauseRate || 'N/A'} />
                    <MetricTile label="Voice variation" value={mediaAnalysis.speech?.voiceVariationComment || 'N/A'} />
                  </div>
                  {(mediaAnalysis.transcriptSummary || mediaAnalysis.transcript) && (
                    <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3">
                      <p className="text-xs font-semibold text-blue-700 mb-1">Transcript summary</p>
                      <p className="text-sm text-gray-700 leading-relaxed">
                        {mediaAnalysis.transcriptSummary || mediaAnalysis.transcript?.slice(0, 280)}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Camera className="w-5 h-5 text-indigo-600" />
                    Webcam-style visual analysis
                  </CardTitle>
                  <CardDescription>Estimates from uploaded video frames</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3">
                    <MetricTile label="Face presence" value={formatPercent(mediaAnalysis.visual?.facePresenceRate)} />
                    <MetricTile label="Posture stability" value={mediaAnalysis.visual?.postureStability || 'N/A'} />
                    <MetricTile label="Gesture level" value={mediaAnalysis.visual?.gestureLevel || 'N/A'} />
                    <MetricTile label="Lighting" value={mediaAnalysis.visual?.lightingQuality || 'N/A'} />
                  </div>
                  {mediaAnalysis.visual?.bodyLanguageComment && (
                    <p className="text-sm text-gray-600 leading-relaxed mt-3">{mediaAnalysis.visual.bodyLanguageComment}</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Eye className="w-5 h-5 text-purple-600" />
                    Gaze / attention estimate
                  </CardTitle>
                  <CardDescription>Approximate eye contact, not biometric precision</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <MetricTile label="Eye contact" value={formatPercent(mediaAnalysis.gaze?.eyeContactRate)} />
                    <MetricTile label="Look-away events" value={mediaAnalysis.gaze?.lookAwayEvents ?? 'N/A'} />
                    <MetricTile label="Consistency" value={mediaAnalysis.gaze?.attentionConsistency || 'N/A'} />
                    <MetricTile label="Confidence" value={formatConfidence(mediaAnalysis.gaze?.confidence)} />
                  </div>
                  {(mediaAnalysis.gaze?.limitations?.length || 0) > 0 && (
                    <div className="space-y-1">
                      {mediaAnalysis.gaze.limitations.map((item: string, index: number) => (
                        <p key={index} className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1">{item}</p>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {mediaWarnings.length > 0 && (
            <Card className="border-amber-200 bg-amber-50/50">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertCircle className="w-5 h-5 text-amber-600" />
                  Media analysis warnings
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {mediaWarnings.map((warning, index) => (
                  <p key={index} className="text-sm text-amber-800 bg-white/70 border border-amber-100 rounded-lg px-3 py-2">
                    {warning}
                  </p>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="grid md:grid-cols-2 gap-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 className="w-5 h-5 text-green-600" /> Điểm mạnh</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {performance?.strengths?.length > 0 ? (
                    performance.strengths.map((item: FeedbackItem, index: number) => (
                      <PointItem key={index} type="success" text={fbText(item)} evidence={fbEvidence(item)} />
                    ))
                  ) : (
                    <span className="text-sm text-gray-500">Không có dữ liệu</span>
                  )}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><Lightbulb className="w-5 h-5 text-blue-600" /> Gợi ý cải thiện</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {performance?.suggestions?.length > 0 ? (
                    performance.suggestions.map((item: FeedbackItem, index: number) => (
                      <SuggestionItem key={index} text={fbText(item)} index={index} />
                    ))
                  ) : (
                    <span className="text-sm text-gray-500">Không có dữ liệu</span>
                  )}
                </ul>
              </CardContent>
            </Card>
          </div>

          {performance?.overallComment && (
            <Card className="bg-gradient-to-br from-indigo-50 to-blue-50 border-indigo-100">
              <CardContent className="pt-6">
                <div className="flex items-center gap-3 mb-4">
                  <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                  <h3 className="font-bold text-gray-800">Nhận xét tổng thể từ Giám khảo Hội Đồng AI</h3>
                </div>
                <p className="text-gray-700 leading-relaxed text-sm">
                  {performance.overallComment}
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ══ 4. PHẢN BIỆN / Q&A ═══════════════════════════════════════════ */}
        <TabsContent value="qa" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-purple-600" />
                {modeCopy.qaTitle}
              </CardTitle>
              <CardDescription>
                AI đánh giá mức độ tài liệu sẵn sàng cho câu hỏi phản biện – trọng số {modeCopy.weights[3]}.
                Điểm Q&A: <span className="font-semibold text-purple-600">{qaScore}/100</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {qa?.criteria?.length > 0 ? (
                qa.criteria.map((c: any, index: number) => (
                  <ScoreBar key={index} label={c.name} sublabel={c.sublabel} score={c.score} note={c.reasoning} delay={index * 0.1} />
                ))
              ) : (
                <p className="text-sm text-gray-500">
                  Phân tích này chưa có chi tiết tiêu chí phản biện. Hãy chạy lại phân tích tài liệu ở trang Tải lên để xem breakdown.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-50 to-pink-50 border-purple-100">
            <CardContent className="pt-6">
              <div className="flex items-start gap-3">
                <MessageSquare className="w-5 h-5 text-purple-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-gray-800 mb-1">Đây là điểm phản biện ước lượng từ tài liệu.</p>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Điểm "Phản biện" thực tế đến từ việc bạn luyện Q&A. Bấm "Luyện Q&A" để AI đặt câu hỏi và chấm câu trả lời của bạn.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

      </Tabs>

      {/* Self-audit của AI (kín đáo, minh bạch) */}
      {selfCheck && (
        <details className="mt-6 rounded-xl border border-gray-100 bg-gray-50/60 px-4 py-3">
          <summary className="cursor-pointer text-xs font-medium text-gray-500 select-none">
            AI tự kiểm tra (self-check)
          </summary>
          <p className="mt-2 text-xs text-gray-500 leading-relaxed whitespace-pre-line">{selfCheck}</p>
        </details>
      )}

      {/* Actions */}
      <div className="flex flex-col sm:flex-row sm:justify-between gap-3 mt-6">
        <Button variant="outline" onClick={() => onNavigate('upload')} className="max-md:min-h-[44px]">← Tải tài liệu</Button>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => onNavigate('english')} className="max-md:min-h-[44px]">Học tiếng Anh</Button>
          <Button variant="outline" onClick={goPracticeQA} className="max-md:min-h-[44px]">Luyện Q&A</Button>
          <Button onClick={() => onNavigate('dashboard')} className="bg-gradient-to-r from-blue-600 to-purple-600 max-md:min-h-[44px]">
            Về Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
