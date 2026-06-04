// frontend/src/app/lib/motion/Reveal.tsx
import { type CSSProperties, type ReactNode, type Ref } from 'react';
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
  [key: `data-${string}`]: string | undefined;
}

/**
 * Declarative scroll-reveal. Wrap any block:
 *   <Reveal preset="fadeUp">…</Reveal>
 *   <Reveal preset="stagger" childSelector="> *">…cards…</Reveal>
 */
export function Reveal({
  children, preset = 'fadeUp', childSelector, start, deps,
  className, style, as = 'div', ...rest
}: RevealProps) {
  const ref = useReveal<HTMLElement>({ preset, childSelector, start, deps });
  // Cast through unknown: the ref targets HTMLElement which is the common base
  // of div/section/ul; JSX requires an intersection of all union members which
  // no specific type satisfies without a runtime-safe cast.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const anyRef = ref as Ref<any>;
  const Tag = as;
  return (
    <Tag ref={anyRef} className={className} style={style} {...rest}>
      {children}
    </Tag>
  );
}
