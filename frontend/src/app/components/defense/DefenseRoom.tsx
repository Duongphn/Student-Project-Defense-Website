import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Volume2, Square, AlertCircle, RotateCw, SkipForward, Loader2, LogOut } from 'lucide-react';
import { defenseAPI } from '@/services/api';
import { notify } from '@/app/lib/notify';
import { useAudioRecorder } from './useAudioRecorder';
import { speakQuestion, cancelSpeech, clearAudioCache } from './tts';
import { DefenseAvatar, type AvatarExpression } from './DefenseAvatar';
import type { DefenseQuestion } from './MockDefensePage';

// Vẽ 5 cột sóng âm theo mức âm THẬT từ mic (AnalyserNode), cập nhật qua DOM ref
// (rAF) để không re-render React mỗi frame. Nếu không lấy được stream/AudioContext,
// cột giữ nguyên — chấm đỏ "Đang ghi âm" bên cạnh vẫn đảm bảo có chỉ báo sống.
function MicWaveform({ getStream }: { getStream: () => MediaStream | null }) {
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    const stream = getStream();
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!stream || !AC) return;
    let raf = 0;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AC();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const bins = [2, 4, 6, 9, 12];
      const loop = () => {
        analyser.getByteFrequencyData(data);
        barRefs.current.forEach((el, i) => {
          if (el) el.style.height = `${30 + (data[bins[i]] / 255) * 70}%`;
        });
        raf = requestAnimationFrame(loop);
      };
      loop();
    } catch { /* giữ cột tĩnh nếu trình duyệt chặn AudioContext */ }
    return () => { cancelAnimationFrame(raf); ctx?.close().catch(() => {}); };
  }, [getStream]);

  return (
    <div className="flex items-end gap-1 h-10" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          ref={(el) => { barRefs.current[i] = el; }}
          className="w-1.5 rounded-full bg-gradient-to-t from-blue-600 to-purple-500"
          style={{ height: '30%', transition: 'height .08s linear' }}
        />
      ))}
    </div>
  );
}

// Bảo vệ thử mô phỏng buổi học trên lớp: người hỏi là giảng viên hoặc bạn cùng lớp.
// Persona lấy theo `asker` mà backend (chế độ class_presentation) gắn cho mỗi câu;
// thiếu asker thì mặc định là Giảng viên.
// `stops` = cặp màu hex cho khuôn mặt SVG của DefenseAvatar, khớp với gradient
// tailwind `color` để hai cách hiển thị (avatar động + chấm tiến độ) đồng bộ màu.
const PERSONAS: Record<string, { initials: string; color: string; stops: [string, string] }> = {
  'Giảng viên': { initials: 'GV', color: 'from-blue-500 to-blue-700', stops: ['#3b82f6', '#1d4ed8'] },
  'Bạn cùng lớp': { initials: 'B', color: 'from-purple-500 to-purple-700', stops: ['#a855f7', '#7e22ce'] },
};

function personaFor(asker?: string) {
  const name = asker === 'Bạn cùng lớp' ? 'Bạn cùng lớp' : 'Giảng viên';
  return { name, ...PERSONAS[name] };
}

type Stage = 'asking' | 'answering' | 'evaluating' | 'finishing' | 'mic_error';

interface DefenseRoomProps {
  defenseId: string;
  questions: DefenseQuestion[]; // chỉ chứa câu gốc đầu tiên khi vào phòng (đầy đủ khi resume)
  language: 'vi' | 'en';
  timePerQuestion: number;
  maxTurns: number;
  // Mở lại phiên dở (sau refresh/thoát): không đọc lại câu 0 mà hỏi server lượt
  // hiện tại qua /next (idempotent — trả lại câu chưa trả lời hoặc câu kế).
  resume?: boolean;
  onFinished: (recordings: Record<number, Blob>) => void;
}

export function DefenseRoom({ defenseId, questions: initialQuestions, language, timePerQuestion, maxTurns, resume, onFinished }: DefenseRoomProps) {
  const [questions, setQuestions] = useState<DefenseQuestion[]>(initialQuestions);
  const [currentIndex, setCurrentIndex] = useState(resume ? Math.max(initialQuestions.length - 1, 0) : 0);
  const [stage, setStage] = useState<Stage>(resume ? 'evaluating' : 'asking');
  const [secondsLeft, setSecondsLeft] = useState(timePerQuestion);
  // Giọng Gemini cho câu đầu cần vài giây để sinh (bắt đầu ngay khi vào phòng).
  // `preparing` = đang tải audio, chưa có tiếng → UI hiện chỉ báo "đang tải giọng đọc".
  const [preparing, setPreparing] = useState(!resume);
  // Phản ứng của người hỏi theo điểm câu vừa chấm (happy/unconvinced) — hiện trong
  // lúc chờ lượt kế, xoá khi câu mới bắt đầu.
  const [reaction, setReaction] = useState<AvatarExpression | null>(null);
  // Nút kết thúc sớm dùng xác nhận 2 bước (bấm lần 2 mới kết thúc) — không dùng
  // window.confirm để khỏi chặn event loop trình duyệt.
  const [confirmEnd, setConfirmEnd] = useState(false);
  const recorder = useAudioRecorder();
  const uploadsRef = useRef<Promise<unknown>[]>([]);
  const stoppingRef = useRef(false);
  // Blob ghi âm từng câu — giữ ở CLIENT để nghe lại trong cùng phiên (backend cố ý
  // không lưu audio). Mất khi reload, đúng spec "không lưu audio".
  const recordingsRef = useRef<Record<number, Blob>>({});

  const question = questions[currentIndex];
  const judge = personaFor(question?.asker);

  // Ánh xạ TRỰC TIẾP state machine -> biểu cảm avatar (trang trí). `preparing` (đang
  // tải giọng) ưu tiên hơn 'asking' để hiện "đang suy nghĩ" lúc chờ TTS. Khi có điểm
  // câu vừa chấm, `reaction` (happy/unconvinced) đè lên 'thinking' lúc chờ lượt kế.
  const expression: AvatarExpression = preparing
    ? 'thinking'
    : stage === 'asking'
      ? 'speaking'
      : stage === 'answering'
        ? 'listening'
        : stage === 'evaluating' || stage === 'finishing'
          ? (reaction ?? 'thinking')
          : 'idle'; // mic_error
  const avatarHint = preparing
    ? 'đang chuẩn bị…'
    : stage === 'asking'
      ? 'đang đặt câu hỏi'
      : stage === 'answering'
        ? 'đang lắng nghe'
        : stage === 'evaluating'
          ? 'đang phân tích…'
          : stage === 'mic_error'
            ? 'đang chờ'
            : '';

  // Dọn giọng đọc + cache object URL khi rời phòng (tránh rò bộ nhớ). Chạy 1 lần.
  useEffect(() => {
    return () => {
      cancelSpeech();
      clearAudioCache();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Đang trong buổi mà reload/đóng tab là mất bản ghi client-side — chặn bằng hộp
  // thoại xác nhận của trình duyệt. Phiên trên server vẫn resume lại được.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // Resume: hỏi server lượt hiện tại thay vì đọc lại câu 0. /next idempotent nên
  // an toàn kể cả khi câu cuối chưa trả lời (trả lại đúng câu đó).
  useEffect(() => {
    if (resume) void advance();
    // Chạy đúng 1 lần khi vào phòng ở chế độ resume.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Đổi trạng thái/câu → thu lại xác nhận "kết thúc sớm" đang mở.
  useEffect(() => {
    setConfirmEnd(false);
  }, [stage, currentIndex]);

  // Giai đoạn hỏi: TTS đọc xong → tự bật thu âm + đồng hồ.
  useEffect(() => {
    if (stage !== 'asking') return;
    let cancelled = false;
    setPreparing(true);
    (async () => {
      await speakQuestion({
        defenseId,
        questionIndex: currentIndex,
        text: question.question,
        lang: language,
        // Có tiếng (cloud hoặc giọng trình duyệt) → tắt chỉ báo "đang tải".
        onPlaybackStart: () => { if (!cancelled) setPreparing(false); },
      });
      if (cancelled) return;
      setPreparing(false); // phòng khi không có tiếng nào phát được
      try {
        await recorder.start();
        setSecondsLeft(timePerQuestion);
        setStage('answering');
      } catch {
        // Mất quyền/không truy cập được mic: KHÔNG bỏ qua âm thầm — hiện lỗi để
        // người dùng thử lại câu này (hoặc chủ động bỏ qua).
        if (!cancelled) setStage('mic_error');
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

  // Lấy lượt kế tiếp từ server (follow-up / câu gốc / kết thúc) rồi chuyển trạng thái.
  const advance = async (skip = false) => {
    setStage('evaluating');
    try {
      let res;
      try {
        res = await defenseAPI.next(defenseId, skip ? { skip: true } : undefined);
      } catch {
        // Rớt mạng thoáng qua không nên kết thúc cả buổi — thử lại đúng 1 lần
        // (endpoint idempotent). Vẫn lỗi thì rơi xuống catch ngoài.
        res = await defenseAPI.next(defenseId, skip ? { skip: true } : undefined);
      }
      if (res.done || !res.question || typeof res.questionIndex !== 'number') {
        setStage('finishing');
        void Promise.allSettled(uploadsRef.current).then(() => onFinished(recordingsRef.current));
        return;
      }
      const q = res.question;
      setQuestions((prev) => {
        const copy = prev.slice();
        copy[res.questionIndex!] = { question: q.question, difficulty: q.difficulty, category: q.category, asker: q.asker };
        return copy;
      });
      setReaction(null); // câu mới → người hỏi trở về trạng thái trung tính
      setCurrentIndex(res.questionIndex);
      setStage('asking');
    } catch {
      // /next lỗi cả sau retry → kết thúc buổi an toàn (báo cáo hiện những câu đã chấm).
      setStage('finishing');
      void Promise.allSettled(uploadsRef.current).then(() => onFinished(recordingsRef.current));
    }
  };

  // Người dùng chủ động kết thúc buổi: bỏ câu đang dở (server đánh dấu 'failed'),
  // finalize ngay — các câu đã chấm vẫn vào báo cáo.
  const endSession = async () => {
    stoppingRef.current = true; // chặn tick đồng hồ bắn finishAnswer song song
    cancelSpeech();
    setStage('finishing');
    try {
      await recorder.stop(); // bỏ bản ghi dở (nếu đang thu)
    } catch { /* mic đã tắt */ }
    try {
      await defenseAPI.next(defenseId, { end: true });
    } catch { /* lỗi mạng: phiên còn dở trên server → vẫn "Tiếp tục" được từ lịch sử */ }
    void Promise.allSettled(uploadsRef.current).then(() => onFinished(recordingsRef.current));
  };

  // Thử lại câu hiện tại sau khi lỗi mic (đọc lại câu hỏi + xin mic lại).
  const retryQuestion = () => setStage('asking');
  // Chủ động bỏ qua câu này (lỗi mic) → báo server bỏ câu hiện tại rồi sang câu kế.
  const skipQuestion = () => { void advance(true); };

  const finishAnswer = async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    const idx = currentIndex;
    const blob = await recorder.stop();
    if (blob.size > 0) recordingsRef.current[idx] = blob;

    // Chấm INLINE: phải chờ chấm xong (để server có transcript) trước khi xin câu kế.
    // Retry 1 lần; vẫn lỗi thì để báo cáo hiện "chưa chấm được" cho câu này.
    setStage('evaluating');
    const upload = (async () => {
      try {
        return await defenseAPI.submitAudio(defenseId, idx, blob);
      } catch {
        try {
          return await defenseAPI.submitAudio(defenseId, idx, blob);
        } catch {
          return null; // server giữ pending/failed → báo cáo ghi rõ
        }
      }
    })();
    uploadsRef.current.push(upload);
    const result = await upload; // đợi chấm xong
    if (!result) {
      // Cả 2 lần gửi đều lỗi — báo ngay cho người dùng, không nuốt lỗi thành im lặng
      // (báo cáo cuối buổi vẫn ghi rõ câu này "chưa chấm được").
      notify.error(null, 'Không gửi được câu trả lời này. Báo cáo sẽ ghi câu này là chưa chấm được.');
    }
    // Người hỏi phản ứng theo điểm câu vừa chấm — hiện trong lúc chờ lượt kế.
    const score = result?.grading?.aiScore;
    if (typeof score === 'number') {
      setReaction(score >= 7 ? 'happy' : score < 5 ? 'unconvinced' : null);
    }
    await advance(); // rồi mới xin lượt kế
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
      {/* Người hỏi ảo phản ứng theo trạng thái (TRANG TRÍ — aria-hidden). Trạng thái
          thật cho trình đọc màn hình nằm ở các khối role="status" bên dưới. */}
      <div className="flex flex-col items-center gap-3 mb-8">
        <DefenseAvatar expression={expression} colors={judge.stops} size={108} />
        <div className="text-center" aria-hidden="true">
          <p className="font-semibold text-gray-900">{judge.name}</p>
          {avatarHint && <p className="text-xs text-gray-500">{avatarHint}</p>}
        </div>
        {/* Dải tiến độ: 1 chấm / lượt đã hỏi, màu theo persona; tối đa maxTurns lượt */}
        <div className="flex items-center gap-2" aria-hidden="true">
          {Array.from({ length: maxTurns }).map((_, i) => {
            const asked = questions[i];
            const p = personaFor(asked?.asker);
            const active = i === currentIndex;
            const exists = i < questions.length;
            return (
              <span
                key={i}
                title={exists ? p.name : 'chưa hỏi'}
                className={`rounded-full transition-all ${exists ? `bg-gradient-to-br ${p.color}` : 'bg-gray-200'} ${
                  active ? 'w-3 h-3 ring-2 ring-offset-1 ring-blue-200' : exists ? 'w-2 h-2 opacity-60' : 'w-2 h-2 opacity-30'
                }`}
              />
            );
          })}
        </div>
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
            Câu {currentIndex + 1}{question.asker ? ` · ${judge.name}` : ''}
          </span>
          <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-600">{question.category}</span>
        </div>
        <p className="text-lg text-gray-900 leading-relaxed">{question.question}</p>
      </motion.div>

      {/* Trạng thái */}
      {stage === 'asking' && (
        <div
          className="flex items-center justify-center gap-2 text-blue-600 font-medium py-6"
          role="status"
          aria-live="polite"
        >
          {preparing ? (
            <>
              <Loader2 className="animate-spin" size={20} aria-hidden="true" />
              Đang tải giọng đọc...
            </>
          ) : (
            <>
              <Volume2 className="animate-pulse" size={20} aria-hidden="true" />
              {judge.name} đang đặt câu hỏi...
            </>
          )}
        </div>
      )}

      {stage === 'evaluating' && (
        <div className="flex items-center justify-center gap-2 text-purple-600 font-medium py-6" role="status" aria-live="polite">
          <Loader2 className="animate-spin" size={20} aria-hidden="true" />
          Đang phân tích câu trả lời...
        </div>
      )}

      {stage === 'answering' && (
        <div className="flex flex-col items-center gap-5 py-4">
          {/* Sóng âm theo mức mic thật */}
          <MicWaveform getStream={recorder.getStream} />

          {/* Chỉ báo ghi âm sống — đảm bảo người dùng biết mic đang hoạt động */}
          <div className="flex items-center gap-2 text-sm font-medium text-red-600" role="status" aria-live="polite">
            <span className={`w-2.5 h-2.5 rounded-full bg-red-500 ${recorder.isRecording ? 'animate-pulse' : 'opacity-40'}`} />
            {recorder.isRecording ? 'Đang ghi âm' : 'Mic chưa sẵn sàng'}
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

      {stage === 'mic_error' && (
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
            <AlertCircle size={26} aria-hidden="true" />
          </div>
          <div>
            <p className="font-semibold text-gray-900 mb-1">Không truy cập được micro</p>
            <p className="text-sm text-gray-500 max-w-sm">
              Hãy cho phép quyền micro trên trình duyệt và đảm bảo không có ứng dụng khác đang dùng mic, rồi thử lại câu này.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={retryQuestion}
              style={{ minHeight: 44 }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold shadow hover:opacity-90 transition-opacity"
            >
              <RotateCw size={16} /> Thử lại câu này
            </button>
            <button
              onClick={skipQuestion}
              style={{ minHeight: 44 }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-gray-200 text-gray-600 font-medium hover:bg-gray-50 transition-colors"
            >
              <SkipForward size={16} /> Bỏ qua câu này
            </button>
          </div>
        </div>
      )}

      {/* Kết thúc sớm — xác nhận 2 bước, câu đang dở bị bỏ, các câu đã chấm vẫn vào báo cáo */}
      <div className="mt-10 text-center">
        {confirmEnd ? (
          <div className="inline-flex flex-wrap items-center justify-center gap-3">
            <span className="text-sm text-gray-500">Kết thúc ngay? Câu đang dở sẽ không được chấm.</span>
            <button
              onClick={() => void endSession()}
              style={{ minHeight: 44 }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors"
            >
              <LogOut size={14} /> Kết thúc buổi
            </button>
            <button
              onClick={() => setConfirmEnd(false)}
              style={{ minHeight: 44 }}
              className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 font-medium hover:bg-gray-50 transition-colors"
            >
              Tiếp tục
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmEnd(true)}
            className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-red-600 transition-colors"
          >
            <LogOut size={14} /> Kết thúc buổi sớm
          </button>
        )}
      </div>
    </div>
  );
}
