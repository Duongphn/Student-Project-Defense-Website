import type { ReactNode } from 'react';
import { TCCard, TCIcon } from './primitives';
import { TILE_ACCENTS } from './tokens';

export interface StatTileProps {
  icon: string;
  label: string;
  value: ReactNode;                 // pre-formatted (often a <CountUp/> node)
  sub?: string;
  accent?: keyof typeof TILE_ACCENTS;
}

export function StatTile({ icon, label, value, sub, accent = 'blue' }: StatTileProps) {
  const a = TILE_ACCENTS[accent];
  return (
    <TCCard style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ width: 40, height: 40, borderRadius: 12, background: a.bg, color: a.fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        <TCIcon name={icon} size={20} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
          {value}
          {sub ? <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--tc-text-4)' }}> {sub}</span> : null}
        </div>
        <div style={{ fontSize: 12, color: 'var(--tc-text-4)', fontWeight: 600, marginTop: 2 }}>{label}</div>
      </div>
    </TCCard>
  );
}
