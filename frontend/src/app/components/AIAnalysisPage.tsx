import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Brain, FileText, Video, TrendingUp, AlertCircle,
  CheckCircle2, Lightbulb, BarChart2, Star, RefreshCw,
  Info, Mic, Camera, Eye,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { EmptyState } from '@/app/components/EmptyState';
import { analysisAPI } from '@/services/api';

interface AIAnalysisPageProps {
  onNavigate: (page: PageType) => void;
}

const analysisModeCopy = {
  thesis_defense: {
    tabs: ['Báo cáo', 'Nội dung', 'Phong thái'],
    weights: ['40%', '25%', '20%', '15%'],
    scaleTitle: 'Thang điểm chấm Report',
    reportTitle: 'Tiêu chí chấm điểm Luận văn (Report)',
    contentTitle: 'Tiêu chí chấm Nội dung thuyết trình',
    performanceTitle: 'Tiêu chí chấm Phong thái trình bày',
  },
  class_presentation: {
    tabs: ['Nội dung', 'Cấu trúc trình bày', 'Slide & Phong thái'],
    weights: ['35%', '25%', '20%', '20%'],
    scaleTitle: 'Thang điểm chấm nội dung bài thuyết trình',
    reportTitle: 'Tiêu chí chấm Nội dung',
    contentTitle: 'Tiêu chí chấm Cấu trúc trình bày',
    performanceTitle: 'Tiêu chí chấm Slide & Phong thái',
  },
  competition: {
    tabs: ['Ý tưởng & Giải pháp', 'Kỹ năng thuyết phục', 'Slide & Phong thái'],
    weights: ['30%', '25%', '20%', '25%'],
    scaleTitle: 'Thang điểm chấm ý tưởng và giải pháp',
    reportTitle: 'Tiêu chí chấm Ý tưởng & Giải pháp',
    contentTitle: 'Tiêu chí chấm Kỹ năng thuyết phục',
    performanceTitle: 'Tiêu chí chấm Slide & Phong thái',
  },
} as const;

// ── Helper components ────────────────────────────────────────────────────────
function ScoreBar({ label, score, sublabel, delay = 0 }: { label: string; score: number; sublabel?: string; delay?: number }) {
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
    </div>
  );
}

function PointItem({ type, text }: { type: 'success' | 'warning'; text: string }) {
  const Icon = type === 'success' ? CheckCircle2 : AlertCircle;
  const style = type === 'success' ? 'bg-green-50 border-green-100 text-green-700' : 'bg-orange-50 border-orange-100 text-orange-700';
  const iconStyle = type === 'success' ? 'text-green-500' : 'text-orange-500';
  return (
    <motion.li className={`flex items-start gap-3 p-3 rounded-xl border ${style}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
      <Icon className={`w-4 h-4 ${iconStyle} flex-shrink-0 mt-0.5`} />
      <span className="text-sm leading-relaxed">{text}</span>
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
          {i.range} — {i.label}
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
  const [analysisData, setAnalysisData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchAnalysis = async (isManualRefresh = false) => {
    if (isManualRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    
    try {
      const selectedDocumentId = localStorage.getItem('analysisDocumentId') || undefined;
      const data = await analysisAPI.getLatest(selectedDocumentId);
      setAnalysisData(data);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Không thể tải kết quả phân tích');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAnalysis();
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

  if (error || !analysisData) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <EmptyState
          icon={<Brain className="w-7 h-7" />}
          title={error ? 'Không thể tải kết quả' : 'Chưa có kết quả phân tích'}
          description={error || 'Hãy tải tài liệu lên trước để AI phân tích và cho nhận xét chi tiết về bài thuyết trình của bạn.'}
          actionLabel="Tải tài liệu lên"
          onAction={() => onNavigate('upload')}
          gradient="from-purple-500 to-indigo-600"
        />
      </div>
    );
  }

  const { overallScore, report, content, performance, qaScore, previousScore, extraction } = analysisData;
  const mode = analysisData.presentationMode || 'thesis_defense';
  const modeCopy = analysisModeCopy[mode as keyof typeof analysisModeCopy] || analysisModeCopy.thesis_defense;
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
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 mb-1">AI Phân tích & Chấm điểm</h1>
          <p className="text-gray-500">Đánh giá toàn diện theo 4 nhóm tiêu chí chuyên sâu</p>
        </div>
        <motion.button
          onClick={handleRefresh}
          className="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-xl hover:bg-gray-50 text-sm text-gray-600 transition-colors"
          whileTap={{ scale: 0.96 }}
        >
          <motion.div animate={isRefreshing ? { rotate: 360 } : {}} transition={{ duration: 0.8, repeat: isRefreshing ? Infinity : 0, ease: 'linear' }}>
            <RefreshCw size={15} />
          </motion.div>
          {isRefreshing ? 'Đang phân tích...' : 'Phân tích lại'}
        </motion.button>
      </div>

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
              <p className="text-blue-100 mb-2">Bài bảo vệ đạt mức <strong className="text-white">{overallScore >= 8 ? 'Xuất sắc' : overallScore >= 6.5 ? 'Khá' : overallScore >= 5 ? 'Trung bình' : 'Yếu'}</strong></p>
              {previousScore && (
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-green-300" />
                  <span className="text-sm text-green-300 font-medium">Cải thiện +{improvement} so với lần trước</span>
                </div>
              )}
            </div>
          </div>

          {/* Weighted category mini scores */}
          <div className="sm:ml-auto grid grid-cols-4 sm:flex sm:flex-row gap-3 sm:gap-4">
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
                Tài liệu dài ({extraction.totalChars?.toLocaleString?.() || '?'} ký tự) — AI chỉ đọc 150,000 ký tự đầu. Kết quả có thể chưa bao quát phần cuối.
              </p>
            </div>
          )}
        </motion.div>
      )}

      <Tabs defaultValue="report" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 h-12">
          <TabsTrigger value="report"  className="flex items-center gap-1.5 text-xs sm:text-sm">
            <FileText className="w-4 h-4 hidden sm:block" /> {modeCopy.tabs[0]}
          </TabsTrigger>
          <TabsTrigger value="content" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <Brain className="w-4 h-4 hidden sm:block" /> {modeCopy.tabs[1]}
          </TabsTrigger>
          <TabsTrigger value="perf"    className="flex items-center gap-1.5 text-xs sm:text-sm">
            <Video className="w-4 h-4 hidden sm:block" /> {modeCopy.tabs[2]}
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
                <ScoreBar key={index} label={c.name} sublabel={c.sublabel} score={c.score} delay={index * 0.07} />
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
                    report.strengths.map((str: string, index: number) => (
                      <PointItem key={index} type="success" text={str} />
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
                    report.improvements.map((imp: string, index: number) => (
                      <PointItem key={index} type="warning" text={imp} />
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
                  report.suggestions.map((sug: string, index: number) => (
                    <SuggestionItem key={index} text={sug} index={index} />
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
                <ScoreBar key={index} label={c.name} sublabel={c.sublabel} score={c.score} delay={index * 0.1} />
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
                    content.strengths.map((str: string, index: number) => (
                      <PointItem key={index} type="success" text={str} />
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
                    content.suggestions.map((sug: string, index: number) => (
                      <SuggestionItem key={index} text={sug} index={index} />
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
                      Bạn chưa upload video — phần Phong thái không được tính điểm.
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
                  <ScoreBar key={index} label={c.name} sublabel={c.sublabel} score={c.score} delay={index * 0.1} />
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
                    performance.strengths.map((str: string, index: number) => (
                      <PointItem key={index} type="success" text={str} />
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
                    performance.suggestions.map((sug: string, index: number) => (
                      <SuggestionItem key={index} text={sug} index={index} />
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

      </Tabs>

      {/* Weighted summary */}
      <motion.div
        className="mt-8 bg-gradient-to-r from-gray-50 to-blue-50/50 border border-gray-200 rounded-2xl p-5"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <div className="flex items-center gap-2 mb-4">
          <BarChart2 className="w-5 h-5 text-blue-600" />
          <h3 className="font-bold text-gray-800">Tổng hợp điểm theo trọng số AI</h3>
        </div>
        <div className="grid sm:grid-cols-4 gap-3 mb-4">
          {weightedCategories.map((cat) => (
            <div key={cat.name} className={`rounded-xl border p-3 ${
              cat.name === 'Báo cáo' ? 'border-blue-200 bg-blue-50' : 
              cat.name === 'Nội dung' ? 'border-purple-200 bg-purple-50' : 
              cat.name === 'Phong thái' ? 'border-indigo-200 bg-indigo-50' : 'border-green-200 bg-green-50'
            }`}>
              <p className="text-xs text-gray-600 mb-1">{cat.name}</p>
              <div className="flex items-end justify-between">
                <span className="text-xl font-bold text-gray-800">{cat.score || 0}<span className="text-xs text-gray-400">/100</span></span>
                <span className="text-xs font-semibold text-gray-500 bg-white/70 px-2 py-0.5 rounded-full">{cat.weight}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-200 mb-3">
          <span className="font-semibold text-gray-700">Điểm tổng (có trọng số)</span>
          <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">{overallScore}/10</span>
        </div>
      </motion.div>

      {/* Actions */}
      <div className="flex justify-between mt-6">
        <Button variant="outline" onClick={() => onNavigate('upload')}>← Tải tài liệu</Button>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => onNavigate('english')}>Học tiếng Anh</Button>
          <Button variant="outline" onClick={() => onNavigate('qa')}>Luyện Q&A</Button>
          <Button onClick={() => onNavigate('dashboard')} className="bg-gradient-to-r from-blue-600 to-purple-600">
            Về Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
