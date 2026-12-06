import { useEffect, useRef } from 'react';
import type Hls from 'hls.js';
import type { ErrorData, Events } from 'hls.js';
import { getOrCreateHls, getHlsClass, evictHlsFromPool } from '../audio/hlsPool';

// ─── Preload exports (unchanged behavior) ─────────────────────────────────
const MAX_PRELOADED_URLS = 12;
const preloadedUrls = new Set<string>();
const preloadedQueue: string[] = [];

async function preloadFirstSegments(m3u8Url: string, targetSeconds = 4): Promise<void> {
  if (preloadedUrls.has(m3u8Url)) return;

  if (preloadedUrls.size >= MAX_PRELOADED_URLS) {
    const oldest = preloadedQueue.shift();
    if (oldest) {
      preloadedUrls.delete(oldest);
    }
  }
  preloadedUrls.add(m3u8Url);
  preloadedQueue.push(m3u8Url);
  try {
    const res = await fetch(m3u8Url, { cache: 'force-cache' });
    if (!res.ok) return;
    const text = await res.text();
    const baseUrl = m3u8Url.substring(0, m3u8Url.lastIndexOf('/') + 1);
    const lines = text.split('\n');
    let accumulated = 0, nextDuration = 0;
    const toFetch: string[] = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith('#EXTINF:')) nextDuration = parseFloat(line.slice(8)) || 4;
      else if (line && !line.startsWith('#')) {
        toFetch.push(line.startsWith('http') ? line : baseUrl + line);
        accumulated += nextDuration;
        if (accumulated >= targetSeconds) break;
      }
    }
    await Promise.all(
      toFetch.map((u) => fetch(u, { cache: 'force-cache' }).catch(() => {}))
    );
  } catch {/* swallow */}
}

export async function preloadAllSongs(urls: string[], targetSeconds = 4, batchSize = 2, batchDelay = 600) {
  const hlsUrls = urls.filter(u => u.includes('.m3u8'));
  for (let i = 0; i < hlsUrls.length; i += batchSize) {
    const batch = hlsUrls.slice(i, i + batchSize);
    await Promise.all(batch.map(url => preloadFirstSegments(url, targetSeconds)));
    if (i + batchSize < hlsUrls.length) await new Promise(r => setTimeout(r, batchDelay));
  }
}

export function preloadSong(url: string) {
  if (!url || !url.includes('.m3u8')) return;
  getOrCreateHls(url).catch(() => {});
}

// ─── Hook ────────────────────────────────────────────────────────────────
export function useHlsAudio(
  audioRef: React.RefObject<HTMLAudioElement | null>,
  url: string | null | undefined,
  onReady?: () => void
) {
  // Generation counter — increments on every URL change
  const generationRef = useRef(0);
  const currentHlsRef = useRef<Hls | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !url) return;

    // 1) Bump generation FIRST — any pending event from previous URL becomes stale
    generationRef.current += 1;
    const myGen = generationRef.current;
    const isStale = () => myGen !== generationRef.current;

    // 2) Atomic detach of previous HLS BEFORE doing anything else
    try { if (!audio.paused) audio.pause(); } catch {}
    if (currentHlsRef.current) {
      try { currentHlsRef.current.detachMedia(); } catch {}
      currentHlsRef.current = null;
    }
    if (audio.src && audio.src !== url) {
      try {
        audio.removeAttribute('src');
        audio.load();
      } catch {}
    }

    const isHls = url.endsWith('.m3u8') || url.includes('/index.m3u8');

    // Wrap onReady — drop if generation mismatched
    const safeFireReady = () => {
      if (isStale()) {
        if (import.meta.env.DEV) {
          console.debug('[useHlsAudio] dropped stale onReady for gen', myGen);
        }
        return;
      }
      onReadyRef.current?.();
    };

    let cleanupFn: (() => void) | null = null;

    const init = async () => {
      // Branch A: native MP3 / Safari HLS
      if (!isHls || audio.canPlayType('application/vnd.apple.mpegurl')) {
        audio.src = url;
        audio.load();
        const handler = () => safeFireReady();
        audio.addEventListener('canplay', handler, { once: true });
        cleanupFn = () => audio.removeEventListener('canplay', handler);
        return;
      }

      // Branch B: hls.js
      const HlsClass = await getHlsClass();
      if (isStale()) return;
      if (!HlsClass.isSupported()) return;

      const pooledHls = await getOrCreateHls(url);
      if (isStale()) {
        // bail BEFORE attaching anything
        return;
      }

      let readyFired = false;
      const fireReady = () => {
        if (readyFired || isStale()) return;
        readyFired = true;
        safeFireReady();
      };

      const onCanPlay = () => fireReady();
      audio.addEventListener('canplay', onCanPlay, { once: true });

      let activeHls: Hls = pooledHls;
      let isFallbackInstance = false;
      let networkRetries = 0;
      let mediaRetries = 0;
      let didFallbackFresh = false;
      let detachActiveListeners: (() => void) | null = null;

      const bindAndAttach = (hls: Hls, fallback: boolean) => {
        detachActiveListeners?.();
        activeHls = hls;
        isFallbackInstance = fallback;

        const onMediaAttached = () => {
          if (isStale()) return;
          try {
            if (hls.levels && hls.levels.length > 0) {
              hls.startLoad(-1);
              fireReady();
            } else {
              hls.loadSource(url);
            }
          } catch {
            try {
              hls.loadSource(url);
            } catch {}
          }
        };

        const onManifestParsed = () => {
          if (isStale()) return;
          try {
            hls.startLoad(-1);
          } catch {}
          fireReady();
        };

        const rebuildFresh = () => {
          if (didFallbackFresh || isStale()) return;
          didFallbackFresh = true;
          detachActiveListeners?.();
          detachActiveListeners = null;
          evictHlsFromPool(url);
          if (typeof HlsClass !== 'function') return;
          try {
            const freshHls = new HlsClass({
              enableWorker: true,
              lowLatencyMode: false,
              maxBufferLength: 30,
              maxMaxBufferLength: 60,
              backBufferLength: 15,
              startLevel: -1,
              startFragPrefetch: true,
              abrEwmaDefaultEstimate: 2_000_000,
              progressive: true,
            });
            networkRetries = 0;
            mediaRetries = 0;
            bindAndAttach(freshHls, true);
          } catch (err) {
            console.warn('[HLS] Fresh fallback instance creation failed:', err);
          }
        };

        const errHandler = (_e: Events.ERROR, data: ErrorData) => {
          if (isStale() || !data.fatal) return;
          if (data.type === HlsClass.ErrorTypes.NETWORK_ERROR) {
            if (networkRetries < 1) {
              networkRetries += 1;
              console.warn('[HLS] Network error, retrying...', data);
              try {
                hls.startLoad();
              } catch {
                rebuildFresh();
              }
            } else {
              console.warn('[HLS] Network error persisted after retry, rebuilding fresh HLS instance...', data);
              rebuildFresh();
            }
          } else if (data.type === HlsClass.ErrorTypes.MEDIA_ERROR) {
            if (mediaRetries < 1) {
              mediaRetries += 1;
              console.warn('[HLS] Media error, recovering...', data);
              try {
                hls.recoverMediaError();
              } catch {
                rebuildFresh();
              }
            } else {
              console.warn('[HLS] Media error persisted after retry, rebuilding fresh HLS instance...', data);
              rebuildFresh();
            }
          } else {
            rebuildFresh();
          }
        };

        if (HlsClass.Events.MEDIA_ATTACHED) {
          hls.on(HlsClass.Events.MEDIA_ATTACHED, onMediaAttached);
        }
        hls.on(HlsClass.Events.MANIFEST_PARSED, onManifestParsed);
        hls.on(HlsClass.Events.ERROR, errHandler);

        detachActiveListeners = () => {
          if (HlsClass.Events.MEDIA_ATTACHED) {
            hls.off(HlsClass.Events.MEDIA_ATTACHED, onMediaAttached);
          }
          hls.off(HlsClass.Events.MANIFEST_PARSED, onManifestParsed);
          hls.off(HlsClass.Events.ERROR, errHandler);
        };

        try {
          if (hls.media && hls.media !== audio) {
            hls.detachMedia();
          }
        } catch {}

        hls.attachMedia(audio);
        currentHlsRef.current = hls;
      };

      bindAndAttach(pooledHls, false);

      cleanupFn = () => {
        audio.removeEventListener('canplay', onCanPlay);
        detachActiveListeners?.();
        detachActiveListeners = null;
        try {
          activeHls.detachMedia();
        } catch {}
        if (isFallbackInstance) {
          try {
            activeHls.stopLoad();
            activeHls.destroy();
          } catch {}
        }
      };
    };

    init().catch((err) => {
      if (!isStale()) console.warn('[useHlsAudio] init failed:', err);
    });

    return () => {
      // bump again so any straggler treats itself as stale
      generationRef.current += 1;
      cleanupFn?.();
    };
  }, [url, audioRef]);
}
