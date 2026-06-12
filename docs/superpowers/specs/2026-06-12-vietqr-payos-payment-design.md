# Spec: Tích hợp thanh toán VietQR qua PayOS

**Ngày:** 2026-06-12
**Trạng thái:** Đã duyệt thiết kế (chốt qua brainstorming)
**Phạm vi:** Thanh toán mua gói credit + cộng credits vào tài khoản. KHÔNG bao gồm trừ credits khi dùng tính năng AI (enforcement) — làm ở giai đoạn sau.

## 1. Bối cảnh & mục tiêu

- `frontend/src/app/components/PricingPage.tsx` đã có 5 gói: Trải nghiệm (free, 10 credits), Cấp Tốc (39.000đ / 15 credits), Tiêu Chuẩn (59.000đ / 30 credits), Student Pro (149.000đ / 120 credits), Nhóm (299.000đ / 350 credits).
- Backend (Express + Mongoose + TypeScript) chưa có bất kỳ model/route nào về payment hay credits. `User` chưa có trường `credits`.
- Mục tiêu: user bấm "Mua gói" → quét VietQR chuyển khoản → hệ thống tự xác nhận qua webhook PayOS → cộng credits, có lịch sử giao dịch.

### Quyết định đã chốt

| Quyết định | Lựa chọn |
|---|---|
| Cổng xác nhận thanh toán | **PayOS** (payos.vn — sản phẩm của VietQR.vn), webhook tự động |
| Phạm vi | Thanh toán + cộng credits; enforcement (trừ credit) để sau |
| Gói Nhóm | Credits cộng hết vào tài khoản người mua; tính năng chia sẻ nhóm chưa làm |
| Tài khoản PayOS | User chưa có — code đọc key từ `.env`, kèm hướng dẫn đăng ký; lỗi rõ ràng khi thiếu key |

## 2. Kiến trúc & luồng thanh toán

```
PricingPage ──POST /api/payments/checkout──▶ payment.controller
                                              │ 1. validate packageId (giá lấy từ config server, KHÔNG tin client)
                                              │ 2. tạo PaymentOrder (pending, orderCode duy nhất)
                                              │ 3. gọi PayOS SDK createPaymentLink
                                              ◀── trả { checkoutUrl, qrCode, orderCode, amount, expiredAt }
Frontend hiển thị modal QR ──poll GET /api/payments/orders/:orderCode (3s/lần)──▶

User quét QR chuyển khoản
PayOS ──POST /api/payments/webhook──▶ verify chữ ký (Checksum Key)
                                      │ so khớp amount với đơn
                                      │ đơn pending → paid (atomic), cộng credits vào User
                                      │ idempotent: đơn đã paid → trả 200, không cộng lại
Frontend poll thấy paid → màn hình thành công + số dư mới
```

**Fallback khi webhook không tới** (dev local chưa có URL public): endpoint `POST /api/payments/orders/:orderCode/sync` (auth, chủ đơn) gọi PayOS API `getPaymentLinkInformation` đối soát trạng thái và cộng credits nếu đã thanh toán — cùng code path cộng credits với webhook để giữ idempotency.

## 3. Backend

### 3.1 Model `PaymentOrder` (`backend/src/models/PaymentOrder.ts`)

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `userId` | ObjectId ref User, index | |
| `orderCode` | number, unique | PayOS yêu cầu số; sinh từ timestamp + random, retry nếu trùng |
| `packageId` | `'fast' \| 'standard' \| 'student-pro' \| 'group'` | |
| `amount` | number | VND, snapshot từ config lúc tạo đơn |
| `credits` | number | snapshot từ config |
| `status` | `'pending' \| 'paid' \| 'cancelled' \| 'expired'` | default pending |
| `paidAt` | Date? | |
| `payosTransactionId` | string? | reference từ webhook để đối soát |
| timestamps | | |

### 3.2 User: thêm `credits: number`

- `credits: { type: Number, default: 10 }` — user mới được 10 credits (gói Trải nghiệm như PricingPage hứa). User cũ đang thiếu trường sẽ đọc ra default qua Mongoose; không cần migration.
- Cộng credits dùng `$inc` atomic, không read-modify-write.
- (Hạn dùng 7 ngày của gói free và expiry credits theo gói: KHÔNG làm đợt này — thuộc phase enforcement.)

### 3.3 Config gói (`backend/src/config/packages.config.ts`)

Nguồn sự thật duy nhất về giá/credits phía server:

```ts
export const CREDIT_PACKAGES = {
  'fast':        { name: 'Cấp Tốc',      amount: 39000,  credits: 15 },
  'standard':    { name: 'Tiêu Chuẩn',   amount: 59000,  credits: 30 },
  'student-pro': { name: 'Student Pro',  amount: 149000, credits: 120 },
  'group':       { name: 'Nhóm',         amount: 299000, credits: 350 },
} as const;
```

Frontend gửi `packageId`; mọi số tiền/credits lấy từ đây.

### 3.4 Routes (`backend/src/routes/payment.routes.ts`, mount `/api/payments`)

| Route | Auth | Mô tả |
|---|---|---|
| `POST /checkout` | authMiddleware + validate + rateLimit | Body `{ packageId }`. Tạo đơn + PayOS link. |
| `GET /orders/:orderCode` | auth, chỉ chủ đơn | Poll trạng thái. |
| `POST /orders/:orderCode/sync` | auth, chỉ chủ đơn, rateLimit | Đối soát chủ động với PayOS (fallback webhook). |
| `GET /orders` | auth | Lịch sử giao dịch của user (phân trang đơn giản). |
| `POST /webhook` | public | Verify chữ ký checksum; luôn trả 200 cho request hợp lệ để PayOS không retry vô hạn. |

Theo convention hiện có: controller `payment.controller.ts`, validator `payment.validator.ts`, service `payos.service.ts` (bọc SDK `@payos/node` — để mock được trong test).

### 3.5 Env & cấu hình

- Thêm vào `config/env`: `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` (optional ở mức env-schema).
- Thiếu key → `POST /checkout` trả 503 với message rõ "Thanh toán chưa được cấu hình" thay vì crash; webhook trả 400.
- Return/cancel URL của PayOS trỏ về `FRONTEND_URL` (đã có trong env).

### 3.6 Bảo mật & toàn vẹn dữ liệu

- **Verify chữ ký webhook** bằng Checksum Key (SDK `verifyPaymentWebhookData`); sai chữ ký → 400, log cảnh báo.
- **So khớp amount** webhook với `PaymentOrder.amount`; lệch → đánh dấu đơn cần đối soát, KHÔNG cộng credits, log error.
- **Idempotency**: chuyển trạng thái bằng `findOneAndUpdate({ orderCode, status: 'pending' }, { status: 'paid', ... })` — chỉ ai "thắng" update mới cộng credits. Webhook lặp lại → 200 no-op.
- **Không tin client**: client chỉ gửi `packageId`.
- Đơn `pending` quá 15 phút: coi là `expired` khi đọc (lazy expiry lúc poll/sync), không cần cron.

## 4. Frontend

### 4.1 Nối PricingPage

- Nút CTA các gói trả phí: chưa đăng nhập → điều hướng đăng nhập; đã đăng nhập → gọi checkout, mở modal thanh toán.
- Gói Trải nghiệm giữ nguyên (tự động khi đăng ký).

### 4.2 Modal thanh toán (`PaymentModal.tsx`)

- Hiển thị: ảnh QR (từ chuỗi `qrCode` PayOS trả về, render bằng thư viện `qrcode` hoặc dùng checkoutUrl nhúng), số tiền, tên gói, đếm ngược 15 phút, nút "Mở trang thanh toán PayOS" (checkoutUrl), nút "Tôi đã chuyển khoản" (gọi sync).
- Poll `GET /orders/:orderCode` mỗi 3 giây; `paid` → màn hình thành công + số credits mới; `expired/cancelled` → thông báo + cho tạo đơn lại.
- Tuân theo design system hiện có (theo memory: palette blue→purple + coral/teal, nền cream).

### 4.3 Hiển thị số dư

- Header hiển thị số credits hiện tại (lấy từ user profile API — thêm `credits` vào response profile hiện có).

## 5. Xử lý lỗi

| Tình huống | Hành vi |
|---|---|
| PayOS API lỗi/timeout khi checkout | Đơn pending bị bỏ; trả 502 message thân thiện; user tạo lại đơn |
| Webhook chữ ký sai | 400, log warn, không đổi dữ liệu |
| Webhook amount lệch đơn | Không cộng credits, log error, đơn giữ trạng thái để đối soát tay |
| Webhook cho orderCode không tồn tại | 200 (tránh PayOS retry), log warn |
| Thiếu PayOS key | Checkout trả 503 "Thanh toán chưa được cấu hình" |
| Webhook không tới (local dev) | User bấm "Tôi đã chuyển khoản" → sync endpoint đối soát |

## 6. Kiểm thử

- **Unit test webhook handler**: chữ ký sai → 400; đơn pending hợp lệ → paid + credits tăng đúng; webhook gửi lại lần 2 → không cộng đôi; amount lệch → không cộng; orderCode lạ → 200.
- **Unit test checkout**: packageId sai → 400; thiếu key → 503; thành công → đơn pending tạo đúng amount/credits từ config.
- **Sync endpoint**: mock PayOS trả PAID → cộng credits idempotent.
- Mock toàn bộ PayOS qua `payos.service.ts`.
- Test thủ công end-to-end với PayOS thật cần: tài khoản PayOS + ngrok cho webhook (hướng dẫn riêng trong plan).

## 7. Việc cần user làm (ngoài code)

1. Đăng ký tài khoản tại <https://payos.vn>, KYC + liên kết tài khoản ngân hàng.
2. Tạo kênh thanh toán → lấy `Client ID`, `API Key`, `Checksum Key` → điền vào `backend/.env`.
3. Khi test local: chạy ngrok và cấu hình webhook URL `https://<ngrok>/api/payments/webhook` trong dashboard PayOS (hoặc dùng nút sync).

## 8. Ngoài phạm vi (làm sau)

- Trừ credits khi dùng tính năng AI + chặn khi hết credits (enforcement).
- Hạn sử dụng credits (expiry theo gói), gói free hết hạn 7 ngày.
- Chia sẻ credits nhóm, dashboard nhóm.
- Trang admin đối soát giao dịch.
- Hoàn tiền / huỷ đơn từ phía admin.
