import { useEffect, useRef, useState } from 'react';
import { motion, useInView, AnimatePresence } from 'motion/react';
import {
  Brain, BookOpen, MessageSquare, TrendingUp, Upload,
  CheckCircle, ArrowRight, Star, Users, FileText, Award,
  Zap, Shield, BarChart3, ChevronDown,
} from 'lucide-react';
import { PageType } from '@/app/App';

interface HomePageProps {
  onNavigate: (page: PageType) => void;
  isLoggedIn: boolean;
}

// ─── Data ─────────────────────────────────────────────────────────────────────
const features = [
  {
    icon: <Upload className="w-6 h-6" />,
    color: 'from-blue-500 to-blue-600',
    bgLight: 'bg-blue-50',
    textColor: 'text-blue-600',
    title: 'Tải tài liệu đa dạng',
    description: 'Upload slide, báo cáo, dàn ý hoặc video thuyết trình. AI phân tích toàn bộ nội dung trong vài giây.',
  },
  {
    icon: <Brain className="w-6 h-6" />,
    color: 'from-purple-500 to-purple-600',
    bgLight: 'bg-purple-50',
    textColor: 'text-purple-600',
    title: 'AI Phân tích thông minh',
    description: 'Nhận nhận xét tự động về nội dung, thiết kế slide, và kỹ năng thuyết trình với độ chính xác cao.',
  },
  {
    icon: <MessageSquare className="w-6 h-6" />,
    color: 'from-indigo-500 to-blue-600',
    bgLight: 'bg-indigo-50',
    textColor: 'text-indigo-600',
    title: 'Giả lập phản biện',
    description: 'Luyện trả lời với AI đóng vai giám khảo, thầy cô hoặc ban giám khảo cuộc thi.',
  },
  {
    icon: <BookOpen className="w-6 h-6" />,
    color: 'from-violet-500 to-purple-600',
    bgLight: 'bg-violet-50',
    textColor: 'text-violet-600',
    title: 'Tiếng Anh thuyết trình',
    description: 'Học từ vựng và mẫu câu cho mọi loại thuyết trình bằng tiếng Anh.',
  },
  {
    icon: <TrendingUp className="w-6 h-6" />,
    color: 'from-blue-500 to-indigo-600',
    bgLight: 'bg-blue-50',
    textColor: 'text-blue-600',
    title: 'Theo dõi tiến độ',
    description: 'Dashboard hiển thị điểm số và tiến bộ qua từng lần luyện tập, giúp bạn biết mình đang ở đâu.',
  },
  {
    icon: <Zap className="w-6 h-6" />,
    color: 'from-purple-500 to-pink-600',
    bgLight: 'bg-purple-50',
    textColor: 'text-purple-600',
    title: 'Phản hồi tức thì',
    description: 'Không cần chờ đợi, nhận phản hồi chi tiết ngay lập tức sau mỗi lần luyện tập.',
  },
];

const steps = [
  { num: '01', title: 'Đăng ký tài khoản', desc: 'Tạo hồ sơ với thông tin đề tài và trình độ tiếng Anh. Hoàn toàn miễn phí.', icon: <Shield className="w-6 h-6" /> },
  { num: '02', title: 'Tải tài liệu lên', desc: 'Upload slide, báo cáo hoặc dàn ý thuyết trình của bạn.', icon: <Upload className="w-6 h-6" /> },
  { num: '03', title: 'Nhận phân tích AI', desc: 'AI phân tích toàn bộ và đưa ra nhận xét chi tiết về điểm mạnh và cần cải thiện.', icon: <Brain className="w-6 h-6" /> },
  { num: '04', title: 'Luyện tập & Tiến bộ', desc: 'Thực hành Q&A, học tiếng Anh và theo dõi tiến bộ của bạn hàng ngày.', icon: <TrendingUp className="w-6 h-6" /> },
];

const stats = [
  { value: '2,400+', label: 'Sinh viên đã dùng', icon: <Users className="w-5 h-5" /> },
  { value: '18,500+', label: 'Bài luyện tập', icon: <FileText className="w-5 h-5" /> },
  { value: '94%', label: 'Tỉ lệ cải thiện điểm', icon: <TrendingUp className="w-5 h-5" /> },
  { value: '4.9 ★', label: 'Đánh giá từ sinh viên', icon: <Award className="w-5 h-5" /> },
];

const testimonials = [
  {
    name: 'Nguyễn Thị Lan',
    school: 'ĐH Bách Khoa Hà Nội • CNTT',
    avatar: 'L',
    rating: 5,
    text: 'Nhờ ThesisCore, điểm AI của mình tăng từ 6.5 lên 9.0 chỉ sau 2 tuần. Hội đồng ảo giúp mình không còn run khi trả lời câu hỏi phản biện nữa!',
  },
  {
    name: 'Trần Minh Khoa',
    school: 'ĐH Quốc Gia TP.HCM • KT Phần mềm',
    avatar: 'K',
    rating: 5,
    text: 'Phần học tiếng Anh chuyên ngành rất thiết thực. Mình học được nhiều cụm từ học thuật quan trọng và dùng được ngay trong buổi bảo vệ bằng tiếng Anh.',
  },
  {
    name: 'Phạm Thị Thu',
    school: 'ĐH Đà Nẵng • Quản trị Kinh doanh',
    avatar: 'T',
    rating: 5,
    text: 'AI phân tích slide rất chi tiết, chỉ ra đúng những slide nào quá nhiều chữ và gợi ý cải thiện cụ thể. Slide của mình đẹp hơn nhiều sau khi sửa theo gợi ý.',
  },
  {
    name: 'Lê Hoàng Nam',
    school: 'ĐH Ngoại Thương • Marketing',
    avatar: 'N',
    rating: 5,
    text: 'Mình dùng ThesisCore để luyện thuyết trình bài tập nhóm môn Strategic Marketing. AI chỉ ra đúng chỗ slide quá nhiều text và gợi ý cách trình bày số liệu hiệu quả hơn!',
  },
  {
    name: 'Võ Minh Tâm',
    school: 'ĐH FPT • Công nghệ Thông tin',
    avatar: 'T',
    rating: 5,
    text: 'Đội mình dùng ThesisCore trước vòng chung kết Hackathon. AI giả lập ban giám khảo hỏi đúng những câu khó mà ban giám khảo thật cũng hỏi. Kết quả đội mình đạt giải Nhì!',
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0 },
};

function FadeInSection({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  return (
    <motion.div
      ref={ref}
      variants={fadeUp}
      initial="hidden"
      animate={inView ? 'show' : 'hidden'}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

// Animated counter
function AnimatedCounter({ target, suffix = '' }: { target: string; suffix?: string }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const numMatch = target.match(/[\d,.]+/);
  const num = numMatch ? parseFloat(numMatch[0].replace(/,/g, '')) : 0;
  const prefix = target.replace(/[\d,.\s★+%]+.*/, '');
  const rawSuffix = target.replace(/^[^\d]*[\d,.]+/, '') + suffix;

  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (!inView) return;
    let start = 0;
    const end = num;
    const duration = 1800;
    const step = end / (duration / 16);
    const timer = setInterval(() => {
      start += step;
      if (start >= end) { setDisplay(end); clearInterval(timer); }
      else setDisplay(start);
    }, 16);
    return () => clearInterval(timer);
  }, [inView, num]);

  const formatted = num < 100
    ? display.toFixed(num % 1 !== 0 ? 1 : 0)
    : Math.floor(display).toLocaleString();

  return <span ref={ref}>{prefix}{formatted}{rawSuffix}</span>;
}

// ─── Main Component ────────────────────────────────────────────────────────────
export function HomePage({ onNavigate, isLoggedIn }: HomePageProps) {
  const [activeTestimonial, setActiveTestimonial] = useState(0);

  // auto-cycle testimonials
  useEffect(() => {
    const t = setInterval(() => setActiveTestimonial((p) => (p + 1) % testimonials.length), 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* ── Hero Section ─────────────────────────────────────────────────── */}
      <section className="relative min-h-[92vh] flex items-center overflow-hidden">
        {/* Background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600/8 via-transparent to-purple-600/8" />

        {/* Animated blobs */}
        <motion.div
          className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-400/10 rounded-full blur-3xl pointer-events-none"
          animate={{ x: [0, 30, 0], y: [0, -20, 0], scale: [1, 1.05, 1] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-purple-400/10 rounded-full blur-3xl pointer-events-none"
          animate={{ x: [0, -25, 0], y: [0, 25, 0], scale: [1, 1.08, 1] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-indigo-300/5 rounded-full blur-3xl pointer-events-none"
          animate={{ rotate: [0, 360] }}
          transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
        />

        {/* Floating particles */}
        {[...Array(12)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1.5 h-1.5 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 opacity-40"
            style={{
              top: `${10 + (i * 7) % 80}%`,
              left: `${5 + (i * 8) % 90}%`,
            }}
            animate={{ y: [0, -20, 0], opacity: [0.2, 0.6, 0.2] }}
            transition={{ duration: 4 + i * 0.5, repeat: Infinity, delay: i * 0.3 }}
          />
        ))}

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 w-full">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left: Text */}
            <div>
              <motion.div
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-100 rounded-full mb-6"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.1 }}
              >
                <Zap className="w-4 h-4 text-blue-600" />
                <span className="text-sm text-blue-700 font-medium">AI-Powered · Cho sinh viên Việt Nam</span>
              </motion.div>

              <motion.h1
                className="text-5xl md:text-6xl font-bold leading-tight mb-6"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.2 }}
              >
                <span className="text-gray-800">Thuyết trình</span>
                <br />
                <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
                  tự tin & xuất sắc
                </span>
                <br />
                <span className="text-gray-800">cùng AI</span>
              </motion.h1>

              <motion.p
                className="text-lg text-gray-500 leading-relaxed mb-8 max-w-lg"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.35 }}
              >
                Nền tảng AI giúp sinh viên luyện tập mọi loại thuyết trình, từ bảo vệ đồ án, bài tập nhóm đến cuộc thi khởi nghiệp.
              </motion.p>

              <motion.div
                className="flex flex-col sm:flex-row gap-3 mb-10"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.45 }}
              >
                {isLoggedIn ? (
                  <motion.button
                    onClick={() => onNavigate('dashboard')}
                    className="flex items-center justify-center gap-2 px-7 py-3.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-xl shadow-lg shadow-blue-200 hover:shadow-xl hover:shadow-blue-300/40 transition-all"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                  >
                    Vào Dashboard
                    <ArrowRight size={18} />
                  </motion.button>
                ) : (
                  <>
                    <motion.button
                      onClick={() => onNavigate('register')}
                      className="flex items-center justify-center gap-2 px-7 py-3.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-xl shadow-lg shadow-blue-200 hover:shadow-xl hover:shadow-blue-300/40 transition-all"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      Bắt đầu miễn phí
                      <ArrowRight size={18} />
                    </motion.button>
                    <motion.button
                      onClick={() => onNavigate('login')}
                      className="flex items-center justify-center gap-2 px-7 py-3.5 bg-white text-gray-700 font-semibold rounded-xl border border-gray-200 hover:border-blue-300 hover:text-blue-600 transition-all shadow-sm"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      Đăng nhập
                    </motion.button>
                  </>
                )}
              </motion.div>

              {/* Trust badges */}
              <motion.div
                className="flex flex-wrap items-center gap-5 text-sm text-gray-400"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
              >
                {['Miễn phí 100%', 'Được hỗ trợ bởi ChatGPT 5.2', '2,400+ sinh viên tin dùng'].map((text) => (
                  <div key={text} className="flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-green-500" />
                    <span>{text}</span>
                  </div>
                ))}
              </motion.div>
            </div>

            {/* Right: Animated UI Preview */}
            <motion.div
              className="hidden lg:block relative"
              initial={{ opacity: 0, x: 50, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ duration: 0.7, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Main card */}
              <div className="bg-white rounded-2xl shadow-2xl shadow-blue-100/60 border border-gray-100 p-6 relative z-10">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center">
                    <Brain className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">AI Phân tích thuyết trình</p>
                    <p className="text-xs text-gray-400">Slide_BaoVe_Final.pptx</p>
                  </div>
                  <div className="ml-auto px-2.5 py-1 bg-green-50 text-green-700 text-xs font-medium rounded-full">
                    Hoàn thành
                  </div>
                </div>

                {/* Score circle */}
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-4">
                    <div className="relative w-20 h-20">
                      <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                        <circle cx="40" cy="40" r="34" stroke="#E5E7EB" strokeWidth="8" fill="none" />
                        <motion.circle
                          cx="40" cy="40" r="34"
                          stroke="url(#gradient)" strokeWidth="8" fill="none"
                          strokeLinecap="round"
                          strokeDasharray={`${213.6}`}
                          initial={{ strokeDashoffset: 213.6 }}
                          animate={{ strokeDashoffset: 213.6 * (1 - 0.82) }}
                          transition={{ duration: 1.5, delay: 1, ease: 'easeOut' }}
                        />
                        <defs>
                          <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="#2563EB" />
                            <stop offset="100%" stopColor="#7C3AED" />
                          </linearGradient>
                        </defs>
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-xl font-bold text-gray-800">8.2</span>
                        <span className="text-xs text-gray-400">/10</span>
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">Điểm tổng quan</p>
                      <p className="text-xs text-green-600 flex items-center gap-1 mt-0.5">
                        <TrendingUp size={12} /> +0.4 so với lần trước
                      </p>
                    </div>
                  </div>
                </div>

                {/* Skill bars */}
                {[
                  { label: 'Nội dung', pct: 85, color: 'from-green-400 to-green-500' },
                  { label: 'Slide PPT', pct: 72, color: 'from-blue-400 to-blue-500' },
                  { label: 'Tiếng Anh', pct: 65, color: 'from-purple-400 to-purple-500' },
                ].map((bar, i) => (
                  <div key={bar.label} className="mb-3 last:mb-0">
                    <div className="flex justify-between text-xs text-gray-600 mb-1">
                      <span>{bar.label}</span>
                      <span className="font-semibold">{bar.pct}%</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <motion.div
                        className={`h-full rounded-full bg-gradient-to-r ${bar.color}`}
                        initial={{ width: 0 }}
                        animate={{ width: `${bar.pct}%` }}
                        transition={{ duration: 0.9, delay: 1.2 + i * 0.15, ease: 'easeOut' }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Floating cards */}
              <motion.div
                className="absolute -top-6 -right-6 bg-white rounded-xl shadow-lg border border-gray-100 p-3 flex items-center gap-2.5"
                animate={{ y: [0, -8, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
              >
                <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-indigo-600" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-800">Câu hỏi phản biện</p>
                  <p className="text-xs text-gray-400">AI đã tạo 5 câu hỏi</p>
                </div>
              </motion.div>

              <motion.div
                className="absolute -bottom-5 -left-6 bg-white rounded-xl shadow-lg border border-gray-100 p-3 flex items-center gap-2.5"
                animate={{ y: [0, 8, 0] }}
                transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
              >
                <div className="w-8 h-8 bg-green-50 rounded-lg flex items-center justify-center">
                  <BookOpen className="w-4 h-4 text-green-600" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-800">48 từ vựng mới</p>
                  <p className="text-xs text-gray-400">Tiếng Anh chuyên ngành</p>
                </div>
              </motion.div>
            </motion.div>
          </div>

          {/* Scroll indicator */}
          <motion.div
            className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-gray-400"
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <span className="text-xs">Cuộn xuống để khám phá</span>
            <ChevronDown size={18} />
          </motion.div>
        </div>
      </section>

      {/* ── Stats Section ─────────────────────────────────────────────────── */}
      <section className="py-16 bg-gradient-to-r from-blue-600 to-purple-700 relative overflow-hidden">
        <div className="absolute inset-0 bg-white/5" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            {stats.map((stat, i) => (
              <FadeInSection key={stat.label} delay={i * 0.1}>
                <div className="text-center">
                  <div className="flex justify-center mb-3">
                    <div className="w-12 h-12 bg-white/15 rounded-xl flex items-center justify-center text-white">
                      {stat.icon}
                    </div>
                  </div>
                  <div className="text-4xl font-bold text-white mb-1">
                    <AnimatedCounter target={stat.value} />
                  </div>
                  <p className="text-blue-100 text-sm">{stat.label}</p>
                </div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features Section ──────────────────────────────────────────────── */}
      <section className="py-24 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection>
            <div className="text-center mb-16">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-blue-50 border border-blue-100 rounded-full mb-4">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                <span className="text-sm text-blue-700 font-medium">Tính năng nổi bật</span>
              </div>
              <h2 className="text-4xl font-bold text-gray-800 mb-4">
                Tất cả những gì bạn cần để{' '}
                <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  thuyết trình xuất sắc
                </span>
              </h2>
              <p className="text-lg text-gray-500 max-w-2xl mx-auto">
                Từ phân tích nội dung đến luyện Q&A và học tiếng Anh — ThesisCore hỗ trợ bạn ở mọi bước.
              </p>
            </div>
          </FadeInSection>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <FadeInSection key={f.title} delay={i * 0.07}>
                <motion.div
                  className="group bg-white rounded-2xl p-6 border border-gray-100 shadow-sm hover:shadow-xl hover:shadow-blue-50 transition-all duration-300 cursor-pointer"
                  whileHover={{ y: -4 }}
                >
                  <div className={`inline-flex w-12 h-12 ${f.bgLight} rounded-xl items-center justify-center mb-5 ${f.textColor} group-hover:scale-110 transition-transform duration-200`}>
                    {f.icon}
                  </div>
                  <h3 className="text-lg font-bold text-gray-800 mb-2">{f.title}</h3>
                  <p className="text-gray-500 text-sm leading-relaxed">{f.description}</p>
                </motion.div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ──────────────────────────────────────────────────── */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-blue-50/30 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-80 h-80 bg-purple-100/40 rounded-full blur-3xl pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <FadeInSection>
            <div className="text-center mb-16">
              <h2 className="text-4xl font-bold text-gray-800 mb-4">Bắt đầu chỉ trong 4 bước</h2>
              <p className="text-lg text-gray-500 max-w-xl mx-auto">Đơn giản, nhanh chóng và hiệu quả ngay từ lần đầu sử dụng.</p>
            </div>
          </FadeInSection>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 relative">
            {/* Connecting line (desktop) */}
            <div className="hidden lg:block absolute top-8 left-[12.5%] right-[12.5%] h-0.5 bg-gradient-to-r from-blue-200 via-purple-200 to-blue-200 z-0" />

            {steps.map((step, i) => (
              <FadeInSection key={step.num} delay={i * 0.12}>
                <div className="relative z-10 flex flex-col items-center text-center group">
                  <motion.div
                    className="w-16 h-16 bg-gradient-to-br from-blue-600 to-purple-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-200 mb-4 group-hover:scale-110 transition-transform"
                    whileHover={{ rotate: 5 }}
                  >
                    {step.icon}
                  </motion.div>
                  <div className="text-xs font-bold text-blue-400 mb-2 tracking-wider">{step.num}</div>
                  <h3 className="text-base font-bold text-gray-800 mb-2">{step.title}</h3>
                  <p className="text-sm text-gray-500 leading-relaxed">{step.desc}</p>
                </div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* ── Testimonials ──────────────────────────────────────────────────── */}
      <section className="py-24 relative">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection>
            <div className="text-center mb-12">
              <h2 className="text-4xl font-bold text-gray-800 mb-4">
                Sinh viên nói gì về{' '}
                <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  ThesisCore?
                </span>
              </h2>
              <p className="text-gray-500">Hàng ngàn sinh viên đã cải thiện kỹ năng thuyết trình.</p>
            </div>
          </FadeInSection>

          <div className="relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTestimonial}
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.35 }}
                className="bg-white rounded-2xl shadow-xl shadow-gray-100 border border-gray-100 p-8 md:p-10"
              >
                <div className="flex gap-0.5 mb-5">
                  {[...Array(testimonials[activeTestimonial].rating)].map((_, i) => (
                    <Star key={i} className="w-5 h-5 text-yellow-400 fill-yellow-400" />
                  ))}
                </div>
                <p className="text-xl text-gray-700 leading-relaxed mb-8 italic">
                  "{testimonials[activeTestimonial].text}"
                </p>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-md">
                    {testimonials[activeTestimonial].avatar}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800">{testimonials[activeTestimonial].name}</p>
                    <p className="text-sm text-gray-500">{testimonials[activeTestimonial].school}</p>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Dots */}
            <div className="flex justify-center gap-2 mt-6">
              {testimonials.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setActiveTestimonial(i)}
                  className={`rounded-full transition-all ${
                    i === activeTestimonial
                      ? 'w-8 h-2 bg-blue-600'
                      : 'w-2 h-2 bg-gray-300 hover:bg-gray-400'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA Section ───────────────────────────────────────────────────── */}
      {!isLoggedIn && (
        <section className="py-16 px-4">
          <div className="max-w-5xl mx-auto">
            <FadeInSection>
              <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 to-purple-700 rounded-3xl p-12 md:p-16 text-center shadow-2xl shadow-blue-200">
                {/* Background pattern */}
                <div className="absolute inset-0 opacity-10">
                  {[...Array(8)].map((_, i) => (
                    <div
                      key={i}
                      className="absolute rounded-full border border-white"
                      style={{
                        width: `${100 + i * 80}px`,
                        height: `${100 + i * 80}px`,
                        top: '50%', left: '50%',
                        transform: 'translate(-50%, -50%)',
                      }}
                    />
                  ))}
                </div>

                <div className="relative">
                  <motion.div
                    className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/15 rounded-full mb-5"
                    animate={{ scale: [1, 1.02, 1] }}
                    transition={{ duration: 3, repeat: Infinity }}
                  >
                    <Sparkles className="w-4 h-4 text-yellow-300" />
                    <span className="text-sm text-white/90 font-medium">Miễn phí 100%</span>
                  </motion.div>

                  <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
                    Sẵn sàng thuyết trình xuất sắc?
                  </h2>
                  <p className="text-xl text-blue-100 mb-8 max-w-xl mx-auto">
                    Tham gia ngay cùng hơn 2,400 sinh viên đang luyện tập mỗi ngày với ThesisCore.
                  </p>

                  <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    <motion.button
                      onClick={() => onNavigate('register')}
                      className="flex items-center justify-center gap-2 px-8 py-4 bg-white text-blue-700 font-bold rounded-xl shadow-lg hover:shadow-xl transition-all"
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      Đăng ký miễn phí ngay
                      <ArrowRight size={18} />
                    </motion.button>
                    <motion.button
                      onClick={() => onNavigate('login')}
                      className="flex items-center justify-center gap-2 px-8 py-4 bg-white/15 text-white font-semibold rounded-xl border border-white/25 hover:bg-white/25 transition-all backdrop-blur"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      Đã có tài khoản
                    </motion.button>
                  </div>
                </div>
              </div>
            </FadeInSection>
          </div>
        </section>
      )}

      {/* Bottom spacing for footer */}
      <div className="h-8" />
    </div>
  );
}

function Sparkles({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
    </svg>
  );
}
