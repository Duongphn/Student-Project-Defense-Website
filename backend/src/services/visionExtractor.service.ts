import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { resolveUploadedFilePath } from '../utils/uploadPaths';
import { withTimeout, waitForActiveFile } from '../utils/genaiFiles';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

const EXTRACTION_PROMPT = `Trích xuất TOÀN BỘ nội dung text của tài liệu PDF này sang Markdown.
- Giữ đúng thứ tự đọc, heading, và danh sách.
- Chuyển bảng thành Markdown table.
- Giữ verbatim toàn bộ, đặc biệt tiếng Việt có dấu.
- KHÔNG bịa, KHÔNG tóm tắt, KHÔNG thêm lời mở đầu hay bình luận.
Chỉ trả về nội dung text đã trích, không kèm giải thích.`;

export class VisionExtractor {
  // OCR một PDF scan/ảnh bằng Gemini vision → Markdown. KHÔNG ném: lỗi → text rỗng + warning.
  static async extractPdfWithVision(fileUrl: string): Promise<{ text: string; warnings: string[] }> {
    let filePath: string;
    try {
      filePath = resolveUploadedFilePath(fileUrl);
    } catch (err: any) {
      logger.error({ err }, 'PDF vision OCR: invalid file path');
      return { text: '', warnings: ['Đường dẫn file PDF không hợp lệ để OCR.'] };
    }

    if (!fs.existsSync(filePath)) {
      return { text: '', warnings: ['Không tìm thấy file PDF để OCR bằng vision.'] };
    }

    const timeoutMs = Number.parseInt(env.MEDIA_ANALYSIS_TIMEOUT_MS, 10) || 180000;
    let uploadedName: string | undefined;

    try {
      const uploaded = await withTimeout(
        ai.files.upload({ file: filePath, config: { mimeType: 'application/pdf' } }),
        timeoutMs,
        'PDF upload for vision OCR',
      );
      uploadedName = uploaded.name;
      if (!uploadedName) throw new Error('AI provider did not return an uploaded file name');

      const active = await waitForActiveFile(ai, uploadedName, timeoutMs);
      if (!active.uri) throw new Error('AI provider did not return a usable file URI');

      const response = await withTimeout(
        ai.models.generateContent({
          model: env.EXTRACTION_VISION_MODEL,
          contents: [
            { fileData: { fileUri: active.uri, mimeType: active.mimeType || 'application/pdf' } },
            { text: EXTRACTION_PROMPT },
          ],
        }),
        timeoutMs,
        'PDF vision OCR',
      );

      return { text: (response.text || '').trim(), warnings: [] };
    } catch (err: any) {
      logger.error({ err }, 'PDF vision OCR failed');
      return { text: '', warnings: [`OCR vision thất bại: ${err?.message || 'Unknown error'}`] };
    } finally {
      if (uploadedName) {
        try {
          await ai.files.delete({ name: uploadedName });
        } catch (delErr) {
          logger.error({ err: delErr }, 'Failed to delete vision OCR file from AI provider');
        }
      }
    }
  }
}
