import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Reveal } from '@/app/lib/motion';
import {
  Eye, EyeOff, Mail, Lock, User, Brain,
  ArrowRight, ArrowLeft, GraduationCap, BookOpen, Check, Sparkles,
} from 'lucide-react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { notify } from '@/app/lib/notify';

interface RegisterPageProps {
  onNavigate: (page: PageType) => void;
  onRegisterSuccess: () => void;
}

type PresentationMode = 'thesis_defense' | 'class_presentation' | 'competition';

interface FormData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  major: string;
  university: string;
  projectTitle: string;
  presentationMode: PresentationMode;
  presentationTopic: string;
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
  { value: 'basic', label: 'Cơ bản', sub: 'A1-A2', icon: '🌱' },
  { value: 'intermediate', label: 'Trung cấp', sub: 'B1-B2', icon: '🌿' },
  { value: 'advanced', label: 'Nâng cao', sub: 'C1-C2', icon: '🌳' },
] as const;

const presentationModes = [
  {
    value: 'thesis_defense',
    icon: '🎓',
    label: 'Bảo vệ đồ án',
    desc: 'Khóa luận, đồ án tốt nghiệp, đồ án chuyên ngành',
    placeholder: 'Ví dụ: Ứng dụng AI trong phát hiện gian lận...',
  },
  {
    value: 'class_presentation',
    icon: '📚',
    label: 'Bài tập nhóm / Trên lớp',
    desc: 'Thuyết trình môn học, báo cáo nhóm, case study',
    placeholder: 'Ví dụ: Phân tích chiến lược Marketing của Vinamilk...',
  },
] as const;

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
    presentationMode: 'thesis_defense',
    presentationTopic: '',
    englishLevel: 'intermediate',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [submitError, setSubmitError] = useState('');

  const update = (key: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const validateStep1 = () => {
    const e: Partial<Record<keyof FormData, string>> = {};
    if (!formData.name.trim()) e.name = 'Vui lòng nhập họ tên';
    else if (formData.name.trim().length < 2) e.name = 'Tên tối thiểu 2 ký tự';
    if (!formData.email.trim()) e.email = 'Vui lòng nhập email';
    // Anchored (^…$) so the whole field must be one email — an unanchored regex
    // accepts junk like "loi test@gmail.com" and lets it slip through to step 3.
    else if (!/^\S+@\S+\.\S+$/.test(formData.email.trim())) e.email = 'Email không hợp lệ';
    if (!formData.password) e.password = 'Vui lòng nhập mật khẩu';
    else if (formData.password.length < 8) e.password = 'Mật khẩu phải có ít nhất 8 ký tự';
    // Mirror the backend registerSchema rules — otherwise the password only
    // fails server-side at step 3, where the step-1 error message is invisible.
    else if (!/[A-Z]/.test(formData.password)) e.password = 'Mật khẩu phải có ít nhất 1 chữ hoa';
    else if (!/[a-z]/.test(formData.password)) e.password = 'Mật khẩu phải có ít nhất 1 chữ thường';
    else if (!/[0-9]/.test(formData.password)) e.password = 'Mật khẩu phải có ít nhất 1 chữ số';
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

  // Cho phép nhấn Enter trong bất kỳ ô nào để sang bước kế / tạo tài khoản.
  const onFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (done || isLoading) return;
    if (step < 3) handleNext();
    else handleSubmit();
  };

  // Gợi ý sức mạnh mật khẩu (hiển thị trực tiếp khi gõ).
  const pwRules = [
    { ok: formData.password.length >= 8, label: '≥ 8 ký tự' },
    { ok: /[A-Z]/.test(formData.password), label: '1 chữ hoa' },
    { ok: /[a-z]/.test(formData.password), label: '1 chữ thường' },
    { ok: /[0-9]/.test(formData.password), label: '1 chữ số' },
  ];

  const handleSubmit = async () => {
    setIsLoading(true);
    setErrors({});
    setSubmitError('');
    try {
      const topic = formData.presentationTopic || formData.projectTitle;
      await register({
        name: formData.name,
        email: formData.email,
        password: formData.password,
        university: formData.university,
        major: formData.major,
        projectTitle: topic || '',
        presentationMode: formData.presentationMode,
        presentationTopic: topic || '',
        englishLevel: formData.englishLevel,
      });
      setIsLoading(false);
      setDone(true);
      sessionStorage.setItem('thesiscore_just_registered', '1');
      notify.success('Đăng ký thành công');
      await new Promise((r) => setTimeout(r, 1000));
      onRegisterSuccess();
    } catch (err: any) {
      setIsLoading(false);
      // Server-side Zod errors come per-field — map them back to their inputs
      // and jump to the step that renders them; a step-1 field error set while
      // the user is on step 3 is otherwise invisible (looks like a silent hang).
      const fieldErrors = err?.fieldErrors as Record<string, string[]> | undefined;
      if (fieldErrors) {
        const mapped: Partial<Record<keyof FormData, string>> = {};
        for (const key of Object.keys(fieldErrors) as (keyof FormData)[]) {
          if (fieldErrors[key]?.[0]) mapped[key] = fieldErrors[key][0];
        }
        setErrors(mapped);
        if (mapped.name || mapped.email || mapped.password) setStep(1);
        else if (mapped.university || mapped.major) setStep(2);
      }
      setSubmitError(err?.message || 'Đăng ký thất bại');
      notify.error(err, 'Đăng ký thất bại');
    }
  };

  const steps = [
    { num: 1, label: 'Tài khoản' },
    { num: 2, label: 'Học vấn' },
    { num: 3, label: 'Thuyết trình' },
  ];

  const currentMode = presentationModes.find((mode) => mode.value === formData.presentationMode) || presentationModes[0];
  const fieldClass = (key: keyof FormData) =>
    `w-full py-3 border ${errors[key] ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-gray-50'} rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 text-sm transition-all`;

  return (
    <div className="tc-mesh-bg min-h-screen flex items-center justify-center py-10 px-4 overflow-hidden">
      <div className="absolute top-0 right-0 w-96 h-96 bg-purple-300/25 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-300/25 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 left-1/4 w-80 h-80 bg-rose-300/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-72 h-72 bg-teal-300/15 rounded-full blur-3xl pointer-events-none" />

      <Reveal preset="fadeUp" className="w-full max-w-lg relative">
        <div className="text-center mb-8">
          <motion.button onClick={() => onNavigate('home')} className="inline-flex items-center gap-2.5 mb-6" whileHover={{ scale: 1.03 }}>
            <div className="w-11 h-11 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-200">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              ThesisCore
            </span>
          </motion.button>
          <h1 className="text-2xl font-bold text-gray-800 mb-1.5">Tạo tài khoản miễn phí</h1>
          <p className="text-gray-500 text-sm">Bắt đầu luyện tập thuyết trình với AI</p>
        </div>

        <div className="flex items-center justify-center mb-8">
          {steps.map((s, i) => (
            <div key={s.num} className="flex items-center">
              <div className="flex flex-col items-center gap-1">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                  step > s.num ? 'bg-green-500 text-white shadow-md shadow-green-200'
                  : step === s.num ? 'bg-gradient-to-br from-blue-600 to-purple-600 text-white shadow-lg shadow-blue-200'
                  : 'bg-gray-100 text-gray-400 border-2 border-gray-200'
                }`}>
                  {step > s.num ? <Check size={16} /> : s.num}
                </div>
                <span className={`text-xs font-medium hidden sm:block ${step === s.num ? 'text-blue-600' : step > s.num ? 'text-green-600' : 'text-gray-400'}`}>
                  {s.label}
                </span>
              </div>
              {i < steps.length - 1 && <div className="h-0.5 w-14 sm:w-20 bg-gray-200 rounded-full mx-2 mb-5" />}
            </div>
          ))}
        </div>

        <motion.div className="bg-white rounded-2xl shadow-xl shadow-gray-200/60 border border-gray-100 overflow-hidden" layout>
          <form className="p-8" onSubmit={onFormSubmit} noValidate>
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div key="step1" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-5">
                  <div className="mb-6">
                    <h3 className="text-lg font-bold text-gray-800 mb-1">Thông tin tài khoản</h3>
                    <p className="text-sm text-gray-500">Tạo tài khoản để bắt đầu hành trình</p>
                  </div>
                  <div>
                    <label htmlFor="reg-name" className="block text-sm font-medium text-gray-700 mb-2">Họ và tên *</label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} aria-hidden="true" />
                      <input id="reg-name" autoFocus autoComplete="name" value={formData.name} onChange={(e) => update('name', e.target.value)} placeholder="Nguyễn Văn An" className={`${fieldClass('name')} pl-11 pr-4`} />
                    </div>
                    {errors.name && <p className="text-red-500 text-xs mt-1.5">{errors.name}</p>}
                  </div>
                  <div>
                    <label htmlFor="reg-email" className="block text-sm font-medium text-gray-700 mb-2">Email *</label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} aria-hidden="true" />
                      <input id="reg-email" type="email" autoComplete="email" value={formData.email} onChange={(e) => update('email', e.target.value)} placeholder="email@university.edu.vn" className={`${fieldClass('email')} pl-11 pr-4`} />
                    </div>
                    {errors.email && <p className="text-red-500 text-xs mt-1.5">{errors.email}</p>}
                  </div>
                  <div>
                    <label htmlFor="reg-password" className="block text-sm font-medium text-gray-700 mb-2">Mật khẩu *</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} aria-hidden="true" />
                      <input id="reg-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={formData.password} onChange={(e) => update('password', e.target.value)} placeholder="≥8 ký tự, gồm chữ hoa, chữ thường và số" className={`${fieldClass('password')} pl-11 pr-11`} />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                        {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                      </button>
                    </div>
                    {formData.password && (
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {pwRules.map((r) => (
                          <span key={r.label} className={`flex items-center gap-1 text-xs ${r.ok ? 'text-green-600' : 'text-gray-400'}`}>
                            <Check size={12} className={r.ok ? 'opacity-100' : 'opacity-30'} aria-hidden="true" /> {r.label}
                          </span>
                        ))}
                      </div>
                    )}
                    {errors.password && <p className="text-red-500 text-xs mt-1.5">{errors.password}</p>}
                  </div>
                  <div>
                    <label htmlFor="reg-confirm-password" className="block text-sm font-medium text-gray-700 mb-2">Xác nhận mật khẩu *</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} aria-hidden="true" />
                      <input id="reg-confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={formData.confirmPassword} onChange={(e) => update('confirmPassword', e.target.value)} placeholder="Nhập lại mật khẩu" className={`${fieldClass('confirmPassword')} pl-11 pr-4`} />
                    </div>
                    {formData.confirmPassword && !errors.confirmPassword && (
                      <p className={`text-xs mt-1.5 ${formData.password === formData.confirmPassword ? 'text-green-600' : 'text-red-500'}`}>
                        {formData.password === formData.confirmPassword ? '✓ Mật khẩu khớp' : 'Mật khẩu chưa khớp'}
                      </p>
                    )}
                    {errors.confirmPassword && <p className="text-red-500 text-xs mt-1.5">{errors.confirmPassword}</p>}
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div key="step2" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-5">
                  <div className="mb-6">
                    <h3 className="text-lg font-bold text-gray-800 mb-1">Thông tin học vấn</h3>
                    <p className="text-sm text-gray-500">Giúp AI cá nhân hóa nội dung cho bạn</p>
                  </div>
                  <div>
                    <label htmlFor="reg-university" className="block text-sm font-medium text-gray-700 mb-2">Trường đại học *</label>
                    <div className="relative">
                      <GraduationCap className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} aria-hidden="true" />
                      <input id="reg-university" autoFocus value={formData.university} onChange={(e) => update('university', e.target.value)} placeholder="ĐH Bách Khoa, ĐH Quốc Gia..." className={`${fieldClass('university')} pl-11 pr-4`} />
                    </div>
                    {errors.university && <p className="text-red-500 text-xs mt-1.5">{errors.university}</p>}
                  </div>
                  <div>
                    <label htmlFor="reg-major" className="block text-sm font-medium text-gray-700 mb-2">Ngành học *</label>
                    <div className="relative">
                      <BookOpen className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} aria-hidden="true" />
                      <input id="reg-major" value={formData.major} onChange={(e) => update('major', e.target.value)} placeholder="Công nghệ Thông tin, Marketing..." className={`${fieldClass('major')} pl-11 pr-4`} />
                    </div>
                    {errors.major && <p className="text-red-500 text-xs mt-1.5">{errors.major}</p>}
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-2.5">Hoặc chọn nhanh:</p>
                    <div className="flex flex-wrap gap-2">
                      {majorSuggestions.map((m) => (
                        <button type="button" key={m} onClick={() => update('major', m)} className={`text-xs px-3 py-1.5 rounded-full border transition-all ${formData.major === m ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300 hover:text-blue-600'}`}>
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 3 && !done && (
                <motion.div key="step3" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-6">
                  <div>
                    <h3 className="text-lg font-bold text-gray-800 mb-1">Thông tin thuyết trình</h3>
                    <p className="text-sm text-gray-500">AI sẽ tùy chỉnh rubric, Q&A và tiếng Anh theo lựa chọn này</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-3">Bạn muốn luyện tập loại thuyết trình nào?</label>
                    <div className="space-y-3">
                      {presentationModes.map((mode) => (
                        <button key={mode.value} type="button" onClick={() => update('presentationMode', mode.value)} className={`w-full p-4 rounded-xl border-2 text-left transition-all ${formData.presentationMode === mode.value ? 'border-blue-500 bg-blue-50 shadow-sm' : 'border-gray-200 bg-white hover:border-blue-200 hover:bg-blue-50/30'}`}>
                          <span className="flex items-start gap-3">
                            <span className="text-2xl leading-none">{mode.icon}</span>
                            <span>
                              <span className="block text-sm font-bold text-gray-800">{mode.label}</span>
                              <span className="block text-xs text-gray-500 mt-0.5">{mode.desc}</span>
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-topic" className="block text-sm font-medium text-gray-700 mb-2">Chủ đề thuyết trình <span className="text-gray-400 font-normal">(tuỳ chọn)</span></label>
                    <textarea id="reg-topic" value={formData.presentationTopic} onChange={(e) => { update('presentationTopic', e.target.value); update('projectTitle', e.target.value); }} placeholder={currentMode.placeholder} className="w-full px-4 py-3 border border-gray-200 bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 text-sm resize-none transition-all" rows={3} />
                    <p className="text-xs text-gray-400 mt-1.5">Bạn có thể cập nhật sau trong phần hồ sơ</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-3">Trình độ tiếng Anh *</label>
                    <div className="grid grid-cols-3 gap-3">
                      {englishLevels.map((level) => (
                        <button type="button" key={level.value} onClick={() => update('englishLevel', level.value)} className={`p-4 rounded-xl border-2 text-center transition-all ${formData.englishLevel === level.value ? 'border-blue-500 bg-blue-50 shadow-sm' : 'border-gray-200 bg-white hover:border-blue-200 hover:bg-blue-50/30'}`}>
                          <div className="text-2xl mb-1.5">{level.icon}</div>
                          <div className={`text-xs font-bold mb-0.5 ${formData.englishLevel === level.value ? 'text-blue-700' : 'text-gray-700'}`}>{level.label}</div>
                          <div className={`text-xs ${formData.englishLevel === level.value ? 'text-blue-500' : 'text-gray-400'}`}>{level.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl border border-blue-100">
                    <div className="flex items-start gap-3">
                      <Sparkles className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-blue-700">Tài khoản được tạo ngay lập tức và hoàn toàn <strong>miễn phí</strong>.</p>
                    </div>
                  </div>
                </motion.div>
              )}

              {done && (
                <motion.div key="done" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} className="py-8 text-center">
                  <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Check className="w-10 h-10 text-green-600" />
                  </div>
                  <h3 className="text-xl font-bold text-gray-800 mb-2">Đăng ký thành công!</h3>
                  <p className="text-gray-500 text-sm">Đang chuyển đến Dashboard...</p>
                </motion.div>
              )}
            </AnimatePresence>

            {!done && submitError && (
              <p className="mt-6 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
                {submitError}
              </p>
            )}

            {!done && (
              <div className="flex items-center justify-between mt-8 pt-6 border-t border-gray-100">
                {step > 1 ? (
                  <button type="button" onClick={() => setStep(step - 1)} className="flex items-center gap-2 text-gray-600 hover:text-gray-800 text-sm font-medium px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors">
                    <ArrowLeft size={16} /> Quay lại
                  </button>
                ) : (
                  <button type="button" onClick={() => onNavigate('login')} className="text-sm text-gray-500 hover:text-blue-600 transition-colors">
                    Đã có tài khoản?
                  </button>
                )}
                {step < 3 ? (
                  <button type="submit" className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-200">
                    Tiếp theo <ArrowRight size={16} />
                  </button>
                ) : (
                  <button type="submit" disabled={isLoading} className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-200 disabled:opacity-70">
                    {isLoading ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <>Tạo tài khoản <Check size={16} /></>}
                  </button>
                )}
              </div>
            )}
          </form>
        </motion.div>

        <p className="mt-5 text-center text-xs text-gray-400">
          Bằng cách đăng ký, bạn đồng ý với{" "}
          <button onClick={() => onNavigate("terms")} className="underline hover:text-gray-600">Điều khoản sử dụng</button>{" "}
          và{" "}
          <button onClick={() => onNavigate("privacy")} className="underline hover:text-gray-600">Chính sách bảo mật</button>{" "}
          của chúng tôi.
        </p>
      </Reveal>
    </div>
  );
}
