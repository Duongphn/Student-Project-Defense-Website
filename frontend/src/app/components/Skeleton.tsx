// Skeleton khối dùng chung — thay cho spinner toàn trang / nháy số 0 khi đang tải.
export function Skeleton({
  height,
  borderRadius = 16,
  style,
}: {
  height: number;
  borderRadius?: number;
  style?: React.CSSProperties;
}) {
  return <div className="animate-pulse" style={{ height, borderRadius, background: '#F3F4F6', ...style }} aria-hidden="true" />;
}
