/**
 * Conservative keep-alive interval (10 minutes).
 * Pauses completely while the tab is hidden to minimize Supabase Free Tier egress.
 *
 * Uses dynamic `import('./supabase')` inside `ping()` so importing `startKeepAlive` /
 * `stopKeepAlive` in `AuthContext` never leaks `@supabase/supabase-js` into the
 * initial anonymous boot bundle.
 */
const KEEPALIVE_INTERVAL_MS = 10 * 60 * 1000;

let intervalId: ReturnType<typeof setInterval> | null = null;
let visibilityHandler: (() => void) | null = null;
let active = false;

/** Sends a lightweight SELECT to keep the Supabase connection alive only while visible. */
async function ping(): Promise<void> {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  try {
    const { supabase } = await import('./supabase');
    await supabase.from('profiles').select('id').limit(1).maybeSingle();
  } catch {
    // Silently ignore — keep-alive failures are non-critical
  }
}

function scheduleInterval(): void {
  if (intervalId !== null) return;
  intervalId = setInterval(() => {
    void ping();
  }, KEEPALIVE_INTERVAL_MS);
}

function clearScheduledInterval(): void {
  if (intervalId === null) return;
  clearInterval(intervalId);
  intervalId = null;
}

/**
 * Start the keep-alive loop. Call this once when the user is authenticated.
 * Automatically pauses while the document is hidden and stops when `stopKeepAlive()` is called.
 */
export function startKeepAlive(): void {
  if (active) return;
  active = true;

  if (typeof document === 'undefined' || document.visibilityState === 'visible') {
    scheduleInterval();
  }

  if (typeof document !== 'undefined' && !visibilityHandler) {
    visibilityHandler = () => {
      if (!active) return;
      if (document.visibilityState === 'visible') {
        scheduleInterval();
      } else {
        clearScheduledInterval();
      }
    };
    document.addEventListener('visibilitychange', visibilityHandler);
  }
}

/**
 * Stop the keep-alive loop. Call this when the user signs out.
 */
export function stopKeepAlive(): void {
  active = false;
  clearScheduledInterval();
  if (typeof document !== 'undefined' && visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
  }
}
