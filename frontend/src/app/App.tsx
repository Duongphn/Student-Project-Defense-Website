import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import type { UserProfile } from '@/contexts/AuthContext';
import { HomePage } from '@/app/components/HomePage';
import { Dashboard } from '@/app/components/Dashboard';
import { UploadPage } from '@/app/components/UploadPage';
import { AIAnalysisPage } from '@/app/components/AIAnalysisPage';
import { QASimulatorPage } from '@/app/components/QASimulatorPage';
import { EnglishLearningPage } from '@/app/components/EnglishLearningPage';
import { ProfilePage } from '@/app/components/ProfilePage';
import { LoginPage } from '@/app/components/LoginPage';
import { RegisterPage } from '@/app/components/RegisterPage';
import { Header } from '@/app/components/Header';
import { Footer } from '@/app/components/Footer';
import { AdminLayout } from '@/app/components/AdminLayout';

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
  | 'admin';

// Re-export UserProfile from AuthContext for backward compat
export type { UserProfile } from '@/contexts/AuthContext';

// Pages without the main app header (they have their own branding)
const AUTH_PAGES: PageType[] = ['login', 'register', 'admin'];
// Pages with footer
const FOOTER_PAGES: PageType[] = ['home'];
const PROTECTED_PAGES: PageType[] = ['dashboard', 'upload', 'analysis', 'qa', 'english', 'profile', 'admin'];

function AppContent() {
  const [currentPage, setCurrentPage] = useState<PageType>('home');
  const { user, isLoggedIn, isLoading, logout } = useAuth();

  const navigate = (page: PageType) => {
    if (!isLoading && !isLoggedIn && PROTECTED_PAGES.includes(page)) {
      setCurrentPage('login');
      return;
    }
    setCurrentPage(page);
  };

  const handleLoginSuccess = (loggedInUser: UserProfile) =>
    setCurrentPage(loggedInUser.isAdmin ? 'admin' : 'dashboard');
  const handleRegisterSuccess = () => setCurrentPage('dashboard');

  const handleLogout = async () => {
    await logout();
    setCurrentPage('home');
  };

  const visiblePage: PageType = !isLoggedIn && PROTECTED_PAGES.includes(currentPage) ? 'login' : currentPage;
  const showHeader = !AUTH_PAGES.includes(visiblePage);
  const showFooter = FOOTER_PAGES.includes(visiblePage);

  useEffect(() => {
    if (!isLoading && !isLoggedIn && PROTECTED_PAGES.includes(currentPage)) {
      setCurrentPage('login');
    }
  }, [currentPage, isLoading, isLoggedIn]);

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

  const renderPage = () => {
    if (visiblePage === 'login' && currentPage !== 'login') {
      return <LoginPage onNavigate={navigate} onLoginSuccess={handleLoginSuccess} />;
    }

    switch (visiblePage) {
      case 'home':
        return <HomePage onNavigate={navigate} isLoggedIn={isLoggedIn} />;
      case 'login':
        return <LoginPage onNavigate={navigate} onLoginSuccess={handleLoginSuccess} />;
      case 'register':
        return <RegisterPage onNavigate={navigate} onRegisterSuccess={handleRegisterSuccess} />;
      case 'dashboard':
        return <Dashboard onNavigate={navigate} />;
      case 'upload':
        return <UploadPage onNavigate={navigate} />;
      case 'analysis':
        return <AIAnalysisPage onNavigate={navigate} />;
      case 'qa':
        return <QASimulatorPage onNavigate={navigate} />;
      case 'english':
        return <EnglishLearningPage onNavigate={navigate} />;
      case 'profile':
        return <ProfilePage onNavigate={navigate} />;
      case 'admin':
        if (!user?.isAdmin) return <HomePage onNavigate={navigate} isLoggedIn={isLoggedIn} />;
        return <AdminLayout onNavigate={navigate} />;
      default:
        return <HomePage onNavigate={navigate} isLoggedIn={isLoggedIn} />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50/60 via-white to-purple-50/60 flex flex-col">
      {showHeader && (
        <Header
          currentPage={currentPage}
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
            {renderPage()}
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
