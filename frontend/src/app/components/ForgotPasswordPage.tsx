import { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { Mail, Lock, Brain, ArrowRight, ArrowLeft, KeyRound, Eye, EyeOff } from "lucide-react";
import { PageType } from "@/app/App";
import { authAPI } from "@/services/api";
import { notify } from "@/app/lib/notify";

interface ForgotPasswordPageProps {
  onNavigate: (page: PageType) => void;
}

export function ForgotPasswordPage({ onNavigate }: ForgotPasswordPageProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  // Đếm ngược cooldown cho nút "Gửi lại" để tránh spam yêu cầu mã.
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setInterval(() => setResendIn((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  // Tự focus ô mã khi sang bước 2 (autoFocus attribute không đáng tin qua step-transition).
  useEffect(() => { if (step === 2) codeRef.current?.focus(); }, [step]);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError("Vui lòng nhập email");
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      await authAPI.forgotPassword(email);
      notify.success("Nếu email tồn tại, mã xác nhận đã được gửi đến hộp thư của bạn.");
      setResendIn(30);
      setStep(2);
    } catch (err: any) {
      setError(err.message || "Gửi mã thất bại");
    } finally {
      setIsLoading(false);
    }
  };

  // "Gửi lại" thực sự GỬI LẠI mã tới email đã nhập (không bắt nhập lại email).
  const handleResend = async () => {
    if (resendIn > 0 || !email) return;
    setError("");
    try {
      await authAPI.forgotPassword(email);
      notify.success("Đã gửi lại mã xác nhận tới email của bạn.");
      setResendIn(30);
    } catch (err: any) {
      setError(err.message || "Gửi lại mã thất bại");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Mã xác nhận gồm 6 chữ số");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp");
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError("Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số");
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      await authAPI.resetPassword(email, code, newPassword);
      notify.success("Đặt lại mật khẩu thành công! Vui lòng đăng nhập lại.");
      onNavigate("login");
    } catch (err: any) {
      setError(err.message || "Đặt lại mật khẩu thất bại");
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass =
    "w-full pl-11 pr-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 bg-gray-50 text-sm transition-all";

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12 bg-gray-50">
      <motion.div
        className="w-full max-w-md"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <div className="flex items-center justify-center gap-2.5 mb-8">
          <button onClick={() => onNavigate("home")} className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center shadow-md">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              Thesis Core
            </span>
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-xl shadow-gray-200/60 p-8 border border-gray-100">
          <h2 className="text-2xl font-bold text-gray-800 mb-1">
            {step === 1 ? "Quên mật khẩu?" : "Đặt lại mật khẩu"}
          </h2>
          <p className="text-gray-500 text-sm mb-7">
            {step === 1
              ? "Nhập email của bạn để nhận mã xác nhận."
              : `Nhập mã 6 số đã gửi đến ${email} và mật khẩu mới.`}
          </p>

          {error && (
            <div role="alert" aria-live="assertive" className="mb-5 p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
              {error}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleRequestCode} className="space-y-5">
              <div>
                <label htmlFor="fp-email" className="block text-sm font-medium text-gray-700 mb-2">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} aria-hidden="true" />
                  <input
                    id="fp-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@university.edu.vn"
                    className={inputClass}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-xl shadow-md shadow-blue-200 hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    Gửi mã xác nhận
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-5">
              <div>
                <label htmlFor="fp-code" className="block text-sm font-medium text-gray-700 mb-2">Mã xác nhận</label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} aria-hidden="true" />
                  <input
                    ref={codeRef}
                    id="fp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className={`${inputClass} tracking-[0.5em] font-mono`}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="fp-new-password" className="block text-sm font-medium text-gray-700 mb-2">Mật khẩu mới</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} aria-hidden="true" />
                  <input
                    id="fp-new-password"
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-11 pr-11 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 bg-gray-50 text-sm transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    aria-pressed={showPassword}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="fp-confirm-password" className="block text-sm font-medium text-gray-700 mb-2">Xác nhận mật khẩu</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} aria-hidden="true" />
                  <input
                    id="fp-confirm-password"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className={inputClass}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-xl shadow-md shadow-blue-200 hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-70"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  "Đặt lại mật khẩu"
                )}
              </button>
              <div className="flex items-center justify-center gap-3 text-sm">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendIn > 0}
                  className="text-blue-600 font-medium hover:underline disabled:text-gray-400 disabled:no-underline disabled:cursor-not-allowed"
                >
                  {resendIn > 0 ? `Gửi lại sau ${resendIn}s` : "Chưa nhận được mã? Gửi lại"}
                </button>
                <span className="text-gray-300">·</span>
                <button
                  type="button"
                  onClick={() => { setStep(1); setError(""); }}
                  className="text-gray-500 hover:text-gray-700"
                >
                  Đổi email
                </button>
              </div>
            </form>
          )}

          <button
            onClick={() => onNavigate("login")}
            className="mt-6 w-full flex items-center justify-center gap-2 text-sm text-blue-600 font-medium hover:underline"
          >
            <ArrowLeft size={16} />
            Quay lại đăng nhập
          </button>
        </div>
      </motion.div>
    </div>
  );
}
