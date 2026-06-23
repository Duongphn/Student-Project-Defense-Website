import { lazy, Suspense } from 'react';
import type { UserProfile } from '@/contexts/AuthContext';
import type { PageType } from '@/app/App';
import { HomePage } from '@/app/components/HomePage';
import { LoginPage } from '@/app/components/LoginPage';
import { RegisterPage } from '@/app/components/RegisterPage';
import { ForgotPasswordPage } from '@/app/components/ForgotPasswordPage';

const Dashboard = lazy(() => import('@/app/components/Dashboard').then(m => ({ default: m.Dashboard })));
const CreateProjectPage = lazy(() => import('@/app/components/CreateProjectPage').then(m => ({ default: m.CreateProjectPage })));
const SessionDetailPage = lazy(() => import('@/app/components/SessionDetailPage').then(m => ({ default: m.SessionDetailPage })));
const UploadPage = lazy(() => import('@/app/components/UploadPage').then(m => ({ default: m.UploadPage })));
const AIAnalysisPage = lazy(() => import('@/app/components/AIAnalysisPage').then(m => ({ default: m.AIAnalysisPage })));
const QASimulatorPage = lazy(() => import('@/app/components/QASimulatorPage').then(m => ({ default: m.QASimulatorPage })));
const MockDefensePage = lazy(() => import('@/app/components/defense/MockDefensePage').then(m => ({ default: m.MockDefensePage })));
const EnglishLearningPage = lazy(() => import('@/app/components/EnglishLearningPage').then(m => ({ default: m.EnglishLearningPage })));
const ProfilePage = lazy(() => import('@/app/components/ProfilePage').then(m => ({ default: m.ProfilePage })));
const PricingPage = lazy(() => import('@/app/components/PricingPage').then(m => ({ default: m.PricingPage })));
const ContactPage = lazy(() => import('@/app/components/ContactPage').then(m => ({ default: m.ContactPage })));
const GuidePage = lazy(() => import('@/app/components/GuidePage').then(m => ({ default: m.GuidePage })));
const TermsPage = lazy(() => import('@/app/components/TermsPage').then(m => ({ default: m.TermsPage })));
const PrivacyPage = lazy(() => import('@/app/components/PrivacyPage').then(m => ({ default: m.PrivacyPage })));
const AdminLayout = lazy(() => import('@/app/components/AdminLayout').then(m => ({ default: m.AdminLayout })));

function NotFoundPage({ onNavigate }: { onNavigate: (page: PageType) => void }) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 py-16">
      <p className="text-6xl font-extrabold tracking-tight bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">404</p>
      <h1 className="mt-4 text-2xl font-bold text-gray-800">Không tìm thấy trang</h1>
      <p className="mt-2 text-gray-500 max-w-md">Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển.</p>
      <button
        onClick={() => onNavigate('home')}
        className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold shadow hover:opacity-90 transition-opacity tc-focus"
      >
        Về trang chủ
      </button>
    </div>
  );
}

interface ManualPageRendererProps {
  page: PageType;
  requestedPage: PageType;
  isLoggedIn: boolean;
  user: UserProfile | null;
  onNavigate: (page: PageType) => void;
  onLoginSuccess: (user: UserProfile) => void;
  onRegisterSuccess: () => void;
}

export function ManualPageRenderer({
  page,
  requestedPage,
  isLoggedIn,
  user,
  onNavigate,
  onLoginSuccess,
  onRegisterSuccess,
}: ManualPageRendererProps) {
  const renderPage = () => {
    if (page === 'login' && requestedPage !== 'login') {
      return <LoginPage onNavigate={onNavigate} onLoginSuccess={onLoginSuccess} />;
    }

    switch (page) {
      case 'home':
        return <HomePage onNavigate={onNavigate} isLoggedIn={isLoggedIn} />;
      case 'login':
        return <LoginPage onNavigate={onNavigate} onLoginSuccess={onLoginSuccess} />;
      case 'register':
        return <RegisterPage onNavigate={onNavigate} onRegisterSuccess={onRegisterSuccess} />;
      case 'forgot-password':
        return <ForgotPasswordPage onNavigate={onNavigate} />;
      case 'dashboard':
        return <Dashboard onNavigate={onNavigate} />;
      case 'create':
        return <CreateProjectPage onNavigate={onNavigate} />;
      case 'session':
        return <SessionDetailPage onNavigate={onNavigate} />;
      case 'upload':
        return <UploadPage onNavigate={onNavigate} />;
      case 'analysis':
        return <AIAnalysisPage onNavigate={onNavigate} />;
      case 'qa':
        return <QASimulatorPage onNavigate={onNavigate} />;
      case 'defense':
        return <MockDefensePage onNavigate={onNavigate} />;
      case 'english':
        return <EnglishLearningPage onNavigate={onNavigate} />;
      case 'profile':
        return <ProfilePage onNavigate={onNavigate} />;
      case 'pricing':
        return <PricingPage onNavigate={onNavigate} isLoggedIn={isLoggedIn} user={user} />;
      case 'contact':
        return <ContactPage onNavigate={onNavigate} />;
      case 'guide':
        return <GuidePage onNavigate={onNavigate} isLoggedIn={isLoggedIn} />;
      case 'terms':
        return <TermsPage onNavigate={onNavigate} />;
      case 'privacy':
        return <PrivacyPage onNavigate={onNavigate} />;
      case 'admin':
        if (!user?.isAdmin) return <HomePage onNavigate={onNavigate} isLoggedIn={isLoggedIn} />;
        return <AdminLayout onNavigate={onNavigate} />;
      case 'notfound':
        return <NotFoundPage onNavigate={onNavigate} />;
      default:
        return <NotFoundPage onNavigate={onNavigate} />;
    }
  };

  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="relative w-10 h-10">
            <div className="absolute inset-0 border-3 border-blue-100 rounded-full" />
            <div className="absolute inset-0 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        </div>
      }
    >
      {renderPage()}
    </Suspense>
  );
}
