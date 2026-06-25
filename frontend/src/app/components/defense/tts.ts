import { defenseAPI } from '@/services/api';

/**
 * Đọc câu hỏi Mock Defense. Ưu tiên giọng Gemini (qua backend, đọc đúng từ tiếng
 * Anh + giọng theo persona). Lỗi/không có TTS → fallback Web Speech của trình
 * duyệt. Resolve khi đọc xong.
 */

// Cache object URL theo "defenseId:questionIndex" để prefetch/nghe lại không tải lại.
const audioCache = new Map<string, string>();
let currentAudio: HTMLAudioElement | null = null;

function cacheKey(defenseId: string, i: number): string {
  return `${defenseId}:${i}`;
}

// Lấy (hoặc tải + cache) object URL audio cho 1 câu. null nếu server không trả audio.
async function getAudioUrl(defenseId: string, questionIndex: number): Promise<string | null> {
  const key = cacheKey(defenseId, questionIndex);
  const cached = audioCache.get(key);
  if (cached) return cached;
  const blob = await defenseAPI.fetchTTS(defenseId, questionIndex);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  audioCache.set(key, url);
  return url;
}

// Prefetch audio (fire-and-forget) — nuốt lỗi để không chặn UI.
export function prefetchQuestionAudio(defenseId: string, questionIndex: number): void {
  getAudioUrl(defenseId, questionIndex).catch(() => {});
}

// Phát object URL. Resolve `true` nếu nghe được (onended), `false` nếu KHÔNG phát
// được — onerror (CSP chặn blob:, lỗi giải mã) hoặc play() bị reject (autoplay
// chặn) — để caller fallback sang giọng trình duyệt thay vì im lặng. Safety-net
// 30s coi như phát ổn (tránh đọc chồng) phòng audio treo không bắn end/error.
function playUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    currentAudio = audio;
    let done = false;
    let safetyTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(safetyTimer);
      if (currentAudio === audio) currentAudio = null;
      resolve(ok);
    };
    audio.onended = () => finish(true);
    // Lỗi nguồn (CSP chặn blob:, giải mã thất bại) → báo bại để fallback.
    audio.onerror = () => finish(false);
    // Autoplay/nguồn bị chặn → reject → báo bại để fallback (không treo).
    audio.play().catch(() => finish(false));
    // Safety-net: audio treo thì coi như xong (true) để không đọc chồng giọng.
    safetyTimer = setTimeout(() => finish(true), 30_000);
  });
}

export interface SpeakOptions {
  defenseId: string;
  questionIndex: number;
  text: string;
  lang: 'vi' | 'en';
}

export async function speakQuestion(opts: SpeakOptions): Promise<void> {
  cancelSpeech();
  let url: string | null = null;
  try {
    url = await getAudioUrl(opts.defenseId, opts.questionIndex);
  } catch {
    url = null;
  }
  if (url) {
    const played = await playUrl(url);
    if (played) return;
    // Phát giọng cloud thất bại (vd CSP chặn blob:, lỗi giải mã) → KHÔNG im lặng,
    // rơi xuống Web Speech của trình duyệt (không bị CSP chi phối).
  }
  await speakQuestionBrowser(opts.text, opts.lang);
}

// Fallback: Web Speech của trình duyệt (giữ logic bản gốc).
function speakQuestionBrowser(text: string, lang: 'vi' | 'en'): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
    const prefix = lang === 'vi' ? 'vi' : 'en';
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (voice) utter.voice = voice;
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    utter.onend = finish;
    utter.onerror = finish;
    window.speechSynthesis.speak(utter);
    setTimeout(finish, 30_000);
  });
}

export function cancelSpeech(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

// Giải phóng object URL đã cache — gọi khi rời phòng để tránh rò bộ nhớ.
export function clearAudioCache(): void {
  for (const url of audioCache.values()) URL.revokeObjectURL(url);
  audioCache.clear();
}
