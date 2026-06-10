import { DefenseQuestion } from './MockDefensePage';

interface DefenseRoomProps {
  defenseId: string;
  questions: DefenseQuestion[];
  language: 'vi' | 'en';
  timePerQuestion: number;
  onFinished: () => void;
}

export function DefenseRoom(_props: DefenseRoomProps) {
  return <div className="py-16 text-center text-gray-500">Đang xây dựng phòng bảo vệ...</div>;
}
