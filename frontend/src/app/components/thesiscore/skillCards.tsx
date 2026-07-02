/**
 * Dashboard skill widgets — ported from prototype/Dashboard.jsx (SkillCard, SkillMini).
 */
import { TCCard, ScoreRing, Chip, TCIcon } from './primitives';
import type { SkillDef } from './tokens';
import { Sparkline } from './Sparkline';

export interface SkillLevel { now: number; prev: number; hist: number[] }

export function SkillCard({
  skill, level, historyLabels,
}: { skill: SkillDef; level: SkillLevel; historyLabels: string[] }) {
  const delta = Math.round((level.now - level.prev) * 10) / 10;
  const up = delta >= 0;
  const max = Math.max(...level.hist, 10);
  return (
    <TCCard style={{ padding: 22, borderTop: `3px solid ${skill.accent}` }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
        <ScoreRing value={level.now} max={10} size={92} ring1={skill.ring1} ring2={skill.ring2} id={`sk-${skill.id}`} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <div style={{ width: 26, height: 26, borderRadius: 8, background: skill.soft, color: skill.accent, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
              <TCIcon name={skill.icon} size={15} />
            </div>
            <h3 style={{ fontSize: 16.5, fontWeight: 800, margin: 0, letterSpacing: '-0.01em' }}>Kỹ năng {skill.name}</h3>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--tc-text-3)', lineHeight: 1.5, margin: '0 0 10px' }}>{skill.blurb}</p>
          <Chip bg={up ? '#F0FDF4' : '#FEF2F2'} fg={up ? '#15803D' : '#DC2626'} style={{ fontSize: 11.5 }}>
            {(up ? '↑ +' : '↓ ') + Math.abs(delta)} so với buổi trước
          </Chip>
        </div>
      </div>
      <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--tc-border-soft)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 7, height: 52 }}>
          {level.hist.map((v, i) => {
            const last = i === level.hist.length - 1;
            return (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, justifyContent: 'flex-end', height: '100%' }}>
                <div style={{ width: '100%', maxWidth: 26, height: `${(v / max) * 100}%`, minHeight: 6, borderRadius: 6, background: last ? skill.ring1 : skill.soft, border: last ? '0' : `1px solid ${skill.soft}`, opacity: last ? 1 : 0.85, transition: 'height .9s var(--tc-ease-out)' }} />
                <span style={{ fontSize: 9.5, color: last ? skill.accent : 'var(--tc-text-4)', fontWeight: last ? 700 : 500 }}>{historyLabels[i] ?? ''}</span>
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: 11, color: 'var(--tc-text-4)', margin: '10px 0 0' }}>Tiến bộ qua {level.hist.length} buổi gần nhất</p>
      </div>
    </TCCard>
  );
}

export function SkillMini({ skill, value, empty }: { skill: SkillDef; value: number; empty?: boolean }) {
  return (
    <div style={{ flex: 1, padding: '9px 12px', borderRadius: 11, background: skill.soft, border: `1px solid ${skill.soft}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
        <TCIcon name={skill.icon} size={12} style={{ color: skill.accent }} />
        <span style={{ fontSize: 11, fontWeight: 600, color: skill.chipFg }}>{skill.name}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
        {empty ? (
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--tc-text-4)' }}>Chưa chấm</span>
        ) : (
          <>
            <span style={{ fontSize: 19, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.02em' }}>{value}</span>
            <span style={{ fontSize: 11, color: 'var(--tc-text-4)' }}>/10</span>
          </>
        )}
      </div>
    </div>
  );
}

export interface SkillSnapshotDatum {
  skill: SkillDef;
  now: number;
  delta: number;
  series: number[];
  hasData: boolean;
}

export function SkillSnapshot({ items }: { items: SkillSnapshotDatum[] }) {
  return (
    <TCCard style={{ padding: 20 }}>
      <h3 style={{ fontSize: 15, fontWeight: 800, margin: '0 0 4px' }}>2 kỹ năng của bạn</h3>
      <p style={{ fontSize: 12, color: 'var(--tc-text-4)', margin: '0 0 16px' }}>Điểm mới nhất &amp; xu hướng</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {items.map(({ skill, now, delta, series, hasData }) => {
          const up = delta >= 0;
          return (
            <div key={skill.id} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <ScoreRing value={hasData ? now : 0} max={10} size={58} ring1={skill.ring1} ring2={skill.ring2} id={`snap-${skill.id}`} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
                  <div style={{ width: 22, height: 22, borderRadius: 7, background: skill.soft, color: skill.accent, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    <TCIcon name={skill.icon} size={13} />
                  </div>
                  <span style={{ fontSize: 13.5, fontWeight: 700 }}>{skill.name}</span>
                  {hasData && series.length >= 2 ? (
                    <Chip bg={up ? '#F0FDF4' : '#FEF2F2'} fg={up ? '#15803D' : '#DC2626'} style={{ fontSize: 11, padding: '2px 8px' }}>
                      {(up ? '↑ +' : '↓ ') + Math.abs(delta)}
                    </Chip>
                  ) : null}
                </div>
                {hasData ? (
                  <Sparkline data={series} color={skill.accent} width={150} height={26} />
                ) : (
                  <span style={{ fontSize: 11.5, color: 'var(--tc-text-4)' }}>Chưa đánh giá · luyện Q&amp;A để chấm</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </TCCard>
  );
}
