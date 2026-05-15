import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { DocumentModel } from '../models/Document';
import { Activity } from '../models/Activity';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { FILE_TYPES } from '../utils/constants';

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

  const doc = await DocumentModel.create({
    userId: req.user._id,
    name: req.file.originalname,
    type: getFileType(req.file.originalname),
    fileUrl: `/uploads/${req.file.filename}`,
    fileSize: formatFileSize(req.file.size),
    status: 'uploading',
  });

  // Update status to analyzing after a short delay (simulate processing)
  setTimeout(async () => {
    await DocumentModel.findByIdAndUpdate(doc._id, { status: 'analyzing' });
  }, 1000);

  await Activity.create({
    userId: req.user._id,
    action: `Tải lên tài liệu "${req.file.originalname}"`,
    detail: `Loại: ${doc.type.toUpperCase()} · ${doc.fileSize}`,
    type: 'upload',
  });

  res.status(201).json({ success: true, data: doc });
});

export const getDocuments = asyncHandler(async (req: AuthRequest, res: Response) => {
  const docs = await DocumentModel.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: docs });
});

export const getDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  const doc = await DocumentModel.findOne({ _id: req.params.id, userId: req.user._id });
  if (!doc) throw ApiError.notFound('Tài liệu không tồn tại');

  res.json({ success: true, data: doc });
});

export const deleteDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  const doc = await DocumentModel.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  if (!doc) throw ApiError.notFound('Tài liệu không tồn tại');

  // Delete physical file
  const filePath = path.resolve(doc.fileUrl.replace('/uploads/', 'uploads/'));
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  res.json({ success: true, message: 'Xóa tài liệu thành công' });
});
