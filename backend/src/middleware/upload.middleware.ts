import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { ALLOWED_EXTENSIONS } from '../utils/constants';
import { getUploadDir } from '../utils/uploadPaths';
import { ApiError } from '../utils/ApiError';

const uploadDir = getUploadDir();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_EXTENSIONS.includes(ext as any)) {
    cb(null, true);
  } else {
    // ApiError (không phải Error thuần) để error middleware trả 400 kèm thông báo, thay vì
    // nuốt thành 500 "Lỗi hệ thống" + track sai thành lỗi server.
    cb(ApiError.badRequest(`Không hỗ trợ định dạng file ${ext}. Cho phép: ${ALLOWED_EXTENSIONS.join(', ')}`));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: parseInt(env.MAX_FILE_SIZE) },
});

// ── Magic-byte verification (chạy SAU multer, trước controller) ──────────────
// Chặn trường hợp user đổi tên `.exe` thành `.pdf` để bypass extension filter.
// Đọc 16 bytes đầu của file vừa lưu và so với signature đã biết của định dạng.

interface Signature {
  offset: number;
  bytes: number[];
}

const SIGNATURES: Record<string, Signature[]> = {
  '.pdf':  [{ offset: 0, bytes: [0x25, 0x50, 0x44, 0x46] }], // %PDF
  '.pptx': [{ offset: 0, bytes: [0x50, 0x4B, 0x03, 0x04] }], // ZIP (PK..)
  '.docx': [{ offset: 0, bytes: [0x50, 0x4B, 0x03, 0x04] }],
  '.ppt':  [{ offset: 0, bytes: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1] }], // CFB
  '.doc':  [{ offset: 0, bytes: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1] }],
  '.mp4':  [{ offset: 4, bytes: [0x66, 0x74, 0x79, 0x70] }], // ftyp
  '.mov':  [{ offset: 4, bytes: [0x66, 0x74, 0x79, 0x70] }],
  '.avi':  [{ offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] }], // RIFF
};
// .txt không có magic; chấp nhận mọi nội dung (đã filter qua extension).

function matchesSignature(buf: Buffer, sig: Signature): boolean {
  if (buf.length < sig.offset + sig.bytes.length) return false;
  for (let i = 0; i < sig.bytes.length; i++) {
    if (buf[sig.offset + i] !== sig.bytes[i]) return false;
  }
  return true;
}

export function verifyUploadedFileType(req: Request, res: Response, next: NextFunction): void {
  const file = (req as any).file as Express.Multer.File | undefined;
  if (!file) return next();

  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === '.txt') return next(); // txt không check magic.

  const signatures = SIGNATURES[ext];
  if (!signatures) return next(); // ext lạ — đã bị fileFilter reject.

  try {
    const fd = fs.openSync(file.path, 'r');
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);

    const ok = signatures.some((sig) => matchesSignature(buf, sig));
    if (!ok) {
      fs.unlink(file.path, () => {});
      res.status(400).json({
        success: false,
        message: `Nội dung file không khớp với định dạng ${ext}. File có thể đã bị đổi tên hoặc hỏng.`,
      });
      return;
    }
    next();
  } catch (err) {
    console.error('[verifyUploadedFileType] read error', err);
    fs.unlink(file.path, () => {});
    res.status(400).json({ success: false, message: 'Không đọc được file để kiểm tra định dạng.' });
  }
}
