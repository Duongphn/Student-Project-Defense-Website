import { useState } from 'react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { AdminOverviewPage } from './AdminOverviewPage';
import { AdminUsersPage } from './AdminUsersPage';
import { AdminDocumentsPage } from './AdminDocumentsPage';
import { AdminSystemPage } from './AdminSystemPage';
import { AdminFeedbackPage } from './AdminFeedbackPage';

type AdminTab = 'overview' | 'users' | 'documents' | 'system' | 'feedback';
export type TimePeriod = 'today' | 'week' | 'month' | 'all';

const TABS: { id: AdminTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Người dùng' },
  { id: 'documents', label: 'Tài liệu' },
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
    <div className="min-h-screen" style={{ background: '#0f172a', color: '#e2e8f0' }}>
      {/* Top Nav */}
      <nav
        style={{ background: '#1e293b', borderBottom: '1px solid #334155' }}
        className="px-6 py-2.5 flex items-center gap-1"
      >
        <span style={{ color: '#6366f1' }} className="font-bold text-sm mr-6">
          ⚙ ThesisCore Admin
        </span>

        <div className="flex gap-0.5">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="px-3 py-1.5 rounded text-sm transition-colors"
              style={{
                background: activeTab === tab.id ? '#334155' : 'transparent',
                color: activeTab === tab.id ? '#e2e8f0' : '#64748b',
                fontWeight: activeTab === tab.id ? 600 : 400,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-3">
          {showPeriodFilter && (
            <div
              className="flex gap-0.5 p-0.5 rounded-md"
              style={{ background: '#0f172a' }}
            >
              {PERIOD_LABELS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriod(p.id)}
                  className="px-2.5 py-1 rounded text-xs transition-colors"
                  style={{
                    background: period === p.id ? '#6366f1' : 'transparent',
                    color: period === p.id ? 'white' : '#64748b',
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
            className="text-xs px-2 py-1 rounded"
            style={{ color: '#ef4444', background: '#1e1b4b' }}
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
        {activeTab === 'system' && <AdminSystemPage />}
        {activeTab === 'feedback' && <AdminFeedbackPage />}
      </main>
    </div>
  );
}
