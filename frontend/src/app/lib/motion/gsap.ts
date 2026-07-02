// frontend/src/app/lib/motion/gsap.ts
// Single point of GSAP setup. Every other module imports gsap/ScrollTrigger
// FROM HERE so plugins are registered exactly once.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

// Global defaults — keep transform/opacity only, consistent easing.
gsap.defaults({ ease: 'power3.out', duration: 0.6 });

export { gsap, ScrollTrigger, useGSAP };
