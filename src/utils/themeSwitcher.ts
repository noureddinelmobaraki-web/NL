import type { Theme } from './userPrefs';

export function applyTheme(_next?: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (root.getAttribute('data-theme') !== 'midnight') {
    root.setAttribute('data-theme', 'midnight');
  }
}

export function withViewTransition(fn: () => void) {
  if (typeof document.startViewTransition !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    fn();
    return;
  }
  document.startViewTransition(fn);
}
