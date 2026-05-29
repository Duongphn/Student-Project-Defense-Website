# Thiết kế: Tối ưu Q&A Simulator & AI Analysis theo từng ngành/môn học (FPT)

- **Ngày**: 2026-05-30
- **Trạng thái**: Design đã thống nhất qua brainstorming, chờ review trước khi lên implementation plan
- **Phạm vi module**: Q&A Simulator + AI Analysis (KHÔNG động English Learning, Dashboard ngoài phần lưu lịch sử)

---

## 1. Bối cảnh & Mục tiêu

Dự án **ThesisCore** hỗ trợ sinh viên FPT chuẩn bị bảo vệ đồ án. Hiện AI sinh câu hỏi (Q&A) và chấm/phân tích tài liệu (AI Analysis) theo `presentationMode` chung (thesis_defense / class_presentation / competition), **không phân biệt ngành học**.

Mục tiêu: cho phép tùy biến câu hỏi phản biện và tiêu chí phân tích **theo ngành và môn học cụ thể** của sinh viên FPT, để output sát chuyên ngành hơn (VD: ngành phần mềm bị hỏi về kiến trúc/test; ngành marketing bị hỏi về ROI/thị trường).

### Quyết định đã chốt (qua brainstorming)
| Câu hỏi | Lựa chọn |
|---------|----------|
| Phạm vi "môn học" | **Cả ngành lẫn môn** — phân cấp: chọn ngành → chọn môn |
| Module tùy biến | **Q&A Simulator + AI Analysis** |
| Cách sinh viên chọn | **Chọn thủ công mỗi lần** (dropdown per-request, KHÔNG lấy từ profile) |
| Kiến trúc | **Hướng A (preset tĩnh trong code)** bây giờ, thiết kế sẵn để chuyển sang **Hướng B (DB + admin)** sau |
| Phủ ngành đợt đầu | **CNTT + Quản trị kinh doanh** |

---

## 2. Kiến trúc tổng thể

Một file config taxonomy trong backend là **nguồn sự thật duy nhất**, phục vụ cả prompt AI lẫn dropdown frontend:

```
subjects.config.ts  ──┬──► getSubjectContext()  ──► chèn vào prompt AI (Backend)
   (ngành → môn →      │
    context pack)      └──► GET /api/subjects   ──► SubjectSelector dropdown (Frontend)
```

**Nguyên tắc thiết kế:**
- Config là object thuần, serializable, tra cứu theo `id`.
- Khi cần lên Hướng B (DB + admin) chỉ thay nguồn dữ liệu phía sau `getSubjectContext()` và endpoint `/api/subjects` — **không đụng FE hay logic prompt**.
- Không chọn môn → fallback hành vi hiện tại (generic). **100% backward compatible.**

### Điểm mở rộng đã có sẵn trong code
- `presentationMode` đang điều khiển rubric/role prompt/QA categories/trọng số → đây là pattern mẫu để đi song song.
- `presentationMode` đọc từ profile (`req.user.presentationMode`); ngành/môn sẽ đi theo **per-request body** (khác nguồn, vì sinh viên chọn thủ công mỗi lần).
- User model đã có field `major` (text tự do) — KHÔNG tái dùng làm nguồn AI ở đợt này (có thể dùng để pre-fill dropdown như nice-to-have).

---

## 3. Cấu trúc "Context Pack" mỗi môn

Không viết tay rubric khổng lồ — cung cấp "gia vị" để Gemini tự điều chỉnh.

```ts
// backend/src/config/subjects.config.ts

export type SubjectContext = {
  examinerPersona: string;   // 1-2 câu: giám khảo môn này là ai, quan tâm gì
  focusKeywords: string[];   // 4-8 chủ đề AI nên đào sâu khi hỏi/chấm
  rubricEmphasis: string;    // 1-2 câu: tiêu chí nào nặng ký với môn này
  qaCategories?: string[];   // (tùy chọn) override categories; bỏ trống → dùng theo presentationMode
};

export type Subject = { id: string; label: string; context: SubjectContext };
export type Major   = { id: string; label: string; subjects: Subject[] };

export const MAJORS: Major[] = [ /* ... */ ];
```

### Ví dụ context pack

**Kỹ thuật phần mềm (CNTT):**
```ts
{
  examinerPersona: "Giám khảo kỹ thuật, quan tâm kiến trúc, chất lượng code, kiểm thử và khả năng vận hành thực tế.",
  focusKeywords: ["kiến trúc hệ thống", "design pattern", "cơ sở dữ liệu", "test/coverage",
                  "bảo mật", "hiệu năng", "CI/CD", "giới hạn & đánh đổi kỹ thuật"],
  rubricEmphasis: "Ưu tiên tính đúng đắn kỹ thuật, khả năng mở rộng và bằng chứng kiểm thử hơn là hình thức trình bày.",
}
```

**Digital Marketing (QTKD):**
```ts
{
  examinerPersona: "Giám khảo marketing, quan tâm insight khách hàng, chỉ số chiến dịch và ROI.",
  focusKeywords: ["phân khúc khách hàng", "kênh truyền thông", "KPI/ROI", "ngân sách",
                  "định vị thương hiệu", "đối thủ", "dữ liệu thị trường"],
  rubricEmphasis: "Ưu tiên tính khả thi thương mại, số liệu đo lường và hiểu biết thị trường.",
}
```

### Danh mục đợt đầu (tên môn, soạn pack cho từng môn)
- **CNTT**: Kỹ thuật phần mềm, An toàn thông tin, Trí tuệ nhân tạo, Hệ thống thông tin, Thiết kế mỹ thuật số
- **QTKD**: Digital Marketing, Kinh doanh quốc tế, Tài chính, Logistics, Quản trị khách sạn

### Cách AI tiêu thụ context pack
- `generateQuestions`: nối `examinerPersona` + `focusKeywords` vào `rolePrompt`, thêm rule "đào sâu các chủ đề trọng tâm này".
- `generateAnalysis`: nối `rubricEmphasis` + `focusKeywords` vào block rubric/focus.
- Giữ nguyên cấu trúc category enum theo `presentationMode` (không phá schema structured output); chỉ override khi môn khai báo `qaCategories`.
- Context pack là config nội bộ (không phải input người dùng) → không rủi ro prompt injection. Vẫn áp dụng `sanitizeForPrompt` cho mọi giá trị được echo nếu cần.

### Helper tra cứu
```ts
export function getSubjectContext(majorId?: string, subjectId?: string): SubjectContext | undefined;
export function getSubjectLabel(majorId?: string, subjectId?: string): string | undefined;
export function getTaxonomy(): { id; label; subjects: { id; label }[] }[]; // cho GET /api/subjects, ẩn nội dung pack
```
ID không hợp lệ → trả `undefined` (fallback generic, không throw).

---

## 4. Luồng dữ liệu API & lưu lịch sử

Thêm `majorId` + `subjectId` dạng **optional per-request**, song song `presentationMode` nhưng truyền qua body.

### 4.1 Endpoint mới (cho dropdown)
```
GET /api/subjects  →  [{ id, label, subjects: [{ id, label }] }]
```
Chỉ trả `id`/`label`; KHÔNG lộ persona/keywords/rubric. FE và BE dùng chung nguồn.

### 4.2 Q&A Simulator
```
POST /api/qa/generate
body: { documentId?, count?, difficulty?, majorId?, subjectId? }   ← thêm 2 field
```
- `generateQuestionsSchema` (Zod) thêm `majorId?`, `subjectId?` (string optional).
- Controller `qa.controller.ts`: `getSubjectContext(majorId, subjectId)` → hợp lệ thì truyền vào `AIService.generateQuestions(..., subjectContext)`; không thì `undefined` (giữ hành vi cũ).

### 4.3 AI Analysis
```
POST /api/documents/:id/analyze
body: { majorId?, subjectId? }   ← thêm
```
- Controller `analysis.controller.ts` (`requestAnalysis`) đọc body, validate qua config, truyền xuống `processAnalysisJob` → `AIService.generateAnalysis(doc, mode, subjectContext)`.

### 4.4 Lưu lịch sử
- `QASession` model: thêm `majorId?`, `subjectId?`, `subjectLabel?`.
- `AnalysisResult` model: thêm `majorId?`, `subjectId?`, `subjectLabel?`.
- Lưu `subjectLabel` snapshot kèm theo → đổi/xóa môn trong config về sau, lịch sử cũ vẫn hiển thị đúng tên.

### 4.5 Validate phía server
- Luôn kiểm tra `majorId/subjectId` tồn tại trong config trước khi dùng.
- ID rác → bỏ qua, fallback generic, KHÔNG báo lỗi cứng (ưu tiên trải nghiệm mượt).

### Tác động & an toàn
- Chỉ thêm tham số optional vào `generateQuestions` / `generateAnalysis` (2 hàm trung tâm) → backward compatible, rủi ro thấp.
- **Bắt buộc** chạy `gitnexus_impact` trên `generateQuestions` và `generateAnalysis` trước khi sửa (theo CLAUDE.md); báo blast radius cho user; cảnh báo nếu HIGH/CRITICAL.

---

## 5. Frontend & UX

### 5.1 Component dùng chung `SubjectSelector`
- Hai dropdown phụ thuộc: **Ngành** → **Môn** (chọn ngành mới load danh sách môn tương ứng).
- Lấy dữ liệu từ `GET /api/subjects` (gọi 1 lần, có thể cache trong context/state).
- Có lựa chọn "Không xác định / Chung" (mặc định) → tương ứng không gửi `majorId/subjectId` → fallback generic.
- Tận dụng component UI có sẵn (Radix/shadcn `Select`) để đồng bộ giao diện.

### 5.2 Vị trí đặt
- **QASimulatorPage**: đặt `SubjectSelector` cạnh ô chọn số câu hỏi/độ khó; gửi kèm khi gọi `/qa/generate`.
- **UploadPage / AIAnalysisPage**: đặt `SubjectSelector` ở bước yêu cầu phân tích; gửi kèm khi gọi `/documents/:id/analyze`.
- Nice-to-have: pre-select ngành dựa trên `user.major` nếu khớp label (sinh viên vẫn đổi được).

### 5.3 Hiển thị lịch sử
- Phiên Q&A / kết quả Analysis hiển thị badge `subjectLabel` (nếu có) để biết được làm cho môn nào.

### 5.4 API client
- `frontend/src/services/api.ts`: thêm hàm `getSubjects()` và bổ sung field `majorId/subjectId` vào payload của `generateQuestions` / `analyzeDocument`.

---

## 6. Chiến lược test

- **Unit (BE)**:
  - `getSubjectContext` / `getSubjectLabel`: trả đúng pack với id hợp lệ; trả `undefined` với id rác/thiếu.
  - `getTaxonomy`: không lộ nội dung pack (chỉ id/label).
  - Prompt builders trong `ai.service`: chèn persona/keywords/emphasis khi có subjectContext; **không đổi** khi `undefined` (assert chứa chuỗi / snapshot nhẹ).
  - Validator `generateQuestionsSchema`: chấp nhận khi thiếu `majorId/subjectId`, parse đúng khi có.
- **Integration (BE)**: `POST /qa/generate` và `/documents/:id/analyze` với và không có subject — đảm bảo không vỡ, lưu đúng `subjectLabel` vào DB.
- **Smoke thủ công**: chạy Q&A cho 1 tài liệu KTPM vs 1 tài liệu Digital Marketing → xác nhận câu hỏi khác "chất" rõ rệt.
- **Pre-commit**: `gitnexus_detect_changes()` xác nhận scope thay đổi đúng kỳ vọng.

---

## 7. Đường nâng cấp lên Hướng B (DB + Admin) — thiết kế sẵn, KHÔNG làm bây giờ

- `getSubjectContext` / `getTaxonomy` là lớp trừu tượng: sau này đổi nguồn từ `subjects.config.ts` sang collection MongoDB là xong, FE/prompt giữ nguyên.
- `GET /api/subjects` đã che giấu nguồn dữ liệu.
- Khi cần: thêm collection `Major`/`Subject`, seed từ config hiện tại, thêm CRUD trong Admin panel (panel đã tồn tại).

---

## 8. Danh sách file dự kiến đụng tới

**Backend**
- `src/config/subjects.config.ts` *(mới)* — taxonomy + context packs + helpers
- `src/services/ai.service.ts` — `generateQuestions`, `generateAnalysis` nhận `subjectContext`
- `src/validators/qa.validator.ts` — thêm `majorId/subjectId`
- `src/controllers/qa.controller.ts` — lấy & truyền subjectContext, lưu lịch sử
- `src/controllers/analysis.controller.ts` — lấy & truyền subjectContext, lưu lịch sử
- `src/controllers/subjects.controller.ts` + `src/routes/subjects.routes.ts` *(mới)* — `GET /api/subjects`
- `src/models/QASession.ts`, `src/models/AnalysisResult.ts` — thêm `majorId/subjectId/subjectLabel`
- `src/app.ts` — đăng ký route subjects

**Frontend**
- `src/app/components/SubjectSelector.tsx` *(mới)*
- `src/app/components/QASimulatorPage.tsx` — gắn selector + gửi payload
- `src/app/components/UploadPage.tsx` và/hoặc `AIAnalysisPage.tsx` — gắn selector + gửi payload
- `src/services/api.ts` — `getSubjects()` + cập nhật payload

---

## 9. Phi mục tiêu (Out of scope đợt này)
- Admin UI thêm/sửa môn (Hướng B).
- Tùy biến English Learning theo ngành.
- Tùy biến Dashboard ngoài việc hiển thị badge môn.
- Phủ các ngành ngoài CNTT & QTKD.
