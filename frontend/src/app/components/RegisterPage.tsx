import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Eye, EyeOff, Mail, Lock, User, Brain,
  ArrowRight, ArrowLeft, GraduationCap, BookOpen, Check,
  Sparkles,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';

interface RegisterPageProps {
  onNavigate: (page: PageType) => void;
  onRegisterSuccess: () => void;
}

interface FormData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  major: string;
  university: string;
  projectTitle: string;
  englishLevel: 'basic' | 'intermediate' | 'advanced';
}

const majorSuggestions = [
  'Công nghệ Thông tin',
  'Kỹ thuật Phần mềm',
  'Khoa học Máy tính',
  'Điện tử Viễn thông',
  'Hệ thống Thông tin',
  'Quản trị Kinh doanh',
];

const englishLevels = [
  { value: 'basic', label: 'Cơ bản', sub: 'A1 – A2', icon: '🌱', desc: 'Mới bắt đầu học thuật' },
  { value: 'intermediate', label: 'Trung cấp', sub: 'B1 – B2', icon: '🌿', desc: 'Có thể giao tiếp cơ bản' },
  { value: 'advanced', label: 'Nâng cao', sub: 'C1 – C2', icon: '🌳', desc: 'Thành thạo học thuật' },
];

export function RegisterPage({ onNavigate, onRegisterSuccess }: RegisterPageProps) {
  const { register } = useAuth();
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<FormData>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    major: '',
    university: '',
    projectTitle: '',
    englishLevel: 'intermediate',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});

  const update = (key: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const validateStep1 = () => {
    const e: Partial<Record<keyof FormData, string>> = {};
    if (!formData.name.trim()) e.name = 'Vui lòng nhập họ tên';
    if (!formData.email.trim()) e.email = 'Vui lòng nhập email';
    else if (!/\S+@\S+\.\S+/.test(formData.email)) e.email = 'Email không hợp lệ';
    if (!formData.password) e.password = 'Vui lòng nhập mật khẩu';
    else if (formData.password.length < 8) e.password = 'Mật khẩu phải có ít nhất 8 ký tự';
    if (formData.password !== formData.confirmPassword) e.confirmPassword = 'Mật khẩu xác nhận không khớp';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const validateStep2 = () => {
    const e: Partial<Record<keyof FormData, string>> = {};
    if (!formData.university.trim()) e.university = 'Vui lòng nhập tên trường';
    if (!formData.major.trim()) e.major = 'Vui lòng nhập ngành học';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) setStep(2);
    if (step === 2 && validateStep2()) setStep(3);
  };

  const handleSubmit = async () => {
    setIsLoading(true);
    setErrors({});
    try {
      await register({
        name: formData.name,
        email: formData.email,
        password: formData.password,
        university: formData.university,
        major: formData.major,
        projectTitle: formData.projectTitle || '',
        englishLevel: formData.englishLevel,
      });
      setIsLoading(false);
      setDone(true);
      await new Promise((r) => setTimeout(r, 1200));
      onRegisterSuccess();
    } catch (err: any) {
      setIsLoading(false);
      setErrors({ email: err.message || 'Đăng ký thất bại' });
    }
  };

  const steps = [
    { num: 1, label: 'Tài khoản' },
    { num: 2, label: 'Học vấn' },
    { num: 3, label: 'Đề tài' },
  ];

  const fieldClass = (key: keyof FormData) =>
    `w-full py-3 border ${errors[key] ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-gray-50'} rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 text-sm transition-all`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center py-10 px-4">
      {/* Background decorations */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-purple-200/30 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-200/30 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-lg relative">
        {/* Header */}
        <div className="text-center mb-8">
          <motion.button
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-2.5 mb-6"
            whileHover={{ scale: 1.03 }}
          >
            <div className="w-11 h-11 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-200">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              Thesis Core
            </span>
          </motion.button>
          <h1 className="text-2xl font-bold text-gray-800 mb-1.5">Tạo tài khoản miễn phí</h1>
          <p className="text-gray-500 text-sm">Bắt đầu hành trình luyện tập bảo vệ đồ án với AI</p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-center mb-8">
          {steps.map((s, i) => (
            <div key={s.num} className="flex items-center">
              <motion.div className="flex flex-col items-center gap-1">
                <motion.div
                  className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                    step > s.num
                      ? 'bg-green-500 text-white shadow-md shadow-green-200'
                      : step === s.num
                      ? 'bg-gradient-to-br from-blue-600 to-purple-600 text-white shadow-lg shadow-blue-200'
                      : 'bg-gray-100 text-gray-400 border-2 border-gray-200'
                  }`}
                  animate={{
                    scale: step === s.num ? 1.1 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                >
                  {step > s.num ? <Check size={16} /> : s.num}
                </motion.div>
                <span
                  className={`text-xs font-medium hidden sm:block ${
                    step === s.num ? 'text-blue-600' : step > s.num ? 'text-green-600' : 'text-gray-400'
                  }`}
                >
                  {s.label}
                </span>
              </motion.div>
              {i < steps.length - 1 && (
                <div className="relative mx-2 mb-5">
                  <div className="h-0.5 w-14 sm:w-20 bg-gray-200 rounded-full" />
                  <motion.div
                    className="absolute top-0 left-0 h-0.5 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full"
                    animate={{ width: step > s.num ? '100%' : '0%' }}
                    transition={{ duration: 0.4, ease: 'easeInOut' }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Form card */}
        <motion.div
          className="bg-white rounded-2xl shadow-xl shadow-gray-200/60 border border-gray-100 overflow-hidden"
          layout
        >
          <div className="p-8">
            <AnimatePresence mode="wait">
              {/* STEP 1 */}
              {step === 1 && (
                <motion.div
                  key="step1"
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="space-y-5"
                >
                  <div className="mb-6">
                    <h3 className="text-lg font-bold text-gray-800 mb-1">Thông tin tài khoản</h3>
                    <p className="text-sm text-gray-500">Tạo tài khoản để bắt đầu hành trình</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Họ và tên *</label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => update('name', e.target.value)}
                        placeholder="Nguyễn Văn An"
                        className={`${fieldClass('name')} pl-11 pr-4`}
                      />
                    </div>
                    {errors.name && <p className="text-red-500 text-xs mt-1.5">{errors.name}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Email *</label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => update('email', e.target.value)}
                        placeholder="email@university.edu.vn"
                        className={`${fieldClass('email')} pl-11 pr-4`}
                      />
                    </div>
                    {errors.email && <p className="text-red-500 text-xs mt-1.5">{errors.email}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Mật khẩu *</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={formData.password}
                        onChange={(e) => update('password', e.target.value)}
                        placeholder="Tối thiểu 8 ký tự"
                        className={`${fieldClass('password')} pl-11 pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                    {errors.password && <p className="text-red-500 text-xs mt-1.5">{errors.password}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Xác nhận mật khẩu *</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                      <input
                        type="password"
                        value={formData.confirmPassword}
                        onChange={(e) => update('confirmPassword', e.target.value)}
                        placeholder="Nhập lại mật khẩu"
                        className={`${fieldClass('confirmPassword')} pl-11 pr-4`}
                      />
                    </div>
                    {errors.confirmPassword && <p className="text-red-500 text-xs mt-1.5">{errors.confirmPassword}</p>}
                  </div>
                </motion.div>
              )}

              {/* STEP 2 */}
              {step === 2 && (
                <motion.div
                  key="step2"
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="space-y-5"
                >
                  <div className="mb-6">
                    <h3 className="text-lg font-bold text-gray-800 mb-1">Thông tin học vấn</h3>
                    <p className="text-sm text-gray-500">Giúp AI cá nhân hóa nội dung cho bạn</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Trường đại học *</label>
                    <div className="relative">
                      <GraduationCap className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                      <input
                        type="text"
                        value={formData.university}
                        onChange={(e) => update('university', e.target.value)}
                        placeholder="ĐH Bách Khoa, ĐH Quốc Gia..."
                        className={`${fieldClass('university')} pl-11 pr-4`}
                      />
                    </div>
                    {errors.university && <p className="text-red-500 text-xs mt-1.5">{errors.university}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Ngành học *</label>
                    <div className="relative">
                      <BookOpen className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                      <input
                        type="text"
                        value={formData.major}
                        onChange={(e) => update('major', e.target.value)}
                        placeholder="Công nghệ Thông tin, Kỹ thuật Phần mềm..."
                        className={`${fieldClass('major')} pl-11 pr-4`}
                      />
                    </div>
                    {errors.major && <p className="text-red-500 text-xs mt-1.5">{errors.major}</p>}
                  </div>

                  <div>
                    <p className="text-xs text-gray-500 mb-2.5">Hoặc chọn nhanh:</p>
                    <div className="flex flex-wrap gap-2">
                      {majorSuggestions.map((m) => (
                        <motion.button
                          key={m}
                          onClick={() => update('major', m)}
                          className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                            formData.major === m
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300 hover:text-blue-600'
                          }`}
                          whileHover={{ scale: 1.04 }}
                          whileTap={{ scale: 0.97 }}
                        >
                          {m}
                        </motion.button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* STEP 3 */}
              {step === 3 && (
                <motion.div
                  key="step3"
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="space-y-6"
                >
                  <div className="mb-2">
                    <h3 className="text-lg font-bold text-gray-800 mb-1">Thông tin đề tài</h3>
                    <p className="text-sm text-gray-500">AI sẽ cá nhân hóa bài học dựa trên đề tài của bạn</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Tên đề tài <span className="text-gray-400 font-normal">(tuỳ chọn)</span>
                    </label>
                    <textarea
                      value={formData.projectTitle}
                      onChange={(e) => update('projectTitle', e.target.value)}
                      placeholder="Ví dụ: Charter Party Bill of Lading (CPBL) & Courier Receipt..."
                      className="w-full px-4 py-3 border border-gray-200 bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 text-sm resize-none transition-all"
                      rows={3}
                    />
                    <p className="text-xs text-gray-400 mt-1.5">Bạn có thể cập nhật sau trong phần hồ sơ</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-3">Trình độ tiếng Anh *</label>
                    <div className="grid grid-cols-3 gap-3">
                      {englishLevels.map((level) => (
                        <motion.button
                          key={level.value}
                          onClick={() => update('englishLevel', level.value)}
                          className={`p-4 rounded-xl border-2 text-center transition-all ${
                            formData.englishLevel === level.value
                              ? 'border-blue-500 bg-blue-50 shadow-sm'
                              : 'border-gray-200 bg-white hover:border-blue-200 hover:bg-blue-50/30'
                          }`}
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.97 }}
                        >
                          <div className="text-2xl mb-1.5">{level.icon}</div>
                          <div className={`text-xs font-bold mb-0.5 ${formData.englishLevel === level.value ? 'text-blue-700' : 'text-gray-700'}`}>
                            {level.label}
                          </div>
                          <div className={`text-xs ${formData.englishLevel === level.value ? 'text-blue-500' : 'text-gray-400'}`}>
                            {level.sub}
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl border border-blue-100">
                    <div className="flex items-start gap-3">
                      <Sparkles className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-blue-700">
                        🎉 Tài khoản của bạn sẽ được tạo ngay lập tức và hoàn toàn <strong>miễn phí</strong>! Không cần thẻ tín dụng.
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* DONE state */}
              {done && (
                <motion.div
                  key="done"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="py-8 text-center"
                >
                  <motion.div
                    className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 15 }}
                  >
                    <Check className="w-10 h-10 text-green-600" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-gray-800 mb-2">Đăng ký thành công! 🎉</h3>
                  <p className="text-gray-500 text-sm">Đang chuyển đến Dashboard...</p>
                  <div className="mt-4 flex justify-center">
                    <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Navigation buttons */}
            {!done && (
              <div className="flex items-center justify-between mt-8 pt-6 border-t border-gray-100">
                {step > 1 ? (
                  <motion.button
                    onClick={() => setStep(step - 1)}
                    className="flex items-center gap-2 text-gray-600 hover:text-gray-800 text-sm font-medium px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors"
                    whileHover={{ x: -2 }}
                  >
                    <ArrowLeft size={16} />
                    Quay lại
                  </motion.button>
                ) : (
                  <button
                    onClick={() => onNavigate('login')}
                    className="text-sm text-gray-500 hover:text-blue-600 transition-colors"
                  >
                    Đã có tài khoản?
                  </button>
                )}

                {step < 3 ? (
                  <motion.button
                    onClick={handleNext}
                    className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-200 hover:shadow-lg transition-shadow"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                  >
                    Tiếp theo
                    <ArrowRight size={16} />
                  </motion.button>
                ) : (
                  <motion.button
                    onClick={handleSubmit}
                    disabled={isLoading}
                    className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-200 disabled:opacity-70"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        Tạo tài khoản
                        <Check size={16} />
                      </>
                    )}
                  </motion.button>
                )}
              </div>
            )}
          </div>
        </motion.div>

        <p className="mt-5 text-center text-xs text-gray-400">
          Bằng cách đăng ký, bạn đồng ý với{' '}
          <button className="underline hover:text-gray-600">Điều khoản sử dụng</button> của chúng tôi.
        </p>
      </div>
    </div>
  );
}
