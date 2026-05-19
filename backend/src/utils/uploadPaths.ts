import fs from 'fs';
import os from 'os';
import path from 'path';
import { env } from '../config/env';

let cachedUploadDir: string | undefined;

function ensureWritableDirectory(dir: string): boolean {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function getUploadDir(): string {
  if (cachedUploadDir) return cachedUploadDir;

  const configuredDir = path.resolve(env.UPLOAD_DIR);
  if (ensureWritableDirectory(configuredDir)) {
    cachedUploadDir = configuredDir;
    return cachedUploadDir;
  }

  const fallbackDir = path.resolve(os.tmpdir(), 'thesiscore', 'uploads');
  if (ensureWritableDirectory(fallbackDir)) {
    console.warn(
      `[uploads] Cannot write to UPLOAD_DIR "${configuredDir}". Falling back to "${fallbackDir}". ` +
        'On Render, attach a Persistent Disk at the configured mount path for durable uploads.'
    );
    cachedUploadDir = fallbackDir;
    return cachedUploadDir;
  }

  throw new Error(`Cannot create a writable upload directory. Tried "${configuredDir}" and "${fallbackDir}".`);
}

export function resolveUploadedFilePath(fileUrl: string): string {
  const uploadRoot = getUploadDir();
  const relativePath = fileUrl.replace(/^\/?uploads[\\/]/, '');
  const resolved = path.resolve(uploadRoot, relativePath);

  if (resolved !== uploadRoot && !resolved.startsWith(`${uploadRoot}${path.sep}`)) {
    throw new Error('Invalid uploaded file path');
  }

  return resolved;
}
