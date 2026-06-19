import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Volume2, Square } from 'lucide-react';
import { defenseAPI } from '@/services/api';
import { useAudioRecorder } from './useAudioRecorder';
import { speakQuestion, cancelSpeech } from './tts';
import type { DefenseQuestion } from './MockDefensePage';

// Bảo vệ thử mô phỏng buổi học trên lớp: người hỏi là giảng viên hoặc bạn cùng lớp.
// Persona lấy theo `asker` mà backend (chế độ class_presentation) gắn cho mỗi câu;
// thiếu asker thì mặc định là Giảng viên.
const PERSONAS: Record<string, { initials: string; color: string }> = {
  'Giảng viên': { initials: 'GV', color: 'from-blue-500 to-blue-700' },
  'Bạn cùng lớp': { initials: 'B', color: 'from-purple-500 to-purple-700' },
};

function personaFor(asker?: string) {
  const name = asker === 'Bạn cùng lớp' ? 'Bạn cùng lớp' : 'Giảng viên';
  return { name, ...PERSONAS[name] };
}

type Stage = 'asking' | 'answering' | 'finishing';

interface DefenseRoomProps {
  defenseId: string;
  questions: DefenseQuestion[];
  language: 'vi' | 'en';
  timePerQuestion: number;
  onFinished: () => void;
}

export function DefenseRoom({ defenseId, questions, language, timePerQuestion, onFinished }: DefenseRoomProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [stage, setStage] = useState<Stage>('asking');
  const [secondsLeft, setSecondsLeft] = useState(timePerQuestion);
  const recorder = useAudioRecorder();
  const uploadsRef = useRef<Promise<unknown>[]>([]);
  const stoppingRef = useRef(false);

  const question = questions[currentIndex];
  const judge = personaFor(question.asker);

  // Giai đoạn hỏi: TTS đọc xong → tự bật thu âm + đồng hồ.
  useEffect(() => {
    if (stage !== 'asking') return;
    let cancelled = false;
    (async () => {
      await speakQuestion(question.question, language);
      if (cancelled) return;
      try {
        await recorder.start();
        setSecondsLeft(timePerQuestion);
        setStage('answering');
      } catch {
        // Mất quyền mic giữa buổi: bỏ qua câu này (báo cáo sẽ hiện "chưa chấm được").
        goNext(currentIndex);
      }
    })();
    return () => {
      cancelled = true;
      cancelSpeech();
    };
    // recorder.start/timePerQuestion ổn định; chỉ chạy lại khi đổi câu/stage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, currentIndex]);

  // Đếm ngược khi đang trả lời. Câu mới bắt đầu trả lời → mở khoá stoppingRef
  // tại đây (không reset đồng bộ cuối finishAnswer) để tick cũ không lọt vào lần nữa.
  useEffect(() => {
    if (stage !== 'answering') return;
    stoppingRef.current = false;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        // Chạm 0 → dừng ngay đồng hồ rồi gửi, tick không thể đẩy xuống âm/bắn lại.
        if (s <= 1) {
          clearInterval(t);
          void finishAnswer();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
    // finishAnswer ổn định theo stage/currentIndex; chỉ chạy lại khi đổi câu/stage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, currentIndex]);

  const goNext = (idx: number) => {
    if (idx + 1 < questions.length) {
      setCurrentIndex(idx + 1);
      setStage('asking');
    } else {
      setStage('finishing');
      void Promise.allSettled(uploadsRef.current).then(onFinished);
    }
  };

  const finishAnswer = async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    const idx = currentIndex;
    const blob = await recorder.stop();

    // Upload + chấm chạy NỀN — buổi tiếp tục câu kế, không bắt người dùng chờ.
    // Retry 1 lần khi lỗi; vẫn lỗi thì để báo cáo hiện "chưa chấm được".
    const upload = (async () => {
      try {
        await defenseAPI.submitAudio(defenseId, idx, blob);
      } catch {
        try {
          await defenseAPI.submitAudio(defenseId, idx, blob);
        } catch {
          /* gradingStatus phía server còn 'pending'/'failed' → báo cáo ghi rõ */
        }
      }
    })();
    uploadsRef.current.push(upload);

    // stoppingRef được mở khoá lại khi câu kế bước vào giai đoạn 'answering'
    // (xem effect đếm ngược) — không reset đồng bộ ở đây để tránh tick cũ re-enter.
    goNext(idx);
  };

  const minutes = Math.floor(Math.max(secondsLeft, 0) / 60);
  const seconds = Math.max(secondsLeft, 0) % 60;

  if (stage === 'finishing') {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 border-3 border-blue-100 rounded-full" />
          <div className="absolute inset-0 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
        </div>
        <p className="text-gray-500 font-medium">Đang chấm các câu trả lời...</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      {/* Hàng người hỏi: 1 avatar / câu, theo vai trò giảng viên hoặc bạn cùng lớp */}
      <div className="flex justify-center gap-6 mb-8">
        {questions.map((q, i) => {
          const p = personaFor(q.asker);
          const active = i === currentIndex;
          return (
            <div key={i} className={`flex flex-col items-center gap-2 transition-opacity ${active ? '' : 'opacity-40'}`}>
              <div
                className={`w-14 h-14 rounded-full bg-gradient-to-br ${p.color} text-white flex items-center justify-center font-bold ${
                  active ? 'ring-4 ring-blue-200' : ''
                }`}
              >
                {p.initials}
              </div>
              <span className="text-xs text-gray-600 font-medium">{p.name}</span>
            </div>
          );
        })}
      </div>

      {/* Câu hỏi */}
      <motion.div
        key={currentIndex}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-blue-700">
            Câu {currentIndex + 1}/{questions.length} · {judge.name}
          </span>
          <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-600">{question.category}</span>
        </div>
        <p className="text-lg text-gray-900 leading-relaxed">{question.question}</p>
      </motion.div>

      {/* Trạng thái */}
      {stage === 'asking' && (
        <div className="flex items-center justify-center gap-2 text-blue-600 font-medium py-6">
          <Volume2 className="animate-pulse" size={20} />
          {judge.name} đang đặt câu hỏi...
        </div>
      )}

      {stage === 'answering' && (
        <div className="flex flex-col items-center gap-5 py-4">
          {/* Sóng âm: máy đang nghe */}
          <div className="flex items-end gap-1 h-10">
            {[0, 1, 2, 3, 4].map((i) => (
              <motion.span
                key={i}
                className="w-1.5 rounded-full bg-gradient-to-t from-blue-600 to-purple-500"
                animate={{ height: ['30%', '100%', '45%', '80%', '30%'] }}
                transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
              />
            ))}
          </div>

          <div className={`text-3xl font-bold tabular-nums ${secondsLeft <= 10 ? 'text-red-600' : 'text-gray-900'}`}>
            {minutes}:{String(seconds).padStart(2, '0')}
          </div>

          <button
            onClick={() => void finishAnswer()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold shadow hover:opacity-90 transition-opacity"
          >
            <Square size={16} /> Trả lời xong
          </button>
          <p className="text-xs text-gray-400">Mỗi câu chỉ trả lời một lần — không thu lại được.</p>
        </div>
      )}
    </div>
  );
}
