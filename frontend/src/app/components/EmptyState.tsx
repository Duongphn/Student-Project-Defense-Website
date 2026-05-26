import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  gradient?: string;
  compact?: boolean;
}

export function EmptyState({
  icon, title, description,
  actionLabel, onAction,
  secondaryLabel, onSecondary,
  gradient = 'from-blue-500 to-purple-600',
  compact = false,
}: EmptyStateProps) {
  return (
    <motion.div
      className={`flex flex-col items-center text-center px-4 ${compact ? 'py-8' : 'py-14'}`}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div
        className={`${compact ? 'w-12 h-12 mb-4' : 'w-16 h-16 mb-5'} bg-gradient-to-br ${gradient} rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-200/30`}
        initial={{ scale: 0.8 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.1 }}
      >
        {icon}
      </motion.div>
      <h3 className={`${compact ? 'text-base' : 'text-lg'} font-bold text-gray-800 mb-1.5`}>{title}</h3>
      <p className={`text-sm text-gray-500 max-w-sm leading-relaxed ${actionLabel ? 'mb-5' : ''}`}>
        {description}
      </p>
      {actionLabel && onAction && (
        <motion.button
          onClick={onAction}
          className={`flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r ${gradient} text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-200/40 hover:shadow-lg transition-all`}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
        >
          {actionLabel}
          <ArrowRight size={15} />
        </motion.button>
      )}
      {secondaryLabel && onSecondary && (
        <button
          onClick={onSecondary}
          className="mt-3 text-xs text-gray-400 hover:text-gray-600 font-medium transition-colors"
        >
          {secondaryLabel}
        </button>
      )}
    </motion.div>
  );
}
