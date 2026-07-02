import fs from 'fs';
import path from 'path';
import { parseOffice } from 'officeparser';
import { resolveUploadedFilePath } from '../utils/uploadPaths';
import { logger } from '../config/logger';
// pdf-parse v2 exports a PDFParse class (not a callable function like v1).
const { PDFParse } = require('pdf-parse');

export type ExtractedDocumentType = 'pdf' | 'pptx' | 'ppt' | 'docx' | 'txt' | 'video' | 'unsupported';

export interface ExtractedDocumentContent {
  plainText: string;
  sourceType: ExtractedDocumentType;
  pagesOrSlides: number;
  warnings: string[];
}

const MIN_USEFUL_TEXT_LENGTH = 80;

// In-memory cache: extract PDF/PPTX/DOCX là chi phí cao (vài giây cho file lớn).
// Cùng 1 doc thường được extract 2-3 lần trong vòng đời 1 analysis + Q&A session.
// Key = `${filePath}:${mtimeMs}` để invalidate khi file bị overwrite.
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 50;

interface CacheEntry {
  value: ExtractedDocumentContent;
  expiresAt: number;
}

const extractCache = new Map<string, CacheEntry>();

function cacheGet(key: string): ExtractedDocumentContent | undefined {
  const entry = extractCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt < Date.now()) {
    extractCache.delete(key);
    return undefined;
  }
  // LRU-style: refresh recency bằng cách xoá rồi set lại.
  extractCache.delete(key);
  extractCache.set(key, entry);
  return entry.value;
}

function cacheSet(key: string, value: ExtractedDocumentContent): void {
  if (extractCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = extractCache.keys().next().value;
    if (oldest !== undefined) extractCache.delete(oldest);
  }
  extractCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function buildCacheKey(filePath: string): string | null {
  try {
    const stat = fs.statSync(filePath);
    return `${filePath}:${stat.mtimeMs}:${stat.size}`;
  } catch {
    return null;
  }
}

function resolveUploadPath(fileUrl: string): string {
  return resolveUploadedFilePath(fileUrl);
}

function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isTextTooShort(text: string): boolean {
  return normalizeText(text).length < MIN_USEFUL_TEXT_LENGTH;
}

function countNodesByType(nodes: any[] = [], type: string): number {
  return nodes.reduce((count, node) => {
    const ownCount = node?.type === type ? 1 : 0;
    return count + ownCount + countNodesByType(node?.children || [], type);
  }, 0);
}

export class DocumentTextExtractor {
  static async extract(fileUrl: string, type: string): Promise<ExtractedDocumentContent> {
    const filePath = resolveUploadPath(fileUrl);
    const ext = path.extname(filePath).toLowerCase();

    if (!fs.existsSync(filePath)) {
      return {
        plainText: '',
        sourceType: 'unsupported',
        pagesOrSlides: 0,
        warnings: ['Không tìm thấy file đã upload trên server.'],
      };
    }

    const cacheKey = buildCacheKey(filePath);
    if (cacheKey) {
      const cached = cacheGet(cacheKey);
      if (cached) return cached;
    }

    const result = await this.extractImpl(filePath, ext, type);
    // Chỉ cache khi trích xuất được text thật. Cache cả kết quả rỗng/lỗi sẽ khiến
    // một lần parse hỏng tạm thời (PPTX/PDF lớn) "dính" suốt CACHE_TTL_MS, làm
    // analysis/Q&A/defense trả "No content." một cách ngẫu nhiên.
    if (cacheKey && result.plainText) cacheSet(cacheKey, result);
    return result;
  }

  private static async extractImpl(filePath: string, ext: string, type: string): Promise<ExtractedDocumentContent> {
    if (type === 'pdf') {
      return this.extractPdf(filePath);
    }

    if (type === 'ppt' && ext === '.pptx') {
      return this.extractPptx(filePath);
    }

    if (type === 'ppt') {
      return {
        plainText: '',
        sourceType: 'ppt',
        pagesOrSlides: 0,
        warnings: ['File .ppt cũ chưa được hỗ trợ trích xuất nội dung. Vui lòng chuyển sang .pptx để AI đánh giá.'],
      };
    }

    if (type === 'video') {
      return {
        plainText: '',
        sourceType: 'video',
        pagesOrSlides: 0,
        warnings: ['Video không có text trực tiếp; transcript và media metrics sẽ được xử lý qua media analysis nếu có thể.'],
      };
    }

    if (type === 'outline' && ext === '.txt') {
      return this.extractTxt(filePath);
    }

    if (type === 'outline' && (ext === '.docx' || ext === '.doc')) {
      return this.extractOfficeOutline(filePath, ext === '.docx' ? 'docx' : 'unsupported');
    }

    return {
      plainText: '',
      sourceType: 'unsupported',
      pagesOrSlides: 0,
      warnings: [`Định dạng ${type} chưa được hỗ trợ trích xuất nội dung.`],
    };
  }

  private static async extractPdf(filePath: string): Promise<ExtractedDocumentContent> {
    const warnings: string[] = [];
    let parser: any;

    try {
      const dataBuffer = await fs.promises.readFile(filePath);
      parser = new PDFParse({ data: dataBuffer });
      const data = await parser.getText();
      // v2 appends "-- N of M --" page separators to text; drop them so the AI sees
      // only the document's own content.
      const rawText = (data.text || '').replace(/-- \d+ of \d+ --/g, '');
      const plainText = normalizeText(rawText);

      if (isTextTooShort(plainText)) {
        warnings.push('PDF có rất ít text trích xuất được. Nếu đây là PDF scan ảnh, cần OCR trước khi đánh giá chính xác.');
      }

      return {
        plainText,
        sourceType: 'pdf',
        pagesOrSlides: data.total || 0,
        warnings,
      };
    } catch (err) {
      logger.error({ err }, 'Error parsing PDF');
      return {
        plainText: '',
        sourceType: 'pdf',
        pagesOrSlides: 0,
        warnings: ['Lỗi khi đọc file PDF.'],
      };
    } finally {
      // Release pdf.js worker/resources held by the parser instance.
      try { await parser?.destroy?.(); } catch { /* ignore */ }
    }
  }

  private static async extractPptx(filePath: string): Promise<ExtractedDocumentContent> {
    const warnings: string[] = [];

    try {
      const ast = await parseOffice(filePath, {
        ignoreNotes: false,
        putNotesAtLast: false,
        outputErrorToConsole: false,
        extractAttachments: false,
        ocr: false,
      });

      const plainText = normalizeText(ast.toText());
      const slideCount = countNodesByType(ast.content, 'slide');
      const noteCount = countNodesByType(ast.content, 'note');

      if (isTextTooShort(plainText)) {
        warnings.push('PPTX có rất ít text trích xuất được. AI chưa đánh giá được nội dung nằm trong ảnh hoặc biểu đồ không có text.');
      }

      if (noteCount === 0) {
        warnings.push('Không tìm thấy speaker notes trong PPTX; AI chỉ đánh giá dựa trên text có trên slide.');
      }

      return {
        plainText,
        sourceType: 'pptx',
        pagesOrSlides: slideCount,
        warnings,
      };
    } catch (err) {
      logger.error({ err }, 'Error parsing PPTX');
      return {
        plainText: '',
        sourceType: 'pptx',
        pagesOrSlides: 0,
        warnings: ['Lỗi khi đọc file PPTX.'],
      };
    }
  }

  private static async extractTxt(filePath: string): Promise<ExtractedDocumentContent> {
    try {
      const plainText = normalizeText(await fs.promises.readFile(filePath, 'utf8'));
      return {
        plainText,
        sourceType: 'txt',
        pagesOrSlides: plainText ? 1 : 0,
        warnings: isTextTooShort(plainText) ? ['Dàn ý có rất ít text để phân tích.'] : [],
      };
    } catch (err) {
      logger.error({ err }, 'Error parsing TXT');
      return {
        plainText: '',
        sourceType: 'txt',
        pagesOrSlides: 0,
        warnings: ['Lỗi khi đọc file TXT.'],
      };
    }
  }

  private static async extractOfficeOutline(filePath: string, sourceType: ExtractedDocumentType): Promise<ExtractedDocumentContent> {
    if (sourceType === 'unsupported') {
      return {
        plainText: '',
        sourceType,
        pagesOrSlides: 0,
        warnings: ['File .doc cũ có thể không trích xuất được nội dung ổn định. Vui lòng dùng .docx hoặc .txt nếu có thể.'],
      };
    }

    try {
      const ast = await parseOffice(filePath, {
        outputErrorToConsole: false,
        extractAttachments: false,
        ocr: false,
      });
      const plainText = normalizeText(ast.toText());
      return {
        plainText,
        sourceType,
        pagesOrSlides: 1,
        warnings: isTextTooShort(plainText) ? ['Dàn ý có rất ít text để phân tích.'] : [],
      };
    } catch (err) {
      logger.error({ err }, 'Error parsing outline document');
      return {
        plainText: '',
        sourceType,
        pagesOrSlides: 0,
        warnings: ['Lỗi khi đọc file dàn ý.'],
      };
    }
  }
}
