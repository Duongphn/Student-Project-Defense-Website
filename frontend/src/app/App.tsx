import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { OnboardingProvider } from '@/contexts/OnboardingContext';
import type { UserProfile } from '@/contexts/AuthContext';
import { Header } from '@/app/components/Header';
import { Footer } from '@/app/components/Footer';
import { ManualPageRenderer } from '@/app/pages/ManualPageRenderer';
import { WelcomeModal } from '@/app/components/WelcomeModal';
import { OnboardingTour } from '@/app/components/OnboardingTour';
import { BackToTop } from '@/app/components/BackToTop';
import { FeedbackButton } from '@/app/components/FeedbackButton';
import { SurveyButton } from '@/app/components/SurveyButton';
import { ErrorBoundary } from '@/app/components/ErrorBoundary';
import { Toaster } from '@/app/components/ui/sonner';
import { ScrollTrigger } from '@/app/lib/motion';
import { trackVisit } from '@/services/api';

export type PageType =
  | 'home'
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'dashboard'
  | 'create'
  | 'session'
  | 'upload'
  | 'analysis'
  | 'qa'
  | 'defense'
  | 'english'
  | 'profile'
  | 'pricing'
  | 'contact'
  | 'guide'
  | 'terms'
  | 'privacy'
  | 'admin'
  | 'notfound';

// Re-export UserProfile from AuthContext for backward compat
export type { UserProfile } from '@/contexts/AuthContext';

// Pages without the main app header (they have their own branding)
const AUTH_PAGES: PageType[] = ['login', 'register', 'forgot-password', 'admin'];
// Pages with footer
const FOOTER_PAGES: PageType[] = ['home', 'contact', 'guide', 'terms', 'privacy', 'notfound'];
const PROTECTED_PAGES: PageType[] = ['dashboard', 'create', 'session', 'upload', 'analysis', 'qa', 'defense', 'english', 'profile', 'admin'];

const PAGE_PATHS: Record<PageType, string> = {
  home: '/',
  login: '/login',
  register: '/register',
  'forgot-password': '/forgot-password',
  dashboard: '/dashboard',
  create: '/create',
  session: '/session',
  upload: '/upload',
  analysis: '/analysis',
  qa: '/qa',
  defense: '/defense',
  english: '/english',
  profile: '/profile',
  pricing: '/pricing',
  contact: '/contact',
  guide: '/guide',
  terms: '/terms',
  privacy: '/privacy',
  admin: '/admin',
  notfound: '/404',
};

const PATH_PAGES = Object.entries(PAGE_PATHS).reduce<Record<string, PageType>>((acc, [page, path]) => {
  acc[path] = page as PageType;
  return acc;
}, {});

const getPageFromPath = (pathname: string): PageType => {
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  // URL không khớp route nào → trang 404 thật (giữ nguyên URL), thay vì âm thầm
  // hiển thị Home/Dashboard ở một địa chỉ sai.
  return PATH_PAGES[normalizedPath] ?? 'notfound';
};

const getCurrentBrowserPath = (): string => {
  if (typeof window === 'undefined') return PAGE_PATHS.home;
  return window.location.pathname.length > 1
    ? window.location.pathname.replace(/\/+$/, '')
    : window.location.pathname;
};

function AppContent() {
  const [browserPath, setBrowserPath] = useState(getCurrentBrowserPath);
  const { user, isLoggedIn, isLoading, logout } = useAuth();
  // Khôi phục vị trí cuộn khi Back/Forward (mặc định cũ luôn nhảy về đầu trang).
  const scrollPositions = useRef<Record<string, number>>({});
  const restoreScrollRef = useRef(0);
  const activePathRef = useRef(getCurrentBrowserPath());
  const visitSent = useRef(false);

  const navigateToPage = (page: PageType, options?: { allowProtected?: boolean }) => {
    let nextPage = page;
    if (!options?.allowProtected && !isLoading && !isLoggedIn && PROTECTED_PAGES.includes(page)) {
      nextPage = 'login';
    }

    const nextPath = PAGE_PATHS[nextPage];
    restoreScrollRef.current = 0; // điều hướng tiến (bấm link) → lên đầu trang
    setBrowserPath(nextPath);

    if (typeof window !== 'undefined') {
      if (getCurrentBrowserPath() !== nextPath) {
        window.history.pushState({ page: nextPage }, '', nextPath);
      }
    }
  };

  const navigate = (page: PageType) => navigateToPage(page);

  const handleLoginSuccess = (loggedInUser: UserProfile) =>
    navigateToPage(loggedInUser.isAdmin ? 'admin' : 'dashboard', { allowProtected: true });
  const handleRegisterSuccess = () => navigateToPage('dashboard', { allowProtected: true });

  const handleLogout = async () => {
    await logout();
    navigateToPage('home');
  };

  const requestedPage = getPageFromPath(browserPath);
  const visiblePage: PageType = (() => {
    if (!isLoggedIn && PROTECTED_PAGES.includes(requestedPage)) return 'login';
    // Trang admin chỉ dành cho admin; backend đã chặn data (403) nhưng vẫn ẩn khung
    // admin với user thường để không vỡ UX (hiện trang lỗi rỗng).
    if (requestedPage === 'admin' && !user?.isAdmin) return isLoggedIn ? 'dashboard' : 'login';
    return requestedPage;
  })();
  const showHeader = !AUTH_PAGES.includes(visiblePage);
  const showFooter = FOOTER_PAGES.includes(visiblePage);

  useEffect(() => {
    if (isLoading) return;
    if (!isLoggedIn && PROTECTED_PAGES.includes(requestedPage)) {
      navigateToPage('login');
      return;
    }
    // User thường mở /admin → đẩy về dashboard (đồng bộ URL với visiblePage).
    if (requestedPage === 'admin' && isLoggedIn && !user?.isAdmin) {
      navigateToPage('dashboard', { allowProtected: true });
      return;
    }
    // URL không khớp route nào → KHÔNG viết đè URL nữa; giữ nguyên để hiện 404 thật
    // (trước đây block này ghi đè URL sai về Home/Dashboard, che mất lỗi).
  }, [requestedPage, isLoading, isLoggedIn, user?.isAdmin]);

  useEffect(() => {
    const handlePopState = () => {
      const newPath = getCurrentBrowserPath();
      // Back/Forward → khôi phục vị trí cuộn đã lưu của trang đích (browser-native UX).
      restoreScrollRef.current = scrollPositions.current[newPath] ?? 0;
      setBrowserPath(newPath);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Ghi nhớ vị trí cuộn của trang đang xem để khôi phục khi Back/Forward.
  useEffect(() => {
    const onScroll = () => { scrollPositions.current[activePathRef.current] = window.scrollY; };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    activePathRef.current = getCurrentBrowserPath();
    const targetY = restoreScrollRef.current;
    restoreScrollRef.current = 0;
    // Tiến (bấm link) → lên đầu trang, đơn giản.
    if (targetY === 0) {
      window.scrollTo(0, 0);
      const id = requestAnimationFrame(() => ScrollTrigger.refresh());
      return () => cancelAnimationFrame(id);
    }
    // Back/Forward khôi phục vị trí đã lưu: AnimatePresence mode="wait" mount trang
    // mới trễ vài frame, nên áp lại scrollTo tới khi nội dung cao đủ và vị trí "dính"
    // (settled 3 frame liên tiếp) — tránh kẹt ở đầu trang khi nội dung chưa layout.
    let raf = 0; let tries = 0; let settled = 0;
    const apply = () => {
      window.scrollTo(0, targetY);
      settled = Math.abs(window.scrollY - targetY) <= 2 ? settled + 1 : 0;
      tries++;
      if (settled < 3 && tries < 45) raf = requestAnimationFrame(apply);
      else ScrollTrigger.refresh();
    };
    raf = requestAnimationFrame(apply);
    return () => cancelAnimationFrame(raf);
  }, [visiblePage]);

  // Ghi nhận lượt truy cập một lần cho mỗi tab-session (không bơm theo mỗi lần
  // đổi route SPA). Chạy sau khi auth xong để đính kèm userId nếu đã đăng nhập.
  useEffect(() => {
    if (isLoading || visitSent.current) return;
    let alreadySent = false;
    try {
      alreadySent = typeof window !== 'undefined' && !!sessionStorage.getItem('tc_visit_sent');
    } catch { /* storage blocked (private mode / cookies disabled) */ }
    if (alreadySent) {
      visitSent.current = true;
      return;
    }
    visitSent.current = true;
    try { sessionStorage.setItem('tc_visit_sent', '1'); } catch { /* private mode */ }
    trackVisit({
      path: window.location.pathname,
      referrer: document.referrer || undefined,
      userId: user?.id,
    });
  }, [isLoading, user?.id]);

  // Only block on the initial auth check when the requested page actually needs
  // auth. Public/marketing pages (home, pricing, contact, legal, auth screens)
  // paint immediately instead of waiting a full /auth/refresh round-trip behind
  // the "Đang khởi động…" spinner — that wait was the multi-second render delay
  // and the blank-shell low-FPS window seen on public pages in the perf report
  // (e.g. /pricing sat at ~21 DOM nodes until auth resolved). Protected pages
  // still show the spinner so we never flash login/protected content prematurely.
  if (isLoading && PROTECTED_PAGES.includes(requestedPage)) {
    return (
      <div className="tc-mesh-bg min-h-screen flex items-center justify-center">
        <motion.div
          className="flex flex-col items-center gap-4"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="relative w-12 h-12">
            <div className="absolute inset-0 border-3 border-blue-100 rounded-full" />
            <div className="absolute inset-0 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
          <p className="text-sm text-gray-400 font-medium">Đang khởi động...</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="tc-mesh-bg tc-grain min-h-screen flex flex-col">
      <a href="#main" className="tc-skip-link">Bỏ qua tới nội dung</a>
      {showHeader && (
        <Header
          activePage={visiblePage}
          isLoggedIn={isLoggedIn}
          userProfile={user}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )}

      <main id="main" className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={visiblePage}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <ErrorBoundary key={visiblePage}>
              <ManualPageRenderer
                page={visiblePage}
                requestedPage={requestedPage}
                isLoggedIn={isLoggedIn}
                user={user}
                onNavigate={navigate}
                onLoginSuccess={handleLoginSuccess}
                onRegisterSuccess={handleRegisterSuccess}
              />
            </ErrorBoundary>
          </motion.div>
        </AnimatePresence>
      </main>

      {showFooter && <Footer onNavigate={navigate} />}

      <WelcomeModal />
      <OnboardingTour />
      <BackToTop />
      {isLoggedIn && visiblePage !== 'admin' && <FeedbackButton />}
      {isLoggedIn && visiblePage !== 'admin' && <SurveyButton />}
      <Toaster position="top-right" richColors closeButton />
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <OnboardingProvider>
        <AppContent />
      </OnboardingProvider>
    </AuthProvider>
  );
}

export default App;
