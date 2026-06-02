import type { UserProfile } from '@/contexts/AuthContext';
import type { PageType } from '@/app/App';
import { HomePage } from '@/app/components/HomePage';
import { Dashboard } from '@/app/components/Dashboard';
import { CreateProjectPage } from '@/app/components/CreateProjectPage';
import { SessionDetailPage } from '@/app/components/SessionDetailPage';
import { UploadPage } from '@/app/components/UploadPage';
import { AIAnalysisPage } from '@/app/components/AIAnalysisPage';
import { QASimulatorPage } from '@/app/components/QASimulatorPage';
import { EnglishLearningPage } from '@/app/components/EnglishLearningPage';
import { ProfilePage } from '@/app/components/ProfilePage';
import { PricingPage } from '@/app/components/PricingPage';
import { LoginPage } from '@/app/components/LoginPage';
import { RegisterPage } from '@/app/components/RegisterPage';
import { ForgotPasswordPage } from '@/app/components/ForgotPasswordPage';
import { AdminLayout } from '@/app/components/AdminLayout';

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
    case 'english':
      return <EnglishLearningPage onNavigate={onNavigate} />;
    case 'profile':
      return <ProfilePage onNavigate={onNavigate} />;
    case 'pricing':
      return <PricingPage onNavigate={onNavigate} isLoggedIn={isLoggedIn} user={user} />;
    case 'admin':
      if (!user?.isAdmin) return <HomePage onNavigate={onNavigate} isLoggedIn={isLoggedIn} />;
      return <AdminLayout onNavigate={onNavigate} />;
    default:
      return <HomePage onNavigate={onNavigate} isLoggedIn={isLoggedIn} />;
  }
}
