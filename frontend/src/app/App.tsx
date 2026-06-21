import { useEffect, useState } from 'react';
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
import { ErrorBoundary } from '@/app/components/ErrorBoundary';
import { Toaster } from '@/app/components/ui/sonner';
import { ScrollTrigger } from '@/app/lib/motion';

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
  | 'admin';

// Re-export UserProfile from AuthContext for backward compat
export type { UserProfile } from '@/contexts/AuthContext';

// Pages without the main app header (they have their own branding)
const AUTH_PAGES: PageType[] = ['login', 'register', 'forgot-password', 'admin'];
// Pages with footer
const FOOTER_PAGES: PageType[] = ['home', 'contact', 'guide', 'terms', 'privacy'];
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
};

const PATH_PAGES = Object.entries(PAGE_PATHS).reduce<Record<string, PageType>>((acc, [page, path]) => {
  acc[path] = page as PageType;
  return acc;
}, {});

const getPageFromPath = (pathname: string, loggedIn?: boolean): PageType => {
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PATH_PAGES[normalizedPath] ?? (loggedIn ? 'dashboard' : 'home');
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

  const navigateToPage = (page: PageType, options?: { allowProtected?: boolean }) => {
    let nextPage = page;
    if (!options?.allowProtected && !isLoading && !isLoggedIn && PROTECTED_PAGES.includes(page)) {
      nextPage = 'login';
    }

    const nextPath = PAGE_PATHS[nextPage];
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

  const requestedPage = getPageFromPath(browserPath, isLoggedIn);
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
    const currentPath = getCurrentBrowserPath();
    if (!PATH_PAGES[currentPath === '/' ? '/' : currentPath.replace(/\/+$/, '')]) {
      navigateToPage(requestedPage);
    }
  }, [requestedPage, isLoading, isLoggedIn, user?.isAdmin]);

  useEffect(() => {
    const handlePopState = () => {
      setBrowserPath(getCurrentBrowserPath());
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    // Page swapped without remount — recalc trigger positions next frame.
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [visiblePage]);

  if (isLoading) {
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
