import { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding } from '@/contexts/OnboardingContext';
import {
  Upload, Brain, MessageCircle, BookOpen, ArrowRight, Sparkles, X,
} from 'lucide-react';

const journey = [
  {
    icon: Upload,
    label: 'Tải tài liệu',
    desc: 'Upload PPT, PDF hoặc video thuyết trình',
    gradient: 'from-blue-500 to-blue-600',
    bg: 'bg-blue-50',
    border: 'border-l-blue-500',
  },
  {
    icon: Brain,
    label: 'AI phân tích',
    desc: 'Nhận nhận xét chi tiết và điểm số từ AI',
    gradient: 'from-purple-500 to-purple-600',
    bg: 'bg-purple-50',
    border: 'border-l-purple-500',
  },
  {
    icon: MessageCircle,
    label: 'Luyện Q&A phản biện',
    desc: 'Giả lập hội đồng chấm với câu hỏi AI',
    gradient: 'from-indigo-500 to-blue-600',
    bg: 'bg-indigo-50',
    border: 'border-l-indigo-500',
  },
  {
    icon: BookOpen,
    label: 'Học tiếng Anh',
    desc: 'Từ vựng chuyên ngành theo trình độ',
    gradient: 'from-violet-500 to-purple-600',
    bg: 'bg-violet-50',
    border: 'border-l-violet-500',
  },
];

export function WelcomeModal() {
  const { user } = useAuth();
  const { phase, dismissWelcome, skipAll } = useOnboarding();

  useEffect(() => {
    if (phase !== 'welcome') return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skipAll();
      if (e.key === 'Enter') dismissWelcome();
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [phase, skipAll, dismissWelcome]);

  const firstName = user?.name?.split(' ').slice(-1)[0] || 'bạn';

  return (
    <AnimatePresence>
      {phase === 'welcome' && (
        <motion.div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-title"
        >
          {/* Backdrop */}
          <motion.div
            className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={skipAll}
          />

          {/* Card */}
          <motion.div
            className="relative bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden"
            initial={{ opacity: 0, scale: 0.88, y: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24, delay: 0.05 }}
          >
            {/* Gradient bar */}
            <div className="h-1.5 bg-gradient-to-r from-blue-500 via-purple-500 to-indigo-500" />

            {/* Close */}
            <button
              onClick={skipAll}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors z-10"
              aria-label="Đóng"
            >
              <X size={18} />
            </button>

            <div className="px-7 sm:px-8 pt-7 pb-2">
              {/* Badge */}
              <motion.div
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-600 text-xs font-semibold rounded-full mb-5"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
              >
                <Sparkles size={13} />
                Chào mừng đến với ThesisCore
              </motion.div>

              {/* Heading */}
              <motion.h2
                id="welcome-title"
                className="text-2xl font-bold text-gray-900 mb-1.5"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
              >
                Xin chào, {firstName}!
              </motion.h2>
              <motion.p
                className="text-gray-500 text-sm leading-relaxed mb-7"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
              >
                Hành trình luyện tập thuyết trình bắt đầu từ đây.
                <br />
                Chỉ cần <strong className="text-gray-700">4 bước đơn giản</strong>:
              </motion.p>

              {/* Journey */}
              <div className="space-y-2.5 mb-6">
                {journey.map((step, i) => {
                  const Icon = step.icon;
                  return (
                    <motion.div
                      key={step.label}
                      className={`flex items-center gap-4 p-3.5 rounded-xl border-l-4 ${step.border} ${step.bg}/40 transition-colors`}
                      initial={{ opacity: 0, x: -24 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.3 + i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className={`flex-shrink-0 w-10 h-10 bg-gradient-to-br ${step.gradient} rounded-xl flex items-center justify-center text-white shadow-sm`}>
                        <Icon size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">
                          Bước {i + 1}
                        </span>
                        <p className="text-sm font-semibold text-gray-800 -mt-0.5">
                          {step.label}
                        </p>
                        <p className="text-xs text-gray-500">{step.desc}</p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="px-7 sm:px-8 pb-7 flex items-center justify-between">
              <button
                onClick={skipAll}
                className="text-sm text-gray-400 hover:text-gray-600 transition-colors font-medium"
              >
                Bỏ qua
              </button>
              <motion.button
                onClick={dismissWelcome}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-xl shadow-lg shadow-blue-200/50 hover:shadow-xl hover:shadow-blue-300/50 transition-all"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
              >
                Khám phá ngay
                <ArrowRight size={16} />
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
