import { useEffect, useState } from 'react';
import { adminAPI } from '@/services/api';

interface Props {
  userId: string | null;
  onClose: () => void;
}

interface GrantEntry {
  _id: string;
  amount: number;
  note: string;
  balanceAfter: number;
  adminName?: string;
  createdAt: string;
}

export function AdminUserDetailPanel({ userId, onClose }: Props) {
  const [detail, setDetail] = useState<any>(null);
  const [history, setHistory] = useState<GrantEntry[]>([]);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [granting, setGranting] = useState(false);
  const [grantError, setGrantError] = useState('');
  const [grantSuccess, setGrantSuccess] = useState('');

  useEffect(() => {
    if (!userId) return;
    setDetail(null);
    setHistory([]);
    setAmount('');
    setNote('');
    setGrantError('');
    setGrantSuccess('');
    adminAPI.getUserById(userId).then(setDetail);
    adminAPI.getCreditHistory(userId).then((h) => setHistory(h || [])).catch(() => {});
  }, [userId]);

  if (!userId) return null;

  const handleGrant = async () => {
    const parsed = parseInt(amount, 10);
    if (!parsed || Number.isNaN(parsed)) {
      setGrantError('Nhập số nguyên khác 0 (số âm để trừ)');
      return;
    }
    setGranting(true);
    setGrantError('');
    setGrantSuccess('');
    try {
      const data = await adminAPI.grantCredits(userId, parsed, note.trim() || undefined);
      setDetail((d: any) => (d ? { ...d, credits: data.credits } : d));
      setHistory((h) => [{ ...data.grant, adminName: 'Bạn' }, ...h].slice(0, 10));
      setAmount('');
      setNote('');
      setGrantSuccess(parsed > 0 ? `Đã cấp ${parsed} credit` : `Đã trừ ${-parsed} credit`);
    } catch (err: any) {
      setGrantError(err?.message || 'Cấp credit thất bại');
    } finally {
      setGranting(false);
    }
  };

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-40"
        style={{ background: 'rgba(0,0,0,0.4)' }}
        onClick={onClose}
      />
      {/* Panel */}
      <div
        className="tc-glass fixed right-0 top-0 h-full z-50 w-80 p-5 flex flex-col gap-4 overflow-y-auto"
        style={{ borderRadius: 0 }}
      >
        <div className="flex justify-between items-center">
          <span className="font-semibold">Chi tiết người dùng</span>
          <button onClick={onClose} style={{ color: '#64748b' }}>✕</button>
        </div>

        {!detail ? (
          <div className="text-xs" style={{ color: '#64748b' }}>Đang tải...</div>
        ) : (
          <>
            {/* Avatar + name */}
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg text-white"
                style={{ background: '#6366f1' }}
              >
                {detail.name?.[0]?.toUpperCase() || '?'}
              </div>
              <div>
                <div className="font-semibold">{detail.name}</div>
                <div className="text-xs" style={{ color: '#64748b' }}>{detail.email}</div>
                <div className="text-xs" style={{ color: '#64748b' }}>{detail.university || '—'}</div>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Tài liệu', value: detail.documentCount },
                { label: 'AI Analysis', value: detail.analysisCount },
                { label: 'Q&A', value: detail.qaSessionCount },
              ].map((s) => (
                <div key={s.label} className="rounded-lg p-3 text-center" style={{ background: 'rgba(10,14,26,0.5)', border: '1px solid rgba(148,163,184,0.1)' }}>
                  <div className="font-bold" style={{ color: '#6366f1' }}>{s.value}</div>
                  <div className="text-xs" style={{ color: '#475569' }}>{s.label}</div>
                </div>
              ))}
            </div>

            {/* Info */}
            <div className="flex flex-col gap-1.5 text-xs" style={{ color: '#94a3b8' }}>
              <div>English: <span style={{ color: '#e2e8f0' }}>{detail.englishLevel}</span></div>
              <div>Mode: <span style={{ color: '#e2e8f0' }}>{detail.presentationMode}</span></div>
              <div>Tham gia: <span style={{ color: '#e2e8f0' }}>{new Date(detail.createdAt).toLocaleDateString('vi-VN')}</span></div>
              <div>Hoạt động: <span style={{ color: '#e2e8f0' }}>{detail.lastActiveAt ? new Date(detail.lastActiveAt).toLocaleDateString('vi-VN') : '—'}</span></div>
              <div>Trạng thái: <span style={{ color: detail.isLocked ? '#f87171' : '#86efac' }}>{detail.isLocked ? 'Bị khoá' : 'Hoạt động'}</span></div>
            </div>

            {/* Credits */}
            <div className="rounded-lg p-3 flex flex-col gap-2.5" style={{ background: 'rgba(10,14,26,0.5)', border: '1px solid rgba(148,163,184,0.1)' }}>
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold" style={{ color: '#94a3b8' }}>Credits</span>
                <span className="font-bold" style={{ color: '#fbbf24' }}>{detail.credits ?? 0}</span>
              </div>

              <div className="flex gap-2">
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="+/- số lượng"
                  className="w-24 rounded-md px-2 py-1.5 text-xs"
                  style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(148,163,184,0.2)', color: '#e2e8f0' }}
                />
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi chú (tuỳ chọn)"
                  maxLength={200}
                  className="flex-1 min-w-0 rounded-md px-2 py-1.5 text-xs"
                  style={{ background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(148,163,184,0.2)', color: '#e2e8f0' }}
                />
              </div>

              <button
                onClick={handleGrant}
                disabled={granting || !amount}
                className="rounded-md py-1.5 text-xs font-semibold text-white"
                style={{
                  background: granting || !amount ? 'rgba(99,102,241,0.4)' : '#6366f1',
                  cursor: granting || !amount ? 'not-allowed' : 'pointer',
                }}
              >
                {granting ? 'Đang xử lý...' : 'Cấp credit'}
              </button>

              {grantError && <div className="text-xs" style={{ color: '#f87171' }}>{grantError}</div>}
              {grantSuccess && <div className="text-xs" style={{ color: '#86efac' }}>{grantSuccess}</div>}

              {history.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1" style={{ borderTop: '1px solid rgba(148,163,184,0.1)' }}>
                  <span className="text-xs" style={{ color: '#475569' }}>Lịch sử gần đây</span>
                  {history.map((g) => (
                    <div key={g._id} className="flex justify-between items-start text-xs gap-2">
                      <div className="min-w-0">
                        <span style={{ color: g.amount > 0 ? '#86efac' : '#f87171' }}>
                          {g.amount > 0 ? `+${g.amount}` : g.amount}
                        </span>
                        <span style={{ color: '#64748b' }}> · {g.adminName || 'Admin'}</span>
                        {g.note && <div className="truncate" style={{ color: '#64748b' }}>{g.note}</div>}
                      </div>
                      <span className="shrink-0" style={{ color: '#475569' }}>
                        {new Date(g.createdAt).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
