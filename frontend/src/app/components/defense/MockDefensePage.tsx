import { useState } from 'react';
import { PageType } from '@/app/App';
import { DefenseSetup, DefenseConfig } from './DefenseSetup';
import { DefenseRoom } from './DefenseRoom';
import { DefenseReport } from './DefenseReport';

type Phase = 'setup' | 'room' | 'report';

export interface DefenseQuestion {
  question: string;
  difficulty: string;
  category: string;
  asker?: string;
}

const toDefenseQuestions = (raw: any[]): DefenseQuestion[] =>
  (raw || []).map((q: any) => ({
    question: q.question,
    difficulty: q.difficulty,
    category: q.category,
    asker: q.asker,
  }));

// Mở thẳng report khi được điều hướng từ lịch sử luyện tập trên Dashboard.
const readOpenReportId = (key: string): string => {
  try {
    const id = localStorage.getItem(key);
    if (id) localStorage.removeItem(key);
    return id || '';
  } catch {
    return '';
  }
};

export function MockDefensePage({ onNavigate }: { onNavigate: (page: PageType) => void }) {
  const [initialReportId] = useState(() => readOpenReportId('defenseOpenReportId'));
  const [phase, setPhase] = useState<Phase>(initialReportId ? 'report' : 'setup');
  const [defenseId, setDefenseId] = useState(initialReportId);
  const [questions, setQuestions] = useState<DefenseQuestion[]>([]);
  const [config, setConfig] = useState<DefenseConfig>({ language: 'vi', timePerQuestion: 90 });
  const [maxTurns, setMaxTurns] = useState(6);
  // Phiên mở lại từ lịch sử (sau refresh/thoát) → DefenseRoom hỏi server lượt hiện tại.
  const [isResume, setIsResume] = useState(false);
  // Blob ghi âm từng câu (chỉ giữ trong phiên, không lưu server) để nghe lại ở report.
  const [recordings, setRecordings] = useState<Record<number, Blob>>({});

  const handleStarted = (session: any, cfg: DefenseConfig) => {
    setDefenseId(session._id);
    setQuestions(toDefenseQuestions(session.questions));
    setMaxTurns(session.maxTurns ?? 6);
    setConfig(cfg);
    setIsResume(false);
    setRecordings({});
    setPhase('room');
  };

  // Tiếp tục phiên dở từ lịch sử — `session` là báo cáo đầy đủ (đã strip rootQueue).
  const handleResume = (session: any) => {
    setDefenseId(session._id);
    setQuestions(toDefenseQuestions(session.questions));
    setMaxTurns(session.maxTurns ?? 6);
    setConfig({
      language: session.language === 'en' ? 'en' : 'vi',
      timePerQuestion: ([60, 90, 120].includes(session.timePerQuestion) ? session.timePerQuestion : 90) as DefenseConfig['timePerQuestion'],
    });
    setIsResume(true);
    setRecordings({}); // bản ghi cũ chỉ tồn tại ở client phiên trước — không khôi phục được
    setPhase('room');
  };

  // Xem lại báo cáo của một phiên đã xong (không có audio nghe lại — spec không lưu audio).
  const handleOpenReport = (id: string) => {
    setDefenseId(id);
    setRecordings({});
    setPhase('report');
  };

  const handleRestart = () => {
    setDefenseId('');
    setQuestions([]);
    setMaxTurns(6);
    setIsResume(false);
    setRecordings({});
    setPhase('setup');
  };

  if (phase === 'room') {
    return (
      <DefenseRoom
        defenseId={defenseId}
        questions={questions}
        language={config.language}
        timePerQuestion={config.timePerQuestion}
        maxTurns={maxTurns}
        resume={isResume}
        onFinished={(recs) => { setRecordings(recs); setPhase('report'); }}
      />
    );
  }
  if (phase === 'report') {
    return <DefenseReport defenseId={defenseId} recordings={recordings} onNavigate={onNavigate} onRestart={handleRestart} />;
  }
  return <DefenseSetup onNavigate={onNavigate} onStarted={handleStarted} onResume={handleResume} onOpenReport={handleOpenReport} />;
}
