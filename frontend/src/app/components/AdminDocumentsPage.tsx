import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { adminAPI } from '@/services/api';
import { TimePeriod } from './AdminLayout';
import { Reveal } from '@/app/lib/motion';

interface Props { period: TimePeriod }

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub: string; color: string }) {
  return (
    <div className="tc-glow-card rounded-2xl p-4" style={{ ['--glow' as any]: color }}>
      <div className="text-xs mb-1 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{label}</div>
      <div className="text-3xl font-bold tabular-nums" style={{ color: '#f8fafc' }}>{value}</div>
      <div className="text-xs mt-1" style={{ color: '#64748b' }}>{sub}</div>
    </div>
  );
}

const STATUS_COLOR: Record<string, string> = {
  done: '#86efac', analyzing: '#fde68a', uploaded: '#94a3b8', error: '#fca5a5',
};
const STATUS_BG: Record<string, string> = {
  done: '#14532d', analyzing: '#451a03', uploaded: '#1e293b', error: '#450a0a',
};
const STATUS_LABEL: Record<string, string> = {
  done: '✓ Đã phân tích', analyzing: '⏳ Đang xử lý', uploaded: '— Chờ', error: '✗ Lỗi',
};

export function AdminDocumentsPage({ period }: Props) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminAPI.getDocumentStats(period).then(setData).finally(() => setLoading(false));
  }, [period]);

  if (loading) return <div className="text-center py-20" style={{ color: '#64748b' }}>Đang tải...</div>;
  if (!data) return null;

  const totalByType = data.byType.pdf + data.byType.ppt + data.byType.video || 1;
  const fileTypes = [
    { label: 'PDF', count: data.byType.pdf, pct: Math.round(data.byType.pdf / totalByType * 100), color: '#6366f1' },
    { label: 'PPT/PPTX', count: data.byType.ppt, pct: Math.round(data.byType.ppt / totalByType * 100), color: '#22c55e' },
    { label: 'Video', count: data.byType.video, pct: Math.round(data.byType.video / totalByType * 100), color: '#f59e0b' },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Stat cards */}
      <Reveal preset="stagger" childSelector="> *" deps={[data]} className="grid grid-cols-4 gap-3">
        <StatCard label="TỔNG TÀI LIỆU" value={data.totalDocuments.toLocaleString()} sub={`+${data.uploadedInPeriod} trong kỳ`} color="#6366f1" />
        <StatCard label="ĐÃ PHÂN TÍCH AI" value={data.analyses.success.toLocaleString()} sub={`${data.analyses.analysisRate}% tổng tài liệu`} color="#ec4899" />
        <StatCard label="ĐANG XỬ LÝ / CHỜ" value={data.analyses.pending.toLocaleString()} sub={`${data.analyses.failed} lỗi`} color="#f59e0b" />
        <StatCard label="TỶ LỆ THÀNH CÔNG" value={`${data.analyses.analysisRate}%`} sub="documents đã chạy AI xong" color="#22c55e" />
      </Reveal>

      {/* Charts row */}
      <div className="grid grid-cols-3 gap-3">
        {/* Upload trend */}
        <div className="tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Upload theo ngày (7 ngày)</div>
          <ResponsiveContainer width="100%" height={90}>
            <BarChart data={data.uploadTrend}>
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 9 }} tickFormatter={(v) => v.slice(5)} />
              <YAxis tick={{ fill: '#64748b', fontSize: 9 }} allowDecimals={false} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', fontSize: 11 }} />
              <Bar dataKey="count" fill="#6366f1" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* File types */}
        <div className="tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Phân bổ loại file</div>
          <div className="flex flex-col gap-3">
            {fileTypes.map((ft) => (
              <div key={ft.label}>
                <div className="flex justify-between text-xs mb-1" style={{ color: '#94a3b8' }}>
                  <span>{ft.label}</span>
                  <span>{ft.pct}% · {ft.count} files</span>
                </div>
                <div className="rounded h-2" style={{ background: '#334155' }}>
                  <div className="h-full rounded" style={{ width: `${ft.pct}%`, background: ft.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI result breakdown */}
        <div className="tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Kết quả AI Analysis</div>
          <div className="flex flex-col gap-3">
            {[
              { label: '✓ Thành công', value: data.analyses.success, total: data.totalDocuments, color: '#22c55e' },
              { label: '✗ Thất bại', value: data.analyses.failed, total: data.totalDocuments, color: '#ef4444' },
              { label: '— Chờ / xử lý', value: data.analyses.pending, total: data.totalDocuments, color: '#475569' },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex justify-between text-xs mb-1" style={{ color: '#94a3b8' }}>
                  <span style={{ color: item.color }}>{item.label}</span>
                  <span>{item.value}</span>
                </div>
                <div className="rounded h-2" style={{ background: '#334155' }}>
                  <div
                    className="h-full rounded"
                    style={{ width: `${item.total > 0 ? Math.round(item.value / item.total * 100) : 0}%`, background: item.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent uploads table */}
      <Reveal preset="fadeUp" deps={[data]} className="tc-glass rounded-2xl overflow-hidden">
        <div
          className="tc-glass-2 grid text-xs font-semibold uppercase px-4 py-2.5"
          style={{ gridTemplateColumns: '3fr 2fr 1fr 1fr 1.5fr', color: '#475569', letterSpacing: '0.05em' }}
        >
          <span>Tài liệu</span><span>Người dùng</span><span>Loại</span><span>Kích thước</span><span>Phân tích AI</span>
        </div>
        {data.recentUploads.map((doc: any) => (
          <div
            key={doc._id}
            className="grid items-center px-4 py-2.5 text-sm"
            style={{ gridTemplateColumns: '3fr 2fr 1fr 1fr 1.5fr', borderTop: '1px solid #334155' }}
          >
            <span className="truncate" style={{ color: '#e2e8f0' }}>{doc.name}</span>
            <span className="text-xs" style={{ color: '#94a3b8' }}>{doc.userName}</span>
            <span>
              <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#1e1b4b', color: '#a5b4fc' }}>
                {doc.type.toUpperCase()}
              </span>
            </span>
            <span className="text-xs" style={{ color: '#64748b' }}>{doc.fileSize}</span>
            <span>
              <span
                className="text-xs px-2 py-0.5 rounded-full"
                style={{ background: STATUS_BG[doc.status] || '#1e293b', color: STATUS_COLOR[doc.status] || '#94a3b8' }}
              >
                {STATUS_LABEL[doc.status] || doc.status}
              </span>
            </span>
          </div>
        ))}
      </Reveal>
    </div>
  );
}
