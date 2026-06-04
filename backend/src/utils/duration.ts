/**
 * Parse a duration string like "7d", "24h", "30m", "3600s", or a bare number
 * (interpreted as seconds) into milliseconds. Returns `fallbackMs` for any
 * unparseable input. Mirrors the units accepted by jsonwebtoken's expiresIn.
 */
export function parseDurationToMs(value: string, fallbackMs = 7 * 24 * 60 * 60 * 1000): number {
  if (typeof value !== 'string') return fallbackMs;
  const trimmed = value.trim();
  const match = /^(\d+)\s*(ms|s|m|h|d)?$/i.exec(trimmed);
  if (!match) return fallbackMs;

  const amount = parseInt(match[1], 10);
  if (!Number.isFinite(amount)) return fallbackMs;

  const unit = (match[2] || 's').toLowerCase(); // bare number → seconds
  const unitMs: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * unitMs[unit];
}
