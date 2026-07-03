// Khối lỗi-có-thử-lại dùng chung cho mọi block dữ liệu (pattern từ Dashboard progress hub).
export function ErrorState({
  onRetry,
  message = 'Không tải được khối này.',
  minHeight = 260,
}: {
  onRetry: () => void;
  message?: string;
  minHeight?: number;
}) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight, borderRadius: 16, border: '1px solid var(--tc-border-soft)', background: '#fff', padding: 24, textAlign: 'center' }}>
      <div>
        <p style={{ margin: '0 0 12px', color: 'var(--tc-text-3)', fontSize: 14 }}>{message}</p>
        <button onClick={onRetry} className="tc-focus" style={{ padding: '9px 18px', borderRadius: 10, border: '1px solid var(--tc-border-soft)', background: '#fff', fontWeight: 700, fontSize: 13, color: '#1D4ED8', cursor: 'pointer', fontFamily: 'inherit' }}>
          Thử lại
        </button>
      </div>
    </div>
  );
}
