// frontend/src/app/lib/motion/useReveal.ts
import { useRef } from 'react';
import { gsap, ScrollTrigger, useGSAP } from './gsap';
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
 *
 * Robustness: the reveal tween uses `overwrite` and clears its inline styles
 * on completion, and each re-run (e.g. when `deps` change after data loads)
 * tears down the previous matchMedia first. An element is therefore only ever
 * hidden while actively waiting to reveal — it can't get stuck half-faded.
 * Note: `preset` and `start` are read at mount; pass `deps` to re-run on data changes.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(
  options: UseRevealOptions = {},
) {
  const { preset = 'fadeUp', childSelector, start = REVEAL_START, deps = [] } = options;
  const ref = useRef<T>(null);
  const mmRef = useRef<gsap.MatchMedia | null>(null);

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

      // Tear down a previous run (deps changed) before starting a new one, so
      // old ScrollTriggers don't accumulate and no half-finished tween lingers.
      mmRef.current?.revert();
      const mm = gsap.matchMedia();
      mmRef.current = mm;

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Hide first, then reveal on scroll-in. The reveal clears its inline
        // styles when done, so a completed element carries no leftover opacity.
        gsap.set(targets, config.from);
        const reveal = () =>
          gsap.to(targets, {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: config.duration,
            ease: config.ease,
            stagger: config.stagger,
            overwrite: 'auto',
            clearProps: 'opacity,transform',
          });
        ScrollTrigger.create({ trigger: ref.current!, start, once: true, onEnter: reveal });
      });

      // Reduced-motion branch: ensure visible, no animation.
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set(targets, { clearProps: 'opacity,transform' });
      });

      return () => mm.revert();
    },
    { scope: ref, dependencies: deps },
  );

  return ref;
}
