import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Request, Response, NextFunction } from 'express';
import { getUploadDir } from '../utils/uploadPaths';
import { ApiError } from '../utils/ApiError';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_AVATAR_SIZE_BYTES,
} from '../utils/constants';

const avatarDir = path.join(getUploadDir(), 'avatars');
fs.mkdirSync(avatarDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, avatarDir),
  filename: (_req, file, cb) => {
    const suffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `avatar-${suffix}${ext}`);
  },
});

const fileFilter = (
  _req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const extOk = (ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext);
  const mimeOk = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.mimetype);
  if (extOk && mimeOk) return cb(null, true);
  cb(new Error(`Ảnh không hợp lệ. Chấp nhận: ${ALLOWED_IMAGE_EXTENSIONS.join(', ')}`));
};

export const imageUpload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_AVATAR_SIZE_BYTES },
});

/**
 * Verifies the real file content by its magic bytes (signature), not the
 * client-supplied extension or Content-Type — both of which are trivially
 * spoofable. Returns true only for genuine JPEG / PNG / WEBP files.
 */
function hasValidImageSignature(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) return true;
  // WEBP: "RIFF" .... "WEBP"
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) return true;
  return false;
}

async function readSignature(filePath: string): Promise<Buffer> {
  const fh = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(12);
    await fh.read(buf, 0, 12, 0);
    return buf;
  } finally {
    await fh.close();
  }
}

/**
 * Avatar upload middleware: runs multer, normalises rejections to HTTP 400
 * (multer otherwise surfaces as a 500), then validates the stored file's real
 * content signature and deletes anything that isn't a genuine image.
 */
export function avatarUpload(req: Request, res: Response, next: NextFunction) {
  imageUpload.single('avatar')(req, res, async (err: unknown) => {
    if (err) {
      const message =
        err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
          ? `Ảnh quá lớn (tối đa ${Math.round(MAX_AVATAR_SIZE_BYTES / (1024 * 1024))}MB).`
          : err instanceof Error
            ? err.message
            : 'Ảnh không hợp lệ';
      return next(ApiError.badRequest(message));
    }
    if (!req.file) return next();
    try {
      const sig = await readSignature(req.file.path);
      if (!hasValidImageSignature(sig)) {
        await fs.promises.unlink(req.file.path).catch(() => {});
        return next(ApiError.badRequest('Tệp tải lên không phải ảnh hợp lệ (JPEG, PNG hoặc WEBP).'));
      }
    } catch {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return next(ApiError.badRequest('Không thể xử lý ảnh tải lên.'));
    }
    next();
  });
}
