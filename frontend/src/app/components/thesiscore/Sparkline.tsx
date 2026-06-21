export interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  max?: number;
}

export function Sparkline({ data, width = 120, height = 26, color = '#2563EB', max = 10 }: SparklineProps) {
  if (data.length === 0) return null;

  const clampY = (v: number) => {
    const y = height - (Math.max(0, Math.min(v, max)) / max) * height;
    return Math.max(2, Math.min(height - 2, y));
  };

  if (data.length === 1) {
    return (
      <svg width={width} height={height} aria-hidden="true" style={{ display: 'block' }}>
        <circle cx={width - 3} cy={clampY(data[0])} r={3} fill={color} />
      </svg>
    );
  }

  const stepX = width / (data.length - 1);
  const pts = data.map((v, i) => [i * stepX, clampY(v)] as const);
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const id = `spk-${color.replace('#', '')}`;
  const last = pts[pts.length - 1];

  return (
    <svg width={width} height={height} aria-hidden="true" style={{ display: 'block' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.18} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={2.5} fill={color} />
    </svg>
  );
}
