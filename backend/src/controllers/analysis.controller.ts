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
  if (!doc) throw ApiError.notFound('Tài liệu không tồn tại');

  // Get previous score for comparison
  const lastAnalysis = await AnalysisResult.findOne({ userId: req.user._id })
    .sort({ createdAt: -1 });

  // Generate AI analysis
  const presentationMode = req.user.presentationMode || 'thesis_defense';
  const mockData = await AIService.generateAnalysis(doc, presentationMode);

  const analysis = await AnalysisResult.create({
    documentId: doc._id,
    userId: req.user._id,
    presentationMode,
    ...mockData,
    previousScore: lastAnalysis?.overallScore,
  });

  // Update document
  doc.status = 'done';
  doc.score = Math.round(mockData.overallScore * 10);
  doc.analysisResult = analysis._id as any;
  await doc.save();

  await Activity.create({
    userId: req.user._id,
    action: `Hoàn thành phân tích AI cho "${doc.name}"`,
    detail: `Điểm tổng: ${mockData.overallScore}/10`,
    type: 'analysis',
  });

  res.status(201).json({ success: true, data: analysis });
});

export const getLatestAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analysis = await AnalysisResult.findOne({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .lean();

  if (!analysis) throw ApiError.notFound('Chưa có kết quả phân tích nào');

  res.json({ success: true, data: analysis });
});

export const getAnalysis = asyncHandler(async (req: AuthRequest, res: Response) => {
  const analysis = await AnalysisResult.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!analysis) throw ApiError.notFound('Kết quả phân tích không tồn tại');

  res.json({ success: true, data: analysis });
});
