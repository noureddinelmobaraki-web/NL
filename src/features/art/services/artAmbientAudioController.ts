import { nowPlayingBus } from '../../../audio/nowPlayingBus';
import { loadAlbums } from '../../liquid-glass/services/albums';

const STORAGE_KEY = 'nl_art_ambient_muted_v1';
const TARGET_VOLUME = 0.5;
const FADE_IN_MS = 900;
const FADE_OUT_MS = 500;
const START_DELAY_MS = 220;
const IDLE_TIMEOUT_MS = 300;
const MAX_CONSECUTIVE_ERRORS = 3;

const ACTIVE_USER_MUSIC_SOURCES = new Set<string>(['song', 'album']);

type IdleDeadlineLike = { didTimeout: boolean; timeRemaining: () => number };
type WindowWithIdleCallback = Window & {
  requestIdleCallback?: (
    cb: (deadline: IdleDeadlineLike) => void,
    options?: { timeout?: number },
  ) => number;
  cancelIdleCallback?: (id: number) => void;
};

function readPersistedMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedMuted(nextMuted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, nextMuted ? '1' : '0');
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

function isUserMusicActivelyPlaying(): boolean {
  const current = nowPlayingBus.get();
  return Boolean(
    current &&
      current.isPlaying &&
      ACTIVE_USER_MUSIC_SOURCES.has(current.source),
  );
}

/**
 * Isolated Art Lightbox Ambient Soundtrack Controller.
 *
 * Design guarantees:
 * - Single detached HTMLAudioElement (`preload = 'none'`, `crossOrigin = 'anonymous'`).
 * - Completely isolated from `audioManager`, `nowPlayingBus`, `MediaSession`, and Dynamic Island.
 * - Lazily extracts a flat `readonly string[]` of valid OG Album track URLs via `loadAlbums()`.
 * - O(1) Fisher-Yates Int32Array shuffle-bag with a recent-history guard preventing back-to-back repeats.
 * - Deferred startup (`220ms` + `requestIdleCallback`) so artwork image fetch & GPU decode always win.
 * - Cubic rAF fade-in (`900ms` -> `0.50`) and fade-out (`500ms` -> `0.00`) with full buffer reclamation.
 * - Monotonic `sessionToken` prevents race conditions during rapid open/close/mute transitions.
 */
class ArtAmbientAudioController {
  private audio: HTMLAudioElement | null = null;
  private trackUrls: readonly string[] | null = null;
  private catalogPromise: Promise<readonly string[]> | null = null;

  private shuffleBag: Int32Array | null = null;
  private bagCursor = 0;
  private recentHistory: number[] = [];

  private muted: boolean = readPersistedMuted();
  private sessionOpen = false;
  private sessionToken = 0;

  private fadeRafId: number | null = null;
  private delayTimerId: number | null = null;
  private idleCallbackId: number | null = null;

  private readonly listeners = new Set<() => void>();
  private unsubscribeNowPlaying: (() => void) | null = null;

  private getAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'none';
      el.crossOrigin = 'anonymous';
      el.loop = false;
      el.volume = 0;
      this.audio = el;
    }
    return this.audio;
  }

  private emit(): void {
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  private ensureNowPlayingGuard(): void {
    if (this.unsubscribeNowPlaying) return;
    this.unsubscribeNowPlaying = nowPlayingBus.subscribe(() => {
      if (!this.sessionOpen || this.muted) return;
      if (isUserMusicActivelyPlaying()) {
        // User started/resumed real music while viewing art — yield smoothly
        const token = ++this.sessionToken;
        this.cancelScheduledStart();
        this.fadeOutAndRelease(token);
      }
    });
  }

  private cancelScheduledStart(): void {
    if (this.delayTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.delayTimerId);
      this.delayTimerId = null;
    }
    if (this.idleCallbackId !== null && typeof window !== 'undefined') {
      const win = window as WindowWithIdleCallback;
      if (typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(this.idleCallbackId);
      }
      this.idleCallbackId = null;
    }
  }

  private cancelFade(): void {
    if (this.fadeRafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
  }

  private detachAudioHandlers(el: HTMLAudioElement): void {
    el.onended = null;
    el.onerror = null;
  }

  private releaseAudioBuffer(el: HTMLAudioElement): void {
    this.detachAudioHandlers(el);
    try {
      el.pause();
      el.volume = 0;
      el.removeAttribute('src');
      el.load();
    } catch {
      // Ignore browser media release quirks
    }
  }

  private animateVolume(
    el: HTMLAudioElement,
    from: number,
    to: number,
    durationMs: number,
    easing: (t: number) => number,
    expectedToken: number,
    onComplete?: () => void,
  ): void {
    this.cancelFade();

    const startVol = clampVolume(from);
    const endVol = clampVolume(to);

    if (
      durationMs <= 0 ||
      Math.abs(endVol - startVol) < 0.001 ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      try {
        el.volume = endVol;
      } catch {
        // ignore
      }
      if (expectedToken === this.sessionToken) {
        onComplete?.();
      }
      return;
    }

    const startTime =
      typeof performance !== 'undefined' ? performance.now() : Date.now();

    const step = (now: number) => {
      if (expectedToken !== this.sessionToken) {
        this.fadeRafId = null;
        return;
      }
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.min(1, elapsed / durationMs);
      const eased = easing(progress);
      const nextVol = clampVolume(startVol + (endVol - startVol) * eased);

      try {
        el.volume = nextVol;
      } catch {
        // ignore
      }

      if (progress < 1) {
        this.fadeRafId = window.requestAnimationFrame(step);
      } else {
        this.fadeRafId = null;
        if (expectedToken === this.sessionToken) {
          onComplete?.();
        }
      }
    };

    this.fadeRafId = window.requestAnimationFrame(step);
  }

  private fadeOutAndRelease(expectedToken: number): void {
    this.cancelFade();
    const el = this.audio;
    if (!el) return;

    this.detachAudioHandlers(el);

    if (el.paused || el.volume <= 0.001) {
      this.releaseAudioBuffer(el);
      return;
    }

    const currentVol = el.volume;
    this.animateVolume(
      el,
      currentVol,
      0,
      FADE_OUT_MS,
      easeInCubic,
      expectedToken,
      () => {
        if (expectedToken === this.sessionToken && this.audio) {
          this.releaseAudioBuffer(this.audio);
        }
      },
    );
  }

  private async ensureCatalog(): Promise<readonly string[]> {
    if (this.trackUrls && this.trackUrls.length > 0) {
      return this.trackUrls;
    }
    if (!this.catalogPromise) {
      this.catalogPromise = loadAlbums()
        .then((albums) => {
          const seen = new Set<string>();
          const urls: string[] = [];
          for (let i = 0; i < albums.length; i++) {
            const tracks = albums[i]?.tracks;
            if (!Array.isArray(tracks)) continue;
            for (let j = 0; j < tracks.length; j++) {
              const raw = tracks[j]?.url;
              if (typeof raw !== 'string') continue;
              const trimmed = raw.trim();
              if (trimmed.length > 0 && !seen.has(trimmed)) {
                seen.add(trimmed);
                urls.push(trimmed);
              }
            }
          }
          this.trackUrls = urls;
          this.initBag(urls.length);
          return urls;
        })
        .catch(() => {
          this.catalogPromise = null;
          return [] as readonly string[];
        });
    }
    return this.catalogPromise;
  }

  private initBag(count: number): void {
    if (count <= 0) {
      this.shuffleBag = null;
      this.bagCursor = 0;
      return;
    }
    const bag = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      bag[i] = i;
    }
    this.shuffleBag = bag;
    this.reshuffleBag();
  }

  private reshuffleBag(): void {
    const bag = this.shuffleBag;
    if (!bag) return;
    const n = bag.length;

    // In-place Fisher-Yates shuffle
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }

    // Prevent the start of the new cycle from colliding with recently played indices
    if (this.recentHistory.length > 0 && n > 1) {
      const recentSet = new Set(this.recentHistory);
      const backHalfStart = Math.floor(n / 2);
      const guardWindow = Math.min(this.recentHistory.length, backHalfStart);

      for (let i = 0; i < guardWindow; i++) {
        if (!recentSet.has(bag[i])) continue;
        for (let k = n - 1; k >= backHalfStart; k--) {
          if (!recentSet.has(bag[k])) {
            const tmp = bag[i];
            bag[i] = bag[k];
            bag[k] = tmp;
            break;
          }
        }
      }
    }

    this.bagCursor = 0;
  }

  private pickNextTrackUrl(): string | null {
    const urls = this.trackUrls;
    if (!urls || urls.length === 0) return null;

    if (!this.shuffleBag || this.shuffleBag.length !== urls.length) {
      this.initBag(urls.length);
    }
    if (!this.shuffleBag) return null;

    const n = this.shuffleBag.length;
    if (this.bagCursor >= n) {
      this.reshuffleBag();
    }

    const trackIndex = this.shuffleBag[this.bagCursor++];
    const historyCap =
      n <= 1 ? 0 : Math.max(1, Math.min(12, Math.floor(n / 3)));

    if (historyCap > 0) {
      this.recentHistory.push(trackIndex);
      if (this.recentHistory.length > historyCap) {
        this.recentHistory.shift();
      }
    }

    return urls[trackIndex] ?? null;
  }

  private async startTrack(
    expectedToken: number,
    consecutiveErrors: number,
  ): Promise<void> {
    if (
      expectedToken !== this.sessionToken ||
      !this.sessionOpen ||
      this.muted ||
      isUserMusicActivelyPlaying()
    ) {
      return;
    }

    const urls = await this.ensureCatalog();
    if (
      expectedToken !== this.sessionToken ||
      !this.sessionOpen ||
      this.muted ||
      isUserMusicActivelyPlaying() ||
      urls.length === 0
    ) {
      return;
    }

    const nextUrl = this.pickNextTrackUrl();
    if (!nextUrl) return;

    const el = this.getAudioElement();
    if (!el) return;

    this.cancelFade();
    this.detachAudioHandlers(el);

    el.onended = () => {
      if (
        expectedToken !== this.sessionToken ||
        !this.sessionOpen ||
        this.muted ||
        isUserMusicActivelyPlaying()
      ) {
        return;
      }
      void this.startTrack(expectedToken, 0);
    };

    el.onerror = () => {
      if (
        expectedToken !== this.sessionToken ||
        !this.sessionOpen ||
        this.muted
      ) {
        return;
      }
      if (consecutiveErrors + 1 < MAX_CONSECUTIVE_ERRORS) {
        void this.startTrack(expectedToken, consecutiveErrors + 1);
      } else {
        this.releaseAudioBuffer(el);
      }
    };

    try {
      el.pause();
      el.volume = 0;
      el.src = nextUrl;
      await el.play();
    } catch (err: unknown) {
      if (expectedToken !== this.sessionToken) return;
      const errName = (err as { name?: string } | null)?.name;
      if (errName === 'NotAllowedError' || errName === 'AbortError') {
        // Respect browser autoplay policy or superseded play calls without looping
        this.releaseAudioBuffer(el);
        return;
      }
      if (consecutiveErrors + 1 < MAX_CONSECUTIVE_ERRORS) {
        void this.startTrack(expectedToken, consecutiveErrors + 1);
      } else {
        this.releaseAudioBuffer(el);
      }
      return;
    }

    if (
      expectedToken !== this.sessionToken ||
      !this.sessionOpen ||
      this.muted ||
      isUserMusicActivelyPlaying()
    ) {
      this.releaseAudioBuffer(el);
      return;
    }

    this.animateVolume(
      el,
      0,
      TARGET_VOLUME,
      FADE_IN_MS,
      easeOutCubic,
      expectedToken,
    );
  }

  public openSession = (): void => {
    this.ensureNowPlayingGuard();
    this.sessionOpen = true;
    const token = ++this.sessionToken;
    this.cancelScheduledStart();
    this.cancelFade();

    // Ensure any previous session's audio (e.g. mid fade-out on rapid reopen) is cleanly released
    if (this.audio) {
      this.releaseAudioBuffer(this.audio);
    }

    // Respect persistent mute with zero network/CPU cost, and respect active user music
    if (this.muted || isUserMusicActivelyPlaying() || typeof window === 'undefined') {
      return;
    }

    // Defer startup so artwork image fetching & GPU decode get strict first priority
    this.delayTimerId = window.setTimeout(() => {
      this.delayTimerId = null;
      if (token !== this.sessionToken || !this.sessionOpen || this.muted) {
        return;
      }

      const win = window as WindowWithIdleCallback;
      if (typeof win.requestIdleCallback === 'function') {
        this.idleCallbackId = win.requestIdleCallback(
          () => {
            this.idleCallbackId = null;
            if (token !== this.sessionToken || !this.sessionOpen || this.muted) {
              return;
            }
            void this.startTrack(token, 0);
          },
          { timeout: IDLE_TIMEOUT_MS },
        );
      } else {
        void this.startTrack(token, 0);
      }
    }, START_DELAY_MS);
  };

  public closeSession = (): void => {
    this.sessionOpen = false;
    const token = ++this.sessionToken;
    this.cancelScheduledStart();
    this.fadeOutAndRelease(token);
  };

  public toggleMute = (): void => {
    const nextMuted = !this.muted;
    this.muted = nextMuted;
    writePersistedMuted(nextMuted);
    this.emit();

    const token = ++this.sessionToken;
    this.cancelScheduledStart();

    if (nextMuted) {
      this.fadeOutAndRelease(token);
      return;
    }

    if (this.sessionOpen && !isUserMusicActivelyPlaying()) {
      void this.startTrack(token, 0);
    }
  };

  public isMuted = (): boolean => {
    return this.muted;
  };

  public subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };
}

export const artAmbientAudioController = new ArtAmbientAudioController();
