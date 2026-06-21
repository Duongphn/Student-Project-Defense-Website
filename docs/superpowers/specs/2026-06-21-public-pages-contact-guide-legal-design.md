# Thiết kế: Trang công khai — Liên hệ · Hướng dẫn · Điều khoản · Chính sách bảo mật

- **Ngày:** 2026-06-21
- **Nhánh:** feat/dashboard-visual-refresh
- **Phạm vi:** Frontend only (không đụng backend)

## 1. Bối cảnh & vấn đề

Navbar khách (`Header.tsx`) có 2 mục placeholder: **Hướng dẫn** và **Liên hệ** — cả hai đều `onNavigate('home')`, không dẫn tới nội dung thật. Footer (`Footer.tsx`) có 3 nút bottom-bar (**Điều khoản sử dụng**, **Chính sách bảo mật**, **Cookie**) là `<button>` chết, không `onClick`. Trang Đăng nhập/Đăng ký có dòng chữ "đồng ý với Điều khoản/Chính sách" nhưng nút cũng chết.

Mục tiêu: hoàn thiện 4 trang nội dung công khai và nối dây toàn bộ các điểm vào đó.

## 2. Quyết định chốt

- Cả 4 nội dung là **trang riêng (route mới)**, theo đúng kiến trúc `PageType` + `PAGE_PATHS` + `ManualPageRenderer`.
- Form Liên hệ dùng **mailto** (`support@thesiscore.vn`) — không thêm backend/endpoint.
- Phong cách bám `HomePage`: inline-style + helpers `fluid/fz/sp/usePhone` (`@/app/lib/responsive`), motion `Reveal`, CSS vars `--tc-*`, primitives `PrimaryButton/Chip/TCIcon`. Không thêm thư viện.
- Terms/Privacy dùng **layout dùng chung** `legal/LegalPage.tsx`, nội dung là dữ liệu thuần (tiếng Việt) + disclaimer "mẫu tham khảo, không phải tư vấn pháp lý".
- Link Điều khoản/Chính sách hiển thị thêm ở **trang Đăng nhập & Đăng ký** (wire nút có sẵn).

## 3. Thay đổi theo file

### 3.1 `frontend/src/app/App.tsx`
- `PageType`: thêm `'contact' | 'guide' | 'terms' | 'privacy'`.
- `PAGE_PATHS`: `contact: '/contact'`, `guide: '/guide'`, `terms: '/terms'`, `privacy: '/privacy'`.
- `FOOTER_PAGES`: thêm cả 4 (để footer hiển thị trên các trang marketing/legal này).
- **Không** thêm vào `PROTECTED_PAGES` (công khai).

### 3.2 `frontend/src/app/pages/ManualPageRenderer.tsx`
- `lazy`-import 4 component mới.
- Thêm 4 `case` vào switch: `contact`, `guide`, `terms`, `privacy`.

### 3.3 `frontend/src/app/components/Header.tsx`
- Mảng nav khách: `Hướng dẫn` → `'guide'`, `Liên hệ` → `'contact'` (giữ `Tính năng`→`home`, `Bảng giá`→`pricing`).
- Highlight active khi `activePage ∈ {guide, contact}` (desktop + mobile menu).

### 3.4 `frontend/src/app/components/Footer.tsx`
- Bottom bar: `Điều khoản sử dụng`→`terms`, `Chính sách bảo mật`→`privacy`, `Cookie`→`privacy`.
- Resource link `Hướng dẫn sử dụng`→`guide`.

### 3.5 `frontend/src/app/components/LoginPage.tsx`
- Wire nút `Điều khoản sử dụng`→`onNavigate('terms')`, `Chính sách bảo mật`→`onNavigate('privacy')`.

### 3.6 `frontend/src/app/components/RegisterPage.tsx`
- Đổi câu thành: "Bằng cách đăng ký, bạn đồng ý với **Điều khoản sử dụng** và **Chính sách bảo mật** của chúng tôi." — wire cả hai nút.

### 3.7 Trang mới
- `frontend/src/app/components/ContactPage.tsx`
  - Props: `{ onNavigate: (page: PageType) => void }`.
  - Hero (Chip + tiêu đề + mô tả).
  - Lưới thẻ thông tin: email, điện thoại, địa chỉ, giờ hỗ trợ (lucide: Mail/Phone/MapPin/Clock) + dãy social.
  - Form: họ tên, email, chủ đề, nội dung (state cục bộ). Submit → dựng `mailto:support@thesiscore.vn?subject=...&body=...` qua `encodeURIComponent`, mở `window.location.href`. Validate rỗng bằng `toast` (sonner). Ghi chú thời gian phản hồi.
- `frontend/src/app/components/GuidePage.tsx`
  - Props: `{ onNavigate, isLoggedIn }`.
  - Hero; "Bắt đầu trong 4 bước"; lưới thẻ tính năng chính (Upload tài liệu · AI phân tích · Bảo vệ thử/Hỏi đáp · Tiếng Anh chuyên ngành · Credits & Bảng giá) với CTA điều hướng phù hợp; FAQ ngắn (dùng `<details>` hoặc accordion thuần); CTA đăng ký/tạo buổi.
- `frontend/src/app/components/legal/LegalPage.tsx`
  - Props: `{ title, updatedAt, intro, sections: {id,heading,body}[], onNavigate }`.
  - Render: nút Quay lại (home), tiêu đề, ngày cập nhật, mục lục anchor, các mục, disclaimer, CTA liên hệ.
- `frontend/src/app/components/TermsPage.tsx` — dữ liệu nội dung + render `<LegalPage>`. Mục: Chấp nhận điều khoản; Tài khoản; Sử dụng dịch vụ & hành vi cấm; Thanh toán & credits; Sở hữu trí tuệ; Nội dung do AI tạo (miễn trừ); Giới hạn trách nhiệm; Chấm dứt; Thay đổi điều khoản; Liên hệ.
- `frontend/src/app/components/PrivacyPage.tsx` — dữ liệu nội dung + render `<LegalPage>`. Mục: Thông tin thu thập; Mục đích sử dụng; Cơ sở pháp lý; Chia sẻ với bên thứ ba (AI providers, thanh toán); Cookie; Lưu trữ & bảo mật; Quyền của bạn; Trẻ em; Thay đổi chính sách; Liên hệ.

## 4. Luồng dữ liệu

- Điều hướng: tất cả qua `onNavigate(page)` có sẵn (pushState trong `App.tsx`). Không có state mới ở cấp app ngoài các giá trị `PageType`.
- Form liên hệ: state cục bộ trong `ContactPage`; submit không gọi API, chỉ mở `mailto:`.

## 5. Lỗi & biên

- Form liên hệ: chặn submit khi thiếu tên/email/nội dung; email kiểm tra định dạng cơ bản.
- Trang Terms/Privacy: nội dung tĩnh, không có trạng thái lỗi.
- Trực tiếp mở URL `/contact|/guide|/terms|/privacy` khi đã đăng nhập vẫn render bình thường (không nằm trong PROTECTED_PAGES).

## 6. Kiểm thử (FE không có test runner)

- `npx tsc --noEmit` sạch; `npm run build` (vite) sạch.
- Chrome DevTools: chụp 4 trang ở desktop + emulate 375px; xác nhận navbar/footer/login/register điều hướng đúng và không tràn ngang.
- CLAUDE.md/GitNexus: `gitnexus_impact` cho `PageType`/`PAGE_PATHS`/`ManualPageRenderer`/`Header`/`Footer` trước khi sửa; `gitnexus_detect_changes` trước khi commit.

## 7. Ngoài phạm vi (YAGNI)

- Không backend cho liên hệ; không lưu tin nhắn.
- Không trang Cookie riêng (Cookie → mục trong Privacy).
- Không i18n; nội dung tiếng Việt cố định.
- Không thêm mục guide/contact vào navbar của user đã đăng nhập (truy cập qua footer/URL).
