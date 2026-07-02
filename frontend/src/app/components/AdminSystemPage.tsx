import { useEffect, useState } from 'react';
import { adminAPI } from '@/services/api';
import { Reveal } from '@/app/lib/motion';

function HealthCard({ label, status, detail }: { label: string; status: 'ok' | 'error' | 'warn'; detail: string }) {
  const dotColor = status === 'ok' ? '#22c55e' : status === 'warn' ? '#f59e0b' : '#ef4444';
  const textColor = status === 'ok' ? '#86efac' : status === 'warn' ? '#fde68a' : '#fca5a5';
  const borderColor = status === 'ok' ? '#22c55e' : status === 'warn' ? '#f59e0b' : '#ef4444';
  const statusLabel = status === 'ok' ? 'Hoạt động tốt' : status === 'warn' ? 'Cảnh báo' : 'Lỗi';

  return (
    <div className="tc-glow-card rounded-2xl p-4" style={{ ['--glow' as any]: borderColor }}>
      <div className="flex items-center gap-2 mb-1">
        <div className="w-2 h-2 rounded-full" style={{ background: dotColor, boxShadow: `0 0 6px ${dotColor}` }} />
        <span className="text-xs" style={{ color: '#94a3b8' }}>{label}</span>
      </div>
      <div className="font-semibold text-sm" style={{ color: textColor }}>{statusLabel}</div>
      <div className="text-xs mt-1" style={{ color: '#475569' }}>{detail}</div>
    </div>
  );
}

function ResourceBar({ label, value, max, unit, color }: { label: string; value: number; max: number; unit: string; color: string }) {
  const pct = Math.min(Math.round((value / max) * 100), 100);
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5" style={{ color: '#94a3b8' }}>
        <span>{label}</span>
        <span style={{ color: '#e2e8f0', fontWeight: 600 }}>
          {value}{unit} {max > 1 ? `/ ${max}${unit}` : ''}
        </span>
      </div>
      <div className="rounded-full h-1.5" style={{ background: '#334155' }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function AdminSystemPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminAPI.getSystemHealth().then(setData).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center py-20" style={{ color: '#64748b' }}>Đang tải...</div>;
  if (!data) return null;

  const storageStatus = data.storage.usedGB / data.storage.limitGB > 0.8 ? 'warn' : 'ok';

  return (
    <div className="flex flex-col gap-4">
      {/* Health cards */}
      <Reveal preset="stagger" childSelector="> *" deps={[data]} className="grid grid-cols-4 gap-3">
        <HealthCard
          label="SERVER"
          status={data.server.status === 'ok' ? 'ok' : 'error'}
          detail={`Uptime: ${data.server.uptimeDays} ngày`}
        />
        <HealthCard
          label="DATABASE"
          status={data.database.status === 'ok' ? 'ok' : 'error'}
          detail={`Latency: ${data.database.latencyMs}ms`}
        />
        <HealthCard
          label="AI SERVICE (GEMINI)"
          status={data.aiService.status === 'ok' ? 'ok' : 'error'}
          detail="Kết nối bình thường"
        />
        <HealthCard
          label="STORAGE"
          status={storageStatus}
          detail={`${data.storage.usedGB} / ${data.storage.limitGB} GB`}
        />
      </Reveal>

      {/* Resources + Error log */}
      <div className="grid grid-cols-2 gap-3">
        {/* Resource usage */}
        <div className="tc-glass rounded-2xl p-5">
          <div className="font-semibold mb-4 text-sm">Tài nguyên máy chủ</div>
          <div className="flex flex-col gap-4">
            <ResourceBar label="CPU Load (1m avg)" value={data.resources.cpuPercent} max={100} unit="%" color="#6366f1" />
            <ResourceBar label="RAM Usage" value={parseFloat(data.resources.ramUsedGB.toFixed(1))} max={parseFloat(data.resources.ramTotalGB.toFixed(1))} unit=" GB" color="#22c55e" />
            <ResourceBar label="Storage" value={parseFloat(data.storage.usedGB.toFixed(1))} max={data.storage.limitGB} unit=" GB" color="#f59e0b" />
          </div>
        </div>

        {/* Error log */}
        <div className="tc-glass rounded-2xl p-5">
          <div className="font-semibold mb-4 text-sm">Log lỗi gần đây (5xx)</div>
          <div className="flex flex-col gap-2">
            {data.recentErrors.length === 0 && (
              <div
                className="rounded-lg p-3 text-xs"
                style={{ background: 'rgba(10,14,26,0.55)', borderLeft: '3px solid #22c55e', color: '#86efac' }}
              >
                ✓ Không có lỗi 5xx trong phiên này
              </div>
            )}
            {data.recentErrors.slice(0, 6).map((e: any, i: number) => (
              <div
                key={i}
                className="rounded-lg p-3"
                style={{ background: 'rgba(10,14,26,0.55)', borderLeft: `3px solid ${e.statusCode >= 500 ? '#ef4444' : '#f59e0b'}` }}
              >
                <div className="flex justify-between items-center">
                  <span
                    className="text-xs font-semibold"
                    style={{ color: e.statusCode >= 500 ? '#fca5a5' : '#fde68a' }}
                  >
                    {e.statusCode} — {e.message}
                  </span>
                  <span className="text-xs" style={{ color: '#475569' }}>
                    {new Date(e.lastOccurredAt).toLocaleTimeString('vi-VN')}
                  </span>
                </div>
                <div className="text-xs mt-0.5" style={{ color: '#475569' }}>
                  {e.endpoint} · {e.count} lần
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="text-xs text-center" style={{ color: '#334155' }}>
        Dữ liệu phiên hiện tại — refresh trang để cập nhật
      </div>
    </div>
  );
}
