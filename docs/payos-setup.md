# Hướng dẫn cấu hình PayOS (thanh toán VietQR)

## 1. Đăng ký tài khoản

1. Truy cập <https://payos.vn> → Đăng ký (cần CCCD để KYC).
2. Liên kết tài khoản ngân hàng nhận tiền (tài khoản cá nhân dùng được).
3. Vào **Kênh thanh toán** → tạo kênh mới → lấy 3 thông số:
   - `Client ID`
   - `API Key`
   - `Checksum Key`

## 2. Cấu hình backend

Thêm vào `backend/.env`:

```env
PAYOS_CLIENT_ID=<client id>
PAYOS_API_KEY=<api key>
PAYOS_CHECKSUM_KEY=<checksum key>
```

Restart backend. Thiếu key → API checkout trả 503 "Thanh toán chưa được cấu hình"
(server vẫn chạy bình thường, các tính năng khác không ảnh hưởng).

## 3. Webhook (tự động xác nhận thanh toán)

PayOS gọi `POST /api/payments/webhook` khi có tiền vào. URL phải public (HTTPS).

- **Production:** cấu hình trong dashboard PayOS:
  `https://<domain backend>/api/payments/webhook`
- **Dev local:** dùng ngrok:
  1. `ngrok http 5000`
  2. Dán `https://<id>.ngrok-free.app/api/payments/webhook` vào dashboard PayOS.
  3. PayOS sẽ gửi webhook test (orderCode 123) để xác nhận URL — backend trả 200.
- **Không có ngrok:** sau khi chuyển khoản, bấm nút **"Tôi đã chuyển khoản"**
  trong modal — frontend gọi endpoint sync chủ động đối soát với PayOS.

## 4. Đối soát

- Lịch sử đơn của user: `GET /api/payments/orders` (đã đăng nhập).
- Webhook lệch số tiền sẽ KHÔNG cộng credits và ghi log `error` — kiểm tra log
  + dashboard PayOS để đối soát tay.
