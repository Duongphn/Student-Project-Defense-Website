/**
 * Đọc câu hỏi bằng giọng trình duyệt. Resolve khi đọc xong;
 * nếu máy không có TTS/không có giọng phù hợp thì resolve ngay (spec: chỉ hiển thị chữ).
 */
export function speakQuestion(text: string, lang: 'vi' | 'en'): Promise<void> {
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
    // Safety net: TTS treo (voices chưa load, tab nền...) thì không chặn flow quá 30s.
    setTimeout(finish, 30_000);
  });
}

export function cancelSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
