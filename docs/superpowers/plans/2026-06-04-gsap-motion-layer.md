# GSAP Motion Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a site-wide GSAP motion layer (scroll reveals, stagger, hero intro, count-up) without changing existing layout, colors, or component structure.

**Architecture:** Approach A — a reusable foundation in `frontend/src/app/lib/motion/` (single GSAP registration point, named presets, a `useReveal` hook, and a `<Reveal>` wrapper), wired into the app shell once, then applied progressively page-by-page. GSAP coexists with the existing Framer Motion; nothing Framer-based is rewritten. Accessibility (`prefers-reduced-motion`) and transform/opacity-only performance are baked into the foundation.

**Tech Stack:** React + Vite + TypeScript, `gsap`, `@gsap/react` (`useGSAP`), `ScrollTrigger`.

**Verification note:** Animations are verified manually by running the dev server (`cd frontend && npm run dev`) and observing behavior — there are no automated animation tests (per the spec). Each phase ends with a build check (`npm run build`) and a commit.

**Branch:** `feat/gsap-motion` (already created from `master`; spec already committed).

---

## File Structure

| File | Responsibility | Phase |
|------|----------------|-------|
| `frontend/src/app/lib/motion/gsap.ts` | Single GSAP + plugin registration point | 1 |
| `frontend/src/app/lib/motion/presets.ts` | Named tween configs (eases, durations, stagger) | 1 |
| `frontend/src/app/lib/motion/useReveal.ts` | `useGSAP` scroll-reveal hook with reduced-motion + cleanup | 1 |
| `frontend/src/app/lib/motion/Reveal.tsx` | Declarative wrapper over `useReveal` | 1 |
| `frontend/src/app/lib/motion/useCountUp.ts` | Count-up-on-scroll hook for numbers | 1 |
| `frontend/src/app/lib/motion/useParallax.ts` | Scrub-linked parallax for decorative elements | 1 |
| `frontend/src/app/lib/motion/index.ts` | Barrel export | 1 |
| `frontend/src/app/App.tsx` | Global `ScrollTrigger.refresh()` on page change | 1 |
| `frontend/package.json` | Add `gsap`, `@gsap/react` deps | 1 |
| `frontend/src/app/components/HomePage.tsx` | Reference application | 1 |
| Marketing pages | Pricing, Login, Register | 2 |
| App pages | Dashboard, Upload, AIAnalysis, QASimulator, English, Profile, SessionDetail | 3 |
| Admin pages | AdminOverview, AdminUsers, AdminDocuments, AdminFeedback, AdminSystem | 4 |

---

## Phase 1 — Foundation + Global Setup + HomePage reference

### Task 1: Install GSAP dependencies

**Files:**
- Modify: `frontend/package.json`

- [ ] **Step 1: Install packages**

```bash
cd frontend && npm install gsap @gsap/react
```

- [ ] **Step 2: Verify they were added**

Run: `cd frontend && node -e "require('gsap'); require('@gsap/react'); console.log('ok')"`
Expected: prints `ok`. Confirm `gsap` and `@gsap/react` now appear under `dependencies` in `frontend/package.json`.

- [ ] **Step 3: Commit**

```bash
git add frontend/package.json frontend/package-lock.json
git commit -m "build(motion): add gsap and @gsap/react dependencies"
```

---

### Task 2: GSAP registration entry point

**Files:**
- Create: `frontend/src/app/lib/motion/gsap.ts`

- [ ] **Step 1: Create the single registration module**

```ts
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
```

- [ ] **Step 2: Type-check passes**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors referencing `gsap.ts`.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/lib/motion/gsap.ts
git commit -m "feat(motion): add single gsap registration entry point"
```

---

### Task 3: Motion presets

**Files:**
- Create: `frontend/src/app/lib/motion/presets.ts`

- [ ] **Step 1: Define named presets**

```ts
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

// ScrollTrigger start position used by reveals (element 80% into viewport).
export const REVEAL_START = 'top 85%';
```

- [ ] **Step 2: Type-check passes**

Run: `cd frontend && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/lib/motion/presets.ts
git commit -m "feat(motion): add named reveal presets"
```

---

### Task 4: useReveal hook

**Files:**
- Create: `frontend/src/app/lib/motion/useReveal.ts`

- [ ] **Step 1: Implement the scroll-reveal hook**

```ts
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
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(
  options: UseRevealOptions = {},
) {
  const { preset = 'fadeUp', childSelector, start = REVEAL_START, deps = [] } = options;
  const ref = useRef<T>(null);

  useGSAP(
    () => {
      const config = REVEAL_PRESETS[preset];
      const targets = childSelector
        ? gsap.utils.toArray<HTMLElement>(childSelector)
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
    { scope: ref, dependencies: deps },
  );

  return ref;
}
```

- [ ] **Step 2: Type-check passes**

Run: `cd frontend && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/lib/motion/useReveal.ts
git commit -m "feat(motion): add useReveal scroll hook with reduced-motion support"
```

---

### Task 5: Reveal wrapper component

**Files:**
- Create: `frontend/src/app/lib/motion/Reveal.tsx`

- [ ] **Step 1: Implement the declarative wrapper**

```tsx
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
```

- [ ] **Step 2: Type-check passes**

Run: `cd frontend && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/lib/motion/Reveal.tsx
git commit -m "feat(motion): add declarative Reveal wrapper"
```

---

### Task 6: useCountUp hook

**Files:**
- Create: `frontend/src/app/lib/motion/useCountUp.ts`

- [ ] **Step 1: Implement count-up-on-scroll**

```ts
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
    { scope: ref, dependencies: [value] },
  );

  return ref;
}
```

- [ ] **Step 2: Type-check passes**

Run: `cd frontend && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/lib/motion/useCountUp.ts
git commit -m "feat(motion): add useCountUp scroll hook"
```

---

### Task 6b: useParallax hook

**Files:**
- Create: `frontend/src/app/lib/motion/useParallax.ts`

For the marketing "light parallax on hero blobs" requirement. Decorative-only: scrub-links a small Y translation to scroll. Disabled under reduced-motion.

- [ ] **Step 1: Implement the parallax hook**

```ts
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
    { scope: ref, dependencies: [distance] },
  );

  return ref;
}
```

- [ ] **Step 2: Type-check passes**

Run: `cd frontend && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/lib/motion/useParallax.ts
git commit -m "feat(motion): add useParallax scrub hook"
```

---

### Task 7: Barrel export

**Files:**
- Create: `frontend/src/app/lib/motion/index.ts`

- [ ] **Step 1: Create the barrel**

```ts
// frontend/src/app/lib/motion/index.ts
export { gsap, ScrollTrigger, useGSAP } from './gsap';
export { REVEAL_PRESETS, REVEAL_START, type RevealPreset } from './presets';
export { useReveal } from './useReveal';
export { Reveal } from './Reveal';
export { useCountUp } from './useCountUp';
export { useParallax } from './useParallax';
```

- [ ] **Step 2: Type-check passes**

Run: `cd frontend && npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/lib/motion/index.ts
git commit -m "feat(motion): add motion barrel export"
```

---

### Task 8: Global ScrollTrigger refresh on navigation

**Files:**
- Modify: `frontend/src/app/App.tsx` (the `useEffect(() => { window.scrollTo(0, 0); }, [visiblePage])` block)

**Why:** The custom router swaps pages without remounting the tree, so ScrollTrigger positions go stale. Refresh after the scroll reset.

- [ ] **Step 1: Add the import** at the top of `App.tsx`, after the existing imports:

```ts
import { ScrollTrigger } from '@/app/lib/motion';
```

- [ ] **Step 2: Replace the scroll-reset effect**

Find:

```ts
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [visiblePage]);
```

Replace with:

```ts
  useEffect(() => {
    window.scrollTo(0, 0);
    // Page swapped without remount — recalc trigger positions next frame.
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [visiblePage]);
```

- [ ] **Step 3: Type-check + build**

Run: `cd frontend && npx tsc --noEmit && npm run build`
Expected: build succeeds.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/App.tsx
git commit -m "feat(motion): refresh ScrollTrigger on page navigation"
```

---

### Task 9: Apply motion to HomePage (reference implementation)

**Files:**
- Modify: `frontend/src/app/components/HomePage.tsx`

This is the pattern every later page copies. HomePage currently uses one Framer `motion.div` for the hero — leave that intact; add GSAP reveals to the sections **below** the hero, and a stagger on the skill/feature cards.

- [ ] **Step 1: Add the import** near the top of `HomePage.tsx`, after the existing imports:

```ts
import { Reveal } from '@/app/lib/motion';
```

- [ ] **Step 2: Wrap each below-the-fold `<section>`** (every section after the HERO section) in a `Reveal`. For a plain content section, change:

```tsx
<section style={{ /* existing styles */ }}>
  {/* contents */}
</section>
```

to:

```tsx
<Reveal as="section" preset="fadeUp" style={{ /* existing styles */ }}>
  {/* contents */}
</Reveal>
```

Apply this to each non-hero top-level `<section>` in the file. Do **not** wrap the HERO section (it keeps its Framer intro).

- [ ] **Step 3: Stagger the card grids.** For any grid/list of cards (e.g. the skills cards and feature cards), wrap the grid container with a stagger reveal targeting its children:

```tsx
<Reveal preset="stagger" childSelector="> *" style={{ /* existing grid styles, e.g. display:grid */ }}>
  {/* card elements */}
</Reveal>
```

Keep the existing grid styles on the `Reveal` (it renders a real `div`). The `childSelector="> *"` staggers the direct card children.

- [ ] **Step 3b: Light parallax on hero blobs (optional polish).** The hero renders decorative blobs via the `blob(...)` helper with `className="tc-float"`. Give a couple of them gentle scroll parallax. Add `import { useParallax } from '@/app/lib/motion';`, then inside the component create refs (`const blobA = useParallax(50); const blobB = useParallax(-40);`) and attach to two blob `<div>`s via `ref={blobA}` / `ref={blobB}` (keep their existing `className`/`style`). Negative distance moves opposite. Keep it subtle — these are background decoration, not content.

- [ ] **Step 4: Verify in the browser**

Run: `cd frontend && npm run dev`
Then open the app at the dev URL and check:
- Hero animates in (Framer, unchanged).
- Hero blobs drift gently as you scroll (parallax).
- Scrolling down: each section fades/slides up once as it enters view.
- Card grids stagger in.
- No console errors.

- [ ] **Step 5: Verify reduced-motion**

In Chrome DevTools → Rendering → "Emulate CSS prefers-reduced-motion: reduce", reload, scroll: all content is visible immediately with no transform animation.

- [ ] **Step 6: Build check**

Run: `cd frontend && npm run build`
Expected: build succeeds.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/components/HomePage.tsx
git commit -m "feat(motion): apply scroll reveals to HomePage"
```

---

## Phase 2 — Marketing pages

For each page below, apply the **same pattern as HomePage Task 9**: import `Reveal`, wrap below-the-fold sections in `<Reveal as="section" preset="fadeUp">`, and stagger card/feature grids with `<Reveal preset="stagger" childSelector="> *">`. Leave any existing hero/Framer intro untouched.

### Task 10: PricingPage

**Files:**
- Modify: `frontend/src/app/components/PricingPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the pricing-tier cards container in `<Reveal preset="stagger" childSelector="> *">` (keep existing grid styles).
- [ ] **Step 3:** Wrap any FAQ / comparison sections below the fold in `<Reveal as="section" preset="fadeUp">`.
- [ ] **Step 4: Verify** — `cd frontend && npm run dev`, scroll Pricing: tiers stagger in, sections reveal, reduced-motion shows all instantly, no console errors.
- [ ] **Step 5: Build** — `cd frontend && npm run build` succeeds.
- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/PricingPage.tsx
git commit -m "feat(motion): apply scroll reveals to PricingPage"
```

### Task 11: LoginPage

**Files:**
- Modify: `frontend/src/app/components/LoginPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the login card/form block in `<Reveal preset="fadeUp">` (single reveal — auth pages are short, above the fold). If there is a side/marketing panel, wrap it separately in `<Reveal preset="fadeIn">`.
- [ ] **Step 3: Verify** — `npm run dev`, load `/login`: card fades up on mount, reduced-motion instant, no console errors, form still submits.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/LoginPage.tsx
git commit -m "feat(motion): apply reveal to LoginPage"
```

### Task 12: RegisterPage

**Files:**
- Modify: `frontend/src/app/components/RegisterPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the register card/form block in `<Reveal preset="fadeUp">`; wrap any benefits/side list in `<Reveal preset="stagger" childSelector="> *">`.
- [ ] **Step 3: Verify** — `npm run dev`, load `/register`: card reveals, list staggers, reduced-motion instant, registration still works.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/RegisterPage.tsx
git commit -m "feat(motion): apply reveal to RegisterPage"
```

---

## Phase 3 — App pages

Same pattern, **app intensity**: scroll-reveal + stagger on lists/cards, count-up on score/stat numbers. **No pinning/scrub.** For numbers, use `useCountUp`.

### Task 13: Dashboard

**Files:**
- Modify: `frontend/src/app/components/Dashboard.tsx`

- [ ] **Step 1:** `import { Reveal, useCountUp } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the stat-card row and any session/list grids in `<Reveal preset="stagger" childSelector="> *">` (keep existing styles), passing `deps={[/* the async data array */]}` so reveals re-run after data loads.
- [ ] **Step 3:** For each headline numeric stat, render the number in a `<span ref={useCountUp(value)} />`. Example: replace `<span>{score}</span>` with a small local component that calls `const ref = useCountUp(score); return <span ref={ref}>0</span>;` (hooks must be called at component top level — if multiple stats, create one tiny `CountUp` component: `function CountUp({ value }: { value: number }) { const ref = useCountUp(value); return <span ref={ref}>0</span>; }` and use `<CountUp value={score} />`).
- [ ] **Step 4: Verify** — `npm run dev`, load `/dashboard`: cards stagger after data loads, numbers count up once on view, reduced-motion shows final numbers instantly, no console errors.
- [ ] **Step 5: Build** — `npm run build` succeeds.
- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/Dashboard.tsx
git commit -m "feat(motion): apply reveals and count-up to Dashboard"
```

### Task 14: UploadPage

**Files:**
- Modify: `frontend/src/app/components/UploadPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the main upload card/steps section in `<Reveal preset="fadeUp">`; stagger any multi-step or tips list with `<Reveal preset="stagger" childSelector="> *">`.
- [ ] **Step 3: Verify** — `npm run dev`, load `/upload`: reveals fire, upload still works, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/UploadPage.tsx
git commit -m "feat(motion): apply reveals to UploadPage"
```

### Task 15: AIAnalysisPage

**Files:**
- Modify: `frontend/src/app/components/AIAnalysisPage.tsx`

- [ ] **Step 1:** `import { Reveal, useCountUp } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap each result/score section in `<Reveal as="section" preset="fadeUp" deps={[/* analysis data */]}>`; stagger the per-skill breakdown cards with `<Reveal preset="stagger" childSelector="> *">`.
- [ ] **Step 3:** Use the `CountUp` component pattern (from Task 13 Step 3) for score numbers.
- [ ] **Step 4: Verify** — `npm run dev`, open an analysis result: sections reveal, scores count up, reduced-motion instant, no console errors.
- [ ] **Step 5: Build** — `npm run build` succeeds.
- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/AIAnalysisPage.tsx
git commit -m "feat(motion): apply reveals and count-up to AIAnalysisPage"
```

### Task 16: QASimulatorPage

**Files:**
- Modify: `frontend/src/app/components/QASimulatorPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the intro/instructions block in `<Reveal preset="fadeUp">`; stagger any question/answer list with `<Reveal preset="stagger" childSelector="> *" deps={[/* questions */]}>`.
- [ ] **Step 3: Verify** — `npm run dev`, open `/qa`: reveals fire, simulator interaction still works, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/QASimulatorPage.tsx
git commit -m "feat(motion): apply reveals to QASimulatorPage"
```

### Task 17: EnglishLearningPage

**Files:**
- Modify: `frontend/src/app/components/EnglishLearningPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap below-the-fold sections in `<Reveal as="section" preset="fadeUp">`; stagger lesson/exercise card grids with `<Reveal preset="stagger" childSelector="> *">`.
- [ ] **Step 3: Verify** — `npm run dev`, open `/english`: reveals fire, content works, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/EnglishLearningPage.tsx
git commit -m "feat(motion): apply reveals to EnglishLearningPage"
```

### Task 18: ProfilePage

**Files:**
- Modify: `frontend/src/app/components/ProfilePage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the profile sections (info card, settings, history) each in `<Reveal as="section" preset="fadeUp">`; stagger any history/stat list with `<Reveal preset="stagger" childSelector="> *" deps={[/* data */]}>`.
- [ ] **Step 3: Verify** — `npm run dev`, open `/profile`: reveals fire, save still works, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/ProfilePage.tsx
git commit -m "feat(motion): apply reveals to ProfilePage"
```

### Task 19: SessionDetailPage

**Files:**
- Modify: `frontend/src/app/components/SessionDetailPage.tsx`

- [ ] **Step 1:** `import { Reveal, useCountUp } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap each result/section block in `<Reveal as="section" preset="fadeUp" deps={[/* session data */]}>`; stagger per-skill cards with `<Reveal preset="stagger" childSelector="> *">`; use the `CountUp` component for score numbers.
- [ ] **Step 3: Verify** — `npm run dev`, open a session detail: sections reveal, scores count up, file analyze/add/replace still work, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/SessionDetailPage.tsx
git commit -m "feat(motion): apply reveals and count-up to SessionDetailPage"
```

---

## Phase 4 — Admin pages

**Lightest touch:** stagger on table/card mount only. No section reveals, no count-up. Pass `deps` with the loaded data so the stagger runs after rows arrive.

### Task 20: AdminOverviewPage

**Files:**
- Modify: `frontend/src/app/components/AdminOverviewPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the overview stat/summary card grid in `<Reveal preset="stagger" childSelector="> *" deps={[/* data */]}>` (keep existing grid styles).
- [ ] **Step 3: Verify** — `npm run dev`, open `/admin`: cards stagger once after load, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/AdminOverviewPage.tsx
git commit -m "feat(motion): stagger admin overview cards"
```

### Task 21: AdminUsersPage

**Files:**
- Modify: `frontend/src/app/components/AdminUsersPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the users table body / card list container in `<Reveal preset="stagger" childSelector="> *" deps={[/* users */]}>`. If staggering `<tr>` rows breaks table layout, instead wrap the whole table card in a single `<Reveal preset="fadeUp">`.
- [ ] **Step 3: Verify** — `npm run dev`, open admin users: list staggers (or card fades) after load, lock-user action still works, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/AdminUsersPage.tsx
git commit -m "feat(motion): stagger admin users list"
```

### Task 22: AdminDocumentsPage

**Files:**
- Modify: `frontend/src/app/components/AdminDocumentsPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the documents list/grid in `<Reveal preset="stagger" childSelector="> *" deps={[/* docs */]}>` (fall back to single `fadeUp` on the card if rows are `<tr>`).
- [ ] **Step 3: Verify** — `npm run dev`, open admin documents: list staggers/fades after load, actions still work, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/AdminDocumentsPage.tsx
git commit -m "feat(motion): stagger admin documents list"
```

### Task 23: AdminFeedbackPage

**Files:**
- Modify: `frontend/src/app/components/AdminFeedbackPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the feedback list/grid in `<Reveal preset="stagger" childSelector="> *" deps={[/* feedback */]}>` (fall back to single `fadeUp` for table rows).
- [ ] **Step 3: Verify** — `npm run dev`, open admin feedback: list staggers/fades after load, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/AdminFeedbackPage.tsx
git commit -m "feat(motion): stagger admin feedback list"
```

### Task 24: AdminSystemPage

**Files:**
- Modify: `frontend/src/app/components/AdminSystemPage.tsx`

- [ ] **Step 1:** `import { Reveal } from '@/app/lib/motion';`
- [ ] **Step 2:** Wrap the system settings/metric card grid in `<Reveal preset="stagger" childSelector="> *" deps={[/* data */]}>`.
- [ ] **Step 3: Verify** — `npm run dev`, open admin system: cards stagger after load, settings still work, reduced-motion instant, no console errors.
- [ ] **Step 4: Build** — `npm run build` succeeds.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/AdminSystemPage.tsx
git commit -m "feat(motion): stagger admin system cards"
```

---

## Final verification

- [ ] **Full build:** `cd frontend && npm run build` succeeds.
- [ ] **Smoke test each route** with the dev server: home, pricing, login, register, dashboard, upload, analysis, qa, english, profile, session, admin — reveals fire on scroll/mount, navigation between pages re-triggers reveals correctly (ScrollTrigger.refresh), no console errors.
- [ ] **Reduced-motion pass:** with `prefers-reduced-motion: reduce` emulated, every page shows content instantly with no transform animation.
- [ ] **Re-index GitNexus** (project convention): the post-commit hook runs `npx gitnexus analyze`; if it didn't, run it manually.

## Notes for the implementer

- **Never import `gsap` or `ScrollTrigger` directly from the `gsap` package** in page code — always import from `@/app/lib/motion`. This guarantees single registration.
- **`useGSAP` handles cleanup** via the scoped ref; do not add manual `ScrollTrigger.kill()` calls in pages.
- **`deps`** matters for any list rendered from async data — without it, the reveal runs before the rows exist and nothing animates. Pass the data array.
- **Hooks at top level only:** `useCountUp` must be called from a component body, hence the tiny `CountUp` wrapper component when there are several numbers.
- If a stagger on table `<tr>` elements looks wrong, fall back to a single `fadeUp` on the surrounding card — noted per admin task.
