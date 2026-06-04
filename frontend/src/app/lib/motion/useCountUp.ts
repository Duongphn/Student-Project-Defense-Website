// frontend/src/app/lib/motion/useCountUp.ts
import { useRef } from 'react';
import { gsap, useGSAP } from './gsap';
import { REVEAL_START } from './presets';

/**
 * Animates a number from 0 -> value when the element scrolls into view.
 * Attach the returned ref to the element whose textContent should count.
 * Respects prefers-reduced-motion (sets final value instantly).
 */
export function useCountUp(value: number, opts: { decimals?: number; suffix?: string } = {}) {
  const { decimals = 0, suffix = '' } = opts;
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      const obj = { n: 0 };
      const render = () => { el.textContent = obj.n.toFixed(decimals) + suffix; };

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.to(obj, {
          n: value, duration: 1.2, ease: 'power2.out', onUpdate: render,
          scrollTrigger: { trigger: el, start: REVEAL_START, once: true },
        });
      });
      mm.add('(prefers-reduced-motion: reduce)', () => {
        obj.n = value; render();
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [value, decimals, suffix], revertOnUpdate: true },
  );

  return ref;
}
