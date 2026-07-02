// Quyết định thuần: khi nào cần OCR bằng Gemini vision thay cho text-layer.
// Ngưỡng 80 mirror MIN_USEFUL_TEXT_LENGTH trong documentTextExtractor.service.ts.
// v1: chỉ áp dụng cho PDF (scan/ảnh). plainText truyền vào đã được normalize ở
// text-layer nên dùng trim().length là đủ.
const MIN_VISION_TRIGGER_LENGTH = 80;

export function shouldUseVision(sourceType: string, plainText: string): boolean {
  return sourceType === 'pdf' && (plainText || '').trim().length < MIN_VISION_TRIGGER_LENGTH;
}
