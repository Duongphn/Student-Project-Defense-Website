import { presentScoreFromAnalysis } from './scoreUtils';

// File tài liệu = ppt/pdf/outline; video = video. Outline/slide/báo cáo cùng nhóm
// "tài liệu" vì đều cho ra content/report; video cho ra performance.
const DOC_TYPES = new Set(['ppt', 'pdf', 'outline']);

export interface CombinedSource {
  documentId: string;
  name: string;
}

export interface CombinedReport {
  present: number; // 0-10, theo trọng số rubric
  report: any | null;
  content: any | null;
  performance: any | null;
  sources: {
    report?: CombinedSource;
    content?: CombinedSource;
    performance?: CombinedSource;
  };
}

interface CombinedFile {
  documentId: string;
  name: string;
  type: string;
}

// Ghép report/content từ file tài liệu mới nhất + performance từ video mới nhất.
// "Mới nhất" = AnalysisResult.createdAt lớn nhất trong số các file truyền vào.
export function buildCombinedReport(
  files: CombinedFile[],
  analysisByDoc: Map<string, any>,
): CombinedReport {
  const withAnalysis = files
    .map((f) => ({ file: f, analysis: analysisByDoc.get(f.documentId) }))
    .filter((x): x is { file: CombinedFile; analysis: any } => Boolean(x.analysis));

  const newest = (list: typeof withAnalysis) =>
    list
      .slice()
      .sort((a, b) => new Date(b.analysis.createdAt).getTime() - new Date(a.analysis.createdAt).getTime())[0];

  const docPick = newest(withAnalysis.filter((x) => DOC_TYPES.has(x.file.type)));
  const videoPick = newest(withAnalysis.filter((x) => x.file.type === 'video'));

  const report = docPick?.analysis.report ?? null;
  const content = docPick?.analysis.content ?? null;
  const performance = videoPick?.analysis.performance ?? null;

  // Mode lấy từ analysis của tài liệu chính (report/content); video chỉ là fallback.
  const present = presentScoreFromAnalysis({
    report,
    content,
    performance,
    presentationMode: docPick?.analysis.presentationMode ?? videoPick?.analysis.presentationMode,
  });

  const sources: CombinedReport['sources'] = {};
  if (docPick && report) sources.report = { documentId: docPick.file.documentId, name: docPick.file.name };
  if (docPick && content) sources.content = { documentId: docPick.file.documentId, name: docPick.file.name };
  if (videoPick && performance) sources.performance = { documentId: videoPick.file.documentId, name: videoPick.file.name };

  return { present, report, content, performance, sources };
}
