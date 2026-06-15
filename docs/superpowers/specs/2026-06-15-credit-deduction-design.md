# Trừ credit cho các chức năng AI — Design

**Ngày:** 2026-06-15
**Nhánh:** fix/audit-critical-high-medium
**Bối cảnh:** Mô hình credit trả phí hiện chưa được enforce — credit được CỘNG khi thanh toán
(`settleOrder` → `$inc credits`, idempotent) nhưng KHÔNG endpoint AI nào trừ hay kiểm tra số dư.
User mới có 10 credit miễn phí và có thể dùng AI vô hạn. Mục tiêu: trừ credit cho mỗi tác vụ AI
theo đúng bảng giá đã publish ở `frontend/src/app/components/PricingPage.tsx`.

## Quyết định đã chốt

- **Giá:** dùng đúng bảng giá đã có trên trang Pricing (không tự đặt số mới).
- **Thời điểm trừ:** chỉ trừ credit **khi AI chạy thành công** (không reserve-then-refund).
- **Miễn trừ:** `isAdmin === true` không bị trừ (phục vụ test/demo); user thường bị trừ.
- **Cập nhật UI:** backend trả `creditsRemaining` trong response; frontend cập nhật số dư ngay.
- **Phạm vi:** backend (enforce + trừ + lỗi 402) **và** frontend (xử lý 402 + cập nhật số dư).

## Bảng giá (nguồn: PricingPage.tsx `usageRows`)

| Endpoint | Chức năng | Credit | Ghi chú |
|----------|-----------|:------:|---------|
| `POST /documents/:id/analyze` | Phân tích Slide/Report | **2** | mỗi file phân tích thành công |
| `POST /english/documents/:id/generate` | Học từ vựng/mẫu câu | **1** | mỗi chủ đề |
| `POST /qa/generate` | Tạo câu hỏi phản biện (Text) | **3** | mỗi bộ 5 câu |
| `POST /qa/defense/start` | Mock Defense & Q&A Voice | **5** | cả phiên 3 câu |
| `POST /qa/sessions/:id/submit` | Chấm câu trả lời text | **0** | miễn phí — đã gồm trong bộ 5 câu |
| `POST /qa/defense/:id/answer` | Chấm câu trả lời audio | **0** | miễn phí — đã gồm trong phiên |

## Kiến trúc

### 1. `backend/src/config/credits.config.ts` (mới)
Nguồn sự thật duy nhất phía server cho chi phí mỗi hành động. Mirror bảng giá frontend.

```ts
export const CREDIT_COSTS = {
  ANALYZE_DOCUMENT: 2,
  GENERATE_ENGLISH_SET: 1,
  GENERATE_QA: 3,
  START_DEFENSE: 5,
} as const;
export type CreditAction = keyof typeof CREDIT_COSTS;
```

### 2. `backend/src/services/credit.service.ts` (mới)
Hai hàm thuần, dễ test độc lập:

- **`assertSufficient(user: IUser, cost: number): void`**
  Pre-check gọi **trước** khi gọi AI. Nếu `user.isAdmin` → return ngay. Nếu `user.credits < cost`
  → ném `ApiError.paymentRequired(...)` (402) với message tiếng Việt + nhúng số credit thiếu.
  Mục đích: chặn sớm, không tốn lượt gọi AI khi chắc chắn không đủ.

- **`charge(userId, cost, isAdmin): Promise<number>`**
  Gọi **sau** khi AI thành công. Nếu admin → trả về số dư hiện tại không thay đổi.
  Ngược lại trừ **atomic** có guard:
  ```ts
  const res = await User.findOneAndUpdate(
    { _id: userId, credits: { $gte: cost } },
    { $inc: { credits: -cost } },
    { new: true }
  );
  ```
  - `credits: { $gte: cost }` chống số dư âm khi 2 request đua nhau (race) — cả hai qua được
    pre-check nhưng chỉ request có đủ số dư tại thời điểm ghi mới trừ được.
  - Nếu `res === null` (đua thua, số dư đã tụt dưới cost giữa pre-check và charge): AI **đã**
    chạy xong. Theo nguyên tắc "chỉ trừ khi thành công" và để không huỷ kết quả đã có, ta
    **không** trừ và **không** ném lỗi — log `logger.warn` (best-effort) và trả về số dư hiện tại.
    Đây là khe hở hiếm và vô hại (user được 1 kết quả "miễn phí"), chấp nhận được để giữ đơn giản.

### 3. ApiError — thêm factory 402
`backend/src/utils/ApiError.ts`:
```ts
static paymentRequired(msg = 'Không đủ credit') { return new ApiError(402, msg); }
```
`error.middleware` đã map `statusCode` → response và `fetchAPI` (frontend) đã expose `err.status`,
nên không cần sửa thêm tầng truyền lỗi.

### 4. Tích hợp vào 4 controller (mỗi nơi một pattern giống nhau)

`analysis.controller.analyzeDocument`, `qa.controller.generateQuestions`,
`defense.controller.startDefense`, `english.controller.generateDocumentEnglishSet`:

```ts
const cost = CREDIT_COSTS.<ACTION>;
creditService.assertSufficient(req.user, cost);   // chặn sớm (402 nếu thiếu)
// ... gọi AI như cũ ...
const creditsRemaining = await creditService.charge(req.user._id, cost, req.user.isAdmin);
// thêm creditsRemaining vào payload res hiện có
```

**Lưu ý `analyzeDocument`:** hiện tác vụ phân tích chạy nền (job async — xem
`analysis.controller.ts` log `[analyze] Job failed`). Cần đặt `assertSufficient` ở thời điểm
nhận request (đồng bộ, trả 402 ngay cho client) và `charge` ở nhánh **job thành công** bên trong
runner (không charge ở nhánh `catch`/`Job failed`). Sẽ xác minh điểm móc chính xác khi viết plan.

### 5. Frontend
- `services/api.ts`: các hàm gọi 4 endpoint trên trả thêm `creditsRemaining`; nơi gọi cập nhật
  số dư qua `setUser`/AuthContext.
- Bắt lỗi `err.status === 402` tại các action AI → toast/thông báo "Không đủ credit để dùng tính
  năng này" kèm CTA mở trang Pricing (nạp thêm). Tận dụng hệ thống toast hiện có
  (xem spec `2026-06-03-action-feedback-toasts`).

## Xử lý lỗi (tóm tắt)

| Tình huống | Hành vi |
|-----------|---------|
| Không đủ credit (pre-check) | 402 ngay, **không** gọi AI, không trừ |
| AI ném lỗi | Lỗi gốc trả về (5xx/4xx), **không** trừ (charge nằm sau AI) |
| AI ok, charge ok | Trừ đúng cost, trả `creditsRemaining` |
| AI ok, charge thua race | Không trừ, log warn, vẫn trả kết quả + số dư hiện tại |
| Admin | Mọi tác vụ AI: không trừ, `creditsRemaining` = số dư hiện tại |

## Test (`backend/tests`)
Unit test cho `credit.service`:
- `assertSufficient`: đủ → không ném; thiếu → ném 402; admin thiếu → không ném.
- `charge`: trừ đúng số; admin → không đổi; guard `$gte` chặn khi `credits < cost` (trả số dư cũ).
- (Nếu khả thi) mô phỏng đua: hai charge đồng thời với số dư chỉ đủ một → tổng trừ không vượt số dư.

## Hạn chế đã biết (chấp nhận, hệ quả của quyết định "chỉ trừ khi thành công")

- **Phân tích tài liệu chạy nền (async):** pre-check là đồng bộ tại thời điểm request, còn
  `charge` xảy ra trong job nền sau khi AI xong. Một user bắn **nhiều request analyze trên các
  tài liệu KHÁC nhau cùng lúc** có thể vượt qua pre-check N lần với cùng số dư, rồi mỗi job đều
  gọi AI; khi charge, guard `$gte` chỉ cho một số job trừ thành công, các job thua sẽ phục vụ kết
  quả **mà không trừ**. Số dư KHÔNG bao giờ âm, nhưng user có thể nhận vài lượt phân tích "miễn
  phí" (giá trị lạm dụng thấp: bị chặn bởi số tài liệu đã upload + mức đồng thời). Cửa sổ này hẹp
  hơn nhiều ở 3 endpoint đồng bộ (pre-check và charge trong cùng request).
  - Nếu cần đóng hẳn lỗ này: chuyển analyze sang **reserve tại thời điểm claim doc** (gộp guard
    credit vào `findOneAndUpdate` claim) + **hoàn trả ở nhánh `catch`**. Đây là đánh đổi với quyết
    định "không reserve/refund" nên cần xác nhận lại với chủ dự án trước khi làm.
- **Số dư sau analyze:** job nền không có response 202 để đính `creditsRemaining`, nên các trang
  phân tích (UploadPage, CreateProjectPage, SessionDetailPage) gọi `refreshUser()` ngay khi polling
  thấy trạng thái `done` → số dư cập nhật tức thì, đồng nhất với 3 endpoint đồng bộ.

## Ngoài phạm vi (YAGNI)
- Lịch sử giao dịch credit / sổ cái chi tiết.
- Hết hạn credit theo gói (FAQ có nhắc nhưng chưa có cơ chế — không làm lần này).
- Chia sẻ credit nhóm.
