import { Request, Response } from 'express';
import { getTaxonomy } from '../config/subjects.config';
import { asyncHandler } from '../utils/asyncHandler';

export const listSubjects = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: getTaxonomy() });
});
