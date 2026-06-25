import { FileState, GoogleGenAI } from '@google/genai';

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Chặn một call AI treo vô hạn: thua promise gốc nếu nó settle trước, ngược lại reject.
export function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Poll Files API tới khi file rời trạng thái PROCESSING (active hoặc FAILED).
export async function waitForActiveFile(ai: GoogleGenAI, fileName: string, timeoutMs: number) {
  const startedAt = Date.now();
  let current = await ai.files.get({ name: fileName });
  while (current.state === FileState.PROCESSING) {
    if (Date.now() - startedAt > timeoutMs) throw new Error('File processing timed out');
    await sleep(2000);
    current = await ai.files.get({ name: fileName });
  }
  if (current.state === FileState.FAILED) {
    throw new Error(current.error?.message || 'File processing failed');
  }
  return current;
}
