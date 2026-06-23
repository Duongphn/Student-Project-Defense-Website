import { TCCard, Chip } from './primitives';
import { SKILLS, SESSION_TYPES, verdictColor, verdictBand } from './tokens';
import { SkillMini } from './skillCards';
import { relativeDay, type SessionLike } from './dashboardData';

export function SessionCard({ session, onOpen }: { session: SessionLike; onOpen: (id: string) => void }) {
  const s = session;
  const type = SESSION_TYPES[(s.type as keyof typeof SESSION_TYPES)] || SESSION_TYPES.thesis_defense;
  const vc = verdictColor(s.overall);
  const band = s.verdict || verdictBand(s.overall);
  return (
    <TCCard hover onClick={() => onOpen(s._id)} style={{ padding: 20, cursor: 'pointer', borderLeft: `4px solid ${vc.border}` }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: '0 0 6px', lineHeight: 1.35, color: 'var(--tc-text-1)' }}>{s.title}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Chip bg={SKILLS.present.soft} fg={SKILLS.present.chipFg} icon={type.icon}>{type.name}</Chip>
            <span style={{ fontSize: 12, color: 'var(--tc-text-4)' }}>{s.fileCount} tài liệu</span>
            {relativeDay(s.createdAt) ? <span style={{ fontSize: 12, color: 'var(--tc-text-4)' }}>· {relativeDay(s.createdAt)}</span> : null}
          </div>
        </div>
        <div style={{ textAlign: 'center', flexShrink: 0 }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--tc-text-1)', letterSpacing: '-0.03em', lineHeight: 1 }}>{s.overall}</div>
          <span style={{ display: 'inline-block', marginTop: 5, fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: vc.pillBg, color: vc.pillFg }}>{band}</span>
        </div>
      </div>
      <div style={{ marginBottom: 12 }}>
        <div style={{ height: 6, background: '#F3F4F6', borderRadius: 999, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.max(0, Math.min(100, (s.overall / 10) * 100))}%`, background: vc.bar, borderRadius: 999, transition: 'width .9s var(--tc-ease-out)' }} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <SkillMini skill={SKILLS.present} value={s.present} empty={s.present <= 0} />
        <SkillMini skill={SKILLS.rebuttal} value={s.rebuttal} empty={!s.hasQAPractice} />
      </div>
      {!s.hasQAPractice && (
        <div style={{ marginTop: 10 }}>
          <Chip bg="#FFF7ED" fg="#C2410C" icon="message">Chưa chấm phản biện · luyện Q&amp;A để chấm</Chip>
        </div>
      )}
    </TCCard>
  );
}
