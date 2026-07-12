import { useEffect, useState } from 'react';
import { adminAPI } from '@/services/api';
import { Reveal } from '@/app/lib/motion';

type TxStatus = 'all' | 'paid' | 'pending' | 'cancelled' | 'expired';

const STATUS_FILTERS: { id: TxStatus; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'paid', label: 'Đã thanh toán' },
  { id: 'pending', label: 'Đang chờ' },
  { id: 'cancelled', label: 'Đã huỷ' },
  { id: 'expired', label: 'Hết hạn' },
];

const STATUS_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  paid: { bg: 'rgba(34,197,94,0.15)', color: '#86efac', label: 'Đã thanh toán' },
  pending: { bg: 'rgba(245,158,11,0.15)', color: '#fde68a', label: 'Đang chờ' },
  cancelled: { bg: 'rgba(239,68,68,0.15)', color: '#fca5a5', label: 'Đã huỷ' },
  expired: { bg: 'rgba(100,116,139,0.15)', color: '#94a3b8', label: 'Hết hạn' },
};

const fmtVnd = (n: number) => n.toLocaleString('vi-VN') + '₫';

function SummaryCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="tc-glow-card rounded-2xl p-4" style={{ ['--glow' as any]: color }}>
      <div className="text-xs mb-1 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{label}</div>
      <div className="text-2xl font-bold tabular-nums" style={{ color: '#f8fafc' }}>{value}</div>
    </div>
  );
}

export function AdminTransactionsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [status, setStatus] = useState<TxStatus>('all');
  const [page, setPage] = useState(1);
  const limit = 10;

  useEffect(() => {
    setLoading(true);
    setError(false);
    adminAPI.getTransactions({ page, limit, status, sort: 'newest' })
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [page, status]);

  // Đổi bộ lọc → luôn về trang 1 để không kẹt ở trang vượt quá tổng số.
  const changeStatus = (s: TxStatus) => { setStatus(s); setPage(1); };

  const rows = data?.transactions ?? [];
  const total = data?.total ?? 0;
  const summary = data?.summary ?? { totalRevenue: 0, paidCount: 0, pendingCount: 0 };
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="flex flex-col gap-4">
      {/* Summary */}
      <Reveal preset="stagger" childSelector="> *" deps={[summary]} className="grid grid-cols-3 gap-3">
        <SummaryCard label="TỔNG DOANH THU" value={fmtVnd(summary.totalRevenue)} color="#22c55e" />
        <SummaryCard label="ĐƠN ĐÃ THANH TOÁN" value={String(summary.paidCount)} color="#6366f1" />
        <SummaryCard label="ĐƠN ĐANG CHỜ" value={String(summary.pendingCount)} color="#f59e0b" />
      </Reveal>

      {/* Status filter */}
      <div className="flex gap-0.5 p-0.5 rounded-lg w-fit" style={{ background: 'rgba(10,14,26,0.6)', border: '1px solid rgba(148,163,184,0.12)' }}>
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => changeStatus(f.id)}
            className="px-3 py-1 rounded-md text-xs transition-all"
            style={{
              background: status === f.id ? 'linear-gradient(135deg,#6366f1,#a855f7)' : 'transparent',
              color: status === f.id ? 'white' : '#64748b',
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="tc-glass rounded-2xl p-4">
        {loading ? (
          <div className="text-center py-16" style={{ color: '#64748b' }}>Đang tải...</div>
        ) : error ? (
          <div className="text-center py-16" style={{ color: '#fca5a5' }}>Không tải được giao dịch. Vui lòng thử lại.</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16" style={{ color: '#64748b' }}>Chưa có giao dịch nào</div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: '#475569' }}>
                <th className="text-left pb-2">Tài khoản</th>
                <th className="text-left pb-2">Gói</th>
                <th className="text-right pb-2">Số tiền</th>
                <th className="text-right pb-2">Credits</th>
                <th className="text-center pb-2">Trạng thái</th>
                <th className="text-right pb-2">Mã đơn</th>
                <th className="text-right pb-2">Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t: any) => {
                const st = STATUS_STYLE[t.status] ?? { bg: 'rgba(100,116,139,0.15)', color: '#94a3b8', label: t.status };
                return (
                  <tr key={t._id} style={{ borderTop: '1px solid #334155' }}>
                    <td className="py-2">
                      <div style={{ color: '#e2e8f0' }}>{t.userName}</div>
                      <div style={{ color: '#64748b' }}>{t.userEmail}</div>
                    </td>
                    <td style={{ color: '#cbd5e1' }}>{t.packageName}</td>
                    <td className="text-right tabular-nums" style={{ color: '#f8fafc' }}>{fmtVnd(t.amount)}</td>
                    <td className="text-right tabular-nums" style={{ color: '#94a3b8' }}>{t.credits}</td>
                    <td className="text-center">
                      <span className="px-2 py-0.5 rounded-full" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                    </td>
                    <td className="text-right tabular-nums" style={{ color: '#64748b' }}>{t.orderCode}</td>
                    <td className="text-right" style={{ color: '#64748b' }}>
                      {new Date(t.createdAt).toLocaleString('vi-VN')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {!loading && rows.length > 0 && (
          <div className="flex items-center justify-between mt-4 text-xs" style={{ color: '#64748b' }}>
            <span>{total} giao dịch · trang {page}/{totalPages}</span>
            <div className="flex gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1 rounded-md disabled:opacity-40"
                style={{ background: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}
              >
                Trước
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1 rounded-md disabled:opacity-40"
                style={{ background: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
