import { GoogleGenAI, Modality } from '@google/genai';
import { env } from '../config/env';
import { withRetry } from '../utils/retry';
import { DefenseVoiceRole, buildTtsPrompt, pcmToWav } from './tts.helpers';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

// Tên giọng prebuilt theo role (đổi được qua env).
export function voiceForRole(role: DefenseVoiceRole): string {
  return role === 'classmate' ? env.TTS_VOICE_CLASSMATE : env.TTS_VOICE_LECTURER;
}

// Gọi Gemini TTS → Buffer WAV. Ném lỗi nếu API không trả audio (caller fallback).
export async function synthesizeSpeech(
  text: string,
  role: DefenseVoiceRole,
  language: 'vi' | 'en',
): Promise<Buffer> {
  const voiceName = voiceForRole(role);
  const prompt = buildTtsPrompt(text, role, language);
  const res = await withRetry(() =>
    ai.models.generateContent({
      model: env.TTS_MODEL,
      contents: prompt,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
      },
    }),
  );
  const data = res.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!data) throw new Error('Gemini TTS không trả audio');
  return pcmToWav(Buffer.from(data, 'base64'));
}
