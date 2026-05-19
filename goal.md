# Goal: AI Video Upload Analysis for Speech, Webcam, and Gaze Signals

## Overview

Mục tiêu là bổ sung 3 năng lực phân tích chuyên sâu vào phần AI Analysis:

- Speech Recognition: nhận diện nội dung bài nói từ video upload, hỗ trợ cả tiếng Việt và tiếng Anh.
- Webcam Analysis: đánh giá các tín hiệu trình bày từ hình ảnh trong video như sự hiện diện của khuôn mặt, ánh sáng, tư thế, cử chỉ và ngôn ngữ cơ thể.
- Gaze Tracking: ước lượng mức độ eye contact / screen attention dựa trên hướng mặt và mắt trong video. Chỉ số này nên được trình bày là ước lượng, không nên cam kết là gaze tracking chính xác tuyệt đối.

Ưu tiên triển khai trước: phân tích video upload. Webcam live practice sẽ được tách thành giai đoạn sau.

## Current State

Hệ thống hiện tại đã có các nền tảng sau:

- Frontend upload đã hỗ trợ video `.mp4`, `.avi`, `.mov`.
- Backend document model đã có type `video`.
- Trang AI Analysis đã hiển thị khu vực performance metrics như speaking speed, pause rate, filler words, pronunciation, body language, voice variation.
- Backend `AIService.generateAnalysis` hiện chỉ trích xuất text từ file/document và yêu cầu Gemini trả kết quả JSON. Các metric về speech/webcam/gaze hiện vẫn là `N/A`, chưa có phân tích media thực tế.

## Scope

### In Scope - Phase 1

- Phân tích video upload sau khi người dùng bấm "Phân tích".
- Tạo transcript từ audio trong video, hỗ trợ tiếng Việt và tiếng Anh.
- Tính/nhận xét các chỉ số speech:
  - speaking speed
  - pause rate
  - filler words
  - pronunciation/comment về độ rõ ràng
  - voice variation
  - transcript summary
- Phân tích hình ảnh trong video:
  - face presence
  - body language
  - posture stability
  - lighting quality
  - gesture level
- Ước lượng gaze/eye contact:
  - eye contact rate
  - look-away events
  - attention consistency
  - confidence level
- Lưu kết quả vào analysis result và hiển thị trong tab performance của AI Analysis.
- Giữ fallback `N/A` khi video không có audio, chất lượng quá kém, model không phân tích được, hoặc file không phải video.

### Out of Scope - Later Phase

- Webcam live practice thời gian thực.
- Live speech recognition trong browser.
- MediaPipe Face Landmarker chạy trực tiếp trên webcam.
- Real-time feedback trong lúc sinh viên đang nói.

## Architecture Decisions

- Video upload analysis nên xử lý ở backend để giữ luồng người dùng hiện có: upload file, bấm analyze, xem kết quả.
- Nên thêm service riêng, ví dụ `mediaAnalysis.service.ts`, thay vì gom toàn bộ logic vào `ai.service.ts`.
- `AIService.generateAnalysis` nên tổng hợp document text analysis và media analysis nếu document type là `video`.
- Schema kết quả nên mở rộng theo hướng optional/backward-compatible để các kết quả cũ vẫn đọc được.
- Speech language nên có chế độ `auto`, cho phép model nhận diện cả tiếng Việt và tiếng Anh trong cùng video.
- Gaze metric nên được đặt tên theo "eyeContactEstimate" hoặc "attentionEstimate" để tránh hiểu nhầm về độ chính xác.

## Proposed Data Shape

```ts
performance: {
  score: number;
  criteria: Criterion[];
  metrics: {
    speakingSpeed: string;
    pauseRate: string;
    fillerWords: string;
    pronunciation: string;
    bodyLanguage: string;
    voiceVariation: string;
    eyeContact?: string;
    facePresence?: string;
    lightingQuality?: string;
    gestureLevel?: string;
    attentionConsistency?: string;
  };
  mediaAnalysis?: {
    source: "video_upload";
    languageDetected: "vi" | "en" | "mixed" | "unknown";
    transcript?: string;
    transcriptConfidence?: number;
    speech?: {
      speakingSpeedWpm?: number;
      pauseRate?: string;
      fillerWordCount?: number;
      fillerWords?: string[];
      pronunciationComment?: string;
      voiceVariationComment?: string;
    };
    visual?: {
      facePresenceRate?: number;
      postureStability?: string;
      gestureLevel?: string;
      lightingQuality?: string;
      bodyLanguageComment?: string;
    };
    gaze?: {
      eyeContactRate?: number;
      lookAwayEvents?: number;
      attentionConsistency?: string;
      confidence?: number;
      limitations?: string[];
    };
    warnings: string[];
  };
  strengths: string[];
  suggestions: string[];
  overallComment: string;
}
```

## Implementation Plan

### Phase 1: Contract and Schema Foundation

**Task 1: Define media analysis contract**

Description: Tạo type/interface cho media analysis result gồm speech, visual, gaze và warnings.

Acceptance criteria:

- Contract hỗ trợ language `vi`, `en`, `mixed`, `unknown`.
- Tất cả field media mới là optional để không làm hỏng analysis cũ.
- Có warnings cho các trường hợp video không có audio, không thấy khuôn mặt, ánh sáng kém, file quá dài.

Verification:

- Backend TypeScript build thành công.
- Analysis result cũ vẫn đọc/hiển thị được.

Dependencies: None.

Estimated scope: Small.

**Task 2: Extend AnalysisResult schema**

Description: Mở rộng schema để lưu `performance.mediaAnalysis` và các metric mới.

Acceptance criteria:

- Lưu được media analysis cho kết quả mới.
- Kết quả cũ không có `mediaAnalysis` vẫn trả API bình thường.
- Frontend không bị crash khi field mới vắng mặt.

Verification:

- Tạo analysis mock có và không có mediaAnalysis.
- Gọi API latest analysis và document analysis để xác nhận response đúng.

Dependencies: Task 1.

Estimated scope: Small.

### Phase 2: Backend Video Upload Analysis

**Task 3: Add MediaAnalysisService**

Description: Tạo service riêng để phân tích video upload. Ban đầu ưu tiên dùng Gemini video/multimodal để lấy transcript, speech metrics, visual observations và gaze estimate.

Acceptance criteria:

- Nhận document video và resolve đường dẫn file upload an toàn.
- Gửi video lên AI provider hoặc File API nếu cần.
- Trả JSON đúng contract đã định nghĩa.
- Có timeout/error handling và warnings thay vì làm hỏng toàn bộ analysis nếu media analysis fail.

Verification:

- Test với video mẫu có audio rõ.
- Test với video không audio.
- Test với file không phải video để đảm bảo service không chạy.

Dependencies: Task 1.

Estimated scope: Medium.

**Task 4: Integrate media result into generateAnalysis**

Description: Khi document type là `video`, `AIService.generateAnalysis` gọi `MediaAnalysisService`, sau đó đưa transcript/metrics vào prompt chấm điểm performance.

Acceptance criteria:

- Video upload trả về performance metrics không còn toàn `N/A` nếu media phân tích thành công.
- Non-video document vẫn giữ hành vi hiện tại.
- Nếu media analysis fail, document analysis vẫn có kết quả và hiển thị warnings.

Verification:

- Unit/integration test cho branch video và non-video.
- Manual upload MP4, bấm analyze, xem tab performance.

Dependencies: Task 2, Task 3.

Estimated scope: Medium.

**Task 5: Add media-specific prompt and normalization**

Description: Cập nhật prompt yêu cầu AI trả kết quả speech/webcam/gaze theo JSON contract; thêm normalize để clamp score, convert missing values thành `N/A`, và đảm bảo output hợp lệ.

Acceptance criteria:

- AI output JSON được parse ổn định.
- Score và percent được clamp trong range hợp lệ.
- Missing/invalid fields không làm crash request.

Verification:

- Test parse valid JSON.
- Test parse partial JSON.
- Test invalid JSON path trả lỗi rõ ràng.

Dependencies: Task 4.

Estimated scope: Medium.

### Phase 3: Frontend Display for Video Metrics

**Task 6: Update AIAnalysisPage performance tab**

Description: Hiển thị metric mới trong tab performance, gồm speech, visual và gaze. Giữ layout hiện tại nhưng thêm section rõ ràng cho video analysis.

Acceptance criteria:

- Hiển thị transcript summary/language detected nếu có.
- Hiển thị speech metrics, visual metrics và gaze metrics nếu có.
- Nếu metric vắng mặt thì hiển thị `N/A` hoặc warning từ backend.
- Không làm thay đổi các tab report/content.

Verification:

- Manual test với analysis có mediaAnalysis.
- Manual test với analysis cũ không có mediaAnalysis.
- Responsive check desktop và mobile.

Dependencies: Task 2.

Estimated scope: Medium.

**Task 7: Improve upload/analyze UX for video**

Description: Thêm copy và state rõ ràng để người dùng biết video analysis có thể chậm hơn document text analysis.

Acceptance criteria:

- Video item có thông báo phân tích video/audio có thể mất nhiều thời gian.
- Lỗi media analysis hiển thị dưới dạng warning, không chỉ là lỗi chung chung.
- Nút analyze không bị double-submit trong lúc đang xử lý.

Verification:

- Manual upload video và bấm analyze.
- Kiểm tra loading/error/done states.

Dependencies: Task 4.

Estimated scope: Small.

### Phase 4: Quality, Limits, and Privacy

**Task 8: Add file duration/size guardrails**

Description: Giới hạn file video hoặc đưa ra warning để tránh latency/chi phí quá cao.

Acceptance criteria:

- Có giới hạn kích thước/thời lượng hợp lý theo env/config.
- File quá giới hạn trả lỗi rõ ràng.
- README/env example được cập nhật nếu cần.

Verification:

- Upload file trong giới hạn thành công.
- Upload file quá giới hạn bị chặn với message đúng.

Dependencies: Task 3.

Estimated scope: Small.

**Task 9: Add privacy notice**

Description: Thêm thông báo rõ ràng về việc video/audio được dùng để phân tích AI, và chỉ nên lưu các kết quả cần thiết.

Acceptance criteria:

- Người dùng thấy notice trước khi phân tích video.
- Nội dung giải thích video/audio có thể được xử lý bởi AI provider.
- Có warning rằng điểm speech/gaze/body language chỉ mang tính tham khảo.

Verification:

- Manual check UploadPage và AIAnalysisPage.

Dependencies: Task 7.

Estimated scope: Small.

## Checkpoints

### Checkpoint 1: Contract Ready

- Backend build passes.
- Schema mới backward-compatible.
- Analysis cũ vẫn hiển thị bình thường.

### Checkpoint 2: Backend Video Analysis Ready

- Upload MP4 và analyze thành công.
- Video có audio trả transcript và speech metrics.
- Video không audio trả warnings, không crash.
- Non-video analysis không bị regression.

### Checkpoint 3: Frontend Ready

- AIAnalysisPage hiển thị media metrics đúng.
- Empty/missing metrics render an toàn.
- Mobile/desktop layout không vỡ.

### Checkpoint 4: Release Candidate

- Build backend/frontend thành công.
- Manual E2E video upload -> analyze -> view results thành công.
- Privacy notice và limitations đã hiển thị.

## Test Plan

### Unit Tests

- Test normalize media analysis payload:
  - valid full payload
  - missing speech block
  - missing visual block
  - missing gaze block
  - invalid numeric range
- Test language detection mapping:
  - Vietnamese only
  - English only
  - mixed Vietnamese/English
  - unknown/no speech
- Test score normalization:
  - score 0-10
  - score 0-100
  - invalid score
- Test fallback warnings:
  - no audio
  - no face detected
  - poor video quality
  - AI provider timeout

### Backend Integration Tests

- Upload and analyze a normal MP4 with clear speech.
- Upload and analyze MP4 with Vietnamese speech.
- Upload and analyze MP4 with English speech.
- Upload and analyze MP4 with mixed Vietnamese/English speech.
- Upload and analyze video with no audio.
- Upload and analyze video with face mostly missing.
- Analyze PDF/PPT/outline to confirm existing behavior remains unchanged.
- Simulate AI provider invalid JSON and verify controlled error/warning behavior.
- Simulate AI provider timeout and verify document status is not stuck in `analyzing`.

### API Contract Tests

- `POST /api/documents/:id/analyze` returns `performance.mediaAnalysis` for video when available.
- `GET /api/analysis/latest` returns old analysis results without requiring media fields.
- `GET /api/documents/:id/analysis` returns consistent shape.
- Error responses include useful message for unsupported/failed video analysis.

### Frontend Tests

- UploadPage:
  - accepts `.mp4`, `.avi`, `.mov`
  - shows video-specific analysis note
  - disables analyze button while processing
  - shows done/error states correctly
- AIAnalysisPage:
  - renders speech metrics
  - renders visual metrics
  - renders gaze estimate metrics
  - renders warnings
  - handles old analysis without `mediaAnalysis`
  - handles all metrics as `N/A`
- Responsive checks:
  - desktop width
  - tablet width
  - mobile width

### Manual E2E Test Scenarios

1. Vietnamese defense video:
   - Upload MP4.
   - Analyze.
   - Verify transcript/language is Vietnamese.
   - Verify speaking speed, pause rate, filler words and body language are populated.

2. English presentation video:
   - Upload MP4.
   - Analyze.
   - Verify transcript/language is English.
   - Verify pronunciation and voice variation comments are relevant.

3. Mixed language video:
   - Upload MP4 with Vietnamese explanation and English technical terms.
   - Analyze.
   - Verify language detected is `mixed`.
   - Verify feedback does not penalize normal bilingual technical terms unfairly.

4. Low-quality video:
   - Upload video with poor lighting or face not visible.
   - Analyze.
   - Verify warnings are shown.
   - Verify gaze/body-language confidence is low instead of overconfident.

5. Non-video regression:
   - Upload PDF/PPT/outline.
   - Analyze.
   - Verify report/content/performance text-based analysis still works.

### Performance and Reliability Tests

- Measure analysis time for short video, medium video and max allowed video.
- Confirm request timeout does not leave document status stuck.
- Confirm repeated analyze attempts are rate-limited or safely handled.
- Confirm backend memory usage remains acceptable during video processing.
- Confirm frontend remains responsive during upload/analyze states.

### Privacy and Safety Checks

- Confirm user sees clear notice before video analysis.
- Confirm app explains that speech/webcam/gaze metrics are AI-assisted estimates.
- Confirm no unnecessary raw webcam/live data is collected in Phase 1.
- Confirm stored result focuses on transcript/metrics/warnings, not extra sensitive derived claims.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Video analysis cost and latency are high | High | Limit duration/size, show longer processing state, consider async job queue later |
| Gemini output JSON can be inconsistent | Medium | Strict prompt, schema normalization, fallback warnings |
| Speech recognition accuracy varies by accent/noise | Medium | Report confidence/warnings, avoid over-penalizing pronunciation |
| Gaze estimate can be inaccurate | High | Present as estimate, include confidence and limitations |
| Old analysis records lack new fields | Medium | Make all media fields optional and UI fallback-safe |
| Video file handling can consume memory | High | Use file upload APIs/streaming where possible, enforce limits |
| Privacy concerns around video/audio | High | Add consent/notice and minimize stored media-derived data |

## Later Phase: Webcam Live Practice

Sau khi video upload analysis ổn định, triển khai live practice riêng:

- Frontend xin quyền microphone/camera bằng `getUserMedia`.
- Speech Recognition trong browser nếu được hỗ trợ; fallback sang upload recording.
- MediaPipe Face Landmarker chạy trong browser/Web Worker để tính face/gaze estimate local.
- Chỉ gửi transcript và metric tổng hợp lên backend.
- Thêm real-time feedback hoặc post-session report.

## External References

- MDN Web Speech API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API
- Google Gemini Video Understanding: https://ai.google.dev/gemini-api/docs/video-understanding
- MediaPipe Face Landmarker for Web: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js
