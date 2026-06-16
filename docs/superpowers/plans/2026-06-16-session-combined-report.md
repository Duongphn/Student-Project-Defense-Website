# Báo cáo tổng hợp buổi luyện tập — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ghép kết quả phân tích đã có trong một buổi luyện tập — `report`/`content` từ file tài liệu mới nhất, `performance` từ video mới nhất — thành một "báo cáo tổng hợp buổi", và hiển thị chi tiết ở frontend. Không gọi thêm AI.

**Architecture:** Một util thuần `buildCombinedReport` chọn đúng section từ đúng loại file (theo `createdAt` mới nhất) và tính điểm `present` qua `presentScoreFromAnalysis` sẵn có. `session.controller.ts` gắn `combined` vào payload của cả `getSessionDetail` và `getSessions`, và dùng `combined.present` thay cho trung bình per-file. Frontend thêm card "Báo cáo tổng hợp buổi".

**Tech Stack:** TypeScript, Express, Mongoose (backend); React + inline styles (frontend); ts-node + `assert` cho test.

**Spec:** `docs/superpowers/specs/2026-06-16-session-combined-report-design.md`

---

## File Structure

- **Create** `backend/src/utils/sessionAggregate.ts` — util thuần ghép section + tính present. Một trách nhiệm: gộp các `AnalysisResult` của một buổi thành combined report.
- **Create** `backend/tests/sessionAggregate.test.ts` — unit test cho util.
- **Modify** `backend/package.json` — thêm script `test:session-aggregate`.
- **Modify** `backend/src/controllers/session.controller.ts` — `latestAnalysisByDoc` trả analysis đầy đủ; `buildFiles`/`summarize` dùng nó; gắn `combined` vào 2 endpoint.
- **Modify** `frontend/src/app/components/SessionDetailPage.tsx` — interface `combined` + card "Báo cáo tổng hợp buổi".

---

## Task 1: Util `buildCombinedReport` + test

**Files:**
- Create: `backend/src/utils/sessionAggregate.ts`
- Test: `backend/tests/sessionAggregate.test.ts`
- Modify: `backend/package.json` (scripts)

- [ ] **Step 1: Write the failing test**

Create `backend/tests/sessionAggregate.test.ts`:

```ts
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
```

Add to `backend/package.json` scripts (sau dòng `"test:aggregate": ...`):

```json
    "test:session-aggregate": "ts-node tests/sessionAggregate.test.ts",
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npm run test:session-aggregate`
Expected: FAIL — `Cannot find module '../src/utils/sessionAggregate'`.

- [ ] **Step 3: Write minimal implementation**

Create `backend/src/utils/sessionAggregate.ts`:

```ts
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

  const present = presentScoreFromAnalysis({ report, content, performance });

  const sources: CombinedReport['sources'] = {};
  if (docPick && report) sources.report = { documentId: docPick.file.documentId, name: docPick.file.name };
  if (docPick && content) sources.content = { documentId: docPick.file.documentId, name: docPick.file.name };
  if (videoPick && performance) sources.performance = { documentId: videoPick.file.documentId, name: videoPick.file.name };

  return { present, report, content, performance, sources };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npm run test:session-aggregate`
Expected: PASS — in ra `sessionAggregate tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/utils/sessionAggregate.ts backend/tests/sessionAggregate.test.ts backend/package.json
git commit -m "feat(session): add buildCombinedReport util to merge document + video analyses

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 2: Gắn combined report vào session controller

**Files:**
- Modify: `backend/src/controllers/session.controller.ts`

Trước khi sửa, chạy impact theo quy ước dự án (CLAUDE.md):
Run: `gitnexus_impact({ target: "buildFiles", direction: "upstream" })` và `gitnexus_impact({ target: "summarize", direction: "upstream" })`. Cả hai chỉ dùng nội bộ file này; báo blast radius cho người dùng nếu HIGH/CRITICAL.

- [ ] **Step 1: Đổi `latestAnalysisByDoc` để trả analysis đầy đủ**

Thay hàm hiện tại (`session.controller.ts:18-30`) bằng:

```ts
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
```

- [ ] **Step 2: Cập nhật `buildFiles` để tính present từ analysis đầy đủ**

Đổi chữ ký + `fileOf` (`session.controller.ts:33-55`). Thay:

```ts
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
```

(Phần thân `return active.map(...)` phía dưới giữ nguyên — `fileOf` vẫn trả cùng shape.)
`presentScoreFromAnalysis` đã được import sẵn ở đầu file (dòng 12).

- [ ] **Step 3: Cập nhật `summarize` để dùng present đã ghép**

Thay hàm (`session.controller.ts:71-86`):

```ts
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
```

- [ ] **Step 4: Import util**

Thêm vào khối import đầu file (`session.controller.ts`, cạnh import `presentScoreFromAnalysis` dòng 12):

```ts
import { buildCombinedReport } from '../utils/sessionAggregate';
```

- [ ] **Step 5: Cập nhật `getSessions` (danh sách)**

Trong `getSessions`, đổi tên biến `presentByDoc` thành `analysisByDoc` (dòng 118) và sửa khối `data = sessions.map(...)` (dòng 133-144):

```ts
  const analysisByDoc = await latestAnalysisByDoc(userId, docs.map((d) => d._id));
```

```ts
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
```

- [ ] **Step 6: Cập nhật `getSessionDetail` (chi tiết)**

Trong `getSessionDetail` (dòng 154-186) thay khối tương ứng:

```ts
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
```

Và thêm `combined` vào payload `res.json` (trong object `data`, cạnh `files` và `scoreHistory`):

```ts
      files,
      scoreHistory: timeline,
      combined,
```

- [ ] **Step 7: Kiểm tra biên dịch + test cũ không vỡ**

Run: `cd backend && npx tsc --noEmit`
Expected: Không lỗi.

Run: `cd backend && npm run test:aggregate && npm run test:session-aggregate`
Expected: cả hai in ra dòng "tests passed".

- [ ] **Step 8: Commit**

```bash
git add backend/src/controllers/session.controller.ts
git commit -m "feat(session): expose combined report and use merged present score

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 3: Card "Báo cáo tổng hợp buổi" ở frontend

**Files:**
- Modify: `frontend/src/app/components/SessionDetailPage.tsx`

- [ ] **Step 1: Thêm interface `combined` cạnh `SessionFile`**

Sau interface `SessionFile` (`SessionDetailPage.tsx:21-31`), thêm:

```ts
interface CombinedFeedback {
  point: string;
  evidence?: string;
}

interface CombinedSection {
  score: number | null;
  skipped?: boolean;
  criteria?: Array<{ name: string; score: number; level?: string; note?: string }>;
  strengths?: Array<CombinedFeedback | string>;
  improvements?: Array<CombinedFeedback | string>;
  suggestions?: Array<CombinedFeedback | string>;
  overallComment?: string;
}

interface CombinedReport {
  present: number;
  report: CombinedSection | null;
  content: CombinedSection | null;
  performance: CombinedSection | null;
  sources: {
    report?: { documentId: string; name: string };
    content?: { documentId: string; name: string };
    performance?: { documentId: string; name: string };
  };
}
```

- [ ] **Step 2: Thêm component `CombinedReportCard` (cuối file, trước `export default`)**

Trước dòng `export default SessionDetailPage;` (`SessionDetailPage.tsx:341`), thêm:

```tsx
function ptext(p: CombinedFeedback | string): string {
  return typeof p === 'string' ? p : p.point;
}

function CombinedSectionBlock({
  title,
  source,
  section,
  emptyHint,
}: {
  title: string;
  source?: { name: string };
  section: CombinedSection | null;
  emptyHint: string;
}) {
  const available = section && typeof section.score === 'number' && !section.skipped;
  return (
    <div style={{ background: '#fff', border: '1px solid var(--tc-border-soft)', borderRadius: 14, padding: 16, flex: 1, minWidth: 240 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <strong style={{ fontSize: 14, fontWeight: 800 }}>{title}</strong>
        {available
          ? <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--tc-text-1)' }}>{section!.score}/100</span>
          : <span style={{ fontSize: 12, color: 'var(--tc-text-4)', fontWeight: 600 }}>—</span>}
      </div>
      {available ? (
        <>
          <p style={{ fontSize: 11.5, color: 'var(--tc-text-4)', margin: '0 0 10px' }}>
            {source ? `Lấy từ: ${source.name}` : ''}
          </p>
          {(section!.strengths || []).slice(0, 2).map((s, i) => (
            <p key={`s${i}`} style={{ fontSize: 12.5, color: '#16A34A', margin: '0 0 4px' }}>＋ {ptext(s)}</p>
          ))}
          {(section!.improvements || section!.suggestions || []).slice(0, 2).map((s, i) => (
            <p key={`i${i}`} style={{ fontSize: 12.5, color: 'var(--tc-text-3)', margin: '0 0 4px' }}>→ {ptext(s)}</p>
          ))}
        </>
      ) : (
        <p style={{ fontSize: 12.5, color: 'var(--tc-text-4)', margin: 0 }}>{emptyHint}</p>
      )}
    </div>
  );
}

function CombinedReportCard({ combined }: { combined: CombinedReport }) {
  return (
    <section style={{ borderRadius: 18, padding: 20, background: '#fff', border: '1px solid var(--tc-border-soft)', boxShadow: 'var(--tc-shadow-card)', marginBottom: 26 }}>
      <h2 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 4px' }}>Báo cáo tổng hợp buổi</h2>
      <p style={{ fontSize: 12.5, color: 'var(--tc-text-4)', margin: '0 0 14px' }}>
        Ghép nội dung từ tài liệu và phần trình bày từ video trong buổi này.
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <CombinedSectionBlock title="Báo cáo" source={combined.sources.report} section={combined.report} emptyHint="Chưa có tài liệu để chấm." />
        <CombinedSectionBlock title="Nội dung" source={combined.sources.content} section={combined.content} emptyHint="Chưa có tài liệu để chấm nội dung." />
        <CombinedSectionBlock title="Trình bày" source={combined.sources.performance} section={combined.performance} emptyHint="Chưa có video để chấm phần trình bày." />
      </div>
    </section>
  );
}
```

- [ ] **Step 3: Render card sau banner tổng**

Sau khối `Reveal`/Overall banner đóng tại `SessionDetailPage.tsx:220` (`</Reveal>`) và trước khối `{error && (`, chèn:

```tsx
      {session.combined && (
        <CombinedReportCard combined={session.combined as CombinedReport} />
      )}
```

- [ ] **Step 4: Kiểm tra biên dịch frontend**

Run: `cd frontend && npx tsc --noEmit`
Expected: Không lỗi.

- [ ] **Step 5: Kiểm thử thủ công**

Khởi động app (xem memory "Running app locally"). Mở một buổi có cả file tài liệu (đã chấm) và video (đã chấm):
- Card "Báo cáo tổng hợp buổi" hiện 3 khối; "Báo cáo"/"Nội dung" ghi "Lấy từ: <tên file tài liệu>", "Trình bày" ghi "Lấy từ: <tên video>".
- Banner tổng hiển thị điểm `present` ghép (không còn bị video lỗi kéo về 0).
- Buổi chỉ có tài liệu: khối "Trình bày" hiện "Chưa có video để chấm phần trình bày".

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/SessionDetailPage.tsx
git commit -m "feat(session): show combined session report card on detail page

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Hoàn tất

- [ ] **Cập nhật GitNexus index** (CLAUDE.md yêu cầu sau khi commit code): hook PostToolUse tự chạy; nếu không, chạy `npx gitnexus analyze --embeddings`.
- [ ] Báo người dùng: tính năng đã xong, đã test util + biên dịch BE/FE, đã kiểm thử thủ công.

## Ngoài phạm vi (không làm trong plan này)

- Sửa lỗi 503/retry của Gemini trong `mediaAnalysis.service.ts` (task riêng).
- Gọi AI chấm gộp lại (Hướng A — đã loại).
