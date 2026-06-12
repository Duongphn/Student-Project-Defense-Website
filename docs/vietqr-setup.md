# Hướng dẫn cấu hình thanh toán VietQR.vn

Hệ thống dùng **VietQR.vn API** (api.vietqr.vn) để tạo mã QR động và nhận callback
tự động khi user chuyển khoản — cộng credits không cần thao tác tay.

## 1. Đăng ký tài khoản merchant

1. Đăng ký tại <https://vietqr.vn>, xác thực (KYC) và **liên kết tài khoản ngân hàng** nhận tiền.
2. Vào phần tích hợp API / kết nối đối tác, lấy cặp **username / password** dùng để gọi API
   (dùng cho `VIETQR_USERNAME` / `VIETQR_PASSWORD`).
3. Khai báo thông tin callback (xem mục 3).

Tài liệu chính thức: <https://api.vietqr.vn/>

## 2. Biến môi trường (`backend/.env`)

| Biến | Ý nghĩa |
|---|---|
| `VIETQR_API_BASE` | `https://api.vietqr.org` (production) hoặc `https://dev.vietqr.org` (sandbox) |
| `VIETQR_USERNAME` / `VIETQR_PASSWORD` | Cặp khoá VietQR cấp để gọi API (token_generate) |
| `VIETQR_BANK_CODE` | Mã ngân hàng nhận tiền (vd `MB`, `VCB`) |
| `VIETQR_BANK_ACCOUNT` | Số tài khoản nhận tiền (đã liên kết trên VietQR) |
| `VIETQR_USER_BANK_NAME` | Tên chủ tài khoản, KHÔNG dấu (vd `NGUYEN VAN A`) |
| `VIETQR_CALLBACK_USERNAME` / `VIETQR_CALLBACK_PASSWORD` | Cặp Basic auth **bạn tự đặt**, khai trên dashboard VietQR để họ xin token callback |
| `VIETQR_CALLBACK_TOKEN_SECRET` | Secret ký JWT cấp cho VietQR (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |

Thiếu nhóm `VIETQR_USERNAME…USER_BANK_NAME` → `POST /api/payments/checkout` trả 503.
Thiếu nhóm `VIETQR_CALLBACK_*` → 2 endpoint callback trả 503 (tiền vẫn về tài khoản,
nhưng phải dùng nút "Tôi đã chuyển khoản" để đối soát chủ động).

## 3. Khai báo callback trên dashboard VietQR

VietQR gọi vào backend theo flow 2 bước (chuẩn `api.vietqr.vn`):

1. **Get Token** — `POST https://<backend>/api/payments/vietqr/token`, Basic auth
   bằng cặp `VIETQR_CALLBACK_USERNAME/PASSWORD`. Backend trả Bearer token (hạn 5 phút).
2. **Transaction Sync** — `POST https://<backend>/api/payments/vietqr/bank/api/transaction-sync`,
   header `Authorization: Bearer <token>`. Backend so khớp `orderId` + `amount` với đơn,
   cộng credits (idempotent — gọi lặp không cộng đôi).

Trên dashboard VietQR khai:

- **URL/host callback:** `https://<backend-domain>` với basepath `/api/payments/vietqr`
  (token endpoint: `/api/payments/vietqr/token`; sync: `/api/payments/vietqr/bank/api/transaction-sync`)
- **Username/password:** đúng giá trị `VIETQR_CALLBACK_USERNAME` / `VIETQR_CALLBACK_PASSWORD`

## 4. Test ở local (chưa có domain public)

1. Chạy ngrok: `ngrok http 5000` → lấy URL `https://xxxx.ngrok-free.app`, khai làm host callback.
2. Hoặc bỏ qua callback: quét QR chuyển khoản thật rồi bấm **"Tôi đã chuyển khoản"** trong modal —
   backend gọi API `check-order` của VietQR đối soát theo `orderId` và cộng credits (cùng code path,
   idempotent).
3. Môi trường sandbox `dev.vietqr.org` có **API Test Callback** giả lập tiền về:
   xem <https://api.vietqr.vn/vi/api-vietqr-callback/goi-api-test-callback>.

## 5. Luồng thanh toán tổng quát

```
User bấm "Mua gói" → POST /api/payments/checkout
  → tạo PaymentOrder (pending, orderCode duy nhất)
  → gọi VietQR generate-customer (QR động: amount + orderId, content "DH<orderCode>")
  → modal hiện QR, poll GET /orders/:orderCode mỗi 3s, hết hạn sau 15 phút

User quét QR chuyển khoản
VietQR → POST /vietqr/token (Basic) → POST /vietqr/bank/api/transaction-sync (Bearer)
  → settlePaidOrder: pending → paid (atomic) + cộng credits ($inc)
Frontend poll thấy paid → màn hình thành công + số dư mới
```

## 6. Chạy test

```bash
cd backend
npm run test:payment   # cần MongoDB local (mongodb://127.0.0.1:27017)
npm run test:vietqr    # auth callback (Basic + JWT), không cần Mongo
npm run test:packages
```
