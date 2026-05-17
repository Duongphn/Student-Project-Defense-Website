import { Response } from 'express';
import { AnalysisResult } from '../models/AnalysisResult';
import { DocumentModel } from '../models/Document';
import { Activity } from '../models/Activity';
import { AIService } from '../services/ai.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';

export const analyzeDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
  const doc = await DocumentModel.findOne({ _id: req.params.id, userId: req.user._id });
  if (!doc) throw ApiError.notFound('Tai lieu khong ton tai');

  doc.status = 'analyzing';
  await doc.save();

  const lastAnalysis = await AnalysisResult.findOne({ userId: req.user._id }).sort({ createdAt: -1 });

  try {
    const presentationMode = req.user.presentationMode || 'thesis_defense';
    const aiData = await AIService.generateAnalysis(doc, presentationMode);

    const analysis = await AnalysisResult.create({
      documentId: doc._id,
      userId: req.user._id,
      presentationMode,
      ...aiData,
      previousScore: lastAnalysis?.overallScore,
    });

    doc.status = 'done';
    doc.score = Math.round(aiData.overallScore * 10);
    doc.analysisResult = analysis._id as any;
    await doc.save();

    await Activity.create({
      userId: req.user._id,
      action: `Hoan thanh phan tich AI cho "${doc.name}"`,
      detail: `Diem tong: ${aiData.overallScore}/10`,
      type: 'analysis',
    });

    res.status(201).json({ success: true, data: analysis });
  } catch (error) {
    doc.status = 'error';
    await doc.save();
    throw error;
  }
});

export const getLatestAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filter: Record<string, any> = { userId: req.user._id };
  if (typeof req.query.documentId === 'string') {
    filter.documentId = req.query.documentId;
  }

  const analysis = await AnalysisResult.findOne(filter).sort({ createdAt: -1 }).lean();
  if (!analysis) throw ApiError.notFound('Chua co ket qua phan tich nao');

  res.json({ success: true, data: analysis });
});

export const getAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analysis = await AnalysisResult.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!analysis) throw ApiError.notFound('Ket qua phan tich khong ton tai');

  res.json({ success: true, data: analysis });
});

export const getDocumentAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analysis = await AnalysisResult.findOne({ documentId: req.params.id, userId: req.user._id })
    .sort({ createdAt: -1 })
    .lean();
  if (!analysis) throw ApiError.notFound('Tai lieu chua co ket qua phan tich');

  res.json({ success: true, data: analysis });
});
