import { useEffect, useRef } from 'react';
import { parseNlLocation } from '../utils/nlRouter';

const PENDING_SONG_KEY = 'nl:pending-song';

export function readPendingSong(): string | null {
  try {
    const rootSongId =
      typeof document !== 'undefined'
        ? document.getElementById('root')?.dataset.nlSongId?.trim() || null
        : null;
    if (rootSongId) {
      sessionStorage.setItem(PENDING_SONG_KEY, rootSongId);
      return rootSongId;
    }
    const parsed = parseNlLocation();
    if (parsed.page !== 'home' && parsed.page !== 'music') {
      sessionStorage.removeItem(PENDING_SONG_KEY);
      return null;
    }
    if (parsed.page === 'music' && parsed.itemId) {
      sessionStorage.setItem(PENDING_SONG_KEY, parsed.itemId);
      return parsed.itemId;
    }
    const p = new URLSearchParams(window.location.search).get('song')?.trim();
    if (p) {
      sessionStorage.setItem(PENDING_SONG_KEY, p);
      return p;
    }
    return sessionStorage.getItem(PENDING_SONG_KEY);
  } catch {
    return null;
  }
}

export function usePendingSongDeepLink(
  loaded: boolean,
  setLoaded: (loaded: boolean) => void,
  openMusic: () => void,
): boolean {
  const bootedFromDeepLink = useRef(readPendingSong() !== null).current;

  useEffect(() => {
    const pending = readPendingSong();
    if (!pending) return;
    if (!loaded) {
      setLoaded(true);
      return;
    }
    openMusic();
  }, [loaded, openMusic, setLoaded]);

  return bootedFromDeepLink;
}
