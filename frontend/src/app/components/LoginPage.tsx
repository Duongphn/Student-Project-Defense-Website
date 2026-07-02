import { useState } from "react";
import { motion } from "motion/react";
import { GoogleLogin } from "@react-oauth/google";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  Brain,
  ArrowRight,
  CheckCircle,
  Star,
} from "lucide-react";
import { PageType } from "@/app/App";
import { useAuth } from "@/contexts/AuthContext";
import type { UserProfile } from "@/contexts/AuthContext";
import { notify } from '@/app/lib/notify';

interface LoginPageProps {
  onNavigate: (page: PageType) => void;
  onLoginSuccess: (user: UserProfile) => void;
}

const features = [
  "AI phân tích bài thuyết trình chi tiết",
  "Giả lập Hội đồng chấm đồ án với AI",
  "Học tiếng Anh theo chuyên ngành cụ thể",
  "Theo dõi tiến độ & cải thiện realtime",
];

const testimonial = {
  text: '"Nhờ Thesis Core, mình tự tin hơn rất nhiều khi bảo vệ. Điểm AI từ 6.5 lên 9.0 chỉ sau 2 tuần!"',
  author: "Nguyễn Thị Lan",
  school: "ĐH Bách Khoa Hà Nội",
  stars: 5,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage({
  onNavigate,
  onLoginSuccess,
}: LoginPageProps) {
  const { login, loginWithGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Kiểm tra từng ô để báo lỗi ngay tại ô tương ứng (thay vì một dòng chung chung).
    const fe: { email?: string; password?: string } = {};
    if (!email.trim()) fe.email = "Vui lòng nhập email";
    else if (!EMAIL_RE.test(email.trim())) fe.email = "Email không hợp lệ";
    if (!password) fe.password = "Vui lòng nhập mật khẩu";
    setFieldErrors(fe);
    if (fe.email || fe.password) return;

    setIsLoading(true);
    setError("");
    try {
      const user = await login(email, password);
      notify.success('Đăng nhập thành công');
      onLoginSuccess(user);
    } catch (err: any) {
      setError(err.message || "Đăng nhập thất bại");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSuccess = async (credential?: string) => {
    if (!credential) {
      setError("Không nhận được token từ Google");
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      const user = await loginWithGoogle(credential);
      notify.success('Đăng nhập thành công');
      onLoginSuccess(user);
    } catch (err: any) {
      setError(err.message || "Đăng nhập Google thất bại");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Left branding panel */}
      <motion.div
        className="hidden lg:flex flex-col justify-between p-12 relative overflow-hidden"
        style={{ background: 'linear-gradient(125deg,#1d4ed8 0%,#6d28d9 50%,#db2777 100%)' }}
        initial={{ opacity: 0, x: -60 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Decorative blobs — multi-hue */}
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-cyan-300/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-rose-400/20 blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full bg-amber-300/10 blur-2xl pointer-events-none" />

        {/* Floating dots — varied colors */}
        {[...Array(6)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-2 h-2 rounded-full"
            style={{
              top: `${15 + i * 14}%`,
              right: `${8 + (i % 3) * 12}%`,
              background: ['rgba(255,255,255,.5)', 'rgba(253,224,71,.6)', 'rgba(244,114,182,.6)', 'rgba(94,234,212,.6)'][i % 4],
            }}
            animate={{
              y: [0, -12, 0],
              opacity: [0.3, 0.8, 0.3],
            }}
            transition={{
              duration: 3 + i * 0.5,
              repeat: Infinity,
              delay: i * 0.4,
            }}
          />
        ))}

        {/* Logo */}
        <div className="relative">
          <button
            onClick={() => onNavigate("home")}
            className="flex items-center gap-3 mb-16"
          >
            <div className="w-11 h-11 bg-white/15 backdrop-blur rounded-xl flex items-center justify-center border border-white/20">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-bold text-white">
              ThesisCore
            </span>
          </button>

          <motion.h2
            className="text-4xl font-bold text-white mb-5 leading-tight"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            Chuẩn bị bảo vệ đồ án
            <br />
            <span className="text-blue-200">
              tự tin hơn với AI
            </span>
          </motion.h2>
          <motion.p
            className="text-blue-100 text-base leading-relaxed mb-10"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            Đăng nhập để tiếp tục hành trình luyện tập, nhận
            phản hồi AI thông minh và nâng cao kỹ năng thuyết
            trình.
          </motion.p>

          <div className="space-y-3.5">
            {features.map((feat, i) => (
              <motion.div
                key={i}
                className="flex items-center gap-3"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  delay: 0.35 + i * 0.1,
                  duration: 0.4,
                }}
              >
                <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                  <CheckCircle className="w-3.5 h-3.5 text-blue-200" />
                </div>
                <span className="text-blue-100 text-sm">
                  {feat}
                </span>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Testimonial */}
        <motion.div
          className="relative bg-white/10 backdrop-blur rounded-2xl p-6 border border-white/15"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
        >
          <div className="flex gap-0.5 mb-3">
            {[...Array(testimonial.stars)].map((_, i) => (
              <Star
                key={i}
                className="w-4 h-4 text-yellow-400 fill-yellow-400"
              />
            ))}
          </div>
          <p className="text-blue-100 text-sm leading-relaxed mb-3 italic">
            {testimonial.text}
          </p>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center text-white text-xs font-bold">
              {testimonial.author[0]}
            </div>
            <div>
              <p className="text-white text-xs font-semibold">
                {testimonial.author}
              </p>
              <p className="text-blue-300 text-xs">
                {testimonial.school}
              </p>
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* Right form panel */}
      <motion.div
        className="flex items-center justify-center px-6 py-12 bg-gray-50 min-h-screen lg:min-h-0"
        initial={{ opacity: 0, x: 60 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center justify-center gap-2.5 mb-8">
            <button
              onClick={() => onNavigate("home")}
              className="flex items-center gap-2.5"
            >
              <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center shadow-md">
                <Brain className="w-6 h-6 text-white" />
              </div>
              <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Thesis Core
              </span>
            </button>
          </div>

          <motion.div
            className="bg-white rounded-2xl shadow-xl shadow-gray-200/60 p-8 border border-gray-100"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.4 }}
          >
            <h2 className="text-2xl font-bold text-gray-800 mb-1">
              Chào mừng trở lại! 👋
            </h2>
            <p className="text-gray-500 text-sm mb-7">
              Đăng nhập vào tài khoản của bạn
            </p>

            {error && (
              <motion.div
                role="alert"
                aria-live="assertive"
                className="mb-5 p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
              >
                {error}
              </motion.div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-gray-700 mb-2">
                  Email
                </label>
                <div className="relative">
                  <Mail
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-gray-400"
                    size={18}
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoFocus
                    autoComplete="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined })); }}
                    placeholder="email@university.edu.vn"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'login-email-err' : undefined}
                    className={`w-full pl-11 pr-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 bg-gray-50 text-sm transition-all ${fieldErrors.email ? 'border-red-300' : 'border-gray-200'}`}
                  />
                </div>
                {fieldErrors.email && <p id="login-email-err" className="mt-1.5 text-xs text-red-600">{fieldErrors.email}</p>}
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-gray-700 mb-2">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                    size={18}
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined })); }}
                    placeholder="••••••••"
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-err' : undefined}
                    className={`w-full pl-11 pr-11 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 bg-gray-50 text-sm transition-all ${fieldErrors.password ? 'border-red-300' : 'border-gray-200'}`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(!showPassword)
                    }
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={showPassword}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff size={18} aria-hidden="true" />
                    ) : (
                      <Eye size={18} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && <p id="login-password-err" className="mt-1.5 text-xs text-red-600">{fieldErrors.password}</p>}
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate("forgot-password")}
                  className="text-sm text-blue-600 hover:underline font-medium"
                >
                  Quên mật khẩu?
                </button>
              </div>

              <motion.button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-xl shadow-md shadow-blue-200 hover:shadow-lg hover:shadow-blue-300/50 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    Đăng nhập
                    <ArrowRight size={18} />
                  </>
                )}
              </motion.button>
            </form>

            <div className="mt-6 flex items-center gap-3">
              <div className="flex-1 h-px bg-gray-100" />
              <span className="text-xs text-gray-400 font-medium">
                hoặc tiếp tục với
              </span>
              <div className="flex-1 h-px bg-gray-100" />
            </div>

            <div className={`mt-4 flex justify-center transition-opacity ${isLoading ? 'opacity-60 pointer-events-none' : ''}`} aria-disabled={isLoading}>
              <GoogleLogin
                onSuccess={(cred) => handleGoogleSuccess(cred.credential)}
                onError={() => setError("Đăng nhập Google thất bại")}
                width="320"
                text="continue_with"
                shape="pill"
              />
            </div>

            <p className="mt-6 text-center text-sm text-gray-500">
              Chưa có tài khoản?{" "}
              <button
                onClick={() => onNavigate("register")}
                className="text-blue-600 font-semibold hover:underline"
              >
                Đăng ký miễn phí
              </button>
            </p>
          </motion.div>

          <p className="mt-5 text-center text-xs text-gray-400">
            Bằng cách đăng nhập, bạn đồng ý với{" "}
            <button onClick={() => onNavigate("terms")} className="underline hover:text-gray-600">
              Điều khoản sử dụng
            </button>{" "}
            và{" "}
            <button onClick={() => onNavigate("privacy")} className="underline hover:text-gray-600">
              Chính sách bảo mật
            </button>{" "}
            của chúng tôi.
          </p>
        </div>
      </motion.div>
    </div>
  );
}