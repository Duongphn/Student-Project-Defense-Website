import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import type { UserProfile } from '@/contexts/AuthContext';
import { Header } from '@/app/components/Header';
import { Footer } from '@/app/components/Footer';
import { ManualPageRenderer } from '@/app/pages/ManualPageRenderer';

export type PageType =
  | 'home'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'upload'
  | 'analysis'
  | 'qa'
  | 'english'
  | 'profile'
  | 'pricing'
  | 'admin';

// Re-export UserProfile from AuthContext for backward compat
export type { UserProfile } from '@/contexts/AuthContext';

// Pages without the main app header (they have their own branding)
const AUTH_PAGES: PageType[] = ['login', 'register', 'admin'];
// Pages with footer
const FOOTER_PAGES: PageType[] = ['home'];
const PROTECTED_PAGES: PageType[] = ['dashboard', 'upload', 'analysis', 'qa', 'english', 'profile', 'admin'];

const PAGE_PATHS: Record<PageType, string> = {
  home: '/',
  login: '/login',
  register: '/register',
  dashboard: '/dashboard',
  upload: '/upload',
  analysis: '/analysis',
  qa: '/qa',
  english: '/english',
  profile: '/profile',
  pricing: '/pricing',
  admin: '/admin',
};

const PATH_PAGES = Object.entries(PAGE_PATHS).reduce<Record<string, PageType>>((acc, [page, path]) => {
  acc[path] = page as PageType;
  return acc;
}, {});

const getPageFromPath = (pathname: string): PageType => {
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PATH_PAGES[normalizedPath] ?? 'home';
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

  const requestedPage = getPageFromPath(browserPath);
  const visiblePage: PageType = !isLoggedIn && PROTECTED_PAGES.includes(requestedPage) ? 'login' : requestedPage;
  const showHeader = !AUTH_PAGES.includes(visiblePage);
  const showFooter = FOOTER_PAGES.includes(visiblePage);

  useEffect(() => {
    if (!isLoading && !isLoggedIn && PROTECTED_PAGES.includes(requestedPage)) {
      navigateToPage('login');
    }
  }, [requestedPage, isLoading, isLoggedIn]);

  useEffect(() => {
    const handlePopState = () => {
      setBrowserPath(getCurrentBrowserPath());
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50/60 via-white to-purple-50/60">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-gray-500">Đang tải...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50/60 via-white to-purple-50/60 flex flex-col">
      {showHeader && (
        <Header
          activePage={visiblePage}
          isLoggedIn={isLoggedIn}
          userProfile={user}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )}

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={visiblePage}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <ManualPageRenderer
              page={visiblePage}
              requestedPage={requestedPage}
              isLoggedIn={isLoggedIn}
              user={user}
              onNavigate={navigate}
              onLoginSuccess={handleLoginSuccess}
              onRegisterSuccess={handleRegisterSuccess}
            />
          </motion.div>
        </AnimatePresence>
      </main>

      {showFooter && <Footer onNavigate={navigate} />}
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
