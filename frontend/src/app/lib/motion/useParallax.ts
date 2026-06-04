// frontend/src/app/lib/motion/useParallax.ts
import { useRef } from 'react';
import { gsap, useGSAP } from './gsap';

/**
 * Attach the returned ref to a decorative element. As the page scrolls,
 * the element translates vertically by `distance` px (scrubbed).
 * Purely decorative — disabled under prefers-reduced-motion.
 */
export function useParallax<T extends HTMLElement = HTMLDivElement>(distance = 60) {
  const ref = useRef<T>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.to(el, {
          y: distance,
          ease: 'none',
          scrollTrigger: {
            trigger: el.parentElement ?? el,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        });
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [distance], revertOnUpdate: true },
  );

  return ref;
}
