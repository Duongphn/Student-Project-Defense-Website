import { useEffect, useState, useCallback } from 'react';
import { adminAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { AdminUserDetailPanel } from './AdminUserDetailPanel';
import { notify } from '@/app/lib/notify';
import { Reveal } from '@/app/lib/motion';

type StatusFilter = 'all' | 'active' | 'locked';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [confirmLock, setConfirmLock] = useState<{ id: string; name: string; lock: boolean } | null>(null);

  const LIMIT = 10;

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminAPI.getUsers({ page, limit: LIMIT, search: search || undefined, status });
      setUsers(data.users);
      setTotal(data.total);
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(1);
  };

  const handleLockConfirm = async () => {
    if (!confirmLock) return;
    const willLock = confirmLock.lock;
    try {
      await adminAPI.lockUser(confirmLock.id, willLock);
      setConfirmLock(null);
      fetchUsers();
      notify.success(willLock ? 'Đã khóa người dùng' : 'Đã mở khóa người dùng');
    } catch (error) {
      notify.error(error, 'Không thể cập nhật trạng thái người dùng. Vui lòng thử lại.');
    }
  };

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex gap-3 items-center">
        <input
          value={search}
          onChange={handleSearchChange}
          placeholder="Tìm theo tên, email, trường..."
          className="flex-1 rounded-lg px-3 py-2 text-sm"
          style={{ background: 'rgba(23,32,54,0.6)', border: '1px solid rgba(148,163,184,0.16)', color: '#e2e8f0' }}
        />
        <div className="flex gap-0.5 p-0.5 rounded-lg" style={{ background: 'rgba(23,32,54,0.6)', border: '1px solid rgba(148,163,184,0.16)' }}>
          {(['all', 'active', 'locked'] as StatusFilter[]).map((s) => (
            <button
              key={s}
              onClick={() => { setStatus(s); setPage(1); }}
              className="px-3 py-1.5 rounded text-xs transition-colors"
              style={{
                background: status === s ? 'linear-gradient(135deg,#6366f1,#a855f7)' : 'transparent',
                color: status === s ? 'white' : '#64748b',
              }}
            >
              {s === 'all' ? 'Tất cả' : s === 'active' ? 'Hoạt động' : 'Bị khoá'}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <Reveal preset="fadeUp" deps={[users]} className="tc-glass rounded-2xl overflow-hidden">
        {/* Header */}
        <div
          className="tc-glass-2 grid text-xs font-semibold uppercase px-4 py-2.5"
          style={{ gridTemplateColumns: '2fr 2fr 1.5fr 1fr 1fr 90px', color: '#475569', letterSpacing: '0.05em' }}
        >
          <span>Người dùng</span><span>Email</span><span>Trường</span>
          <span>Tài liệu</span><span>Trạng thái</span><span className="text-right">Thao tác</span>
        </div>

        {loading && (
          <div className="py-10 text-center text-sm" style={{ color: '#64748b' }}>Đang tải...</div>
        )}

        {!loading && users.map((u) => (
          <div
            key={u._id}
            className="grid items-center px-4 py-2.5 text-sm"
            style={{ gridTemplateColumns: '2fr 2fr 1.5fr 1fr 1fr 90px', borderTop: '1px solid #334155', opacity: u.isLocked ? 0.7 : 1 }}
          >
            <div className="flex items-center gap-2">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                style={{ background: u.isLocked ? '#374151' : '#4f46e5' }}
              >
                {u.name?.[0]?.toUpperCase() || '?'}
              </div>
              <div>
                <div style={{ color: '#e2e8f0' }}>{u.name}</div>
                <div className="text-xs" style={{ color: '#475569' }}>
                  {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                </div>
              </div>
            </div>
            <span className="text-xs truncate" style={{ color: '#94a3b8' }}>{u.email}</span>
            <span className="text-xs" style={{ color: '#94a3b8' }}>{u.university || '—'}</span>
            <span className="text-xs" style={{ color: '#94a3b8' }}>{u.documentCount}</span>
            <span>
              {u.isLocked ? (
                <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#431407', color: '#fdba74' }}>🔒 Khoá</span>
              ) : (
                <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#14532d', color: '#86efac' }}>Hoạt động</span>
              )}
            </span>
            <div className="flex gap-1.5 justify-end">
              <button
                onClick={() => setSelectedUserId(u._id)}
                className="text-xs px-2 py-1 rounded"
                style={{ background: '#334155', color: '#94a3b8' }}
              >
                Chi tiết
              </button>
              {u._id !== currentUser?.id && (
                <button
                  onClick={() => setConfirmLock({ id: u._id, name: u.name, lock: !u.isLocked })}
                  className="text-xs px-2 py-1 rounded"
                  style={{
                    background: u.isLocked ? '#052e16' : '#450a0a',
                    color: u.isLocked ? '#86efac' : '#fca5a5',
                  }}
                >
                  {u.isLocked ? 'Mở khoá' : 'Khoá'}
                </button>
              )}
            </div>
          </div>
        ))}

        {/* Pagination */}
        <div
          className="flex items-center justify-between px-4 py-2.5 text-xs"
          style={{ borderTop: '1px solid #334155', color: '#64748b' }}
        >
          <span>Hiển thị {Math.min((page - 1) * LIMIT + 1, total)}–{Math.min(page * LIMIT, total)} / {total} người dùng</span>
          <div className="flex gap-1">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-2 py-1 rounded"
              style={{ background: '#334155', color: page <= 1 ? '#475569' : '#94a3b8' }}
            >‹</button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const p = Math.max(1, Math.min(page - 2, totalPages - 4)) + i;
              return (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className="px-2 py-1 rounded"
                  style={{
                    background: p === page ? 'linear-gradient(135deg,#6366f1,#a855f7)' : 'transparent',
                    color: p === page ? 'white' : '#64748b',
                  }}
                >
                  {p}
                </button>
              );
            })}
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-2 py-1 rounded"
              style={{ background: '#334155', color: page >= totalPages ? '#475569' : '#94a3b8' }}
            >›</button>
          </div>
        </div>
      </Reveal>

      {/* Confirm dialog */}
      {confirmLock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.5)' }}>
          <div className="tc-glass rounded-2xl p-6 w-80">
            <div className="font-semibold mb-2">
              {confirmLock.lock ? 'Khoá tài khoản?' : 'Mở khoá tài khoản?'}
            </div>
            <div className="text-sm mb-5" style={{ color: '#94a3b8' }}>
              {confirmLock.lock
                ? `Tài khoản "${confirmLock.name}" sẽ bị khoá và không thể đăng nhập.`
                : `Tài khoản "${confirmLock.name}" sẽ được mở khoá.`}
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmLock(null)}
                className="px-4 py-2 rounded text-sm"
                style={{ background: '#334155', color: '#94a3b8' }}
              >
                Huỷ
              </button>
              <button
                onClick={handleLockConfirm}
                className="px-4 py-2 rounded text-sm font-semibold"
                style={{ background: confirmLock.lock ? '#ef4444' : '#22c55e', color: 'white' }}
              >
                {confirmLock.lock ? 'Khoá' : 'Mở khoá'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminUserDetailPanel userId={selectedUserId} onClose={() => setSelectedUserId(null)} />
    </div>
  );
}
