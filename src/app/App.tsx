import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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

export type PageType =
  | 'home'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'upload'
  | 'analysis'
  | 'qa'
  | 'english'
  | 'profile';

export interface UserProfile {
  name: string;
  email: string;
  major: string;
  projectTitle: string;
  englishLevel: 'basic' | 'intermediate' | 'advanced';
}

// Pages without the main app header (they have their own branding)
const AUTH_PAGES: PageType[] = ['login', 'register'];
// Pages with footer
const FOOTER_PAGES: PageType[] = ['home'];

function App() {
  const [currentPage, setCurrentPage] = useState<PageType>('home');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const handleLogin = (email?: string, _password?: string) => {
    setIsLoggedIn(true);
    setUserProfile({
      name: 'Nguyễn Văn An',
      email: email || 'an.nguyen@university.edu.vn',
      major: 'Kinh doanh quốc tế',
      projectTitle: 'Charter Party Bill of Lading (CPBL) & Courier Receipt',
      englishLevel: 'intermediate',
    });
    setCurrentPage('dashboard');
  };

  const handleRegister = (profile: UserProfile) => {
    setIsLoggedIn(true);
    setUserProfile(profile);
    setCurrentPage('dashboard');
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setUserProfile(null);
    setCurrentPage('home');
  };

  const showHeader = !AUTH_PAGES.includes(currentPage);
  const showFooter = FOOTER_PAGES.includes(currentPage);

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return <HomePage onNavigate={setCurrentPage} isLoggedIn={isLoggedIn} />;
      case 'login':
        return <LoginPage onNavigate={setCurrentPage} onLogin={handleLogin} />;
      case 'register':
        return <RegisterPage onNavigate={setCurrentPage} onRegister={handleRegister} />;
      case 'dashboard':
        return <Dashboard onNavigate={setCurrentPage} userProfile={userProfile} />;
      case 'upload':
        return <UploadPage onNavigate={setCurrentPage} />;
      case 'analysis':
        return <AIAnalysisPage onNavigate={setCurrentPage} />;
      case 'qa':
        return <QASimulatorPage onNavigate={setCurrentPage} />;
      case 'english':
        return <EnglishLearningPage onNavigate={setCurrentPage} userProfile={userProfile} />;
      case 'profile':
        return <ProfilePage onNavigate={setCurrentPage} userProfile={userProfile} onUpdateProfile={setUserProfile} />;
      default:
        return <HomePage onNavigate={setCurrentPage} isLoggedIn={isLoggedIn} />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50/60 via-white to-purple-50/60 flex flex-col">
      {showHeader && (
        <Header
          currentPage={currentPage}
          isLoggedIn={isLoggedIn}
          userProfile={userProfile}
          onNavigate={setCurrentPage}
          onLogout={handleLogout}
        />
      )}

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentPage}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </main>

      {showFooter && <Footer onNavigate={setCurrentPage} />}
    </div>
  );
}

export default App;
