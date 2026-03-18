import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Brain, FileText, Video, TrendingUp, AlertCircle,
  CheckCircle2, Lightbulb, BarChart2, Star, RefreshCw,
  Info,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';

interface AIAnalysisPageProps {
  onNavigate: (page: PageType) => void;
}

// Weighted overall: Report 40% + Content 25% + Performance 20% + QA 15%
const reportScore  = 85;  // avg of 9,8,9,7,8,8,10,9,8 → 8.5/10
const contentScore = 81;  // Excellent×3, Good×2, Average×1
const perfScore    = 79;  // pronunciation 85, fluency 82, confidence 80, filler 65, body+eye 80, voice 82
const qaScore      = 80;

const overallScore = parseFloat(
  ((reportScore * 0.4 + contentScore * 0.25 + perfScore * 0.2 + qaScore * 0.15) / 10).toFixed(1)
);

const weightedCategories = [
  { name: 'Báo cáo',    score: reportScore,  weight: '40%' },
  { name: 'Nội dung',   score: contentScore, weight: '25%' },
  { name: 'Phong thái', score: perfScore,    weight: '20%' },
  { name: 'Q&A',        score: qaScore,      weight: '15%' },
];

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

type Level = 'Excellent' | 'Good' | 'Average' | 'Weak';
function LevelPill({ level }: { level: Level }) {
  const map: Record<Level, string> = {
    Excellent: 'bg-green-100 text-green-700',
    Good:      'bg-blue-100 text-blue-700',
    Average:   'bg-yellow-100 text-yellow-700',
    Weak:      'bg-red-100 text-red-700',
  };
  return <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${map[level]}`}>{level}</span>;
}

export function AIAnalysisPage({ onNavigate }: AIAnalysisPageProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await new Promise((r) => setTimeout(r, 1800));
    setIsRefreshing(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 mb-1">AI Phân tích & Chấm điểm</h1>
          <p className="text-gray-500">Đánh giá toàn diện theo 4 nhóm tiêu chí chuyên sâu</p>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span className="text-xs font-medium bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full">📚 Kinh doanh Quốc tế</span>
            <span className="text-xs text-gray-400">|</span>
            <span className="text-xs font-medium bg-purple-100 text-purple-700 px-2.5 py-1 rounded-full">Charter Party Bill of Lading (CPBL) &amp; Courier Receipt</span>
          </div>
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
              <p className="text-blue-100 mb-2">Bài bảo vệ đạt mức <strong className="text-white">Xuất sắc</strong></p>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-green-300" />
                <span className="text-sm text-green-300 font-medium">Cải thiện +0.6 so với lần trước</span>
              </div>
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
                      animate={{ strokeDashoffset: 2 * Math.PI * 22 * (1 - cat.score / 100) }}
                      transition={{ duration: 1.2, ease: 'easeOut', delay: 0.4 }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-white text-xs font-bold">{cat.score}</div>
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
          <span className="font-semibold">Lưu ý:</span> Kết quả mang tính chất tham khảo. Điểm số có thể khác so với thực tế.
        </p>
      </motion.div>

      {/* ── 4 Tabs ──────────────────────────────────────────────────────────── */}
      <Tabs defaultValue="report" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 h-12">
          <TabsTrigger value="report"  className="flex items-center gap-1.5 text-xs sm:text-sm">
            <FileText className="w-4 h-4 hidden sm:block" /> Báo cáo
          </TabsTrigger>
          <TabsTrigger value="content" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <Brain className="w-4 h-4 hidden sm:block" /> Nội dung
          </TabsTrigger>
          <TabsTrigger value="perf"    className="flex items-center gap-1.5 text-xs sm:text-sm">
            <Video className="w-4 h-4 hidden sm:block" /> Phong thái
          </TabsTrigger>
        </TabsList>

        {/* ══ 1. BÁO CÁO / REPORT ══════════════════════════════════════════ */}
        <TabsContent value="report" className="space-y-5">
          {/* Score scale */}
          <Card className="border-blue-100 bg-blue-50/40">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2 mb-3">
                <Star className="w-4 h-4 text-blue-600" />
                <span className="text-sm font-semibold text-gray-700">Thang điểm chấm Report</span>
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
                Tiêu chí chấm điểm Luận văn (Report)
              </CardTitle>
              <CardDescription>AI phân tích nội dung học thuật bằng LLM + NLP – trọng số 40% tổng điểm</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ScoreBar label="Research problem"  sublabel="Phát hiện research question rõ ràng, logic"             score={90} delay={0}    />
              <ScoreBar label="Literature review" sublabel="Phân tích độ liên quan nguồn tài liệu"                  score={80} delay={0.07} />
              <ScoreBar label="Logical argument"  sublabel="Kiểm tra mạch lập luận và liên kết đoạn"               score={90} delay={0.14} />
              <ScoreBar label="Data analysis"     sublabel="Xác định mô hình, bảng, biểu đồ, kết quả phân tích"    score={70} delay={0.21} />
              <ScoreBar label="Discussion"        sublabel="So sánh kết quả với nghiên cứu trước"                   score={80} delay={0.28} />
              <ScoreBar label="Recommendation"    sublabel="Đánh giá tính thực tiễn của đề xuất"                    score={80} delay={0.35} />
              <ScoreBar label="Structure"         sublabel="Kiểm tra format thesis chuẩn"                           score={100} delay={0.42} />
              <ScoreBar label="Referencing"       sublabel="Kiểm tra Harvard citation"                              score={90} delay={0.49} />
              <ScoreBar label="Language"          sublabel="Grammar, spelling, academic tone"                       score={80} delay={0.56} />
            </CardContent>
          </Card>

          <div className="grid md:grid-cols-2 gap-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 className="w-5 h-5 text-green-600" /> Điểm mạnh</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  <PointItem type="success" text="Research problem xuất sắc: câu hỏi nghiên cứu về tính pháp lý của CPBL trong thanh toán L/C được xác định rõ ràng và có chiều sâu" />
                  <PointItem type="success" text="Structure đạt 10/10 – format luận văn chuẩn theo đúng quy định, bố cục chương mục nhất quán" />
                  <PointItem type="success" text="Logical argument rất chặt chẽ: mạch lập luận giữa hợp đồng thuê tàu và vận đơn logic, liên kết đoạn tốt" />
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><AlertCircle className="w-5 h-5 text-orange-600" /> Cần cải thiện</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  <PointItem type="warning" text="Data analysis còn thiếu: các bảng so sánh CPBL và Courier Receipt rõ ràng nhưng cần bổ sung thêm biểu đồ thống kê minh họa" />
                  <PointItem type="warning" text="Literature review cần mở rộng: nguồn UCP 600, ISBP 745 rất liên quan nhưng nên bổ sung thêm án lệ và nghiên cứu thực tiễn" />
                  <PointItem type="warning" text="Language: ngữ pháp và academic tone tốt nhưng vẫn còn một số đoạn có thể nâng lên chuẩn học thuật cao hơn" />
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
                <SuggestionItem text="Bổ sung biểu đồ thống kê tần suất sử dụng CPBL vs Liner B/L trong các ngành hàng rời – giúp tăng độ thuyết phục của Data analysis" index={0} />
                <SuggestionItem text="Recommendation rất thực tiễn; hãy thêm checklist cụ thể để doanh nghiệp XNK kiểm tra chữ ký đại lý trên CPBL theo đúng Điều 22 UCP 600" index={1} />
                <SuggestionItem text="Mở rộng Discussion bằng cách so sánh phán quyết của các ngân hàng khác nhau khi xử lý CPBL có sai khác với Charter Party gốc" index={2} />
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
                Tiêu chí chấm Nội dung thuyết trình
              </CardTitle>
              <CardDescription>AI sử dụng NLP, semantic analysis, discourse structure – trọng số 25% tổng điểm</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ScoreBar label="Academic vocabulary"    sublabel="Từ vựng học thuật"                   score={90} delay={0}   />
              <ScoreBar label="Clarity of explanation" sublabel="Giải thích dễ hiểu"                  score={78} delay={0.1} />
              <ScoreBar label="Logical structure"      sublabel="Introduction → Method → Result"      score={90} delay={0.2} />
              <ScoreBar label="Answer relevance"       sublabel="Trả lời đúng câu hỏi"                score={88} delay={0.3} />
              <ScoreBar label="Argument strength"      sublabel="Lập luận có evidence"                score={75} delay={0.4} />
              <ScoreBar label="Critical thinking"      sublabel="Có phân tích sâu"                    score={65} delay={0.5} />
            </CardContent>
          </Card>

          {/* Level assessment per criterion */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Đánh giá mức độ theo tiêu chí</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                {([
                  { crit: 'Academic vocabulary',    level: 'Excellent' as Level, note: 'Sử dụng thành thạo từ vựng chuyên ngành: negotiable, charterer, freight prepaid.' },
                  { crit: 'Clarity of explanation', level: 'Good'      as Level, note: 'Giải thích về Điều 22 UCP 600 dễ hiểu nhưng đôi chỗ hơi nhanh, cần dừng lại giải thích rõ hơn.' },
                  { crit: 'Logical structure',      level: 'Excellent' as Level, note: 'Cấu trúc bài nói đi đúng lộ trình: Mở đầu → Nội dung → Kết quả, rõ ràng và nhất quán.' },
                  { crit: 'Answer relevance',       level: 'Excellent' as Level, note: 'Trả lời đúng trọng tâm các vấn đề về chủ thể ký phát vận đơn, không bị lạc đề.' },
                  { crit: 'Argument strength',      level: 'Good'      as Level, note: 'Lập luận có bằng chứng (evidence) từ thực tế ISBP 745, cần thêm số liệu định lượng.' },
                  { crit: 'Critical thinking',      level: 'Average'   as Level, note: 'Cần phân tích sâu hơn về rủi ro khi dùng Courier Receipt trong L/C.' },
                ]).map((item, i) => (
                  <motion.div
                    key={item.crit}
                    className="p-3 bg-gray-50 rounded-xl border border-gray-100"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06 }}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold text-gray-700">{item.crit}</span>
                      <LevelPill level={item.level} />
                    </div>
                    <p className="text-xs text-gray-500 leading-relaxed">{item.note}</p>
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
                  <PointItem type="success" text="Academic vocabulary xuất sắc: sử dụng thành thạo các thuật ngữ negotiable, charterer, freight prepaid đúng ngữ cảnh" />
                  <PointItem type="success" text="Logical structure xuất sắc: bài nói đi đúng lộ trình Mở đầu → Nội dung → Kết quả, người nghe dễ theo dõi" />
                  <PointItem type="success" text="Answer relevance xuất sắc: trả lời đúng trọng tâm các vấn đề về chủ thể ký phát vận đơn theo UCP 600" />
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><Lightbulb className="w-5 h-5 text-blue-600" /> Gợi ý cải thiện</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  <SuggestionItem text="Nâng Critical thinking lên Good/Excellent: phân tích cụ thể các rủi ro khi dùng Courier Receipt thay CPBL trong giao dịch L/C lớn" index={0} />
                  <SuggestionItem text="Tốc độ giải thích Điều 22 UCP 600 hơi nhanh ở một số chỗ – hãy dừng lại, nhấn mạnh các điều kiện bắt buộc để hội đồng kịp nắm bắt" index={1} />
                  <SuggestionItem text="Bổ sung thêm case study thực tế (dẫn chứng từ phán quyết ngân hàng hoặc tranh chấp thực tế) để tăng Argument strength" index={2} />
                </ul>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ══ 3. PHONG THÁI TRÌNH BÀY ══════════════════════════════════════ */}
        <TabsContent value="perf" className="space-y-5">
          <div className="grid md:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart2 className="w-5 h-5 text-indigo-600" />
                  Tiêu chí chấm Phong thái trình bày
                </CardTitle>
                <CardDescription>AI đo bằng Speech Recognition, Webcam Analysis, Gaze Tracking – trọng số 20%</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ScoreBar label="Pronunciation"  sublabel="Speech recognition – phát âm thuật ngữ tiếng Anh"   score={85} delay={0}   />
                <ScoreBar label="Fluency"         sublabel="Tốc độ nói – Speaking speed"                        score={82} delay={0.1} />
                <ScoreBar label="Confidence"      sublabel="Pause frequency – tần suất ngắt nghỉ"               score={80} delay={0.2} />
                <ScoreBar label="Filler words"    sublabel="Hư từ 'à, ừ' khi chuyển ý"                          score={65} delay={0.3} />
                <ScoreBar label="Body language &amp; Eye contact" sublabel="Webcam analysis + Gaze tracking"    score={80} delay={0.4} />
                <ScoreBar label="Voice tone"      sublabel="Pitch variation – biến thiên giọng nói"             score={82} delay={0.5} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Chỉ số AI đo lường</CardTitle>
                <CardDescription>5 phút 32 giây · Phân tích bằng AI Computer Vision & Speech</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Speaking speed (Fluency)',     value: '145 wpm',    ideal: '130–160 wpm', note: 'Đạt: Tốc độ nói lý tưởng, dễ theo dõi.',                        status: 'good' as const },
                    { label: 'Pause rate (Confidence)',      value: '12%',        ideal: '< 15%',       note: 'Đạt: Tần suất ngắt nghỉ hợp lý, thể hiện sự tự tin.',           status: 'good' as const },
                    { label: 'Filler words',                 value: 'Trung bình', ideal: 'Thấp',        note: 'Chê: Vẫn còn lạm dụng các từ "à, ừ" khi chuyển ý.',            status: 'warn' as const },
                    { label: 'Pronunciation',                value: '8.5/10',     ideal: 'Cao',         note: 'Nhận diện giọng nói rõ ràng, phát âm thuật ngữ tiếng Anh chuẩn.', status: 'good' as const },
                    { label: 'Body language & Eye contact',  value: '8/10',       ideal: 'Tốt',         note: 'Gaze tracking cho thấy bạn có tương tác tốt với hội đồng.',      status: 'good' as const },
                    { label: 'Voice variation',              value: 'Ổn định',    ideal: 'Ổn định',     note: 'Pitch variation tốt, không bị đều đều, giọng truyền cảm.',       status: 'good' as const },
                  ].map((stat) => (
                    <div key={stat.label} className={`p-3 rounded-xl border ${stat.status === 'good' ? 'bg-green-50 border-green-100' : 'bg-orange-50 border-orange-100'}`}>
                      <p className="text-xs text-gray-500 mb-0.5">{stat.label}</p>
                      <p className="font-bold text-gray-800 text-sm">{stat.value}</p>
                      <p className={`text-[10px] leading-tight mt-0.5 ${stat.status === 'good' ? 'text-green-600' : 'text-orange-600'}`}>{stat.note}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 className="w-5 h-5 text-green-600" /> Điểm mạnh</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  <PointItem type="success" text="Pronunciation đạt 8.5/10 – nhận diện giọng nói rõ ràng, phát âm thuật ngữ tiếng Anh chuyên ngành chuẩn xác" />
                  <PointItem type="success" text="Speaking speed 145 wpm và Pause rate 12% đều đạt chuẩn lý tưởng – trình bày trôi chảy, tự tin" />
                  <PointItem type="success" text="Body language & Eye contact đạt 8/10 – Gaze tracking cho thấy có tương tác tốt với hội đồng" />
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><Lightbulb className="w-5 h-5 text-blue-600" /> Gợi ý cải thiện</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  <SuggestionItem text="Giảm filler words 'à, ừ' khi chuyển ý: chuẩn bị sẵn câu bridge như 'Moving on to...' hoặc 'This brings us to...' thay thế" index={0} />
                  <SuggestionItem text="Voice variation đã tốt – hãy khai thác thêm bằng cách nhấn giọng khi đọc các số điều khoản (Điều 22, Điều 14) để tạo điểm nhấn" index={1} />
                  <SuggestionItem text="Duy trì Eye contact đang tốt; cải thiện Body language bằng cách dùng tay chỉ vào slide một cách có chủ đích hơn" index={2} />
                </ul>
              </CardContent>
            </Card>
          </div>

          <Card className="bg-gradient-to-br from-indigo-50 to-blue-50 border-indigo-100">
            <CardContent className="pt-6">
              <div className="flex items-center gap-3 mb-4">
                <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                <h3 className="font-bold text-gray-800">Nhận xét tổng thể từ Giám khảo Hội Đồng AI</h3>
              </div>
              <p className="text-gray-700 leading-relaxed text-sm">
                Phong thái trình bày đạt mức tốt với Pronunciation 8.5/10 và Speaking speed lý tưởng. Điểm cần cải thiện duy nhất là filler words – hãy thay thế bằng câu chuyển ý học thuật. Voice variation và Eye contact đều tốt, thể hiện sự tự tin và chuyên nghiệp khi bảo vệ luận văn về CPBL.
              </p>
            </CardContent>
          </Card>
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
          {[
            { label: 'Báo cáo (Report)',         score: reportScore,  weight: '40%', color: 'border-blue-200 bg-blue-50'    },
            { label: 'Nội dung thuyết trình',     score: contentScore, weight: '25%', color: 'border-purple-200 bg-purple-50' },
            { label: 'Phong thái trình bày',      score: perfScore,    weight: '20%', color: 'border-indigo-200 bg-indigo-50' },
          ].map((cat) => (
            <div key={cat.label} className={`rounded-xl border p-3 ${cat.color}`}>
              <p className="text-xs text-gray-600 mb-1">{cat.label}</p>
              <div className="flex items-end justify-between">
                <span className="text-xl font-bold text-gray-800">{cat.score}<span className="text-xs text-gray-400">/100</span></span>
                <span className="text-xs font-semibold text-gray-500 bg-white/70 px-2 py-0.5 rounded-full">{cat.weight}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-200 mb-3">
          <span className="font-semibold text-gray-700">Điểm tổng (có trọng số)</span>
          <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">{overallScore}/10</span>
        </div>
        <p className="text-xs text-amber-600 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 flex-shrink-0" />
          Kết quả mang tính chất tham khảo. Điểm số có thể khác so với thực tế.
        </p>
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