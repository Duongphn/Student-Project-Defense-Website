# Tài liệu môn học → Context Pack cho AI

Thư mục này là **nơi thả tài liệu thô** của từng môn. Claude đọc các file ở đây để tự sinh
`SubjectContext` cho `backend/src/config/subjects.config.ts`.

## Quy ước thư mục

Mỗi môn = một thư mục con, đặt tên theo **mã môn** (viết hoa):

```
docs/subjects/
├── README.md          ← file này
├── PRO192/            ← một môn
│   ├── syllabus.pdf
│   ├── marking-scheme.pdf
│   ├── lab-list.docx
│   └── sample-questions.txt   (nếu có)
├── FER/
│   └── ...
└── SWP391/
    └── ...
```

- Tên file **không bắt buộc** đúng như trên — Claude tự đọc nội dung. Nhưng đặt gợi nhớ
  (`marking-scheme`, `syllabus`, `lab`, `questions`) giúp Claude ưu tiên đúng phần.
- Định dạng nhận: `.pdf`, `.docx`, `.md`, `.txt`. Paste text vào `.md` cũng được.
- **Thiếu file nào cũng không sao** — Claude suy luận hợp lý từ kiến thức về môn, bạn duyệt lại sau.

## Mỗi môn nên có (ưu tiên từ trên xuống)

| Ưu tiên | Tài liệu | Dùng để sinh |
|---|---|---|
| ⭐ 1 | **Marking scheme / Rubric / Bảng điểm** | `rubricEmphasis` + trọng số tab chấm |
| ⭐ 2 | **Danh sách Lab / Assignment / mục lục chương** | `focusKeywords` (chủ đề đào sâu) |
| 3 | **CLO — Course Learning Outcomes** | `examinerPersona` |
| 4 | **Câu hỏi mẫu / đề vấn đáp** (nếu có) | `qaCategories` |

## Định dạng đích (Claude sẽ sinh ra)

```ts
{
  id: 'pro192',
  label: 'PRO192 — Lập trình hướng đối tượng (Java)',
  context: {
    examinerPersona: '...',      // 1-2 câu: giám khảo là ai, quan tâm gì
    focusKeywords: ['...'],      // 4-8 chủ đề AI đào sâu
    rubricEmphasis: '...',       // 1-2 câu: tiêu chí nặng ký
    qaCategories: ['...'],       // 3-5 nhóm câu hỏi (tùy chọn)
  },
}
```

## Quy trình

1. Tạo thư mục môn + thả file vào (theo quy ước trên).
2. Báo Claude: *"Đã thêm tài liệu cho PRO192, FER"* (hoặc "tất cả các môn trong docs/subjects").
3. Claude đọc → sinh context pack → bạn review & chỉnh → Claude ghi vào `subjects.config.ts`.
