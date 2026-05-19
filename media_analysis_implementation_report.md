# Báo cáo triển khai AI Video Upload Analysis

Ngày thực hiện: 2026-05-18

## Tóm tắt kết quả

Đã triển khai Phase 1 cho video upload analysis theo `goal.md`: backend có contract/schema mới cho `performance.mediaAnalysis`, service riêng để gửi video upload tới Gemini, normalize kết quả speech/visual/gaze, tích hợp vào `AIService.generateAnalysis`, UI hiển thị metric mới trong tab Performance, thêm video UX/privacy notice, guardrail cấu hình và test normalizer.

## Hạng mục đã hoàn thành

- Thêm contract media analysis tại `backend/src/types/mediaAnalysis.ts`.
- Thêm normalizer tại `backend/src/services/mediaAnalysis.normalizer.ts`:
  - map language `vi`, `en`, `mixed`, `unknown`
  - clamp confidence/rate/score-like values
  - fallback warnings khi payload thiếu hoặc lỗi
- Thêm `MediaAnalysisService` tại `backend/src/services/mediaAnalysis.service.ts`:
  - chỉ chạy cho document type `video`
  - resolve upload path an toàn trong `UPLOAD_DIR`
  - kiểm tra MIME `.mp4`, `.mov`, `.avi`
  - guardrail `MAX_VIDEO_ANALYSIS_FILE_SIZE`
  - guardrail `MAX_VIDEO_DURATION_SECONDS` cho MP4/MOV khi đọc được metadata `mvhd`
  - upload video qua Gemini File API
  - polling file state đến `ACTIVE`
  - timeout/error handling trả `warnings` thay vì làm hỏng toàn bộ analysis
- Mở rộng `AnalysisResult`:
  - metrics mới: `eyeContact`, `facePresence`, `lightingQuality`, `gestureLevel`, `attentionConsistency`
  - optional `performance.mediaAnalysis`
  - backward-compatible với analysis cũ không có media fields
- Tích hợp vào `AIService.generateAnalysis`:
  - video gọi `MediaAnalysisService`
  - media transcript/metrics được đưa vào prompt chấm performance
  - metrics được normalize về string, missing value thành `N/A`
  - gaze được mô tả là estimate, có confidence/limitations
- Cập nhật frontend:
  - `AIAnalysisPage` hiển thị speech recognition, visual analysis, gaze/attention estimate, warnings
  - analysis cũ thiếu `mediaAnalysis` vẫn render fallback `N/A`
  - `UploadPage` thêm privacy notice, video processing note, warning/error rõ hơn
  - khóa analyze button khi đang xử lý để tránh double-submit
- Thêm env/config:
  - `MAX_VIDEO_ANALYSIS_FILE_SIZE`
  - `MAX_VIDEO_DURATION_SECONDS`
  - `MEDIA_ANALYSIS_TIMEOUT_MS`
  - `MEDIA_ANALYSIS_MODEL`
- Cập nhật `README.md` và `backend/.env.example`.
- Thêm test `backend/tests/mediaAnalysis.normalizer.test.ts` và script `npm run test:media`.

## Kiểm thử đã chạy

- `backend`: `npm run test:media` -> pass.
- `backend`: `npm run build` -> pass.
- `frontend`: `npm run build` -> pass.

Ghi chú: frontend build có cảnh báo chunk JS lớn hơn 500 kB, đây là cảnh báo sẵn của Vite/bundle size, không làm fail build.

## GitNexus

- Đã chạy impact analysis trước khi sửa các symbol chính:
  - `generateAnalysis`: LOW, direct caller `analysis.controller.ts`
  - `normalizeAnalysisPayload`: LOW, direct caller `generateAnalysis`
  - `AnalysisResult.ts`: LOW, direct importers `analysis.controller.ts`, `dashboard.controller.ts`
  - `DocumentTextExtractor.extract`: LOW, direct caller `AIService.extractDocumentContent`
  - `UploadPage`: LOW
  - `AIAnalysisPage`: LOW
  - `upload.middleware.ts`: LOW
  - `env.ts`: MEDIUM do nhiều module import config; thay đổi chỉ thêm biến mặc định
- Đã chạy `gitnexus_detect_changes({ scope: "all" })`.
- Kết quả detect_changes báo HIGH vì scope chạm 21 symbols trong các flow `GenerateAnalysis` và `UploadPage`, đúng với phạm vi triển khai media analysis. Không có HIGH/CRITICAL pre-edit impact bị bỏ qua.

## Giới hạn còn lại

- Chưa chạy manual E2E upload MP4 thực tế vì cần server, database, tài khoản và Gemini API key hợp lệ.
- Chưa xác minh video không audio / video ánh sáng kém bằng file mẫu thực tế; service đã có fallback warnings cho lỗi provider/quality nhưng cần test thủ công với dữ liệu thật.
- Guardrail duration hard-block được áp dụng cho MP4/MOV khi đọc được metadata; AVI hoặc video thiếu metadata vẫn dựa vào size guardrail và warnings.
- Đây chưa phải live webcam practice; đúng với scope Phase 1 trong `goal.md`.

  # Danh sách dịch vụ cần chuẩn bị cho ThesisCore Production Trường Học

  ## Tóm tắt

  Mục tiêu phù hợp nhất với lựa chọn của bạn: managed dễ dùng, production cho trường học, ngân sách 20-80 USD/tháng.
  Stack hiện tại là React/Vite frontend, Express/Node backend, MongoDB, JWT auth, upload file/video và Gemini AI, nên
  nên tách rõ: frontend static, backend API, database managed, object storage cho uploads, AI provider, DNS/CDN/
  security, monitoring và backup.

  ## Nhà cung cấp khuyến nghị

  | Hạng mục | Chọn chính | Lý do phù hợp | Phương án thay thế |
  |---|---|---|---|
  | Domain + DNS + SSL + CDN | Cloudflare | DNS/CDN/SSL mạnh, dễ cấu hình, có WAF/basic DDoS; hợp với trường học cần
  ổn định | Namecheap/Porkbun + Cloudflare DNS |
  | Frontend hosting | Cloudflare Pages | Vite React là static SPA; Cloudflare Pages có Git deploy, SSL, CDN,
  analytics, free tier mạnh | Vercel |
  | Backend API hosting | Render Web Service paid | Express API chạy lâu hơn serverless, phù hợp upload/analyze video
  hơn Vercel Functions | Railway |
  | Database | MongoDB Atlas | Dự án đang dùng MongoDB/Mongoose; ít phải đổi code; có managed backup/monitoring |
  Render PostgreSQL chỉ khi đổi DB, không khuyến nghị hiện tại |
  | File/video storage | Cloudflare R2 | Không nên lưu upload trên disk backend; R2 S3-compatible, không tính egress
  bandwidth theo docs | AWS S3 |
  | AI provider | Google Gemini API paid tier | Code hiện đã tích hợp @google/genai, video/media analysis dùng Gemini
  | OpenAI API nếu sau này đổi model |
  | Error tracking | Sentry | Theo dõi lỗi frontend/backend, stack traces, release tracking | Highlight.io |
  | Uptime monitoring | UptimeRobot | Health check đơn giản cho /api/health và frontend URL | Better Stack |
  | Logs/metrics | Render logs + Sentry ban đầu | Đủ cho giai đoạn đầu; chưa cần Datadog/New Relic | Better Stack Logs
  |
  | Email transactional | Resend | Dễ dùng cho verify email/password reset/thông báo hệ thống nếu bổ sung | SendGrid,
  Mailgun |
  | CI/CD | GitHub Actions + provider auto-deploy | Repo Node/React đơn giản; chạy build/test trước deploy | GitLab CI
  nếu repo ở GitLab |
  | Secrets/budget control | Provider env vars + Google Cloud budget alerts | Cần bảo vệ GEMINI_API_KEY, JWT secrets,
  Mongo URI, tránh bill AI tăng bất thường | Doppler/1Password Secrets khi team lớn |

  ## Những thứ cần chuẩn bị trước launch

  - Hạ tầng tối thiểu: domain, Cloudflare DNS, Cloudflare Pages frontend, Render backend paid instance, MongoDB Atlas
    cluster, Cloudflare R2 bucket.
  - Biến môi trường production: MONGODB_URI, JWT_SECRET, JWT_REFRESH_SECRET, FRONTEND_URL, GEMINI_API_KEY, UPLOAD_DIR
    hoặc cấu hình storage mới, giới hạn video/file size.
  - Thay đổi kỹ thuật nên làm trước production: chuyển upload từ local backend/uploads sang Cloudflare R2; thêm backup
    MongoDB Atlas; bật CORS chỉ cho domain production; thêm security headers; cấu hình rate limit cho auth/analyze.
  - Quan sát vận hành: Sentry cho frontend/backend, UptimeRobot check frontend + /api/health, alert email khi backend
    down hoặc lỗi AI tăng.
  - Quy trình release: staging trước production, deploy frontend/backend riêng, smoke test login/upload/analyze/Q&A,
    rollback bằng redeploy previous commit hoặc tắt tính năng video analysis nếu lỗi.

  ## Gói khuyến nghị theo ngân sách 20-80 USD/tháng

  - Bản khởi đầu production tiết kiệm: Cloudflare Pages free, Cloudflare DNS free, Render paid backend nhỏ, MongoDB
    Atlas shared/low tier, Cloudflare R2 usage-based, Sentry free/low tier, UptimeRobot free/solo.
  - Ưu tiên ổn định hơn: tăng Render instance, dùng MongoDB Atlas tier có backup tốt hơn, đặt AI spending limit/budget
    deployment. Chúng vượt nhu cầu và ngân sách giai đoạn đầu.

  ## Test/launch checklist

  - Backend npm run build pass, frontend npm run build pass.
  - Smoke test: register/login, upload PDF/PPT/video, analyze, xem AI Analysis, Q&A generate, refresh token.
  - Security: không commit .env, JWT secrets đủ mạnh, CORS production-only, upload limit đúng, AI/video warning rõ.
  - Monitoring: health check 200, Sentry nhận lỗi test, UptimeRobot alert hoạt động.
  - Backup: MongoDB Atlas backup hoặc ít nhất scheduled export; R2 retention policy cho video uploads.
  - Rollback: ghi rõ commit production hiện tại, cách redeploy previous version, cách disable video analysis nếu
    Gemini hoặc upload lỗi.

  ## Nguồn đã kiểm tra

  - Vercel pricing/docs: <https://vercel.com/pricing>
  - Render pricing/free deploy: <https://render.com/pricing>
  - MongoDB Atlas pricing/free tier: <https://www.mongodb.com/pricing>
  - Cloudflare Pages/R2: <https://pages.cloudflare.com/> và <https://developers.cloudflare.com/r2/pricing/>
  - Gemini API pricing: <https://ai.google.dev/gemini-api/docs/pricing>
  - UptimeRobot pricing: <https://uptimerobot.com/pricing/>
