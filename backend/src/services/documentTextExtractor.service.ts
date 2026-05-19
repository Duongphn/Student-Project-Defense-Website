import fs from 'fs';
import path from 'path';
import { parseOffice } from 'officeparser';
import { resolveUploadedFilePath } from '../utils/uploadPaths';
const pdfParse = require('pdf-parse');

export type ExtractedDocumentType = 'pdf' | 'pptx' | 'ppt' | 'docx' | 'txt' | 'video' | 'unsupported';

export interface ExtractedDocumentContent {
  plainText: string;
  sourceType: ExtractedDocumentType;
  pagesOrSlides: number;
  warnings: string[];
}

const MIN_USEFUL_TEXT_LENGTH = 80;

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

    try {
      const dataBuffer = fs.readFileSync(filePath);
      const data = await pdfParse(dataBuffer);
      const plainText = normalizeText(data.text || '');

      if (isTextTooShort(plainText)) {
        warnings.push('PDF có rất ít text trích xuất được. Nếu đây là PDF scan ảnh, cần OCR trước khi đánh giá chính xác.');
      }

      return {
        plainText,
        sourceType: 'pdf',
        pagesOrSlides: data.numpages || 0,
        warnings,
      };
    } catch (err) {
      console.error('Error parsing PDF', err);
      return {
        plainText: '',
        sourceType: 'pdf',
        pagesOrSlides: 0,
        warnings: ['Lỗi khi đọc file PDF.'],
      };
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
      console.error('Error parsing PPTX', err);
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
      const plainText = normalizeText(fs.readFileSync(filePath, 'utf8'));
      return {
        plainText,
        sourceType: 'txt',
        pagesOrSlides: plainText ? 1 : 0,
        warnings: isTextTooShort(plainText) ? ['Dàn ý có rất ít text để phân tích.'] : [],
      };
    } catch (err) {
      console.error('Error parsing TXT', err);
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
      console.error('Error parsing outline document', err);
      return {
        plainText: '',
        sourceType,
        pagesOrSlides: 0,
        warnings: ['Lỗi khi đọc file dàn ý.'],
      };
    }
  }
}
