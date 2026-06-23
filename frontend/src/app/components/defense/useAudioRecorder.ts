import { useRef, useState, useCallback, useEffect } from 'react';

/**
 * Bọc MediaRecorder: start() xin mic + bắt đầu thu, stop() trả về Blob audio.
 * Chrome/Edge/Firefox → audio/webm;codecs=opus, Safari → audio/mp4.
 */
export function useAudioRecorder() {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const [isRecording, setIsRecording] = useState(false);

  // Unmount giữa lúc đang thu → tắt mic để không giữ stream (đèn mic) sau khi rời trang.
  useEffect(() => () => {
    mountedRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    // Đang thu rồi thì bỏ qua — tránh ghi đè recorder/stream cũ gây rò mic.
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return;

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Unmount xảy ra TRONG lúc xin mic → cleanup effect đã chạy (stream lúc đó null),
    // nên phải tự tắt stream vừa cấp ở đây, nếu không sẽ rò mic vĩnh viễn.
    if (!mountedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    streamRef.current = stream;
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
    const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.start();
    mediaRecorderRef.current = rec;
    setIsRecording(true);
  }, []);

  // Stream đang thu — để DefenseRoom vẽ waveform từ mức âm thật (AnalyserNode)
  // thay vì animation giả. Ổn định qua các render (useCallback) nên không re-trigger effect.
  const getStream = useCallback(() => streamRef.current, []);

  const stop = useCallback((): Promise<Blob> => {
    return new Promise((resolve) => {
      const rec = mediaRecorderRef.current;
      const cleanup = () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setIsRecording(false);
      };
      if (!rec || rec.state === 'inactive') {
        cleanup();
        resolve(new Blob(chunksRef.current, { type: 'audio/webm' }));
        return;
      }
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        cleanup();
        resolve(blob);
      };
      rec.stop();
    });
  }, []);

  return { isRecording, start, stop, getStream };
}
