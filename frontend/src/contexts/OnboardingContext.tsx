import { createContext, useContext, useState, useCallback, useRef, ReactNode } from 'react';

type Phase = 'idle' | 'welcome' | 'tour' | 'celebrating';

interface OnboardingValue {
  phase: Phase;
  tourStep: number;
  totalSteps: number;
  startWelcome: (userId: string) => void;
  startTour: (userId: string) => void;
  dismissWelcome: () => void;
  nextStep: () => void;
  prevStep: () => void;
  skipAll: () => void;
}

const TOTAL_STEPS = 5;
const storageKey = (id: string) => `thesiscore_onboarding_${id}`;
const Ctx = createContext<OnboardingValue | null>(null);

export function isOnboardingDone(userId: string) {
  return !!localStorage.getItem(storageKey(userId));
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [tourStep, setTourStep] = useState(0);
  const stepRef = useRef(0);
  const uidRef = useRef<string | null>(null);

  const markDone = useCallback(() => {
    if (uidRef.current) localStorage.setItem(storageKey(uidRef.current), '1');
  }, []);

  const startWelcome = useCallback((uid: string) => {
    uidRef.current = uid;
    stepRef.current = 0;
    setTourStep(0);
    setPhase('welcome');
  }, []);

  const startTour = useCallback((uid: string) => {
    uidRef.current = uid;
    stepRef.current = 0;
    setTourStep(0);
    setPhase('tour');
  }, []);

  const dismissWelcome = useCallback(() => {
    setPhase('idle');
    setTimeout(() => {
      stepRef.current = 0;
      setTourStep(0);
      setPhase('tour');
    }, 350);
  }, []);

  const nextStep = useCallback(() => {
    if (stepRef.current >= TOTAL_STEPS - 1) {
      markDone();
      setPhase('celebrating');
      setTimeout(() => setPhase('idle'), 2800);
      return;
    }
    stepRef.current += 1;
    setTourStep(stepRef.current);
  }, [markDone]);

  const prevStep = useCallback(() => {
    stepRef.current = Math.max(0, stepRef.current - 1);
    setTourStep(stepRef.current);
  }, []);

  const skipAll = useCallback(() => {
    markDone();
    setPhase('idle');
  }, [markDone]);

  return (
    <Ctx.Provider value={{
      phase, tourStep, totalSteps: TOTAL_STEPS,
      startWelcome, startTour, dismissWelcome,
      nextStep, prevStep, skipAll,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useOnboarding() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useOnboarding must be inside OnboardingProvider');
  return ctx;
}
