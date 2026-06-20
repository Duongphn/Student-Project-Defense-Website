import { Response } from 'express';
import fs from 'fs';
import { PracticeSession } from '../models/PracticeSession';
import { DocumentModel } from '../models/Document';
import { AnalysisResult } from '../models/AnalysisResult';
import { QASession } from '../models/QASession';
import { Activity } from '../models/Activity';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { completedQAFilter } from '../utils/qaFilters';
import { presentScoreFromAnalysis, verdictBand } from '../utils/scoreUtils';
import { resolveUploadedFilePath } from '../utils/uploadPaths';
import { buildCombinedReport } from '../utils/sessionAggregate';

const round1 = (n: number) => Math.round(n * 10) / 10;

// Latest full AnalysisResult per documentId (newest first) for the given docs.
async function latestAnalysisByDoc(userId: any, docIds: any[]) {
  const map = new Map<string, any>();
  if (docIds.length === 0) return map;
  const analyses = await AnalysisResult.find({ userId, documentId: { $in: docIds } })
    .sort({ createdAt: -1 })
    .lean();
  for (const a of analyses) {
    const key = String(a.documentId);
    if (!map.has(key)) map.set(key, a);
  }
  return map;
}

// Build the active-file list + per-slot version history for one session's documents.
function buildFiles(
  sessionDocs: any[],
  analysisByDoc: Map<string, any>,
) {
  const byId = new Map(sessionDocs.map((d) => [String(d._id), d]));
  const superseded = new Set(
    sessionDocs.filter((d) => d.replacesDocumentId).map((d) => String(d.replacesDocumentId)),
  );
  const active = sessionDocs.filter((d) => !superseded.has(String(d._id)));

  const fileOf = (d: any) => {
    const a = analysisByDoc.get(String(d._id));
    return {
      documentId: String(d._id),
      name: d.name,
      type: d.type,
      status: d.status,
      score: typeof d.score === 'number' ? d.score : null, // 0-100 doc score
      present: a ? presentScoreFromAnalysis(a) : 0, // 0-10
      analyzedAt: a ? a.createdAt : null,
      uploadedAt: d.createdAt,
    };
  };

  return active.map((d) => {
    // Walk the replaces chain backward → score history (newest first incl. self).
    const versions: ReturnType<typeof fileOf>[] = [];
    let cur: any = d;
    const guard = new Set<string>();
    while (cur && !guard.has(String(cur._id))) {
      guard.add(String(cur._id));
      versions.push(fileOf(cur));
      cur = cur.replacesDocumentId ? byId.get(String(cur.replacesDocumentId)) : null;
    }
    return { ...fileOf(d), versions };
  });
}

function summarize(
  files: ReturnType<typeof buildFiles>,
  combinedPresent: number,
  reb?: { avg: number; count: number },
) {
  const analyzedCount = files.filter((f) => f.present > 0).length;
  const presentAvg = round1(combinedPresent);
  const hasQAPractice = !!reb && reb.count > 0;
  const rebuttalAvg = hasQAPractice ? reb!.avg : 0;
  const overall = hasQAPractice ? round1((presentAvg + rebuttalAvg) / 2) : presentAvg;
  return {
    fileCount: files.length,
    analyzedCount,
    present: presentAvg,
    rebuttal: rebuttalAvg,
    hasQAPractice,
    overall,
    verdict: verdictBand(overall),
  };
}

export const createSession = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { type, title } = req.body || {};
  const session = await PracticeSession.create({
    userId: req.user!._id,
    type: type === 'class_presentation' ? 'class_presentation' : 'thesis_defense',
    title: (title && String(title).trim()) || 'Buổi luyện tập',
  });

  await Activity.create({
    userId: req.user!._id,
    action: `Tao buoi luyen tap "${session.title}"`,
    detail: session.type === 'thesis_defense' ? 'Bao ve do an' : 'Thuyet trinh tren lop',
    type: 'upload',
  });

  res.status(201).json({ success: true, data: session });
});

export const getSessions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!._id;
  const sessions = await PracticeSession.find({ userId }).sort({ updatedAt: -1 }).lean();
  if (sessions.length === 0) {
    res.json({ success: true, data: [] });
    return;
  }

  const sessionIds = sessions.map((s) => s._id);
  const docs = await DocumentModel.find({ userId, sessionId: { $in: sessionIds } })
    .sort({ createdAt: 1 })
    .lean();
  const analysisByDoc = await latestAnalysisByDoc(userId, docs.map((d) => d._id));

  const rebRows = await QASession.aggregate<{ _id: any; avg: number; count: number }>([
    { $match: { ...completedQAFilter(userId), sessionId: { $in: sessionIds } } },
    { $group: { _id: '$sessionId', avg: { $avg: '$averageScore' }, count: { $sum: 1 } } },
  ]);
  const rebBySession = new Map<string, { avg: number; count: number }>();
  rebRows.forEach((r) => { if (r._id) rebBySession.set(String(r._id), { avg: round1(r.avg), count: r.count }); });

  const docsBySession = new Map<string, any[]>();
  docs.forEach((d) => {
    const key = String(d.sessionId);
    (docsBySession.get(key) || docsBySession.set(key, []).get(key)!).push(d);
  });

  const data = sessions.map((s) => {
    const files = buildFiles(docsBySession.get(String(s._id)) || [], analysisByDoc);
    const combined = buildCombinedReport(files, analysisByDoc);
    const summary = summarize(files, combined.present, rebBySession.get(String(s._id)));
    return {
      _id: s._id,
      type: s.type,
      title: s.title,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      ...summary,
    };
  });

  res.json({ success: true, data });
});

export const getSessionDetail = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!._id;
  const session = await PracticeSession.findOne({ _id: req.params.id, userId }).lean();
  if (!session) throw ApiError.notFound('Buoi luyen tap khong ton tai');

  const docs = await DocumentModel.find({ userId, sessionId: session._id }).sort({ createdAt: 1 }).lean();
  const analysisByDoc = await latestAnalysisByDoc(userId, docs.map((d) => d._id));
  const files = buildFiles(docs, analysisByDoc);
  const combined = buildCombinedReport(files, analysisByDoc);

  const completed = await QASession.find({ ...completedQAFilter(userId), sessionId: session._id })
    .select('averageScore createdAt')
    .lean();
  const reb = completed.length
    ? { avg: round1(completed.reduce((s, c) => s + (c.averageScore || 0), 0) / completed.length), count: completed.length }
    : undefined;
  const summary = summarize(files, combined.present, reb);

  // Session-level present-over-time (each analyzed version, oldest first).
  const timeline = files
    .flatMap((f) => f.versions.filter((v) => v.present > 0).map((v) => ({ present: v.present, date: v.analyzedAt })))
    .filter((x) => x.date)
    .sort((a, b) => new Date(a.date as any).getTime() - new Date(b.date as any).getTime())
    .map((x, i) => ({ label: `Lần ${i + 1}`, present: x.present, date: x.date }));

  res.json({
    success: true,
    data: {
      _id: session._id,
      type: session.type,
      title: session.title,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      ...summary,
      lastPracticedAt: completed.length ? completed[completed.length - 1].createdAt : null,
      files,
      scoreHistory: timeline,
      combined,
    },
  });
});

export const deleteSession = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!._id;
  const session = await PracticeSession.findOne({ _id: req.params.id, userId });
  if (!session) throw ApiError.notFound('Buoi luyen tap khong ton tai');

  const docs = await DocumentModel.find({ userId, sessionId: session._id });
  const docIds = docs.map((d) => d._id);

  // Remove physical files (best-effort, async để không chặn event loop), then
  // analyses, QA, docs, and the session.
  await Promise.all(
    docs.map(async (d) => {
      try {
        const p = resolveUploadedFilePath(d.fileUrl);
        await fs.promises.unlink(p);
      } catch { /* file thiếu/đường dẫn không hợp lệ — bỏ qua */ }
    })
  );
  await AnalysisResult.deleteMany({ userId, documentId: { $in: docIds } });
  await QASession.deleteMany({ userId, sessionId: session._id });
  await DocumentModel.deleteMany({ userId, sessionId: session._id });
  await PracticeSession.deleteOne({ _id: session._id, userId });

  res.json({ success: true, message: 'Da xoa buoi luyen tap' });
});
