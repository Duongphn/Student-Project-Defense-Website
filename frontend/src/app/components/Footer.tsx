import { motion } from 'motion/react';
import { Brain, Mail, Phone, MapPin, ArrowRight } from 'lucide-react';
import { PageType } from '@/app/App';

interface FooterProps {
  onNavigate: (page: PageType) => void;
}

// Mọi link đều trỏ tới trang thật — trang cần đăng nhập sẽ tự chuyển về Login.
const featureLinks: { label: string; page: PageType }[] = [
  { label: 'AI Phân tích', page: 'analysis' },
  { label: 'Giả lập Hội đồng', page: 'qa' },
  { label: 'Bảo vệ thử bằng giọng nói', page: 'defense' },
  { label: 'Học tiếng Anh', page: 'english' },
  { label: 'Upload tài liệu', page: 'upload' },
  { label: 'Dashboard', page: 'dashboard' },
];
const resourceLinks: { label: string; page: PageType }[] = [
  { label: 'Hướng dẫn sử dụng', page: 'guide' },
  { label: 'Mẫu câu tiếng Anh', page: 'english' },
  { label: 'Bộ câu hỏi mẫu', page: 'qa' },
  { label: 'Bảng giá', page: 'pricing' },
  { label: 'Câu hỏi thường gặp', page: 'guide' },
];

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-gray-950 text-white relative overflow-hidden">
      {/* Background gradient accent */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-px bg-gradient-to-r from-transparent via-blue-500/50 to-transparent" />
      <div className="absolute top-0 left-0 w-80 h-80 bg-blue-600/5 rounded-full -translate-x-1/2 -translate-y-1/2 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-80 h-80 bg-purple-600/5 rounded-full translate-x-1/2 translate-y-1/2 blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        {/* CTA Banner */}
        <div className="py-12 border-b border-gray-800">
          <div className="bg-gradient-to-r from-blue-600/20 to-purple-600/20 rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border border-blue-500/20">
            <div>
              <h3 className="text-xl font-bold text-white mb-2">Sẵn sàng bảo vệ đồ án xuất sắc?</h3>
              <p className="text-gray-400 text-sm">Tham gia cùng hơn 2,000+ sinh viên đã cải thiện kết quả bảo vệ đồ án.</p>
            </div>
            <motion.button
              onClick={() => onNavigate('register')}
              className="flex-shrink-0 flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold rounded-xl shadow-lg shadow-blue-900/30"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
            >
              Đăng ký miễn phí
              <ArrowRight size={16} />
            </motion.button>
          </div>
        </div>

        {/* Main links */}
        <div className="py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand */}
          <div className="lg:col-span-1">
            <button onClick={() => onNavigate('home')} className="flex items-center gap-2.5 mb-5">
              <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center shadow-md">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                ThesisCore
              </span>
            </button>
            <p className="text-gray-400 text-sm leading-relaxed mb-6">
              Nền tảng AI hàng đầu hỗ trợ sinh viên bảo vệ đồ án và học tiếng Anh chuyên ngành tại Việt Nam.
            </p>
            {/* Icon mạng xã hội đã gỡ: chưa có trang chính thức — thêm lại khi có URL thật. */}
          </div>

          {/* Features */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-5 uppercase tracking-wider">Tính năng</h4>
            <ul className="space-y-3">
              {featureLinks.map((item) => (
                <li key={item.label}>
                  <button
                    onClick={() => onNavigate(item.page)}
                    className="text-sm text-gray-400 hover:text-blue-400 transition-colors flex items-center gap-1.5 group"
                  >
                    <span className="w-1 h-1 bg-gray-600 group-hover:bg-blue-400 rounded-full transition-colors" />
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-5 uppercase tracking-wider">Tài nguyên</h4>
            <ul className="space-y-3">
              {resourceLinks.map((item) => (
                <li key={item.label}>
                  <button
                    onClick={() => onNavigate(item.page)}
                    className="text-sm text-gray-400 hover:text-blue-400 transition-colors flex items-center gap-1.5 group"
                  >
                    <span className="w-1 h-1 bg-gray-600 group-hover:bg-blue-400 rounded-full transition-colors" />
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-5 uppercase tracking-wider">Liên hệ</h4>
            <ul className="space-y-4">
              <li className="flex items-start gap-3">
                <Mail size={15} className="text-blue-400 mt-0.5 flex-shrink-0" />
                <span className="text-sm text-gray-400">support@thesiscore.vn</span>
              </li>
              <li className="flex items-start gap-3">
                <Phone size={15} className="text-blue-400 mt-0.5 flex-shrink-0" />
                <span className="text-sm text-gray-400">(+84) 0966 426 036</span>
              </li>
              <li className="flex items-start gap-3">
                <MapPin size={15} className="text-blue-400 mt-0.5 flex-shrink-0" />
                <span className="text-sm text-gray-400">Hà Nội & TP. Hồ Chí Minh,<br />Việt Nam</span>
              </li>
            </ul>

            {/* Newsletter */}
            <div className="mt-6">
              <p className="text-xs text-gray-500 mb-3">Nhận thông báo mới nhất</p>
              <div className="flex gap-2">
                <input
                  type="email"
                  placeholder="Email của bạn"
                  aria-label="Email nhận thông báo"
                  className="flex-1 min-w-0 px-3 py-2 bg-gray-800 text-white text-xs rounded-lg border border-gray-700 focus:outline-none focus:border-blue-500 placeholder-gray-600"
                />
                <button aria-label="Đăng ký nhận thông báo" className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-colors">
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-gray-800 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-gray-600">© 2026 ThesisCore. All rights reserved. Made with ❤️ for Vietnamese students.</p>
          <div className="flex items-center gap-6">
            <button onClick={() => onNavigate('terms')} className="text-xs text-gray-600 hover:text-gray-300 transition-colors">Điều khoản sử dụng</button>
            <button onClick={() => onNavigate('privacy')} className="text-xs text-gray-600 hover:text-gray-300 transition-colors">Chính sách bảo mật</button>
            <button onClick={() => onNavigate('privacy')} className="text-xs text-gray-600 hover:text-gray-300 transition-colors">Cookie</button>
          </div>
        </div>
      </div>
    </footer>
  );
}
