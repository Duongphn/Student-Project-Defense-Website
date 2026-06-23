import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { authAPI, userAPI, clearAccessToken, setCreditsListener, setSessionExpiredListener } from '@/services/api';
import { notify } from '@/app/lib/notify';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  university?: string;
  major: string;
  projectTitle: string;
  presentationMode: 'thesis_defense' | 'class_presentation' | 'competition';
  presentationTopic: string;
  englishLevel: 'basic' | 'intermediate' | 'advanced';
  avatar?: string;
  streak: number;
  credits: number;
  isAdmin?: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastActiveDate?: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  isLoggedIn: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  loginWithGoogle: (idToken: string) => Promise<UserProfile>;
  register: (body: { name: string; email: string; password: string; university?: string; major?: string; projectTitle?: string; presentationMode?: string; presentationTopic?: string; englishLevel?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (u: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // Tránh bắn nhiều toast/redirect khi nhiều request 401 cùng lúc.
  const sessionExpiredRef = useRef(false);

  // Restore session on mount
  useEffect(() => {
    const restore = async () => {
      // Silent refresh: the httpOnly cookie carries the refreshToken.
      // If the cookie is absent/expired, attemptSilentRefresh() returns null
      // and the user stays logged out.
      const token = await authAPI.attemptSilentRefresh();
      if (!token) { setIsLoading(false); return; }
      try {
        const profile = await userAPI.getProfile();
        setUser(mapUser(profile));
      } catch {
        clearAccessToken();
      } finally {
        setIsLoading(false);
      }
    };
    restore();
  }, []);

  // Cập nhật số dư credit khi tác vụ AI trả creditsRemaining.
  useEffect(() => {
    setCreditsListener((credits: number) => {
      setUser((prev) => (prev ? { ...prev, credits } : prev));
    });
    return () => setCreditsListener(null);
  }, []);

  // Hết phiên giữa chừng (401 không cứu được sau refresh): xoá token + user và
  // báo người dùng. App tự điều hướng về /login khi isLoggedIn chuyển false.
  useEffect(() => {
    setSessionExpiredListener(() => {
      if (sessionExpiredRef.current) return;
      sessionExpiredRef.current = true;
      clearAccessToken();
      setUser(null);
      notify.info('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    });
    return () => setSessionExpiredListener(null);
  }, []);

  const login = async (email: string, password: string): Promise<UserProfile> => {
    const u = await authAPI.login(email, password);
    const profile = mapUser(u);
    sessionExpiredRef.current = false;
    setUser(profile);
    return profile;
  };

  const loginWithGoogle = async (idToken: string): Promise<UserProfile> => {
    const u = await authAPI.loginWithGoogle(idToken);
    const profile = mapUser(u);
    sessionExpiredRef.current = false;
    setUser(profile);
    return profile;
  };

  const register = async (body: { name: string; email: string; password: string; university?: string; major?: string; projectTitle?: string; presentationMode?: string; presentationTopic?: string; englishLevel?: string }) => {
    const u = await authAPI.register(body);
    sessionExpiredRef.current = false;
    setUser(mapUser(u));
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch {
      // Logout request failed (network/server error). The access token is cleared
      // in memory but the refresh token cookie may still be active on the server.
      // On a shared device the user should close the browser to be safe.
      if (import.meta.env.DEV) console.warn('Logout request failed — close the browser tab to ensure the session is fully terminated.');
    }
    setUser(null);
  };

  const refreshUser = async () => {
    const profile = await userAPI.getProfile();
    setUser(mapUser(profile));
  };

  return (
    <AuthContext.Provider value={{ user, isLoggedIn: !!user, isLoading, login, loginWithGoogle, register, logout, refreshUser, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}

function mapUser(raw: any): UserProfile {
  return {
    id: raw.id || raw._id,
    name: raw.name || '',
    email: raw.email || '',
    university: raw.university || '',
    major: raw.major || '',
    projectTitle: raw.projectTitle || '',
    presentationMode: raw.presentationMode || 'thesis_defense',
    presentationTopic: raw.presentationTopic || raw.projectTitle || '',
    englishLevel: raw.englishLevel || 'intermediate',
    avatar: raw.avatar || '',
    streak: raw.streak || 0,
    credits: typeof raw.credits === 'number' ? raw.credits : 10,
    isAdmin: raw.isAdmin || false,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    lastActiveDate: raw.lastActiveDate,
  };
}
