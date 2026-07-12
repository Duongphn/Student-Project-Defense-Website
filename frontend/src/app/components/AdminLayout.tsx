import { useState } from 'react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { AdminOverviewPage } from './AdminOverviewPage';
import { AdminUsersPage } from './AdminUsersPage';
import { AdminDocumentsPage } from './AdminDocumentsPage';
import { AdminSystemPage } from './AdminSystemPage';
import { AdminFeedbackPage } from './AdminFeedbackPage';
import { AdminTransactionsPage } from './AdminTransactionsPage';

type AdminTab = 'overview' | 'users' | 'documents' | 'transactions' | 'system' | 'feedback';
export type TimePeriod = 'today' | 'week' | 'month' | 'all';

const TABS: { id: AdminTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Người dùng' },
  { id: 'documents', label: 'Tài liệu' },
  { id: 'transactions', label: 'Giao dịch' },
  { id: 'system', label: 'Hệ thống' },
  { id: 'feedback', label: 'Phản hồi' },
];

const PERIOD_LABELS: { id: TimePeriod; label: string }[] = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'week', label: 'Tuần' },
  { id: 'month', label: 'Tháng' },
  { id: 'all', label: 'Tất cả' },
];

interface Props {
  onNavigate: (page: PageType) => void;
}

export function AdminLayout({ onNavigate }: Props) {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [period, setPeriod] = useState<TimePeriod>('month');

  const showPeriodFilter = activeTab === 'overview' || activeTab === 'documents';

  const handleLogout = async () => {
    await logout();
    onNavigate('home');
  };

  return (
    <div className="tc-admin-bg tc-grain min-h-screen" style={{ color: '#e2e8f0' }}>
      {/* Top Nav */}
      <nav
        className="tc-glass-nav sticky top-0 z-40 px-6 py-2.5 flex items-center gap-1"
      >
        <span className="font-bold text-sm mr-6 tracking-tight" style={{ background: 'linear-gradient(135deg,#a5b4fc,#f0abfc)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
          ⚙ ThesisCore Admin
        </span>

        <div className="flex gap-0.5">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="px-3 py-1.5 rounded-lg text-sm transition-all"
              style={{
                background: activeTab === tab.id ? 'rgba(99,102,241,0.22)' : 'transparent',
                color: activeTab === tab.id ? '#e0e7ff' : '#64748b',
                fontWeight: activeTab === tab.id ? 600 : 400,
                boxShadow: activeTab === tab.id ? '0 0 0 1px rgba(129,140,248,0.4), 0 8px 20px -10px rgba(99,102,241,0.7)' : 'none',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-3">
          {showPeriodFilter && (
            <div
              className="flex gap-0.5 p-0.5 rounded-lg"
              style={{ background: 'rgba(10,14,26,0.6)', border: '1px solid rgba(148,163,184,0.12)' }}
            >
              {PERIOD_LABELS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriod(p.id)}
                  className="px-2.5 py-1 rounded-md text-xs transition-all"
                  style={{
                    background: period === p.id ? 'linear-gradient(135deg,#6366f1,#a855f7)' : 'transparent',
                    color: period === p.id ? 'white' : '#64748b',
                    boxShadow: period === p.id ? '0 6px 16px -8px rgba(99,102,241,0.9)' : 'none',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <span className="text-xs" style={{ color: '#64748b' }}>
            {user?.email}
          </span>
          <button
            onClick={handleLogout}
            className="text-xs px-3 py-1.5 rounded-lg transition-colors"
            style={{ color: '#fca5a5', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)' }}
          >
            Đăng xuất
          </button>
        </div>
      </nav>

      {/* Page content */}
      <main className="p-5">
        {activeTab === 'overview' && <AdminOverviewPage period={period} />}
        {activeTab === 'users' && <AdminUsersPage />}
        {activeTab === 'documents' && <AdminDocumentsPage period={period} />}
        {activeTab === 'transactions' && <AdminTransactionsPage />}
        {activeTab === 'system' && <AdminSystemPage />}
        {activeTab === 'feedback' && <AdminFeedbackPage />}
      </main>
    </div>
  );
}
