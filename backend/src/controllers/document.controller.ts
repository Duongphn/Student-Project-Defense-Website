import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { DocumentModel } from '../models/Document';
import { Activity } from '../models/Activity';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { FILE_TYPES } from '../utils/constants';
import { resolveUploadedFilePath } from '../utils/uploadPaths';
import { parsePagination } from '../utils/pagination';
import { decodeMultipartFilename } from '../utils/decodeFilename';

function getFileType(filename: string): 'ppt' | 'pdf' | 'video' | 'outline' {
  const ext = path.extname(filename).toLowerCase();
  if (FILE_TYPES.ppt.includes(ext as any)) return 'ppt';
  if (FILE_TYPES.pdf.includes(ext as any)) return 'pdf';
  if (FILE_TYPES.outline.includes(ext as any)) return 'outline';
  return 'video';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const uploadDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.file) throw ApiError.badRequest('Vui lòng chọn file để tải lên');

  // Optional grouping into a practice session, and optional versioning of an
  // edited file (replacesDocumentId) so the old version becomes score history.
  const { sessionId, replacesDocumentId } = (req.body || {}) as {
    sessionId?: string;
    replacesDocumentId?: string;
  };

  // Khôi phục tên file tiếng Việt (multer giải mã latin1 → mojibake).
  const originalName = decodeMultipartFilename(req.file.originalname);

  let doc;
  try {
    doc = await DocumentModel.create({
      userId: req.user!._id,
      ...(sessionId ? { sessionId } : {}),
      ...(replacesDocumentId ? { replacesDocumentId } : {}),
      name: originalName,
      type: getFileType(originalName),
      fileUrl: `/uploads/${req.file.filename}`,
      fileSize: formatFileSize(req.file.size),
      status: 'uploaded',
    });
  } catch (err) {
    // DB write hỏng (vd sessionId/replacesDocumentId sai ObjectId) → xoá file multer đã
    // lưu để không rác ổ đĩa vĩnh viễn.
    fs.promises.unlink(req.file.path).catch(() => {});
    throw err;
  }

  await Activity.create({
    userId: req.user!._id,
    action: `Tải lên tài liệu "${originalName}"`,
    detail: `Loại: ${doc.type.toUpperCase()} · ${doc.fileSize}`,
    type: 'upload',
  });

  res.status(201).json({ success: true, data: doc });
});

export const getDocuments = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { limit, offset } = parsePagination(req);
  // Loại extractedText (OCR toàn văn, có thể hàng trăm KB) — FE không đọc, và endpoint
  // getDocument bị FE poll 2s/lần trong lúc phân tích.
  const docs = await DocumentModel.find({ userId: req.user!._id })
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .select('-extractedText')
    .lean();

  res.json({ success: true, data: docs });
});

export const getDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  // FE poll endpoint này 2s/lần khi phân tích → loại extractedText (nặng, FE không đọc).
  const doc = await DocumentModel.findOne({ _id: req.params.id, userId: req.user!._id }).select('-extractedText');
  if (!doc) throw ApiError.notFound('Tài liệu không tồn tại');

  res.json({ success: true, data: doc });
});

export const deleteDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  const doc = await DocumentModel.findOneAndDelete({ _id: req.params.id, userId: req.user!._id });
  if (!doc) throw ApiError.notFound('Tài liệu không tồn tại');

  // Delete physical file (async to avoid blocking the event loop)
  const filePath = resolveUploadedFilePath(doc.fileUrl);
  if (fs.existsSync(filePath)) {
    await fs.promises.unlink(filePath);
  }

  res.json({ success: true, message: 'Xóa tài liệu thành công' });
});

export const downloadDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  const doc = await DocumentModel.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!doc) throw ApiError.notFound('Tài liệu không tồn tại');

  let filePath: string;
  try {
    filePath = resolveUploadedFilePath(doc.fileUrl);
  } catch {
    throw ApiError.notFound('Tài liệu không tồn tại');
  }
  if (!fs.existsSync(filePath)) throw ApiError.notFound('File không tồn tại trên server');

  res.sendFile(filePath, {
    headers: {
      'Content-Disposition': `inline; filename="${encodeURIComponent(doc.name)}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
});
