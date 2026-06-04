// frontend/src/app/lib/motion/useReveal.ts
import { useRef } from 'react';
import { gsap, useGSAP } from './gsap';
import { REVEAL_PRESETS, REVEAL_START, type RevealPreset } from './presets';

interface UseRevealOptions {
  preset?: RevealPreset;
  /** CSS selector for staggered children, relative to the scoped ref. */
  childSelector?: string;
  /** Override the ScrollTrigger start position. */
  start?: string;
  /** Re-run when these change (e.g. async data loaded). */
  deps?: unknown[];
}

/**
 * Returns a ref to attach to a container. On scroll into view, animates the
 * container (or its matching children) from the preset's `from` vars.
 * Respects prefers-reduced-motion: content appears instantly, no transforms.
 * Note: `preset` and `start` are read at mount; pass `deps` to re-run on data changes.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(
  options: UseRevealOptions = {},
) {
  const { preset = 'fadeUp', childSelector, start = REVEAL_START, deps = [] } = options;
  const ref = useRef<T>(null);

  useGSAP(
    () => {
      const config = REVEAL_PRESETS[preset];
      // A leading combinator (`> *`, `+ x`, `~ y`) is invalid for
      // querySelectorAll on its own; scope it explicitly with `:scope`.
      const scopedSelector =
        childSelector && /^\s*[>+~]/.test(childSelector)
          ? `:scope ${childSelector.trim()}`
          : childSelector;
      const targets = scopedSelector
        ? gsap.utils.toArray<HTMLElement>(scopedSelector, ref.current ?? undefined)
        : ref.current;
      if (!targets || (Array.isArray(targets) && targets.length === 0)) return;

      const mm = gsap.matchMedia();

      // Motion branch
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from(targets, {
          ...config.from,
          duration: config.duration,
          ease: config.ease,
          stagger: config.stagger,
          scrollTrigger: { trigger: ref.current!, start, once: true },
        });
      });

      // Reduced-motion branch: ensure visible, no animation.
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set(targets, { opacity: 1, y: 0, scale: 1, clearProps: 'transform' });
      });

      return () => mm.revert();
    },
    { scope: ref, dependencies: deps, revertOnUpdate: deps.length > 0 },
  );

  return ref;
}
