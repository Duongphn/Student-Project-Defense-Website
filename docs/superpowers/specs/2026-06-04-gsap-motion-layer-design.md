# GSAP Motion Layer — Design Spec

**Date:** 2026-06-04
**Branch:** `feat/gsap-motion` (from `master`)
**Status:** Approved design, ready for implementation plan

## Goal

Add a site-wide **GSAP motion layer** to the Student Project Defense Website. Motion only — **no changes to existing layout, colors, typography, or component structure**. Moderate intensity across the whole site. GSAP coexists with the existing Framer Motion setup; nothing currently using Framer is rewritten.

## Non-Goals (YAGNI)

- No visual redesign (colors/fonts/layout stay as-is).
- No migration of existing Framer Motion animations to GSAP.
- No unit tests for animations.
- No pinning/scrub/heavy parallax on app or admin surfaces.
- No new routing or state architecture.

## Context

- **Stack:** React + Vite + TypeScript, MUI + Radix, Tailwind, design system in `frontend/src/app/components/thesiscore/` (`tokens.ts`, `primitives.tsx`).
- **Routing:** custom state-based router in `frontend/src/app/App.tsx` (`AppContent` tracks `browserPath`, renders via `ManualPageRenderer`). NOT react-router — page swaps do not remount the whole tree.
- **Existing motion:** Framer Motion (`motion` 12.x) via `AnimatePresence` for page transitions and component-level animation. Stays untouched.
- **Styling:** inline styles + CSS utility classes (`tc-float`, `tc-text-gradient`) in `frontend/src/styles/`.
- **GSAP:** not yet installed as an npm dependency (only the GSAP *skills* are installed locally).

## Architecture — Approach A: reusable foundation + progressive adoption

Build the motion layer once, apply page-by-page with a consistent vocabulary.

### Dependencies

- Add `gsap` and `@gsap/react` to `frontend/package.json`.

### New folder: `frontend/src/app/lib/motion/`

| File | Responsibility |
|------|----------------|
| `gsap.ts` | Single registration point. Imports `gsap` + `ScrollTrigger`, calls `gsap.registerPlugin(ScrollTrigger)` **once**, exports the configured `gsap` and `ScrollTrigger`. All other modules import GSAP from here — never register elsewhere. |
| `presets.ts` | Named tween configs so timing is consistent site-wide. Eases match the current feel (`[0.22,1,0.36,1]` → `"power3.out"`). Presets: `fadeUp`, `stagger`, `heroIntro`, `scrubParallax`, `countUp`. |
| `useReveal.ts` | `useGSAP`-based hook (from `@gsap/react`) animating a scoped ref on scroll via `ScrollTrigger`. Cleanup handled automatically by `useGSAP` scope. |
| `Reveal.tsx` | Thin declarative wrapper over `useReveal` for the common "fade/slide up on scroll into view" case: `<Reveal preset="fadeUp">…</Reveal>`. |

### Accessibility & performance (baked into the foundation)

- All animations run inside `gsap.matchMedia()` with a `(prefers-reduced-motion: reduce)` branch that **disables transforms** — content appears instantly, no motion.
- Animate **only `transform` and `opacity`** (no layout-thrashing properties), per GSAP performance guidance.
- Use `will-change` sparingly via GSAP defaults; let GSAP clean up inline styles after tweens.

### Global setup in the app shell (`App.tsx` / `AppContent`)

- One-time `ScrollTrigger` configuration.
- Call `ScrollTrigger.refresh()` after the custom router swaps pages, so triggers recalc positions (the tree doesn't remount on navigation).
- Framer's `AnimatePresence` page transition **stays as-is**. GSAP reveals live inside each page and key off scroll position, so they do not conflict with the route fade.

## Per-page application (moderate intensity)

Consistent vocabulary, not per-page reinvention:

- **Marketing (Home, Pricing, Login, Register):** hero intro timeline, scroll-reveal on sections, gentle stagger on feature/skill cards, light parallax on existing hero blobs.
- **App pages (Dashboard, Upload, AIAnalysis, QASimulator, English, Profile, SessionDetail):** scroll-reveal + stagger on lists/cards, count-up on score/stat numbers. No pinning/scrub — keep snappy.
- **Admin (AdminOverview, AdminUsers, AdminDocuments, AdminFeedback, AdminSystem):** lightest touch — stagger on table/card mount only.

## Delivery in phases

Each phase is its own commit on `feat/gsap-motion`, verifiable in isolation.

1. **Phase 1 — Foundation + reference:** install deps; build `lib/motion/`; wire global setup in `AppContent`; apply to **HomePage** as the reference implementation.
2. **Phase 2 — Marketing:** Pricing, Login, Register.
3. **Phase 3 — App pages:** Dashboard, Upload, AIAnalysis, QASimulator, English, Profile, SessionDetail.
4. **Phase 4 — Admin:** the five admin pages.

## Verification (per phase)

No automated animation tests. Manual verification by running the app:

- Reveals fire on scroll into view.
- `prefers-reduced-motion: reduce` shows content instantly (no transforms).
- No console errors; `ScrollTrigger` recalcs correctly after navigation.
- No layout shift introduced by the animations.
- Existing Framer Motion behavior unchanged.

## Risks

- **Double registration / multiple GSAP instances** — mitigated by the single `gsap.ts` entry point.
- **Stale ScrollTrigger positions** on the custom router — mitigated by `ScrollTrigger.refresh()` on navigation.
- **Bundle size** from running two animation libraries — accepted trade-off (coexistence chosen to avoid rewriting working code); GSAP core + ScrollTrigger is modest.
