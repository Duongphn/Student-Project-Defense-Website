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

export function MockDefensePage({ onNavigate }: { onNavigate: (page: PageType) => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [defenseId, setDefenseId] = useState('');
  const [questions, setQuestions] = useState<DefenseQuestion[]>([]);
  const [config, setConfig] = useState<DefenseConfig>({ language: 'vi', timePerQuestion: 90 });
  const [maxTurns, setMaxTurns] = useState(6);
  // Blob ghi âm từng câu (chỉ giữ trong phiên, không lưu server) để nghe lại ở report.
  const [recordings, setRecordings] = useState<Record<number, Blob>>({});

  const handleStarted = (session: any, cfg: DefenseConfig) => {
    setDefenseId(session._id);
    setQuestions(session.questions.map((q: any) => ({
      question: q.question,
      difficulty: q.difficulty,
      category: q.category,
      asker: q.asker,
    })));
    setMaxTurns(session.maxTurns ?? 6);
    setConfig(cfg);
    setPhase('room');
  };

  const handleRestart = () => {
    setDefenseId('');
    setQuestions([]);
    setMaxTurns(6);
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
        onFinished={(recs) => { setRecordings(recs); setPhase('report'); }}
      />
    );
  }
  if (phase === 'report') {
    return <DefenseReport defenseId={defenseId} recordings={recordings} onNavigate={onNavigate} onRestart={handleRestart} />;
  }
  return <DefenseSetup onNavigate={onNavigate} onStarted={handleStarted} />;
}
