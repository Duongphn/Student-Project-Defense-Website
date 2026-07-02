# Mock Defense — Phòng bảo vệ thử bằng giọng nói

**Ngày:** 2026-06-10
**Trạng thái:** Đã triển khai (xem plan `2026-06-10-mock-defense-voice.md`) — còn chờ E2E thủ công với mic thật trước khi merge

## Mục tiêu

Thêm chế độ mô phỏng buổi bảo vệ đồ án: hội đồng ảo hỏi lần lượt từng câu (đọc to bằng TTS), sinh viên **trả lời bằng giọng nói** trong thời gian giới hạn, AI chấm cả **nội dung** lẫn **cách trình bày** (từ đệm, tốc độ, độ dài câu trả lời), cuối buổi nhận báo cáo tổng kết. Hỗ trợ tiếng Việt và tiếng Anh ngay từ đầu.

Khác với QA Simulator hiện tại (gõ tay, xem kết quả từng câu), Mock Defense ưu tiên độ "thật": nói một lần duy nhất, không thu lại, không xem điểm giữa chừng.

## Quyết định thiết kế chính

| Quyết định | Lựa chọn | Lý do |
|---|---|---|
| Trải nghiệm | Chế độ riêng mô phỏng cả buổi (không phải nút micro trong QA Simulator) | Sát trải nghiệm thi thật, giá trị sản phẩm rõ nhất |
| Chấm điểm | Nội dung + cách trình bày | Bảo vệ thật chấm cả cách nói |
| Ngôn ngữ | Việt + Anh, chọn khi bắt đầu buổi | Một số hội đồng yêu cầu tiếng Anh |
| Công nghệ STT | Gửi audio thẳng cho Gemini 2.5 Flash (không dùng Web Speech API) | Gemini nghe audio thật nên nhận xét được từ đệm/ngập ngừng — Web Speech API tự xóa các chi tiết này khỏi transcript; chạy mọi trình duyệt; tận dụng hạ tầng `@google/genai` sẵn có |
| Đọc câu hỏi | TTS bằng `speechSynthesis` của trình duyệt (giọng vi-VN/en-US) | Miễn phí, tăng cảm giác bị hội đồng hỏi thật, luyện nghe câu hỏi |
| Lưu trữ audio | Không lưu lâu dài — chấm xong bỏ, chỉ giữ transcript + kết quả | Riêng tư, tiết kiệm dung lượng |

## Luồng người dùng

1. **Thiết lập:** chọn tài liệu (trong số đã phân tích), ngôn ngữ (vi/en), số câu hỏi (3), thời gian trả lời mỗi câu (60/90/120 giây).
2. **Trong phòng bảo vệ** (giao diện riêng toàn màn hình):
   - 3 giám khảo theo vai, tái dùng asker personas từ QA present mode.
   - Mỗi lượt: TTS đọc câu hỏi + hiển thị chữ → đếm ngược → thu âm (`MediaRecorder`, webm/opus) → bấm "Trả lời xong" hoặc hết giờ tự dừng.
   - Mỗi câu chỉ trả lời một lần, không nghe lại/thu lại.
   - Khi đang thu có hiệu ứng sóng âm (phản hồi thị giác rằng máy đang nghe).
3. **Chấm nền:** audio gửi lên server và chấm trong lúc buổi tiếp tục câu kế — không bắt người dùng chờ.
4. **Báo cáo cuối buổi:** điểm tổng + từng câu: transcript, điểm nội dung, nhận xét trình bày (từ đệm, tốc độ, quá ngắn/dài dòng, độ tự tin), gợi ý cải thiện, câu trả lời mẫu.

## Kiến trúc

### Frontend

- Trang mới `MockDefensePage.tsx` (route mới trong `App.tsx`, link từ Dashboard/Header) gồm 3 component con, mỗi cái một trách nhiệm:
  - `DefenseSetup` — form thiết lập buổi.
  - `DefenseRoom` — vòng lặp hỏi-đáp: TTS, đếm ngược, thu âm, upload nền.
  - `DefenseReport` — báo cáo tổng kết.
- Thu âm: `MediaRecorder` với `audio/webm;codecs=opus`. TTS: `window.speechSynthesis`, chọn voice theo ngôn ngữ buổi.

### Backend

- **Model:** mở rộng `QASession` với `sessionKind: 'typed' | 'mock_defense'` (mặc định `'typed'` để tương thích ngược) và các trường mới trong subschema câu hỏi: `transcript`, `deliveryFeedback` (fillerWords, pace, lengthAssessment, confidence), `gradingStatus: 'pending' | 'done' | 'failed'`.
  ⚠️ Mọi trường mới phải khai báo tường minh trong Mongoose subschema — Mongoose âm thầm bỏ field không khai báo (đã từng dính bug này).
- **Routes mới** (trong `qa.routes.ts`):
  - `POST /api/qa/defense/start` — sinh câu hỏi, tái dùng pipeline generate hiện có; nhận `documentId`, `language`, `questionCount`, `timePerQuestion`.
  - `POST /api/qa/defense/:id/answer` — multipart upload audio (multer memory storage, giới hạn 10MB) + index câu hỏi; gọi Gemini chấm; trả về kết quả chấm cho câu đó.
  - `GET /api/qa/defense/:id/report` — trả toàn bộ kết quả buổi (dùng cho màn báo cáo và xem lại sau).
- **AI:** hàm mới `evaluateSpokenAnswer()` trong `ai.service.ts` — gửi audio (inline base64) + câu hỏi + ngữ cảnh tài liệu cho Gemini 2.5 Flash, structured output JSON: `{ transcript, contentScore, contentFeedback, delivery: { fillerWords, pace, lengthAssessment, confidence }, suggestions, modelAnswer }`. Prompt chấm theo ngôn ngữ buổi.
- Rate limit dùng `aiLimiter` sẵn có như các endpoint AI khác.

## Xử lý lỗi

| Tình huống | Hành vi |
|---|---|
| Người dùng từ chối quyền micro | Màn hình hướng dẫn bật mic; không cho vào phòng cho đến khi cấp quyền |
| Upload audio thất bại | Tự retry 1 lần; vẫn lỗi → đánh dấu câu `gradingStatus: 'failed'`, buổi tiếp tục, báo cáo cuối ghi rõ câu chưa chấm được |
| Gemini trả lỗi / JSON hỏng | Như trên — retry 1 lần rồi đánh dấu failed; không làm sập buổi |
| Máy không có giọng TTS phù hợp | Bỏ qua đọc to, vẫn hiển thị chữ |
| Trình duyệt không có MediaRecorder | Thông báo không hỗ trợ ngay ở màn thiết lập |
| Hết giờ khi đang nói | Tự dừng thu và gửi phần đã thu |

## Ngoài phạm vi (YAGNI)

- Phân tích video/biểu cảm khuôn mặt.
- Lưu trữ và phát lại file audio.
- Chế độ nhóm nhiều người cùng phòng.
- Giọng TTS trả phí (ElevenLabs, Google Cloud TTS).

## Kiểm thử

- Unit test backend: controller defense (start/answer/report), validator schema, parse structured output của `evaluateSpokenAnswer` (mock Gemini).
- Test thủ công end-to-end trên Chrome với mic thật, cả hai ngôn ngữ, trước khi merge.
