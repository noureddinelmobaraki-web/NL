import {
  cancelLuminousFlash,
  getLuminousFlashSnapshot,
} from '../transitions/luminousFlash';

export const DEFAULT_VIEW_TRANSITION_TIMEOUT_MS = 450;

export const LIGHTWEIGHT_VIEW_TRANSITION_ROUTES: ReadonlySet<string> = new Set([
  'home',
  'poetry',
  'magazines',
  'manga',
  'accounts',
  'portrait',
  'quran',
  'songs',
  'drawings',
  'mebit',
  'lens',
  'contact',
  'mood',
]);

export interface NavigateWithTransitionOptions {
  targetRoute?: string;
  timeoutMs?: number;
}

interface ActiveViewTransition {
  skipTransition?: () => void;
  finished?: Promise<unknown>;
}

let activeTransition: ActiveViewTransition | null = null;
let timeoutId: number | null = null;

function clearPendingTimer(): void {
  if (timeoutId !== null && typeof window !== 'undefined') {
    window.clearTimeout(timeoutId);
  }
  timeoutId = null;
}

function normalizeRouteKey(route?: string): string {
  if (!route) return '';
  const cleaned = route.trim().replace(/^\/+/, '').split(/[?#]/)[0] ?? '';
  const head = cleaned.split('/')[0] ?? '';
  return head.toLowerCase();
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function isLuminousFlashActive(): boolean {
  return getLuminousFlashSnapshot().phase !== 'idle';
}

export function canUseViewTransition(targetRoute?: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof document.startViewTransition !== 'function') return false;
  if (prefersReducedMotion()) return false;
  if (document.documentElement.getAttribute('data-nl-glass-tier') === 'lite') return false;
  if (isLuminousFlashActive()) return false;
  const key = normalizeRouteKey(targetRoute);
  return key.length > 0 && LIGHTWEIGHT_VIEW_TRANSITION_ROUTES.has(key);
}

export function cancelPendingTransition(): void {
  clearPendingTimer();
  const current = activeTransition;
  activeTransition = null;
  if (current && typeof current.skipTransition === 'function') {
    try {
      current.skipTransition();
    } catch {
      // Transition already finished or skipped
    }
  }
}

export function navigateWithTransition(
  fn: () => void | Promise<void>,
  opts?: NavigateWithTransitionOptions,
): void {
  cancelPendingTransition();

  if (!canUseViewTransition(opts?.targetRoute)) {
    void fn();
    return;
  }

  const timeoutMs =
    typeof opts?.timeoutMs === 'number' && opts.timeoutMs > 0
      ? opts.timeoutMs
      : DEFAULT_VIEW_TRANSITION_TIMEOUT_MS;

  try {
    const vt = document.startViewTransition(() => {
      const result = fn();
      if (isLuminousFlashActive()) {
        cancelLuminousFlash();
      }
      return result;
    }) as ActiveViewTransition;

    activeTransition = vt;
    timeoutId = window.setTimeout(() => {
      cancelPendingTransition();
    }, timeoutMs);

    if (vt?.finished && typeof vt.finished.finally === 'function') {
      void vt.finished
        .catch(() => {
          // Aborted or skipped transition
        })
        .finally(() => {
          if (activeTransition === vt) {
            clearPendingTimer();
            activeTransition = null;
          }
        });
    }
  } catch {
    cancelPendingTransition();
    void fn();
  }
}
