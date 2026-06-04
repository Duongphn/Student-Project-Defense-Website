import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { adminAPI } from '@/services/api';
import { Reveal } from '@/app/lib/motion';

type FeedbackType = 'suggestion' | 'bug' | 'other';
type FeedbackStatus = 'new' | 'resolved';

interface FeedbackItem {
  _id: string;
  userName: string;
  userEmail: string;
  type: FeedbackType;
  content: string;
  status: FeedbackStatus;
  createdAt: string;
}

const TYPE_LABEL: Record<FeedbackType, string> = {
  suggestion: 'Góp ý', bug: 'Báo lỗi', other: 'Khác',
};

const STATUS_OPTIONS: { value: 'all' | FeedbackStatus; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'new', label: 'Mới' },
  { value: 'resolved', label: 'Đã xử lý' },
];

const TYPE_OPTIONS: { value: 'all' | FeedbackType; label: string }[] = [
  { value: 'all', label: 'Mọi loại' },
  { value: 'suggestion', label: 'Góp ý' },
  { value: 'bug', label: 'Báo lỗi' },
  { value: 'other', label: 'Khác' },
];

export function AdminFeedbackPage() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | FeedbackType>('all');
  const [loading, setLoading] = useState(false);
  const limit = 10;

  const load = async () => {
    setLoading(true);
    try {
      const data = await adminAPI.getFeedback({ page, limit, status: statusFilter, type: typeFilter });
      setItems(data.items);
      setTotal(data.total);
    } catch {
      // Load nền: lỗi để danh sách trống (empty state), không toast theo quy tắc.
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [page, statusFilter, typeFilter]);

  const markResolved = async (id: string) => {
    try {
      await adminAPI.updateFeedbackStatus(id, 'resolved');
      setItems((prev) => prev.map((f) => (f._id === id ? { ...f, status: 'resolved' } : f)));
      toast.success('Đã đánh dấu xử lý');
    } catch (err: any) {
      toast.error(err?.message || 'Cập nhật thất bại');
    }
  };

  const selectStyle = { background: '#0f172a', color: '#e2e8f0', border: '1px solid #334155' };
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <h2 className="text-lg font-semibold">Phản hồi người dùng</h2>
        <span className="text-xs" style={{ color: '#64748b' }}>{total} phản hồi</span>
        <div className="ml-auto flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => { setPage(1); setStatusFilter(e.target.value as 'all' | FeedbackStatus); }}
            className="text-xs rounded px-2 py-1" style={selectStyle}
          >
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => { setPage(1); setTypeFilter(e.target.value as 'all' | FeedbackType); }}
            className="text-xs rounded px-2 py-1" style={selectStyle}
          >
            {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>

      <Reveal preset="fadeUp" deps={[items]} className="tc-glass rounded-2xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="tc-glass-2">
            <tr style={{ color: '#94a3b8' }}>
              <th className="text-left px-4 py-2 font-medium">Người gửi</th>
              <th className="text-left px-4 py-2 font-medium">Loại</th>
              <th className="text-left px-4 py-2 font-medium">Nội dung</th>
              <th className="text-left px-4 py-2 font-medium">Thời gian</th>
              <th className="text-left px-4 py-2 font-medium">Trạng thái</th>
              <th className="text-right px-4 py-2 font-medium">Hành động</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={6} className="px-4 py-6 text-center" style={{ color: '#64748b' }}>Đang tải...</td></tr>
            )}
            {!loading && items.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center" style={{ color: '#64748b' }}>Chưa có phản hồi nào</td></tr>
            )}
            {!loading && items.map((f) => (
              <tr key={f._id} style={{ borderTop: '1px solid #334155' }}>
                <td className="px-4 py-2">
                  <div>{f.userName || '—'}</div>
                  <div className="text-xs" style={{ color: '#64748b' }}>{f.userEmail}</div>
                </td>
                <td className="px-4 py-2">
                  <span className="text-xs px-2 py-0.5 rounded" style={{ background: '#1e1b4b', color: '#a5b4fc' }}>
                    {TYPE_LABEL[f.type]}
                  </span>
                </td>
                <td className="px-4 py-2 max-w-md whitespace-pre-wrap break-words">{f.content}</td>
                <td className="px-4 py-2 text-xs" style={{ color: '#94a3b8' }}>
                  {new Date(f.createdAt).toLocaleString('vi-VN')}
                </td>
                <td className="px-4 py-2">
                  <span
                    className="text-xs px-2 py-0.5 rounded"
                    style={f.status === 'resolved'
                      ? { background: '#064e3b', color: '#6ee7b7' }
                      : { background: '#422006', color: '#fbbf24' }}
                  >
                    {f.status === 'resolved' ? 'Đã xử lý' : 'Mới'}
                  </span>
                </td>
                <td className="px-4 py-2 text-right">
                  {f.status === 'new' && (
                    <button
                      onClick={() => markResolved(f._id)}
                      className="text-xs px-2 py-1 rounded"
                      style={{ background: '#334155', color: '#e2e8f0' }}
                    >
                      Đánh dấu đã xử lý
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Reveal>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 mt-3 text-xs">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-2 py-1 rounded-lg disabled:opacity-40" style={{ background: 'rgba(23,32,54,0.6)', border: '1px solid rgba(148,163,184,0.16)', color: '#e2e8f0' }}
          >Trước</button>
          <span style={{ color: '#64748b' }}>Trang {page}/{totalPages}</span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-2 py-1 rounded-lg disabled:opacity-40" style={{ background: 'rgba(23,32,54,0.6)', border: '1px solid rgba(148,163,184,0.16)', color: '#e2e8f0' }}
          >Sau</button>
        </div>
      )}
    </div>
  );
}
