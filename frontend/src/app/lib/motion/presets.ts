// frontend/src/app/lib/motion/presets.ts
// Named timing/from-vars so motion is consistent site-wide.
// Matches the existing feel: [0.22,1,0.36,1] -> "power3.out".

export type RevealPreset = 'fadeUp' | 'fadeIn' | 'stagger' | 'heroIntro';

interface FromVars {
  opacity?: number;
  y?: number;
  scale?: number;
}

interface RevealConfig {
  from: FromVars;
  duration: number;
  ease: string;
  stagger?: number;
}

export const REVEAL_PRESETS: Record<RevealPreset, RevealConfig> = {
  fadeUp:    { from: { opacity: 0, y: 24 }, duration: 0.6, ease: 'power3.out' },
  fadeIn:    { from: { opacity: 0 },        duration: 0.5, ease: 'power2.out' },
  stagger:   { from: { opacity: 0, y: 18 }, duration: 0.5, ease: 'power3.out', stagger: 0.08 },
  heroIntro: { from: { opacity: 0, y: 28 }, duration: 0.7, ease: 'power3.out', stagger: 0.1 },
};

// ScrollTrigger start position used by reveals (element 85% into viewport).
export const REVEAL_START = 'top 85%';
