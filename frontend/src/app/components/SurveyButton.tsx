import { ClipboardList } from 'lucide-react';
import { SURVEY_URL } from '@/app/lib/survey';

// Nút nổi mời làm khảo sát — xếp phía trên nút "Góp ý" (bottom-20), tránh chồng
// nút "Lên đầu trang" (bottom-6). Chỉ mount khi đã đăng nhập & không ở trang admin.
export function SurveyButton() {
  return (
    <a
      href={SURVEY_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-36 right-6 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 px-4 py-3 text-sm font-medium text-white shadow-lg transition-transform hover:scale-105"
      aria-label="Tham gia khảo sát ý kiến (mở tab mới)"
    >
      <ClipboardList className="h-4 w-4" />
      Khảo sát
    </a>
  );
}
