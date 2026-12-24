/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useCallback } from 'react';
import { trackVisit } from '../utils/userPrefs';
import { isLowEndDevice, prefersReducedMotion } from '../utils/perf';

export function useAppBootEffects(_isMobile: boolean) {
  useEffect(() => {
    trackVisit();
    if (isLowEndDevice() || prefersReducedMotion()) {
      document.body.classList.add('low-perf');
    }
    // P1B-1: Removed global non-passive touchend listener (rely on CSS touch-action: manipulation)
  }, []);

  useEffect(() => {
    // PWA Standalone app mode detection
    const mq = window.matchMedia('(display-mode: standalone)');

    const checkStandalone = () => {
      const isStandalone = mq.matches || (window.navigator as any).standalone === true;
      document.body.classList.toggle('standalone-app', isStandalone);
    };

    checkStandalone();
    mq.addEventListener('change', checkStandalone);

    return () => mq.removeEventListener('change', checkStandalone);
  }, []);

  const scrollToSection = useCallback((id: string) => {
    let cancelled = false;
    const timerIds: ReturnType<typeof setTimeout>[] = [];

    const attempt = (tries: number) => {
      if (cancelled) return;
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (tries < 6) {
        const t = setTimeout(() => attempt(tries + 1), 150);
        timerIds.push(t);
      }
    };
    attempt(0);

    return () => {
      cancelled = true;
      timerIds.forEach(clearTimeout);
    };
  }, []);

  return { scrollToSection };
}
