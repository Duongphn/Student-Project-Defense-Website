import assert from 'assert';
import { buildCombinedReport } from '../src/utils/sessionAggregate';

const docAnalysis = {
  createdAt: new Date('2026-06-10'),
  report: { score: 80, criteria: [], strengths: [], improvements: [], suggestions: [] },
  content: { score: 60, criteria: [], strengths: [], suggestions: [] },
  performance: { score: 0, skipped: true, criteria: [], metrics: {}, strengths: [], suggestions: [], overallComment: '' },
};
const videoAnalysis = {
  createdAt: new Date('2026-06-12'),
  report: { score: 5, criteria: [] },
  content: { score: 5, criteria: [] },
  performance: { score: 70, skipped: false, criteria: [], metrics: {}, strengths: [], suggestions: [], overallComment: 'ok' },
};

// 1) doc + video → report/content từ doc, performance từ video
{
  const files = [
    { documentId: 'd1', name: 'slide.pptx', type: 'ppt' },
    { documentId: 'v1', name: 'talk.mp4', type: 'video' },
  ];
  const map = new Map<string, any>([['d1', docAnalysis], ['v1', videoAnalysis]]);
  const c = buildCombinedReport(files, map);
  assert.equal(c.report!.score, 80);
  assert.equal(c.content!.score, 60);
  assert.equal(c.performance!.score, 70);
  assert.equal(c.sources.report!.name, 'slide.pptx');
  assert.equal(c.sources.performance!.name, 'talk.mp4');
  // present = (80*40 + 60*25 + 70*20)/85/10 = 6100/85/10 ≈ 7.176 → 7.2
  assert.equal(c.present, 7.2);
}

// 2) chỉ doc → performance null, present = report+content
{
  const files = [{ documentId: 'd1', name: 'slide.pptx', type: 'pdf' }];
  const map = new Map<string, any>([['d1', docAnalysis]]);
  const c = buildCombinedReport(files, map);
  assert.equal(c.performance, null);
  assert.equal(c.sources.performance, undefined);
  // present = (80*40 + 60*25)/65/10 = 4700/65/10 ≈ 7.23 → 7.2
  assert.equal(c.present, 7.2);
}

// 3) chỉ video → report/content null, present = chỉ performance
{
  const files = [{ documentId: 'v1', name: 'talk.mp4', type: 'video' }];
  const map = new Map<string, any>([['v1', videoAnalysis]]);
  const c = buildCombinedReport(files, map);
  assert.equal(c.report, null);
  assert.equal(c.content, null);
  assert.equal(c.performance!.score, 70);
  assert.equal(c.present, 7.0); // 70/10
}

// 4) không analysis → present 0, sections null
{
  const files = [{ documentId: 'd1', name: 'slide.pptx', type: 'ppt' }];
  const c = buildCombinedReport(files, new Map());
  assert.equal(c.present, 0);
  assert.equal(c.report, null);
  assert.equal(c.performance, null);
}

// 5) nhiều file tài liệu → lấy file mới nhất
{
  const older = {
    createdAt: new Date('2026-06-01'),
    report: { score: 10, criteria: [] },
    content: { score: 10, criteria: [] },
  };
  const files = [
    { documentId: 'd-old', name: 'old.pdf', type: 'pdf' },
    { documentId: 'd-new', name: 'new.pptx', type: 'ppt' },
  ];
  const map = new Map<string, any>([['d-old', older], ['d-new', docAnalysis]]);
  const c = buildCombinedReport(files, map);
  assert.equal(c.report!.score, 80); // từ d-new (mới hơn)
  assert.equal(c.sources.report!.name, 'new.pptx');
}

console.log('sessionAggregate tests passed');
