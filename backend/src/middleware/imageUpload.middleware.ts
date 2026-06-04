import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { getUploadDir } from '../utils/uploadPaths';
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
