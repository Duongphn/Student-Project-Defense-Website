export type FeedbackLanguage = 'vi' | 'en';

type Props = {
  value: FeedbackLanguage;
  onChange: (value: FeedbackLanguage) => void;
  disabled?: boolean;
  /** Nhãn phụ giải thích phạm vi (vd "Nhận xét & câu hỏi sẽ viết bằng ngôn ngữ này"). */
  hint?: string;
};

const OPTIONS: { id: FeedbackLanguage; label: string; flag: string }[] = [
  { id: 'vi', label: 'Tiếng Việt', flag: '🇻🇳' },
  { id: 'en', label: 'English', flag: '🇬🇧' },
];

/**
 * Segmented control chọn ngôn ngữ feedback AI (nhận xét + câu hỏi + chấm điểm).
 * Chọn theo từng lần; mặc định tiếng Việt.
 */
export function FeedbackLanguageToggle({ value, onChange, disabled, hint }: Props) {
  return (
    <div>
      <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1" role="group" aria-label="Ngôn ngữ feedback">
        {OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(opt.id)}
              className={[
                'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                active ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700',
              ].join(' ')}
            >
              <span aria-hidden>{opt.flag}</span>
              {opt.label}
            </button>
          );
        })}
      </div>
      {hint ? <p className="mt-2 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
