// frontend/src/app/lib/motion/Reveal.tsx
import { type CSSProperties, type ReactNode } from 'react';
import { useReveal } from './useReveal';
import { type RevealPreset } from './presets';

interface RevealProps {
  children: ReactNode;
  preset?: RevealPreset;
  /** Stagger direct children using a selector (e.g. '> *'). */
  childSelector?: string;
  start?: string;
  deps?: unknown[];
  className?: string;
  style?: CSSProperties;
  as?: 'div' | 'section' | 'ul';
}

/**
 * Declarative scroll-reveal. Wrap any block:
 *   <Reveal preset="fadeUp">…</Reveal>
 *   <Reveal preset="stagger" childSelector="> *">…cards…</Reveal>
 */
export function Reveal({
  children, preset = 'fadeUp', childSelector, start, deps,
  className, style, as = 'div',
}: RevealProps) {
  const ref = useReveal<HTMLDivElement>({ preset, childSelector, start, deps });
  const Tag = as as 'div';
  return (
    <Tag ref={ref} className={className} style={style}>
      {children}
    </Tag>
  );
}
