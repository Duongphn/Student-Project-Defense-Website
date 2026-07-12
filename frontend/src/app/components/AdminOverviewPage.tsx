import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { adminAPI } from '@/services/api';
import { TimePeriod } from './AdminLayout';
import { Reveal } from '@/app/lib/motion';

interface Props { period: TimePeriod }

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub: string; color: string }) {
  return (
    <div
      className="tc-glow-card rounded-2xl p-4"
      style={{ ['--glow' as any]: color }}
    >
      <div className="text-xs mb-1 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{label}</div>
      <div className="text-3xl font-bold tabular-nums" style={{ color: '#f8fafc' }}>{value}</div>
      <div className="text-xs mt-1" style={{ color: '#64748b' }}>{sub}</div>
    </div>
  );
}

export function AdminOverviewPage({ period }: Props) {
  const [stats, setStats] = useState<any>(null);
  const [system, setSystem] = useState<any>(null);
  const [recentUsers, setRecentUsers] = useState<any[]>([]);
  const [visits, setVisits] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      adminAPI.getStats(period),
      adminAPI.getSystemHealth(),
      adminAPI.getUsers({ limit: 5, sort: 'newest' }),
      adminAPI.getVisits(period).catch(() => null),
    ]).then(([s, sys, u, v]) => {
      setStats(s);
      setSystem(sys);
      setRecentUsers(u.users || []);
      setVisits(v);
    }).finally(() => setLoading(false));
  }, [period]);

  if (loading) return <div className="text-center py-20" style={{ color: '#64748b' }}>Đang tải...</div>;
  if (!stats) return null;

  const { users, documents, analyses } = stats;
  const totalFile = documents.byType.pdf + documents.byType.ppt + documents.byType.video || 1;
  const fileTypes = [
    { label: 'PDF', count: documents.byType.pdf, pct: Math.round(documents.byType.pdf / totalFile * 100), color: '#6366f1' },
    { label: 'PPT', count: documents.byType.ppt, pct: Math.round(documents.byType.ppt / totalFile * 100), color: '#22c55e' },
    { label: 'Video', count: documents.byType.video, pct: Math.round(documents.byType.video / totalFile * 100), color: '#f59e0b' },
  ];

  const recentErrors = system?.recentErrors || [];

  return (
    <div className="flex flex-col gap-4">
      {/* Stat cards */}
      <Reveal preset="stagger" childSelector="> *" deps={[stats]} className="grid grid-cols-5 gap-3">
        <StatCard label="TỔNG NGƯỜI DÙNG" value={users.total.toLocaleString()} sub={`+${users.newInPeriod} mới trong kỳ`} color="#6366f1" />
        <StatCard label="TÀI LIỆU ĐÃ UPLOAD" value={documents.total.toLocaleString()} sub={`+${documents.uploadedInPeriod} trong kỳ`} color="#22c55e" />
        <StatCard label="PHÂN TÍCH AI" value={analyses.total.toLocaleString()} sub={`${analyses.success} thành công`} color="#ec4899" />
        <StatCard label="SERVER UPTIME" value={`${system?.server?.uptimeDays ?? 0} ngày`} sub={`DB latency: ${system?.database?.latencyMs ?? 0}ms`} color="#f59e0b" />
        <StatCard
          label="LƯỢT TRUY CẬP"
          value={(visits?.totalVisits ?? 0).toLocaleString()}
          sub={`${(visits?.uniqueVisitors ?? 0).toLocaleString()} khách unique`}
          color="#06b6d4"
        />
      </Reveal>

      {/* Charts row */}
      <div className="grid grid-cols-3 gap-3">
        {/* Placeholder growth chart */}
        <div className="col-span-2 tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Tổng quan phân tích</div>
          <ResponsiveContainer width="100%" height={100}>
            <BarChart data={[
              { name: 'Thành công', value: analyses.success },
              { name: 'Thất bại', value: analyses.failed },
              { name: 'Chờ', value: analyses.pending },
            ]}>
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0' }} />
              <Bar dataKey="value" fill="#6366f1" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* File types */}
        <div className="tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Loại file</div>
          <div className="flex flex-col gap-2.5">
            {fileTypes.map((ft) => (
              <div key={ft.label}>
                <div className="flex justify-between text-xs mb-1" style={{ color: '#94a3b8' }}>
                  <span>{ft.label}</span>
                  <span>{ft.pct}% · {ft.count}</span>
                </div>
                <div className="rounded h-1.5" style={{ background: '#334155' }}>
                  <div className="h-full rounded" style={{ width: `${ft.pct}%`, background: ft.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Visits trend */}
        <div className="col-span-3 tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Lượt truy cập 7 ngày</div>
          <ResponsiveContainer width="100%" height={120}>
            <BarChart data={visits?.trend ?? []}>
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} tickFormatter={(d: string) => d.slice(5)} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} allowDecimals={false} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0' }} />
              <Bar dataKey="visits" fill="#06b6d4" radius={[2, 2, 0, 0]} name="Lượt" />
              <Bar dataKey="unique" fill="#a855f7" radius={[2, 2, 0, 0]} name="Khách unique" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-2 gap-3">
        {/* Recent users */}
        <div className="tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Người dùng mới nhất</div>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: '#475569' }}>
                <th className="text-left pb-2">Tên</th>
                <th className="text-left pb-2">Trường</th>
                <th className="text-right pb-2">Đăng ký</th>
              </tr>
            </thead>
            <tbody>
              {recentUsers.map((u: any) => (
                <tr key={u._id} style={{ borderTop: '1px solid #334155' }}>
                  <td className="py-1.5" style={{ color: '#cbd5e1' }}>{u.name}</td>
                  <td style={{ color: '#64748b' }}>{u.university || '—'}</td>
                  <td className="text-right" style={{ color: '#64748b' }}>
                    {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Recent errors */}
        <div className="tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Lỗi gần đây</div>
          <div className="flex flex-col gap-2">
            {recentErrors.length === 0 && (
              <div className="text-xs rounded p-2" style={{ background: 'rgba(10,14,26,0.55)', borderLeft: '3px solid #22c55e', color: '#86efac' }}>
                ✓ Không có lỗi gần đây
              </div>
            )}
            {recentErrors.slice(0, 4).map((e: any, i: number) => {
              const isError = e.statusCode >= 500;
              return (
                <div key={i} className="rounded p-2" style={{ background: 'rgba(10,14,26,0.55)', borderLeft: `3px solid ${isError ? '#ef4444' : '#f59e0b'}` }}>
                  <div className="text-xs font-semibold" style={{ color: isError ? '#fca5a5' : '#fde68a' }}>
                    {e.statusCode} — {e.message}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: '#475569' }}>
                    {e.endpoint} · {e.count} lần
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
