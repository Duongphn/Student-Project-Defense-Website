import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Menu, X, ChevronDown, User, LogOut,
  LayoutDashboard, BookOpen, Zap, Plus, Mic,
} from 'lucide-react';
import logoImg from '../../assets/0b7e64a1cc2af3c02ad0b9b4b133f6909743411c.png';
import { PageType, UserProfile } from '../App';

interface HeaderProps {
  activePage: PageType;
  isLoggedIn: boolean;
  userProfile: UserProfile | null;
  onNavigate: (page: PageType) => void;
  onLogout: () => void;
}

const appNavItems = [
  { label: 'Dashboard', page: 'dashboard' as PageType, icon: <LayoutDashboard size={15} /> },
  { label: 'Tạo buổi', page: 'create' as PageType, icon: <Plus size={15} /> },
  { label: 'Bảo vệ thử', page: 'defense' as PageType, icon: <Mic size={15} /> },
  { label: 'Tiếng Anh TT', page: 'english' as PageType, icon: <BookOpen size={15} /> },
];

const guestNavItems: { label: string; page: PageType }[] = [
  { label: 'Tính năng', page: 'home' },
  { label: 'Hướng dẫn', page: 'guide' },
  { label: 'Bảng giá', page: 'pricing' },
  { label: 'Liên hệ', page: 'contact' },
];

export function Header({ activePage, isLoggedIn, userProfile, onNavigate, onLogout }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const initials = userProfile?.name
    ? userProfile.name.split(' ').map((w) => w[0]).slice(-2).join('')
    : 'U';

  // Đóng menu tài khoản khi bấm ra ngoài hoặc nhấn Escape.
  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setUserMenuOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [userMenuOpen]);

  // Khóa cuộn nền khi mở mobile menu để không cuộn trang phía sau.
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [mobileOpen]);

  return (
    <motion.header
      className="sticky top-0 z-50 bg-white/80 backdrop-blur-xl border-b border-gray-100/80 shadow-sm"
      initial={{ y: -80 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <button
            onClick={() => onNavigate(isLoggedIn ? 'dashboard' : 'home')}
            className="flex items-center gap-2 flex-shrink-0"
          >
            <motion.div
              className="w-11 h-11 flex items-center justify-center"
              whileHover={{ scale: 1.08, rotate: 5 }}
              transition={{ type: 'spring', stiffness: 400 }}
            >
              <img src={logoImg} alt="ThesisCore Logo" className="w-11 h-11 object-contain" />
            </motion.div>
            <span className="text-xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              ThesisCore
            </span>
          </button>

          {/* Desktop Nav */}
          <nav data-tour="nav-bar" className="hidden md:flex items-center gap-0.5">
            {isLoggedIn
              ? appNavItems.map((item) => (
                  <button
                    key={item.page}
                    onClick={() => onNavigate(item.page)}
                    aria-current={activePage === item.page ? 'page' : undefined}
                    className={`relative flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      activePage === item.page
                        ? 'text-blue-700'
                        : 'text-gray-600 hover:text-blue-600 hover:bg-blue-50/60'
                    }`}
                  >
                    {activePage === item.page && (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-0 bg-blue-50 rounded-lg"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      />
                    )}
                    <span className="relative flex items-center gap-1.5">
                      {item.icon}
                      {item.label}
                    </span>
                  </button>
                ))
              : (
                <>
                  {guestNavItems.map((item) => (
                    <button
                      key={item.label}
                      onClick={() => onNavigate(item.page)}
                      aria-current={activePage === item.page ? 'page' : undefined}
                      className={`text-sm transition-colors px-3 py-2 rounded-lg hover:bg-blue-50/60 ${
                        activePage === item.page
                          ? 'text-blue-700 font-semibold'
                          : 'text-gray-600 hover:text-blue-600'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </>
              )}
          </nav>

          {/* Right side actions */}
          <div className="flex items-center gap-2">
            {isLoggedIn ? (
              <>
                <motion.button
                  onClick={() => onNavigate('pricing')}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-bold text-amber-700 shadow-sm hover:bg-amber-50 hover:shadow-md transition"
                  title="Số dư credits"
                >
                  <Zap size={13} className="fill-amber-500 text-amber-500" />
                  {(userProfile?.credits ?? 0).toLocaleString('vi-VN')}
                  <span className="font-medium text-amber-600/80">credits</span>
                </motion.button>
              <div className="relative" ref={userMenuRef}>
                <motion.button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  aria-label="Menu tài khoản"
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-gray-50 transition-colors border border-transparent hover:border-gray-100"
                  whileTap={{ scale: 0.97 }}
                >
                  <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm">
                    {initials}
                  </div>
                  <span className="hidden sm:block text-sm font-medium text-gray-700 max-w-[120px] truncate">
                    {userProfile?.name}
                  </span>
                  <motion.div animate={{ rotate: userMenuOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                    <ChevronDown size={14} className="text-gray-500" />
                  </motion.div>
                </motion.button>

                <AnimatePresence>
                  {userMenuOpen && (
                    <motion.div
                      className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-gray-100 py-2 overflow-hidden"
                      initial={{ opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                    >
                      <div className="px-4 py-3 border-b border-gray-50">
                        <p className="text-sm font-semibold text-gray-800 truncate">{userProfile?.name}</p>
                        <p className="text-xs text-gray-500 truncate">{userProfile?.email}</p>
                      </div>
                      <button
                        onClick={() => { onNavigate('pricing'); setUserMenuOpen(false); }}
                        className="flex items-center justify-between gap-2 w-full px-4 py-3 mx-0 hover:bg-amber-50/60 transition-colors border-b border-gray-50"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 grid place-items-center text-white shadow-sm shadow-amber-200">
                            <Zap size={14} className="fill-white" />
                          </span>
                          <span className="text-left">
                            <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">Số dư</span>
                            <span className="block text-sm font-bold text-gray-800">
                              {(userProfile?.credits ?? 0).toLocaleString('vi-VN')} credits
                            </span>
                          </span>
                        </span>
                        <span className="text-[11px] font-bold text-amber-600">Nạp thêm →</span>
                      </button>
                      <button
                        onClick={() => { onNavigate('profile'); setUserMenuOpen(false); }}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                      >
                        <User size={15} className="text-gray-500" />
                        Hồ sơ cá nhân
                      </button>
                      <div className="h-px bg-gray-100 my-1" />
                      <button
                        onClick={() => { onLogout(); setUserMenuOpen(false); }}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 transition-colors"
                      >
                        <LogOut size={15} />
                        Đăng xuất
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              </>
            ) : (
              <>
                <button
                  onClick={() => onNavigate('login')}
                  className="hidden sm:block text-sm font-medium text-gray-700 hover:text-blue-600 transition-colors px-3 py-2 rounded-lg hover:bg-blue-50/60"
                >
                  Đăng nhập
                </button>
                <motion.button
                  onClick={() => onNavigate('register')}
                  className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-medium rounded-lg shadow-sm hover:shadow-md transition-shadow"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  Đăng ký
                </motion.button>
              </>
            )}

            {/* Mobile toggle */}
            <button
              className="md:hidden p-2 rounded-lg hover:bg-gray-50 text-gray-600"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={mobileOpen}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={mobileOpen ? 'x' : 'menu'}
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
                </motion.div>
              </AnimatePresence>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="md:hidden overflow-hidden bg-white border-t border-gray-100"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
          >
            <div className="px-4 py-3 space-y-1">
              {isLoggedIn ? (
                <>
                  {appNavItems.map((item) => (
                    <button
                      key={item.page}
                      onClick={() => { onNavigate(item.page); setMobileOpen(false); }}
                      className={`flex items-center gap-2.5 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                        activePage === item.page
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {item.icon}
                      {item.label}
                    </button>
                  ))}
                  <div className="h-px bg-gray-100 my-2" />
                  <button
                    onClick={() => { onNavigate('pricing'); setMobileOpen(false); }}
                    className="flex items-center gap-2.5 w-full px-3 py-2.5 rounded-lg text-sm font-semibold text-amber-700 bg-amber-50 border border-amber-200"
                  >
                    <Zap size={15} className="fill-amber-500 text-amber-500" />
                    Số dư: {(userProfile?.credits ?? 0).toLocaleString('vi-VN')} credits
                  </button>
                  <button onClick={() => { onNavigate('profile'); setMobileOpen(false); }} className="flex items-center gap-2.5 w-full px-3 py-2.5 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                    <User size={15} /> Hồ sơ cá nhân
                  </button>
                  <button onClick={() => { onLogout(); setMobileOpen(false); }} className="flex items-center gap-2.5 w-full px-3 py-2.5 rounded-lg text-sm text-red-500 hover:bg-red-50">
                    <LogOut size={15} /> Đăng xuất
                  </button>
                </>
              ) : (
                <>
                  {guestNavItems.map((item) => (
                    <button
                      key={item.label}
                      onClick={() => { onNavigate(item.page); setMobileOpen(false); }}
                      className={`flex items-center w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                        activePage === item.page
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                  <div className="h-px bg-gray-100 my-2" />
                  <div className="space-y-2 pb-2">
                    <button onClick={() => { onNavigate('login'); setMobileOpen(false); }} className="w-full px-4 py-2.5 text-sm font-medium text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50">
                      Đăng nhập
                    </button>
                    <button onClick={() => { onNavigate('register'); setMobileOpen(false); }} className="w-full px-4 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg">
                      Đăng ký miễn phí
                    </button>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
