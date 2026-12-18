// Session-only state — lost on tab close, kept on navigation/refresh
const SESSION_KEY = 'nl-session-v1';

interface NLSession {
  songsLoaded: boolean;        // songs.json was fetched this session
  hlsPreloaded: string[];      // URLs already preloaded this session  
  dominantColors: Record<string, string>; // imageUrl → rgb string cache
  lrcCache: Record<number, any[]>;       // songId → parsed LyricLine array
  durationCache: Record<number, number>;  // songId → duration in seconds
}

const SESSION_DEFAULTS: NLSession = {
  songsLoaded: false,
  hlsPreloaded: [],
  dominantColors: {},
  lrcCache: {},
  durationCache: {},
};

const SESSION_WRITE_DEBOUNCE_MS = 250;

let cachedSession: NLSession | null = null;
let lastWrittenRaw: string | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;
let lifecycleBound = false;

function isTestMode(): boolean {
  try {
    return import.meta.env?.MODE === 'test';
  } catch {
    return false;
  }
}

function flushSession(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!dirty || !cachedSession) return;
  dirty = false;
  try {
    const raw = JSON.stringify(cachedSession);
    sessionStorage.setItem(SESSION_KEY, raw);
    lastWrittenRaw = raw;
  } catch {}
}

function bindLifecycleFlush(): void {
  if (lifecycleBound || typeof window === 'undefined') return;
  lifecycleBound = true;
  window.addEventListener('pagehide', flushSession);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushSession();
    });
  }
}

export function loadSession(): NLSession {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (cachedSession !== null && raw === lastWrittenRaw) {
      return { ...cachedSession };
    }
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    dirty = false;
    const parsed: NLSession = raw
      ? { ...SESSION_DEFAULTS, ...JSON.parse(raw) }
      : { ...SESSION_DEFAULTS };
    cachedSession = parsed;
    lastWrittenRaw = raw;
    return { ...parsed };
  } catch {
    cachedSession = { ...SESSION_DEFAULTS };
    lastWrittenRaw = null;
    return { ...SESSION_DEFAULTS };
  }
}

export function saveSession(patch: Partial<NLSession>): void {
  try {
    const current = loadSession();
    cachedSession = { ...current, ...patch };
    dirty = true;
    if (isTestMode()) {
      flushSession();
      return;
    }
    bindLifecycleFlush();
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
    }
    flushTimer = setTimeout(flushSession, SESSION_WRITE_DEBOUNCE_MS);
  } catch {}
}
