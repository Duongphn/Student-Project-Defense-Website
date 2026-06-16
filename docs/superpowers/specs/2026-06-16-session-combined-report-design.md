# Báo cáo tổng hợp buổi luyện tập (ghép tài liệu + video)

- **Ngày:** 2026-06-16
- **Trạng thái:** Đã duyệt thiết kế, chờ lập kế hoạch
- **Hướng đã chọn:** Hướng B — ghép kết quả phân tích đã có sẵn, KHÔNG gọi thêm AI

## 1. Bối cảnh & vấn đề

Một buổi luyện tập (`PracticeSession`) gom nhiều `Document` (slide/báo cáo/video). Hiện mỗi
file được chấm độc lập qua toàn bộ rubric (`report` + `content` + `performance` + `qa`) và lưu
riêng một `AnalysisResult`. Hệ quả:

- **Video chấm một mình:** không trích xuất được text tài liệu → `content`/`report` ≈ 0 → điểm
  tổng thấp (và nếu Gemini trả 503 thì `performance` cũng 0 → ra 0/100).
- **Slide/PDF chấm một mình:** `performance` bị skip (không có video) → thiếu đánh giá phần trình bày.

`getSessionDetail` hiện tính `present` của buổi bằng **trung bình điểm `present` của mọi file**
(`session.controller.ts` → `summarize`), nên trộn lẫn các điểm thiếu/khập khiễng và để điểm video
lỗi kéo tụt cả buổi.

> Phạm vi spec này KHÔNG bao gồm sửa lỗi 503 gốc của Gemini (task riêng). Nó chỉ ngăn điểm
> video thiếu/lỗi làm hỏng điểm buổi, bằng cách lấy đúng section từ đúng loại file.

## 2. Mục tiêu

1. Tạo một **báo cáo tổng hợp buổi** ghép theo section từ các analysis đã có:
   `report` + `content` từ file tài liệu mới nhất, `performance` từ video mới nhất.
2. Điểm `present` của buổi tính theo **trọng số rubric** trên các section ghép được, thay cho
   trung bình điểm từng file.
3. Hiển thị card **"Báo cáo tổng hợp buổi"** ở FE để người dùng xem chi tiết (điểm + nguồn từng
   section + strengths/improvements gộp).
4. Không phát sinh lần gọi AI / credit nào.

## 3. Quy tắc ghép (đã chốt)

| Section | Nguồn | Trọng số present |
|---|---|---|
| `report` (Báo cáo) | `AnalysisResult` mới nhất của file loại tài liệu (`ppt`/`pdf`/`outline`) | 40 |
| `content` (Nội dung) | `AnalysisResult` mới nhất của file loại tài liệu | 25 |
| `performance` (Trình bày) | `AnalysisResult` mới nhất của file `video` | 20 |
| `qa` (Phản biện) | Từ luyện phản biện (`QASession`), giữ nguyên logic hiện tại | (ngoài present) |

- "Mới nhất" = `AnalysisResult.createdAt` lớn nhất trong số các **file đang active** của buổi
  (active = không bị file khác `replacesDocumentId` thay thế — dùng lại logic `buildFiles`).
- Trọng số và công thức present dùng lại đúng `presentScoreFromAnalysis` (`scoreUtils.ts`:
  report 40, content 25, performance 20; renormalize trên các section khả dụng; bỏ qua section
  bị `skipped`). Không nhân bản công thức — tái sử dụng để FE/BE luôn khớp.
- `overall` của buổi = kết hợp `present` (combined) với `rebuttal` theo đúng `summarize` hiện tại.

## 4. Trường hợp biên

- **Chỉ có tài liệu, không video:** `performance` → `skipped`. present = report + content
  (đúng như hành vi hiện tại của file tài liệu).
- **Chỉ có video, không tài liệu:** đánh dấu `report`/`content` là không khả dụng ("Chưa có tài
  liệu") và **loại khỏi present**; present = chỉ `performance`. Không lấy điểm content ≈ 0 của video.
- **Chưa chấm gì (không có AnalysisResult nào):** combined rỗng, `present = 0`.
- **Buổi có nhiều file tài liệu (slide + PDF):** lấy theo file tài liệu **mới nhất** (1 nguồn duy
  nhất cho cả report và content, để các criteria/nhận xét nhất quán).

## 5. Thiết kế kỹ thuật

### 5.1 Backend

**Util mới `backend/src/utils/sessionAggregate.ts`** (tách để test độc lập):

- `buildCombinedReport(activeFiles, analysisByDoc)` trả về:
  ```ts
  {
    report:      { score, criteria, strengths, improvements, suggestions } | null,
    content:     { score, criteria, strengths, suggestions } | null,
    performance: { score, skipped, criteria, metrics, mediaAnalysis, strengths,
                   suggestions, overallComment } | null,
    present: number,            // 0-10, theo trọng số, từ presentScoreFromAnalysis
    sources: {                  // để FE hiển thị "lấy từ file nào"
      report?:      { documentId, name },
      content?:     { documentId, name },
      performance?: { documentId, name },
    },
  }
  ```
- `report`/`content` lấy từ AnalysisResult mới nhất của file loại tài liệu; `performance` từ
  AnalysisResult mới nhất của file `video`.
- `present` tính bằng `presentScoreFromAnalysis({ report, content, performance })` (dựng object
  tổng hợp rồi đưa vào hàm sẵn có).

**`session.controller.ts`:**

- Mở rộng `latestAnalysisByDoc` (hoặc thêm hàm song song) để nạp thêm điểm các section + loại
  file cho mỗi document mới nhất, trong cùng truy vấn `AnalysisResult.find(...)` (chỉ `select`
  thêm field cần). Tránh truy vấn N+1.
- `getSessionDetail`: thêm `combined: CombinedReport` vào payload; `summary.present` lấy từ
  `combined.present` thay cho trung bình per-file. Giữ nguyên `files`, `scoreHistory`.
- `getSessions` (danh sách): `present` mỗi card cũng dùng `combined.present` để dashboard khớp
  trang chi tiết.

### 5.2 Frontend (`SessionDetailPage.tsx`)

- Banner tổng (`session.present`/`session.overall`) tự đổi theo số liệu mới — không cần sửa.
- Thêm card **"Báo cáo tổng hợp buổi"** ngay dưới banner overall, trên danh sách file:
  - 3 khối section (Báo cáo / Nội dung / Trình bày), mỗi khối: điểm /100, nhãn nguồn
    ("Trình bày — từ `video.mp4`"), danh sách criteria + strengths/improvements của section đó.
  - Section không khả dụng (vd thiếu video): hiển thị trạng thái rỗng "Chưa có video để chấm
    phần trình bày" / "Chưa có tài liệu để chấm nội dung".
- Danh sách file bên dưới giữ nguyên.
- Cập nhật interface props của session trong file để có trường `combined`.

## 6. Kiểm thử

Unit test cho `buildCombinedReport` (đặt cạnh `backend/tests/aggregateScores.test.ts`):

- doc + video → đúng nguồn từng section, `present` đúng trọng số 40/25/20.
- chỉ doc → performance skipped, present = report+content.
- chỉ video → report/content null, present = chỉ performance.
- không analysis → present = 0, các section null.
- nhiều file tài liệu → lấy đúng file mới nhất.

## 7. Ngoài phạm vi

- Sửa lỗi 503/retry của Gemini (`mediaAnalysis.service.ts`) — task riêng.
- Gọi AI chấm gộp lại (đó là Hướng A, không chọn).
- Thay đổi mô hình lưu trữ (không thêm collection mới; combined tính on-the-fly khi đọc).
