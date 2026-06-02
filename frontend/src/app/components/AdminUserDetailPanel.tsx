import { useEffect, useState } from 'react';
import { adminAPI } from '@/services/api';

interface Props {
  userId: string | null;
  onClose: () => void;
}

export function AdminUserDetailPanel({ userId, onClose }: Props) {
  const [detail, setDetail] = useState<any>(null);

  useEffect(() => {
    if (!userId) return;
    setDetail(null);
    adminAPI.getUserById(userId).then(setDetail);
  }, [userId]);

  if (!userId) return null;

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
          </>
        )}
      </div>
    </>
  );
}
