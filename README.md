# 🎓 ThesisCore — Student Project Defense Website

Nền tảng hỗ trợ sinh viên chuẩn bị bảo vệ đồ án / luận văn tốt nghiệp. Ứng dụng cung cấp các công cụ AI phân tích tài liệu, mô phỏng hỏi đáp với hội đồng, và luyện tiếng Anh học thuật — tất cả trong một giao diện web hiện đại.

> **Design gốc**: [Figma – Student Project Defense Website](https://www.figma.com/design/DdIZObwBHikcHUigUBXdTB/Student-Project-Defense-Website)

---

## 📑 Mục lục

- [Tổng quan](#-tổng-quan)
- [Công nghệ sử dụng](#-công-nghệ-sử-dụng)
- [Kiến trúc dự án](#-kiến-trúc-dự-án)
- [Cài đặt & Chạy](#-cài-đặt--chạy)
- [Biến môi trường](#-biến-môi-trường)
- [API Endpoints](#-api-endpoints)
- [Cấu trúc thư mục](#-cấu-trúc-thư-mục)
- [Tính năng chính](#-tính-năng-chính)
- [Attributions](#-attributions)
- [License](#-license)

---

## ✨ Tổng quan

ThesisCore là ứng dụng fullstack giúp sinh viên:

| Tính năng | Mô tả |
|-----------|--------|
| **Upload tài liệu** | Tải lên luận văn / đồ án để hệ thống phân tích |
| **AI Analysis** | Phân tích nội dung, đánh giá chất lượng tài liệu bằng AI |
| **Q&A Simulator** | Mô phỏng buổi bảo vệ — tạo câu hỏi theo độ khó, chấm điểm câu trả lời |
| **English Learning** | Học từ vựng & cụm từ tiếng Anh học thuật theo cấp độ |
| **Dashboard** | Theo dõi tiến trình học tập, điểm số, kỹ năng |
| **Profile** | Quản lý thông tin cá nhân, đổi mật khẩu |

---

## 🛠 Công nghệ sử dụng

### Frontend
| Công nghệ | Phiên bản | Vai trò |
|-----------|-----------|---------|
| React | 18.3 | UI Library |
| TypeScript | 5.9 | Ngôn ngữ lập trình |
| Vite | 6.3 | Build tool & dev server |
| Tailwind CSS | 4.1 | Styling framework |
| Radix UI | — | Headless UI components |
| MUI (Material UI) | 7.3 | Component library |
| Framer Motion | — | Animations |
| Recharts | 2.15 | Biểu đồ / charts |
| Lucide React | — | Icon library |
| React Hook Form | 7.55 | Quản lý form |

### Backend
| Công nghệ | Phiên bản | Vai trò |
|-----------|-----------|---------|
| Node.js + Express | 5.2 | Web framework |
| TypeScript | 6.0 | Ngôn ngữ lập trình |
| MongoDB + Mongoose | 9.6 | Database & ODM |
| JSON Web Token | 9.0 | Authentication |
| bcryptjs | 3.0 | Mã hóa mật khẩu |
| Zod | 4.4 | Validation schema |
| Multer | 2.1 | File upload middleware |

---

## 🏗 Kiến trúc dự án

```
┌──────────────────┐         ┌──────────────────┐
│                  │  REST   │                  │
│    React SPA     │◄───────►│  Express API     │
│  (Vite, TS)      │  :5173  │  (Node.js, TS)   │
│                  │         │       :5000       │
└──────────────────┘         └────────┬─────────┘
                                      │
                                      ▼
                             ┌──────────────────┐
                             │    MongoDB        │
                             │  (Mongoose ODM)   │
                             └──────────────────┘
```

- **Frontend** giao tiếp với Backend qua `fetchAPI` wrapper có hỗ trợ auto-refresh JWT token.
- **Backend** sử dụng kiến trúc MVC: Routes → Controllers → Services → Models.
- **Authentication** dùng Access Token + Refresh Token (JWT).

---

## 🚀 Cài đặt & Chạy

### Yêu cầu hệ thống

- **Node.js** ≥ 18
- **MongoDB** (local hoặc Atlas)
- **npm** hoặc **pnpm**

### 1. Clone repository

```bash
git clone <repository-url>
cd "Student Project Defense Website"
```

### 2. Cài đặt Backend

```bash
cd backend
cp .env.example .env    # Chỉnh sửa file .env theo cấu hình của bạn
npm install
npm run dev             # Khởi chạy dev server tại http://localhost:5000
```

### 3. Cài đặt Frontend

```bash
cd frontend
npm install
npm run dev             # Khởi chạy dev server tại http://localhost:5173
```

### 4. Kiểm tra

Truy cập **http://localhost:5173** để sử dụng ứng dụng.  
Kiểm tra API health: **http://localhost:5000/api/health**

---

## 🔐 Biến môi trường

Tạo file `backend/.env` từ file mẫu `backend/.env.example`:

| Biến | Mô tả | Giá trị mặc định |
|------|--------|-------------------|
| `PORT` | Port chạy backend server | `5000` |
| `MONGODB_URI` | Connection string MongoDB | `mongodb://127.0.0.1:27017/thesiscore` |
| `JWT_SECRET` | Secret key cho Access Token | *(bắt buộc thay đổi)* |
| `JWT_REFRESH_SECRET` | Secret key cho Refresh Token | *(bắt buộc thay đổi)* |
| `JWT_EXPIRES_IN` | Thời hạn Access Token | `1d` |
| `JWT_REFRESH_EXPIRES_IN` | Thời hạn Refresh Token | `7d` |
| `UPLOAD_DIR` | Thư mục lưu file upload | `uploads` |
| `MAX_FILE_SIZE` | Dung lượng tối đa (bytes) | `524288000` (500 MB) |
| `MAX_VIDEO_ANALYSIS_FILE_SIZE` | Dung lượng video tối đa cho AI media analysis (bytes) | `209715200` (200 MB) |
| `MAX_VIDEO_DURATION_SECONDS` | Ngưỡng thời lượng video khuyến nghị để AI cảnh báo | `600` |
| `MEDIA_ANALYSIS_TIMEOUT_MS` | Timeout cho upload/phân tích media qua AI provider | `180000` |
| `MEDIA_ANALYSIS_MODEL` | Gemini model cho tác vụ multimodal (phân tích video/audio) | `gemini-2.5-flash` |
| `QUESTION_MODEL` | Gemini model cho tác vụ sinh nội dung từ tài liệu (sinh câu hỏi phản biện, sinh từ vựng) — có thể nâng lên `gemini-3.1-pro-preview` | `gemini-2.5-flash` |
| `GRADING_MODEL` | Gemini model cho tác vụ chấm điểm (chấm tổng, chấm câu trả lời) — có thể nâng lên `gemini-3.1-pro-preview` | `gemini-2.5-flash` |
| `FRONTEND_URL` | URL frontend (CORS) | `http://localhost:5173` |

---

## 📡 API Endpoints

Base URL: `http://localhost:5000/api`

### Health Check
| Method | Endpoint | Mô tả |
|--------|----------|--------|
| GET | `/health` | Kiểm tra trạng thái server |

### Authentication (`/auth`)
| Method | Endpoint | Mô tả |
|--------|----------|--------|
| POST | `/auth/register` | Đăng ký tài khoản mới |
| POST | `/auth/login` | Đăng nhập |
| POST | `/auth/logout` | Đăng xuất |
| POST | `/auth/refresh` | Làm mới Access Token |

### User (`/users`)
| Method | Endpoint | Mô tả |
|--------|----------|--------|
| GET | `/users/me` | Lấy thông tin profile |
| PUT | `/users/me` | Cập nhật profile |
| PUT | `/users/me/password` | Đổi mật khẩu |

### Documents (`/documents`)
| Method | Endpoint | Mô tả |
|--------|----------|--------|
| GET | `/documents` | Liệt kê tài liệu |
| POST | `/documents` | Upload tài liệu (multipart/form-data) |
| GET | `/documents/:id` | Chi tiết tài liệu |
| DELETE | `/documents/:id` | Xóa tài liệu |
| POST | `/documents/:id/analyze` | Yêu cầu AI phân tích |

### Analysis (`/analysis`)
| Method | Endpoint | Mô tả |
|--------|----------|--------|
| GET | `/analysis/latest` | Kết quả phân tích mới nhất |
| GET | `/analysis/:id` | Chi tiết kết quả phân tích |

### Q&A Sessions (`/qa`)
| Method | Endpoint | Mô tả |
|--------|----------|--------|
| POST | `/qa/generate` | Tạo bộ câu hỏi mô phỏng |
| GET | `/qa/sessions` | Danh sách phiên Q&A |
| GET | `/qa/sessions/:id` | Chi tiết phiên Q&A |
| POST | `/qa/sessions/:id/submit` | Gửi câu trả lời |

### English Learning (`/english`)
| Method | Endpoint | Mô tả |
|--------|----------|--------|
| GET | `/english/vocabulary` | Từ vựng (lọc theo level, category) |
| GET | `/english/phrases` | Cụm từ học thuật |
| GET | `/english/progress` | Tiến trình học tập |
| POST | `/english/progress` | Đánh dấu từ đã học |

### Dashboard (`/dashboard`)
| Method | Endpoint | Mô tả |
|--------|----------|--------|
| GET | `/dashboard/stats` | Thống kê tổng quan |
| GET | `/dashboard/score-history` | Lịch sử điểm số |
| GET | `/dashboard/skills` | Đánh giá kỹ năng |
| GET | `/dashboard/activities` | Hoạt động gần đây |

> 🔒 Các endpoint ngoại trừ `/auth/*` và `/health` đều yêu cầu header `Authorization: Bearer <accessToken>`.

---

## 📂 Cấu trúc thư mục

```
Student Project Defense Website/
├── backend/                          # Express API Server
│   ├── src/
│   │   ├── app.ts                    # Entry point, khởi tạo Express
│   │   ├── config/                   # Cấu hình (env, database, cors)
│   │   ├── controllers/              # Request handlers
│   │   │   ├── auth.controller.ts
│   │   │   ├── user.controller.ts
│   │   │   ├── document.controller.ts
│   │   │   ├── analysis.controller.ts
│   │   │   ├── qa.controller.ts
│   │   │   ├── english.controller.ts
│   │   │   └── dashboard.controller.ts
│   │   ├── middleware/               # Express middleware
│   │   │   ├── auth.middleware.ts    # JWT verification
│   │   │   ├── error.middleware.ts   # Error handler
│   │   │   ├── upload.middleware.ts  # Multer file upload
│   │   │   └── validate.middleware.ts# Zod validation
│   │   ├── models/                   # Mongoose schemas
│   │   │   ├── User.ts
│   │   │   ├── Document.ts
│   │   │   ├── AnalysisResult.ts
│   │   │   ├── QASession.ts
│   │   │   ├── Activity.ts
│   │   │   └── VocabularyProgress.ts
│   │   ├── routes/                   # Route definitions
│   │   ├── services/                 # Business logic
│   │   │   ├── auth.service.ts
│   │   │   └── ai.service.ts
│   │   ├── validators/               # Zod schemas
│   │   ├── seed/                     # Seed data
│   │   └── utils/                    # Utilities
│   ├── uploads/                      # Uploaded files storage
│   ├── .env.example                  # Mẫu biến môi trường
│   ├── package.json
│   ├── tsconfig.json
│   └── nodemon.json
│
├── frontend/                         # React SPA
│   ├── src/
│   │   ├── main.tsx                  # Entry point
│   │   ├── app/
│   │   │   ├── App.tsx               # Root component, routing
│   │   │   └── components/           # Page components
│   │   │       ├── HomePage.tsx      # Trang chủ / Landing
│   │   │       ├── LoginPage.tsx     # Đăng nhập
│   │   │       ├── RegisterPage.tsx  # Đăng ký
│   │   │       ├── Dashboard.tsx     # Bảng điều khiển
│   │   │       ├── UploadPage.tsx    # Upload tài liệu
│   │   │       ├── AIAnalysisPage.tsx# Phân tích AI
│   │   │       ├── QASimulatorPage.tsx# Mô phỏng Q&A
│   │   │       ├── EnglishLearningPage.tsx # Học tiếng Anh
│   │   │       ├── ProfilePage.tsx   # Hồ sơ cá nhân
│   │   │       ├── Header.tsx        # Thanh điều hướng
│   │   │       ├── Footer.tsx        # Footer
│   │   │       ├── figma/            # Figma-imported components
│   │   │       └── ui/              # shadcn/ui components
│   │   ├── contexts/
│   │   │   └── AuthContext.tsx       # Auth state management
│   │   ├── services/
│   │   │   └── api.ts               # API client (fetch wrapper)
│   │   ├── styles/                   # Global styles
│   │   ├── assets/                   # Static assets
│   │   └── imports/                  # Shared imports
│   ├── index.html
│   ├── vite.config.ts
│   ├── postcss.config.mjs
│   ├── tsconfig.json
│   └── package.json
│
├── guidelines/                       # Project guidelines
├── design.pen                        # UI design file (Pencil)
├── ATTRIBUTIONS.md
└── README.md
```

---

## 🌟 Tính năng chính

### 🔐 Authentication
- Đăng ký / Đăng nhập với email & mật khẩu
- JWT Access + Refresh Token
- Auto-refresh token khi hết hạn
- Đổi mật khẩu

### 📄 Document Management
- Upload tài liệu (hỗ trợ file lớn đến 500 MB)
- Quản lý danh sách tài liệu đã tải lên
- Xóa tài liệu

### 🤖 AI Analysis
- Phân tích nội dung tài liệu bằng AI
- Đánh giá chất lượng, cấu trúc
- Phân tích video upload để tạo transcript, speech metrics, visual presentation signals và gaze/attention estimate
- Xem lịch sử kết quả phân tích

### ❓ Q&A Simulator
- Tạo câu hỏi mô phỏng theo độ khó (easy / medium / hard)
- Tùy chỉnh số lượng câu hỏi
- Chấm điểm và phản hồi chi tiết cho từng câu trả lời
- Lưu lịch sử các phiên Q&A

### 📚 English Learning
- Từ vựng học thuật phân theo cấp độ
- Cụm từ thường dùng trong bảo vệ luận văn
- Theo dõi tiến trình học từ vựng

### 📊 Dashboard
- Thống kê tổng quan (số tài liệu, phiên Q&A, từ vựng đã học)
- Biểu đồ lịch sử điểm số
- Đánh giá kỹ năng
- Feed hoạt động gần đây

### 🎨 UI/UX
- Responsive design
- Page transitions mượt mà (Framer Motion)
- Gradient backgrounds, hiệu ứng glassmorphism
- Loading states, error handling trực quan

---

## 📜 Attributions

- UI components sử dụng [shadcn/ui](https://ui.shadcn.com/) — [MIT License](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md)
- Ảnh stock từ [Unsplash](https://unsplash.com) — [Unsplash License](https://unsplash.com/license)

---

## 📄 License

ISC
