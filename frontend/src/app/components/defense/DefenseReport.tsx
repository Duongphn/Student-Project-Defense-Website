import { PageType } from '@/app/App';

interface DefenseReportProps {
  defenseId: string;
  onNavigate: (page: PageType) => void;
  onRestart: () => void;
}

export function DefenseReport(_props: DefenseReportProps) {
  return <div className="py-16 text-center text-gray-500">Đang xây dựng báo cáo...</div>;
}
