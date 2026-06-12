# Spec: Thay PayOS bằng VietQR.vn API (chuyển khoản VietQR trực tiếp)

**Ngày:** 2026-06-13
**Trạng thái:** Đã duyệt thiết kế
**Thay thế:** `2026-06-12-vietqr-payos-payment-design.md` (phần cổng thanh toán PayOS)

## 1. Bối cảnh & quyết định

- Flow thanh toán PayOS đã hoàn chỉnh trên nhánh `feature/vietqr-payos-payment`: model `PaymentOrder`, `settlePaidOrder` idempotent, poll, sync, `PaymentModal`.
- User không muốn dùng PayOS nữa → chuyển sang **VietQR.vn API** (api.vietqr.vn) mức tích hợp đầy đủ: tạo QR động qua API + nhận callback transaction-sync tự động cộng credits.

| Quyết định | Lựa chọn |
|---|---|
| Cổng xác nhận | VietQR.vn API + callback transaction-sync (đã chốt với user) |
| PayOS | Xóa hoàn toàn (code, dep `@payos/node`, env, docs) |
| Kiến trúc settle | Giữ nguyên `settlePaidOrder` — gateway-agnostic |

## 2. Phần giữ nguyên

- `PaymentOrder` model (đổi tên trường `payosTransactionId` → `gatewayTransactionId`), `packages.config.ts`, `settlePaidOrder`, lazy expiry, `GET /orders/:orderCode`, `GET /orders`, credits ở header.
- `PaymentModal.tsx`: giữ UI/poll/countdown; QR render từ dữ liệu VietQR trả về (`qrCode` chuỗi EMV hoặc `qrLink` ảnh); bỏ nút "Mở trang thanh toán PayOS" (không còn checkoutUrl).

## 3. Backend mới

### 3.1 `vietqr.service.ts` (thay `payos.service.ts`)

- `getToken()`: `POST {VIETQR_API_BASE}/vqr/api/token_generate`, Basic auth (`VIETQR_USERNAME:VIETQR_PASSWORD`), cache token đến trước hạn.
- `generateQr(order)`: `POST .../vqr/api/qr/generate-customer`, Bearer token, body `{bankCode, bankAccount, userBankName, content: "<orderCode>", qrType: 0, amount, orderId: String(orderCode), transType: "C"}` → `{qrCode, qrLink, transactionRefId}`.
- `checkOrder(orderCode)`: `POST .../vqr/api/ecommerce-transactions/check-order`, body `{bankAccount, type: "0", value: String(orderCode), checkSum: md5(bankAccount + username)}` → dùng cho endpoint sync; giao dịch `status` đã thanh toán → settle.

### 3.2 Callback endpoints (VietQR.vn gọi vào mình)

| Route | Auth | Hành vi |
|---|---|---|
| `POST /api/payments/vietqr/token` | Basic (`VIETQR_CALLBACK_USERNAME/PASSWORD`) | Trả `{access_token, token_type: "Bearer", expires_in: 300}` — JWT ký `VIETQR_CALLBACK_TOKEN_SECRET`, TTL 5 phút. Sai Basic → 401. |
| `POST /api/payments/vietqr/bank/api/transaction-sync` | Bearer JWT trên | Body `{orderId, amount, content, transactionid, transType, ...}`. Chỉ xử lý `transType: "C"`. Gọi `settlePaidOrder(Number(orderId), {amount, reference: transactionid})`. Trả `{error:false, errorReason:null, toastMessage:"", object:{reftransactionid}}`. Đơn không tồn tại/đã settle → vẫn `error:false` + log warn (tránh retry vô hạn). amount lệch → `error:true`. Token sai → 401. |

### 3.3 Checkout & sync

- `POST /checkout`: tạo `PaymentOrder` pending → `generateQr` → trả `{orderCode, amount, credits, qrCode, qrLink, expiredAt}`. VietQR lỗi → 502; thiếu env → 503 "Thanh toán chưa được cấu hình".
- `POST /orders/:orderCode/sync`: thay PayOS `getPaymentLinkInformation` bằng `checkOrder` — cùng code path `settlePaidOrder`.

### 3.4 Env (`config/env.ts`)

`VIETQR_API_BASE` (default `https://api.vietqr.org`; dev: `https://dev.vietqr.org`), `VIETQR_USERNAME`, `VIETQR_PASSWORD`, `VIETQR_BANK_CODE`, `VIETQR_BANK_ACCOUNT`, `VIETQR_USER_BANK_NAME`, `VIETQR_CALLBACK_USERNAME`, `VIETQR_CALLBACK_PASSWORD`, `VIETQR_CALLBACK_TOKEN_SECRET` — tất cả optional ở env-schema; thiếu bất kỳ key chiều gọi đi → checkout 503; thiếu key chiều callback → callback 503.

## 4. Bảo mật

- Callback xác thực 2 lớp theo spec VietQR: Basic auth cấp token ngắn hạn → Bearer cho transaction-sync.
- So khớp `amount` với đơn (logic sẵn có trong `settlePaidOrder`).
- Idempotent: webhook lặp → `already-settled` → trả `error:false`, không cộng đôi.
- Không tin client: client vẫn chỉ gửi `packageId`.

## 5. Kiểm thử

- Sửa `payment.service.test.ts`: mock `vietqr.service` thay payos.
- Test mới: token endpoint (Basic sai → 401, đúng → JWT hợp lệ); transaction-sync (token sai → 401; hợp lệ → paid + credits; lặp lại → không cộng đôi; amount lệch → error:true, không cộng; orderId lạ → error:false + warn; transType "D" → bỏ qua).
- Sync endpoint: mock `checkOrder` trả đã thanh toán → settle idempotent.
- E2E dev: dùng API Test Callback của VietQR trên `dev.vietqr.org` (ghi trong `docs/vietqr-setup.md`).

## 6. Docs

- Xóa `docs/payos-setup.md`; thêm `docs/vietqr-setup.md`: đăng ký merchant vietqr.vn, liên kết bank, lấy username/password, khai callback URL (ngrok khi dev), bảng env.

## 7. Ngoài phạm vi

Như spec cũ: enforcement trừ credits, expiry credits, chia sẻ nhóm, trang admin đối soát, hoàn tiền (VietQR có Refund API — chưa làm).
