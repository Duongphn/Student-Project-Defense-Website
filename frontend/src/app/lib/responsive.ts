/**
 * Responsive helpers for the ThesisCore UI.
 *
 * The pages here are written with INLINE styles (fixed px), which cannot hold a
 * media query. `fluid()` sidesteps that: it returns a CSS `clamp()` string that
 * interpolates linearly between a phone-sized value and a desktop-sized value, so
 * type and spacing scale smoothly with the viewport — usable directly inline:
 *
 *   <h1 style={{ fontSize: fluid(34, 60) }}>…</h1>   // 34px on phones → 60px on desktop
 *   <section style={{ padding: `${sp.sectionY} ${sp.gutter}` }}>…</section>
 *
 * For things clamp() can't express (column count, flex direction) use `useIsMobile`.
 */
import { useEffect, useState } from 'react';

// Viewport anchors: value === min at MIN_VW, value === max at MAX_VW.
const MIN_VW = 360; // small phone
const MAX_VW = 1280; // desktop content width

/**
 * A CSS `clamp()` that grows from `min`px (at 360px viewport) to `max`px (at
 * 1280px viewport), clamped at both ends. Safe inside inline styles.
 */
export function fluid(min: number, max: number, minVw = MIN_VW, maxVw = MAX_VW): string {
  if (min === max) return `${min}px`;
  const slope = (max - min) / (maxVw - minVw); // px per px-of-viewport
  const vw = slope * 100; // expressed in vw units
  const intercept = min - slope * minVw; // px offset
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return `clamp(${lo}px, ${intercept.toFixed(2)}px + ${vw.toFixed(3)}vw, ${hi}px)`;
}

/** Fluid type scale (px → px across the viewport). Tuned for Vietnamese body copy. */
export const fz = {
  hero: fluid(33, 60),
  display: fluid(28, 44),
  h1: fluid(24, 36),
  h2: fluid(20, 30),
  h3: fluid(16.5, 20),
  lead: fluid(15.5, 18),
  body: fluid(14, 16),
  small: fluid(12.5, 14),
} as const;

/** Fluid spacing scale — section rhythm & gutters. */
export const sp = {
  sectionY: fluid(52, 92),
  blockY: fluid(28, 48),
  gutter: fluid(16, 24),
  cardPad: fluid(18, 28),
  gap: fluid(12, 20),
} as const;

/**
 * True when the viewport is below `query` px (default 768). SSR-safe: returns
 * false until mounted, then tracks resizes. Mirrors ui/use-mobile but parametric.
 */
export function useMediaBelow(maxWidth = 768): boolean {
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${maxWidth - 1}px)`);
    const onChange = () => setBelow(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [maxWidth]);
  return below;
}

/** Convenience: phone-sized (<640) and tablet-or-below (<768). */
export const usePhone = () => useMediaBelow(640);
export const useCompact = () => useMediaBelow(768);
