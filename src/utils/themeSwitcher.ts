import type { Theme } from './userPrefs';

export function applyTheme(_next?: Theme): void {
  if (typeof document === 'undefined') return;
  try {
    const root = document.documentElement;
    if (root.getAttribute('data-theme') !== 'midnight') {
      root.setAttribute('data-theme', 'midnight');
    }
  } catch {
    // Ignore DOM write errors in restricted contexts.
  }
}

export function withViewTransition(fn: () => void): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    fn();
    return;
  }

  let reducedMotion = false;
  try {
    reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    reducedMotion = false;
  }

  if (typeof document.startViewTransition !== 'function' || reducedMotion) {
    fn();
    return;
  }

  try {
    document.startViewTransition(fn);
  } catch {
    fn();
  }
}
