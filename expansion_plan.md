# 📋 Kế hoạch Mở rộng — Kỹ năng Thuyết trình cho Sinh viên

> **Mục tiêu**: Mở rộng ThesisCore từ nền tảng chỉ hỗ trợ **bảo vệ đồ án** → nền tảng giúp sinh viên cải thiện **mọi loại thuyết trình** trong đại học.
>
> **Đối tượng**: Sinh viên đại học (giữ nguyên, mở rộng nhu cầu)
>
> **Branding**: Giữ nguyên tên **ThesisCore**
>
> **Ngày tạo**: 15/05/2026

---

## 📌 1. Phân tích Hiện trạng vs Mục tiêu

### 1.1 Hiện tại — Chỉ phục vụ bảo vệ đồ án

| Chức năng | File | Giới hạn |
|-----------|------|----------|
| Trang chủ | `HomePage.tsx` | Nội dung, CTA, testimonials chỉ nói về bảo vệ đồ án |
| Đăng ký | `RegisterPage.tsx` | Bắt buộc: Trường ĐH, Ngành, **Đề tài đồ án** |
| Upload | `UploadPage.tsx` | Chỉ nhận PPT/PDF/Video cho "bài bảo vệ" |
| AI Phân tích | `ai.service.ts` | Rubric cố định cho luận văn (Report 40%, Content 25%, Performance 20%, Q&A 15%) |
| Q&A Simulator | `QASimulatorPage.tsx` | AI chỉ đóng vai "hội đồng chấm đồ án" |
| Tiếng Anh | `EnglishLearningPage.tsx` | Chỉ từ vựng/mẫu câu cho bảo vệ đồ án |
| Dashboard | `Dashboard.tsx` | Metrics chỉ theo dõi tiến độ bảo vệ đồ án |
| User Model | `User.ts` | Chỉ có field `projectTitle` (đề tài đồ án) |

### 1.2 Mục tiêu — 3 loại thuyết trình

| # | Loại thuyết trình | Ví dụ cụ thể |
|---|-------------------|-------------|
| 🎓 | **Bảo vệ đồ án** (giữ nguyên) | Bảo vệ khóa luận, đồ án tốt nghiệp, đồ án chuyên ngành |
| 📚 | **Bài tập nhóm trên lớp** | Thuyết trình môn học, báo cáo nhóm, thảo luận case study |
| 🏆 | **Cuộc thi** | Hackathon, cuộc thi case study, cuộc thi khởi nghiệp sinh viên |

---

## 🔧 2. Thay đổi Chi tiết

### 2.1 Backend — User Model (`backend/src/models/User.ts`)

**Thêm field `presentationMode`** để xác định loại thuyết trình sinh viên đang luyện:

```diff
  projectTitle: { type: String, default: '' },
  englishLevel: { type: String, enum: ['basic', 'intermediate', 'advanced'], default: 'intermediate' },
+ presentationMode: {
+   type: String,
+   enum: ['thesis_defense', 'class_presentation', 'competition'],
+   default: 'thesis_defense'
+ },
+ presentationTopic: { type: String, default: '' },
```

- `presentationMode`: Loại thuyết trình sinh viên muốn luyện
- `presentationTopic`: Chủ đề thuyết trình hiện tại (dùng chung cho cả 3 mode, thay thế/bổ sung cho `projectTitle`)

> **Backward compatibility**: Giữ nguyên `projectTitle`. Users hiện tại tự động có `presentationMode = 'thesis_defense'`.

---

### 2.2 Đăng ký (`RegisterPage.tsx`)

**Cập nhật Step 3** (hiện tại: "Thông tin đề tài" → "Thông tin thuyết trình"):

Thêm bước chọn loại thuyết trình trước khi nhập chủ đề:

```
┌─────────────────────────────────────────────┐
│  Bạn muốn luyện tập loại thuyết trình nào? │
│                                              │
│  🎓 Bảo vệ đồ án                            │
│  📚 Bài tập nhóm / Thuyết trình trên lớp    │
│  🏆 Cuộc thi (Hackathon, Case study, KNST)   │
└─────────────────────────────────────────────┘
```

Sau khi chọn mode, form nhập chủ đề sẽ thay đổi placeholder phù hợp:
- `thesis_defense` → "Ví dụ: Ứng dụng AI trong phát hiện gian lận..."
- `class_presentation` → "Ví dụ: Phân tích chiến lược Marketing của Vinamilk..."
- `competition` → "Ví dụ: Ứng dụng IoT trong nông nghiệp thông minh..."

---

### 2.3 Trang chủ (`HomePage.tsx`)

| Phần | Hiện tại | Thay đổi |
|------|---------|---------|
| Hero tagline | "Bảo vệ đồ án tự tin & xuất sắc cùng AI" | "**Thuyết trình tự tin & xuất sắc cùng AI**" |
| Hero subtitle | "...luyện tập thuyết trình, nhận phân tích AI..." | "Nền tảng AI giúp sinh viên luyện tập mọi loại thuyết trình — từ bảo vệ đồ án, bài tập nhóm đến cuộc thi khởi nghiệp." |
| Badge | "Cho sinh viên Việt Nam" | Giữ nguyên ✓ |
| Feature "Giả lập Hội đồng chấm" | Chỉ nói hội đồng | "Giả lập phản biện — Luyện trả lời với AI đóng vai giám khảo, thầy cô hoặc ban giám khảo cuộc thi." |
| Feature "Tiếng Anh chuyên ngành" | Chỉ bảo vệ đồ án | "Tiếng Anh thuyết trình — Học từ vựng và mẫu câu cho mọi loại thuyết trình bằng tiếng Anh." |
| Stats "Sinh viên đã dùng" | Giữ nguyên ✓ | Giữ nguyên ✓ |
| Testimonials | 3 reviews về bảo vệ đồ án | Thêm 2 testimonials mới: 1 về bài tập nhóm, 1 về cuộc thi |
| Steps | "Tải tài liệu lên" → chỉ nói slide bảo vệ | "Upload slide, báo cáo hoặc dàn ý thuyết trình của bạn." |
| Trust badges | "2,400+ sinh viên tin dùng" | Giữ nguyên ✓ |

**Testimonials mới cần thêm**:

```javascript
{
  name: 'Lê Hoàng Nam',
  school: 'ĐH Ngoại Thương • Marketing',
  avatar: 'N',
  rating: 5,
  text: 'Mình dùng ThesisCore để luyện thuyết trình bài tập nhóm môn Strategic Marketing. AI chỉ ra đúng chỗ slide quá nhiều text và gợi ý cách trình bày số liệu hiệu quả hơn!',
},
{
  name: 'Võ Minh Tâm',
  school: 'ĐH FPT • Công nghệ Thông tin',
  avatar: 'T',
  rating: 5,
  text: 'Đội mình dùng ThesisCore trước vòng chung kết Hackathon. AI giả lập ban giám khảo hỏi đúng những câu khó mà ban giám khảo thật cũng hỏi. Kết quả đội mình đạt giải Nhì!',
},
```

---

### 2.4 AI Service — Rubric Động (`backend/src/services/ai.service.ts`)

**Thay đổi cốt lõi**: Tạo rubric chấm điểm khác nhau cho từng `presentationMode`.

#### Thêm method `getRubricByMode()`:

| Mode | Rubric |
|------|--------|
| `thesis_defense` | **Giữ nguyên rubric hiện tại**: Report 40%, Content 25%, Performance 20%, Q&A 15% |
| `class_presentation` | **Nội dung (35%)**: Độ chính xác, chiều sâu, dẫn chứng · **Cấu trúc trình bày (25%)**: Mở-thân-kết, logic flow · **Slide & Visual (20%)**: Thiết kế, bố cục, lượng text · **Phong thái (20%)**: Rõ ràng, tự tin, tương tác |
| `competition` | **Ý tưởng & Giải pháp (30%)**: Tính sáng tạo, khả thi, impact · **Thuyết phục (25%)**: Storytelling, hook, call-to-action · **Slide & Demo (20%)**: Visual impact, demo nếu có · **Phong thái & Q&A (25%)**: Năng lượng, xử lý câu hỏi |

#### Cập nhật `generateAnalysis()`:

```typescript
// Thêm parameter usageMode
static async generateAnalysis(document: any, presentationMode: string = 'thesis_defense') {
  const rubric = this.getRubricByMode(presentationMode);
  // ... sử dụng rubric trong prompt thay vì rubric cố định hiện tại
}
```

#### Cập nhật `getAnalysisFocus()`:

Thêm ngữ cảnh theo mode vào prompt:
- `thesis_defense` → "Đây là tài liệu bảo vệ đồ án..." (giữ nguyên)
- `class_presentation` → "Đây là tài liệu thuyết trình bài tập trên lớp. Đánh giá theo tiêu chí thuyết trình môn học..."
- `competition` → "Đây là tài liệu thuyết trình cuộc thi. Đánh giá tính sáng tạo, khả năng thuyết phục..."

---

### 2.5 Q&A Simulator (`QASimulatorPage.tsx` + `ai.service.ts`)

#### Vai trò AI thay đổi theo mode:

| Mode | Vai trò AI | Header UI | Loại câu hỏi |
|------|-----------|-----------|--------------|
| `thesis_defense` | Hội đồng chấm đồ án | "Giả lập Hội đồng chấm đồ án" (giữ nguyên) | Phản biện học thuật, methodology |
| `class_presentation` | Giảng viên + bạn cùng lớp | "Giả lập Giảng viên & Lớp học" | "Em có thể giải thích rõ hơn về...?", "Số liệu này lấy từ nguồn nào?" |
| `competition` | Ban giám khảo cuộc thi | "Giả lập Ban Giám khảo Cuộc thi" | "Tính khả thi của giải pháp?", "Đối thủ cạnh tranh?", "Kế hoạch triển khai?" |

#### Cập nhật prompt `generateQuestions()`:

```typescript
static async generateQuestions(document: any, count: number, difficulty: string, presentationMode: string) {
  const rolePrompt = {
    thesis_defense: 'Bạn là hội đồng phản biện đồ án tốt nghiệp.',
    class_presentation: 'Bạn là giảng viên và sinh viên trong lớp đang đặt câu hỏi sau bài thuyết trình môn học.',
    competition: 'Bạn là ban giám khảo cuộc thi. Hãy đặt câu hỏi sắc bén về tính khả thi, sáng tạo và impact.',
  }[presentationMode];
  // ... sử dụng rolePrompt trong prompt
}
```

#### Cập nhật UI `QASimulatorPage.tsx`:

- Header title: động theo mode
- Hint "Gợi ý cấu trúc": thay đổi theo mode
  - `thesis_defense`: Claim → Evidence → Reasoning (giữ nguyên)
  - `class_presentation`: Giải thích → Ví dụ → Liên hệ thực tế
  - `competition`: Vấn đề → Giải pháp → Bằng chứng → Impact

---

### 2.6 Tiếng Anh → Mở rộng cho Thuyết trình chung (`EnglishLearningPage.tsx`)

#### Đổi tiêu đề:
- "Tiếng Anh học thuật" → "**Tiếng Anh thuyết trình**"
- "Học từ vựng và mẫu câu theo chuyên ngành cho đề tài" → "Học từ vựng và mẫu câu cho mọi loại thuyết trình bằng tiếng Anh"

#### Thêm category từ vựng/mẫu câu mới:

| Category | Ví dụ từ vựng | Ví dụ mẫu câu |
|----------|-------------|---------------|
| **Mở đầu thuyết trình** | hook, outline, agenda | "Today I'd like to walk you through..." |
| **Chuyển ý** | furthermore, on the other hand, moving on | "Let me now turn to the next point..." |
| **Trình bày số liệu** | trend, growth, decline, pie chart | "As you can see from this graph..." |
| **Kết luận** | in summary, to wrap up, key takeaway | "The main takeaway from today is..." |
| **Xử lý Q&A** | That's a great question, To clarify... | "I appreciate that question. Let me explain..." |
| **Cuộc thi** | innovation, scalability, market fit | "Our solution addresses a $X billion market..." |

#### Tab "Luyện nói" — Thêm chủ đề mới:
- "Mở đầu bài thuyết trình ấn tượng"
- "Trình bày và phân tích biểu đồ"
- "Trả lời câu hỏi từ giám khảo/giảng viên"
- "Kết thúc bài thuyết trình với Call-to-Action"

#### Backend: Cập nhật `english.controller.ts`
- Thêm specialization mới: `presentation-general`, `competition-pitch`
- Cập nhật API `getVocabulary` và `getPhrases` để trả về nội dung phù hợp mode

---

### 2.7 Upload (`UploadPage.tsx` + `Document.ts`)

#### Cập nhật tiêu đề:
- "Tải tài liệu bảo vệ" → "**Tải tài liệu thuyết trình**"
- "Upload slide, báo cáo và video để AI phân tích chi tiết" → "Upload slide, báo cáo, dàn ý hoặc video để AI phân tích"

#### Thêm loại document:

```diff
- type: { type: String, enum: ['ppt', 'pdf', 'video'], required: true },
+ type: { type: String, enum: ['ppt', 'pdf', 'video', 'outline'], required: true },
```

`outline` = dàn ý thuyết trình (text/docx) — hữu ích cho sinh viên chuẩn bị bài tập nhóm chưa có slide.

#### Thêm card upload mới trong UI:
```javascript
outline: {
  icon: <FileText />,
  color: 'text-teal-600',
  bg: 'bg-teal-50',
  border: 'border-teal-200',
  gradient: 'from-teal-500 to-teal-600',
  label: 'Dàn ý thuyết trình',
  accept: '.txt,.doc,.docx',
  desc: 'Tải lên dàn ý hoặc script bài nói',
},
```

---

### 2.8 AI Analysis Page (`AIAnalysisPage.tsx`)

#### Thay đổi hiển thị theo mode:

| Phần | `thesis_defense` | `class_presentation` | `competition` |
|------|-----------------|---------------------|--------------|
| Tab 1 | "Báo cáo" (Report) | "Nội dung" | "Ý tưởng & Giải pháp" |
| Tab 2 | "Nội dung" (Content) | "Cấu trúc trình bày" | "Kỹ năng thuyết phục" |
| Tab 3 | "Phong thái" (Performance) | "Slide & Phong thái" | "Slide & Phong thái" |
| Trọng số | Report 40%, Content 25%, Perf 20%, QA 15% | Nội dung 35%, Cấu trúc 25%, Slide 20%, Phong thái 20% | Ý tưởng 30%, Thuyết phục 25%, Slide 20%, Phong thái 25% |

---

### 2.9 Dashboard (`Dashboard.tsx`)

| Thành phần | Thay đổi |
|-----------|---------|
| Welcome banner "Đề tài:" | Động theo mode: "Đề tài:" / "Chủ đề thuyết trình:" / "Dự án thi:" |
| Quick action "Luyện Q&A" | Label động: "Luyện Q&A" / "Luyện phản biện" / "Luyện hỏi đáp cuộc thi" |
| Skill names | Thay đổi theo mode |

---

### 2.10 Header (`Header.tsx`)

```diff
- { label: 'Tiếng Anh', page: 'english', icon: <BookOpen /> },
+ { label: 'Tiếng Anh TT', page: 'english', icon: <BookOpen /> },
```

("TT" = Thuyết trình, giữ ngắn gọn cho nav)

---

### 2.11 Profile Page (`ProfilePage.tsx`)

Thêm phần cho phép sinh viên **đổi chế độ thuyết trình** bất kỳ lúc nào:
- Dropdown hoặc radio buttons chọn `presentationMode`
- Khi đổi mode → cập nhật lên API → các trang khác tự thích nghi

---

## 📁 3. Tổng hợp File cần Thay đổi

### Backend (7 files)

| File | Hành động | Nội dung |
|------|----------|---------|
| `models/User.ts` | MODIFY | Thêm `presentationMode`, `presentationTopic` |
| `services/ai.service.ts` | MODIFY | Rubric động, prompt động theo mode |
| `controllers/auth.controller.ts` | MODIFY | Xử lý fields mới khi đăng ký |
| `controllers/qa.controller.ts` | MODIFY | Truyền `presentationMode` vào AI |
| `controllers/english.controller.ts` | MODIFY | Thêm specialization cho thuyết trình chung |
| `controllers/dashboard.controller.ts` | MODIFY | Label/metrics theo mode |
| `models/Document.ts` | MODIFY | Thêm type `outline` |

### Frontend (10 files)

| File | Hành động | Nội dung |
|------|----------|---------|
| `HomePage.tsx` | MODIFY | Cập nhật hero, features, testimonials, steps |
| `RegisterPage.tsx` | MODIFY | Thêm bước chọn mode ở Step 3 |
| `UploadPage.tsx` | MODIFY | Thêm loại "Dàn ý", đổi tiêu đề |
| `AIAnalysisPage.tsx` | MODIFY | Tab và trọng số động theo mode |
| `QASimulatorPage.tsx` | MODIFY | Vai trò AI, header, hints theo mode |
| `EnglishLearningPage.tsx` | MODIFY | Đổi tên, thêm category từ vựng mới |
| `Dashboard.tsx` | MODIFY | Label động theo mode |
| `Header.tsx` | MODIFY | Cập nhật label nav |
| `ProfilePage.tsx` | MODIFY | Thêm chọn đổi mode |
| `contexts/AuthContext.tsx` | MODIFY | Thêm `presentationMode` vào UserProfile |

---

## 🗓️ 4. Lộ trình Triển khai

### Phase 1 — Nền tảng (3-5 ngày)
- [ ] Cập nhật `User.ts` + migration cho users hiện tại → `thesis_defense`
- [ ] Cập nhật `AuthContext.tsx` + `RegisterPage.tsx` (chọn mode)
- [ ] Cập nhật `ProfilePage.tsx` (đổi mode)
- [ ] Cập nhật `HomePage.tsx` (nội dung mở rộng + testimonials mới)

### Phase 2 — AI thích nghi (3-5 ngày)
- [ ] Tạo rubric động trong `ai.service.ts` cho 3 modes
- [ ] Cập nhật `generateQuestions()` với vai trò AI theo mode
- [ ] Cập nhật `AIAnalysisPage.tsx` hiển thị tabs/trọng số theo mode
- [ ] Cập nhật `QASimulatorPage.tsx` UI theo mode

### Phase 3 — Nội dung & Hoàn thiện (3-5 ngày)
- [ ] Mở rộng `EnglishLearningPage.tsx` + thêm specializations mới
- [ ] Cập nhật `UploadPage.tsx` + `Document.ts` (thêm outline)
- [ ] Cập nhật `Dashboard.tsx`, `Header.tsx` labels
- [ ] Testing end-to-end cho cả 3 modes

---

## 💡 5. Lưu ý Quan trọng

1. **Backward Compatibility**: Users hiện tại tự động nhận `presentationMode = 'thesis_defense'`. Không có breaking change.

2. **Database Migration**: Chạy script set `presentationMode = 'thesis_defense'` cho tất cả users hiện có.

3. **Mặc định**: Khi đăng ký mới, mặc định là `thesis_defense` (vẫn là use case chính), nhưng sinh viên có thể chọn mode khác.

4. **Chuyển đổi linh hoạt**: Sinh viên có thể đổi mode bất kỳ lúc nào trong Profile → hệ thống tự động thay đổi rubric, vai trò AI, nội dung tiếng Anh.

5. **Tên ThesisCore**: Giữ nguyên. Slogan có thể điều chỉnh thành: "ThesisCore — AI Coach cho mọi bài thuyết trình của sinh viên".
