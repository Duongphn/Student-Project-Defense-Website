import { Response } from 'express';
import { VocabularyProgress } from '../models/VocabularyProgress';
import { Activity } from '../models/Activity';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { vocabularyData, phrasesData } from '../seed/vocabulary.seed';

export const getVocabulary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { level, category } = req.query;

  let filtered = vocabularyData;
  if (level && typeof level === 'string') {
    filtered = filtered.filter(v => v.level === level);
  }
  if (category && typeof category === 'string') {
    filtered = filtered.filter(v => v.category === category);
  }

  res.json({ success: true, data: filtered });
});

export const getPhrases = asyncHandler(async (_req: AuthRequest, res: Response) => {
  res.json({ success: true, data: phrasesData });
});

export const getProgress = asyncHandler(async (req: AuthRequest, res: Response) => {
  let progress = await VocabularyProgress.findOne({ userId: req.user._id });

  if (!progress) {
    progress = await VocabularyProgress.create({
      userId: req.user._id,
      learnedWords: [],
      totalWords: vocabularyData.length,
    });
  }

  res.json({
    success: true,
    data: {
      learnedWords: progress.learnedWords,
      totalWords: vocabularyData.length,
      percentage: Math.round((progress.learnedWords.length / vocabularyData.length) * 100),
    },
  });
});

export const updateProgress = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { word } = req.body;

  let progress = await VocabularyProgress.findOne({ userId: req.user._id });

  if (!progress) {
    progress = await VocabularyProgress.create({
      userId: req.user._id,
      learnedWords: [],
      totalWords: vocabularyData.length,
    });
  }

  if (word && !progress.learnedWords.includes(word)) {
    progress.learnedWords.push(word);
    progress.lastUpdated = new Date();
    await progress.save();

    // Log every 10 words
    if (progress.learnedWords.length % 10 === 0) {
      await Activity.create({
        userId: req.user._id,
        action: `Học được ${progress.learnedWords.length} từ vựng`,
        detail: `Tiến độ: ${Math.round((progress.learnedWords.length / vocabularyData.length) * 100)}%`,
        type: 'english',
      });
    }
  }

  res.json({
    success: true,
    data: {
      learnedWords: progress.learnedWords,
      totalWords: vocabularyData.length,
      percentage: Math.round((progress.learnedWords.length / vocabularyData.length) * 100),
    },
  });
});
