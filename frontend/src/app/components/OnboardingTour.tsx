import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useOnboarding } from '@/contexts/OnboardingContext';
import {
  LayoutDashboard, Zap, TrendingUp, Compass, Sparkles,
  ArrowLeft, ArrowRight, X, Check,
} from 'lucide-react';

interface StepDef {
  target: string;
  title: string;
  description: string;
  icon: React.ElementType;
}

const STEPS: StepDef[] = [
  {
    target: '[data-tour="welcome-banner"]',
    title: 'Bảng điều khiển',
    description: 'Đây là trang chính — xem đề tài, streak luyện tập và truy cập nhanh mọi tính năng.',
    icon: LayoutDashboard,
  },
  {
    target: '[data-tour="quick-actions"]',
    title: 'Quy trình luyện tập',
    description: 'Upload tài liệu → AI phân tích → Luyện Q&A → Mock Defense bằng giọng nói → Tiếng Anh. Bắt đầu bằng cách tải bài thuyết trình lên!',
    icon: Zap,
  },
  {
    target: '[data-tour="progress-section"]',
    title: 'Tiến bộ của bạn',
    description: 'Biểu đồ gộp điểm từ mọi hoạt động: Phân tích, Q&A, Defense, Speaking. Lọc theo nguồn hoặc khoảng thời gian để thấy xu hướng.',
    icon: TrendingUp,
  },
  {
    target: '[data-tour="insights-history"]',
    title: 'Gợi ý & lịch sử',
    description: 'AI chỉ ra điểm yếu lặp lại và gợi ý bước luyện tiếp theo. Bấm vào một mục lịch sử để mở lại đúng báo cáo cũ.',
    icon: Sparkles,
  },
  {
    target: '[data-tour="nav-bar"]',
    title: 'Điều hướng',
    description: 'Chuyển đổi giữa các trang từ thanh menu phía trên. Nhấn logo để quay về Dashboard bất cứ lúc nào.',
    icon: Compass,
  },
];

interface Rect { top: number; left: number; width: number; height: number }

function TourOverlay() {
  const { tourStep, totalSteps, nextStep, prevStep, skipAll } = useOnboarding();
  const [rect, setRect] = useState<Rect | null>(null);
  const [tipStyle, setTipStyle] = useState<React.CSSProperties>({});
  const [arrowSide, setArrowSide] = useState<'top' | 'bottom'>('top');
  const rafRef = useRef(0);
  const tipRef = useRef<HTMLDivElement>(null);
  // Theo dõi bước trước đó để biết đang tiến hay lùi, dùng khi cần bỏ qua step có target không tồn tại.
  const prevTourStepRef = useRef(0);

  const step = STEPS[tourStep];
  const Icon = step?.icon;

  const reposition = useCallback(() => {
    if (!step) return;
    const el = document.querySelector(step.target) as HTMLElement | null;
    if (!el) { setRect(null); return; }

    const r = el.getBoundingClientRect();
    const pad = 10;
    const newRect = {
      top: r.top - pad,
      left: r.left - pad,
      width: r.width + pad * 2,
      height: r.height + pad * 2,
    };
    setRect(newRect);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 16;
    const w = Math.min(380, vw - 32);
    const estH = 230;

    const spaceBelow = vh - (newRect.top + newRect.height);
    const below = spaceBelow > estH + gap;

    const top = below
      ? newRect.top + newRect.height + gap
      : Math.max(16, newRect.top - estH - gap);

    let left = newRect.left + newRect.width / 2 - w / 2;
    left = Math.max(16, Math.min(left, vw - w - 16));

    setTipStyle({ position: 'fixed', top, left, width: w, zIndex: 9992 });
    setArrowSide(below ? 'top' : 'bottom');
  }, [step]);

  useEffect(() => {
    if (!step) return;
    const el = document.querySelector(step.target) as HTMLElement | null;
    if (!el) {
      // Target chưa có trong DOM (vd. user mới 0 buổi luyện → khối insights-history không render).
      // Bỏ qua êm bước này theo đúng hướng đang di chuyển, tránh tooltip trôi nổi không có spotlight.
      const goingBack = tourStep < prevTourStepRef.current;
      prevTourStepRef.current = tourStep;
      if (goingBack) prevStep(); else nextStep();
      return;
    }
    prevTourStepRef.current = tourStep;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const timer = setTimeout(reposition, 420);
    const onResize = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(reposition);
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [tourStep, step, reposition, nextStep, prevStep]);

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skipAll();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') nextStep();
      else if (e.key === 'ArrowLeft') prevStep();
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [skipAll, nextStep, prevStep]);

  // Đưa focus vào tooltip khi đổi bước để người dùng bàn phím / screen reader bám theo tour.
  useEffect(() => {
    const t = setTimeout(() => tipRef.current?.focus(), 450);
    return () => clearTimeout(t);
  }, [tourStep]);

  if (!step) return null;
  const isFirst = tourStep === 0;
  const isLast = tourStep === totalSteps - 1;

  return (
    <div className="fixed inset-0" style={{ zIndex: 9990 }}>
      {/* Click blocker */}
      <div className="absolute inset-0" />

      {/* Spotlight */}
      {rect && (
        <motion.div
          className="pointer-events-none"
          style={{
            position: 'fixed',
            borderRadius: 16,
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.6)',
            zIndex: 9991,
          }}
          animate={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        />
      )}

      {/* Ring glow around spotlight */}
      {rect && (
        <motion.div
          className="pointer-events-none"
          style={{
            position: 'fixed',
            borderRadius: 18,
            border: '2px solid rgba(99, 102, 241, 0.4)',
            zIndex: 9991,
          }}
          animate={{
            top: rect.top - 2,
            left: rect.left - 2,
            width: rect.width + 4,
            height: rect.height + 4,
          }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        />
      )}

      {/* Tooltip */}
      <AnimatePresence mode="wait">
        <motion.div
          key={tourStep}
          ref={tipRef}
          tabIndex={-1}
          style={tipStyle}
          initial={{ opacity: 0, y: arrowSide === 'top' ? -12 : 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-label={`Hướng dẫn bước ${tourStep + 1} trên ${totalSteps}: ${step.title}`}
          aria-live="polite"
          className="outline-none"
        >
          {/* Arrow top */}
          {arrowSide === 'top' && (
            <div className="flex justify-center mb-[-1px]">
              <div className="w-0 h-0 border-l-[9px] border-l-transparent border-r-[9px] border-r-transparent border-b-[9px] border-b-white" />
            </div>
          )}

          <div className="bg-white rounded-2xl shadow-2xl border border-gray-100/80 overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center text-white shadow-sm">
                  {Icon && <Icon size={18} aria-hidden="true" />}
                </div>
                <div>
                  <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">
                    {tourStep + 1} / {totalSteps}
                  </span>
                  <h3 className="text-[15px] font-bold text-gray-900 -mt-0.5 leading-tight">
                    {step.title}
                  </h3>
                </div>
              </div>
              <button
                onClick={skipAll}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors tc-focus"
                aria-label="Bỏ qua hướng dẫn"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <p className="text-sm text-gray-600 leading-relaxed px-5 pt-2.5 pb-3">
              {step.description}
            </p>

            {/* Progress */}
            <div className="flex items-center justify-center gap-1.5 py-2">
              {Array.from({ length: totalSteps }).map((_, i) => (
                <motion.div
                  key={i}
                  className={`h-1.5 rounded-full ${
                    i === tourStep
                      ? 'bg-gradient-to-r from-blue-500 to-purple-500'
                      : i < tourStep
                        ? 'bg-blue-300'
                        : 'bg-gray-200'
                  }`}
                  animate={{ width: i === tourStep ? 24 : 6 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              ))}
            </div>

            {/* Navigation */}
            <div className="flex items-center justify-between px-5 py-4 border-t border-gray-50">
              <div className="min-w-[80px]">
                {!isFirst && (
                  <button
                    onClick={prevStep}
                    className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 font-medium transition-colors tc-focus rounded-md px-1 py-0.5"
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    Quay lại
                  </button>
                )}
              </div>
              <motion.button
                onClick={nextStep}
                className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-200/50 transition-all tc-focus"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                {isLast ? (
                  <>Hoàn thành <Check size={15} aria-hidden="true" /></>
                ) : (
                  <>Tiếp theo <ArrowRight size={15} aria-hidden="true" /></>
                )}
              </motion.button>
            </div>
          </div>

          {/* Arrow bottom */}
          {arrowSide === 'bottom' && (
            <div className="flex justify-center mt-[-1px]">
              <div className="w-0 h-0 border-l-[9px] border-l-transparent border-r-[9px] border-r-transparent border-t-[9px] border-t-white" />
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function CelebrationOverlay() {
  return (
    <motion.div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: 9999 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.div
        className="relative bg-white rounded-3xl shadow-2xl p-10 text-center max-w-sm w-full"
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      >
        <motion.div
          className="w-20 h-20 bg-gradient-to-br from-green-400 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-5 shadow-lg shadow-green-200/60"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.15 }}
        >
          <Check className="w-10 h-10 text-white" strokeWidth={3} />
        </motion.div>
        <motion.h3
          className="text-xl font-bold text-gray-900 mb-2"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          Bạn đã sẵn sàng!
        </motion.h3>
        <motion.p
          className="text-gray-500 text-sm leading-relaxed"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          Hãy bắt đầu bằng cách tải bài thuyết trình lên để nhận phân tích từ AI.
        </motion.p>
      </motion.div>
    </motion.div>
  );
}

export function OnboardingTour() {
  const { phase } = useOnboarding();

  return (
    <AnimatePresence>
      {phase === 'tour' && <TourOverlay key="tour" />}
      {phase === 'celebrating' && <CelebrationOverlay key="celebrate" />}
    </AnimatePresence>
  );
}
