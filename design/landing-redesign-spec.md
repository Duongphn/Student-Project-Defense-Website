# Đặc tả thiết kế lại — Landing Page

> Blueprint text (không phải ảnh) để implement lại `frontend/src/app/components/HomePage.tsx`.
> Sản phẩm: nền tảng AI luyện thuyết trình & phản biện cho sinh viên Việt Nam.
> Mục tiêu chuyển đổi: **đăng ký / tạo buổi luyện đầu tiên**.

---

## 0. HỆ THỐNG THIẾT KẾ TOÀN CỤC (lock 1 lần, dùng cho mọi section)

### Combinatorial commit (chọn dứt khoát, không trộn hỗn loạn)
| Trục | Lựa chọn |
|---|---|
| Theme Paradigm | **Pristine Light Mode** — nền cream/paper, chữ mực đậm, tự tin editorial |
| Background Character | Solid field + **soft ambient mesh gradient** rất nhẹ (low-chroma) |
| Typography | **Outfit** (display/heading) + **Be Vietnam Pro** (body) — hierarchy kiểu Swiss mạnh |
| Hero Architecture | **Editorial Offset** (KHÔNG dùng mặc định text-trái/ảnh-phải) |
| Section System | **Asymmetric premium marketing flow** |
| Narrative Spine | **Journey / pilgrimage** — waypoint: chọn bối cảnh → luyện → AI chấm → tiến bộ |
| Motion | staggered float-up + parallax drift nhẹ (giữ `Reveal`/`useParallax` sẵn có) |
| Hero Scale | **Mid Editorial** |
| Second-read moment | **1 lần duy nhất**: số thứ tự khổng lồ (01–04) ở section "Cách hoạt động" |

### 4 signature components (dùng rải đúng chỗ, không lặp vô nghĩa)
1. **Product UI Panel Stack** — panel mô phỏng màn hình chấm điểm (Hero).
2. **Off-Grid Editorial Layout** — bố cục lệch trục (Hero + 2 kỹ năng).
3. **Pristine Gapless Bento Grid** — lưới đều tuyệt đối (Cách hoạt động).
4. **Vertical Rhythm Lines** — đường kẻ mảnh dẫn nhịp (Cách hoạt động).

### Palette (1 hệ duy nhất — primary / secondary / accent / neutral)
```
--bg-cream        #FBF7F0   /* nền trang toàn cục (thay #fff hiện tại) */
--surface         #FFFFFF   /* card/panel nổi trên cream */
--surface-warm    #FDFBF7   /* card phụ, dịu hơn */

--brand-1         #2563EB   /* blue — primary anchor */
--brand-2         #7C3AED   /* purple — secondary */
--grad-brand      linear-gradient(135deg,#2563EB,#7C3AED)

--accent-coral    #FB6F5A   /* accent kỹ năng "phản biện" / nhấn */
--accent-teal     #14B8A6   /* accent "tiến bộ" */

--text-1          #16181F   /* heading */
--text-2          #3A3F4B   /* body đậm */
--text-3          #5B6270   /* body phụ */
--text-4          #8A90A0   /* caption/hairline label */
--border-soft     #ECE6DC   /* viền ấm hợp nền cream (KHÔNG dùng xám lạnh) */
--border-strong   #DBD3C6
```
**Kỷ luật gradient:** chỉ dùng brand gradient cho 1–2 điểm nhấn/CTA + mesh cực nhẹ ở nền. Cấm mesh rainbow, cấm gradient text tràn lan (hiện `tc-text-gradient` đang dùng ở 2 cụm — giữ tối đa 1 cụm/section).

### Type scale (desktop → dùng `fluid()` cho mobile)
```
Hero H1        clamp 40 → 62px, weight 800, tracking -0.03em, line 1.06
Section H2     clamp 28 → 40px, weight 800, tracking -0.02em
Card H3        18 → 20px, weight 700
Lead           17 → 19px, weight 400, color text-3, line 1.6
Body           15px, line 1.55
Caption/label  11–12px, weight 700, tracking 0.14em, UPPERCASE (chỉ label)
```

### Radius & shadow (đồng nhất)
```
radius: card 20px · panel 24px · CTA 14px · pill 999px
shadow-card: 0 12px 30px -14px rgba(30,30,50,.14)
shadow-brand: 0 20px 44px -16px rgba(37,99,235,.42)
```

### Spacing cadence
Khoảng cách giữa các section đều tay: `--section-y ≈ clamp(64, 112px)`. Xen kẽ nhịp: section đậm (Hero, CTA) ↔ section tĩnh (Trust, Context). Không để section này chật, section kia trống hoác.

---

## SECTION 1 / 6 — HERO  ·  *hook*
- **Anchor:** Editorial Offset — cụm chữ lệch **trái-dưới**, panel UI sản phẩm ở **phải-trên**, lệch trục (không đối xứng, không phải split 50/50 cứng).
- **Background:** cream + mesh ambient rất nhẹ (blob blue/purple/coral/teal blur 72px — GIỮ ý tưởng blob hiện tại nhưng **giảm còn 2 blob**, opacity ≤ .10, để không thành "AI blob slop").
- **Nội dung:**
  - Chip nhỏ (icon spark): `AI luyện thuyết trình · Cho sinh viên Việt Nam`.
  - H1 (giữ concept 2 kỹ năng, rút gọn, tránh gradient kép):
    `Rèn 2 kỹ năng quyết định điểm bảo vệ: **thuyết trình** & **phản biện**`
    → chỉ 1 từ gradient (`phản biện` = coral gradient), `thuyết trình` để mực đậm cho tương phản.
  - Lead ≤ 2 dòng: `Tải tài liệu, AI chấm riêng từng kỹ năng sau mỗi buổi luyện và mô phỏng hỏi đáp phản biện cho mọi buổi nói trước đám đông.`
  - **CTA:** primary pill `Bắt đầu miễn phí` + ghost `Đăng nhập`. Giữ hành vi `startSession()` / `onNavigate('login')`.
- **Product UI Panel Stack (bên phải):** panel trắng bo 24px, đổ shadow-brand nhẹ, mô phỏng **thẻ kết quả chấm**: 2 thanh điểm "Thuyết trình 8.5 / Phản biện 7.0", 1 dòng nhận xét AI. Đây là "ảnh sản phẩm" thật sự thay cho blob rỗng → tăng IMAGE_USAGE.
- **Hero Stack Discipline:** tối đa 4 phần tử (chip · H1 · lead · cụm CTA). KHÔNG nhồi badge/logo/stat.

## SECTION 2 / 6 — TRUST STRIP  ·  *proof nhẹ*
- **Anchor:** Stacked center, **mini minimalist** (section tĩnh, nhiều khoảng thở).
- **Background:** cream phẳng, 1 hairline `--border-soft` phía trên.
- **Nội dung:** 3 điểm tin cậy dạng inline, icon check xanh `#22C55E`:
  `Tặng credits khi đăng ký` · `Phản hồi AI tức thì` · `Tiêu chí riêng cho từng loại buổi`.
- Nhỏ, gọn, không thành hàng logo mosquito. Đây là "khoảng lặng" giữa Hero và block đậm kế tiếp.

## SECTION 3 / 6 — HAI KỸ NĂNG (product spine)  ·  *educate*
- **Anchor:** Off-Grid Editorial — 2 card kỹ năng đặt lệch nhẹ (card "phản biện" tụt xuống ~24px so với "thuyết trình") để phá lưới đối xứng.
- **Background:** cream, mỗi card = surface trắng, viền trên 3px theo accent kỹ năng (blue cho thuyết trình, coral cho phản biện).
- **Nội dung mỗi card** (map từ `SKILLS`/`SKILL_ORDER`): icon gradient · `Kỹ năng {name}` · badge `{n} tiêu chí` · blurb 2 dòng · hàng chip tiêu chí.
- **Header section (trên 2 card):** H2 `Hai kỹ năng, chấm tách bạch` + lead 1 dòng giải thích vì sao tách 2 kỹ năng.
- Giữ hover lift `y:-4` (spring) như hiện tại.

## SECTION 4 / 6 — CHỌN BỐI CẢNH  ·  *educate → convert*
- **Anchor:** **Color-blocked diptych** — 2 thẻ chiếm 2 nửa, mỗi nửa 1 vùng màu accent dịu (soft tint) để 2 bối cảnh **khác biệt thị giác rõ**.
- **Background:** cream, mỗi thẻ có 1 vùng tròn soft tint ở góc (giữ motif hiện có nhưng tăng tương phản 2 bên).
- **Nội dung:** H2 `Chọn bối cảnh buổi của bạn` + lead: `Bối cảnh quyết định giọng điệu câu hỏi phản biện. Cả hai vẫn chấm trên 2 kỹ năng như nhau.`
  - Thẻ 1 **Bảo vệ đồ án** (persona hội đồng) — tint blue/purple.
  - Thẻ 2 **Thuyết trình trên lớp** (persona bạn học/giảng viên) — tint coral/teal.
  - Mỗi thẻ: icon · tên · `2 kỹ năng · {qaPersona}` · blurb · chip ví dụ · CTA inline `Tạo buổi … →`.
- Đây là điểm ra quyết định — thẻ = nút bấm (`role=button`, keyboard `Enter/Space`) như code hiện tại. Giữ nguyên a11y đó.

## SECTION 5 / 6 — CÁCH HOẠT ĐỘNG  ·  *educate (journey payoff)*
- **Anchor:** Pristine Gapless Bento Grid 4 bước + **Vertical Rhythm Lines** nối 01→04 (đường kẻ mảnh chạy ngang qua 4 icon, ẩn trên mobile).
- **Second-read moment (dùng ĐÚNG 1 lần ở đây):** số `01–04` in **khổng lồ, mờ** phía sau mỗi bước, phục vụ thứ tự đọc chứ không trang trí.
- **Background:** cream, mỗi bước icon gradient riêng (blue → purple → coral → teal = đúng thứ tự journey).
- **Nội dung** (giữ 4 bước hiện có): Chọn bối cảnh · Tải tài liệu · AI chấm 2 kỹ năng · Theo dõi tiến bộ. Header H2 `Cách hoạt động` + lead.
- Giữ hover `y:-4, rotate:-3` (spring) cho khối icon.

## SECTION 6 / 6 — CTA ĐÓNG  ·  *convert*
- **Anchor:** Centered low, **full-bleed brand gradient** panel (section đậm nhất, đóng nhịp).
- **Background:** panel bo 28px, nền `--grad-brand`, các vòng tròn đồng tâm mờ (giữ motif hiện có, tiết chế còn 3 vòng).
- **Nội dung:** H2 trắng `Sẵn sàng cho buổi thuyết trình tiếp theo?` + lead `Tạo tài khoản, nhận credits miễn phí và thử ngay với buổi của bạn.`
- **CTA duy nhất, không đối thủ:** pill trắng chữ blue `Tạo buổi đầu tiên →`. Đây là hành động chính rõ ràng nhất trang.

---

## KIỂM TRA NHANH TRƯỚC KHI CODE
- [ ] Nền toàn trang đổi `#fff` → `--bg-cream`; card vẫn trắng để nổi.
- [ ] Font: nạp Outfit + Be Vietnam Pro (Be Vietnam Pro hỗ trợ dấu tiếng Việt tốt).
- [ ] Gradient text tối đa 1 cụm/section; CTA chính chỉ 1 mỗi tầng nhìn.
- [ ] Anchor đa dạng: offset → center → off-grid → diptych → bento → center-low (≥3 kiểu, không lặp 2 lần liền).
- [ ] Blob giảm số lượng, opacity ≤ .10 — tránh "AI blob slop".
- [ ] Giữ nguyên logic: `startSession`, `onNavigate`, a11y của thẻ bối cảnh, `Reveal`/`useParallax`.
- [ ] Chạy `tsc --noEmit` + `vite build`, chụp screenshot desktop + emulate 375 (mobile) để nghiệm thu.
```
> Không đổi hành vi hàm/prop → không phá call graph. Đây là thay đổi lớp trình bày.
```
