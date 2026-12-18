import { useEffect, useRef } from 'react';
import { useMusicStore } from '../store/musicStore';
import { useAppActions, useAppUi } from '../../../context/AppContext';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
} from '../../../context/profileDeepLinkBus';
import { parseNlLocation, syncCleanUrl } from '../../../utils/nlRouter';

const PENDING_SONG_KEY = 'nl:pending-song';

export function useSongDeepLink() {
  const tracks = useMusicStore((s) => s.tracks);
  const currentId = useMusicStore((s) => s.currentId);
  const playTrack = useMusicStore((s) => s.actions.playTrack);
  const { openMusic } = useAppActions();
  const { currentPage } = useAppUi();
  const pendingSongRef = useRef<string | null>(null);

  useEffect(() => {
    const busTarget = consumePendingDeepLink('songs');
    if (busTarget?.itemId) {
      pendingSongRef.current = busTarget.itemId;
      return;
    }
    const parsed = parseNlLocation();
    const fromRoute = parsed.page === 'music' ? parsed.itemId : undefined;
    const fromStorage = sessionStorage.getItem(PENDING_SONG_KEY);
    const raw = fromRoute || fromStorage;
    if (raw) {
      pendingSongRef.current = raw;
    }
  }, []);

  useEffect(() => {
    return subscribeDeepLink((target) => {
      if (target.category !== 'songs') return;
      consumePendingDeepLink('songs');
      const track = tracks.find((t) => t.id === target.itemId);
      if (track) {
        pendingSongRef.current = null;
        openMusic();
        void playTrack(track.id, true);
        sessionStorage.removeItem(PENDING_SONG_KEY);
        syncCleanUrl({ page: 'music', itemId: track.id }, 'replace');
      } else {
        pendingSongRef.current = target.itemId;
      }
    });
  }, [tracks, playTrack, openMusic]);

  useEffect(() => {
    if (!tracks.length) return;
    const raw = pendingSongRef.current || sessionStorage.getItem(PENDING_SONG_KEY);
    if (!raw) return;
    const normalizedRaw = raw.replace(/^(?:fv-|own-)/, '');
    const track = tracks.find(
      (t) =>
        t.id === raw ||
        t.id === `fv-${raw}` ||
        t.id === `own-${raw}` ||
        String(t.id).replace(/^(?:fv-|own-)/, '') === normalizedRaw,
    );
    if (!track) {
      pendingSongRef.current = null;
      sessionStorage.removeItem(PENDING_SONG_KEY);
      return;
    }

    pendingSongRef.current = null;
    openMusic();
    void playTrack(track.id, true); // startAutoplay = true

    sessionStorage.removeItem(PENDING_SONG_KEY);
    const isHybridSongPath = /\/song\/[^/]+/i.test(window.location.pathname);
    if (!isHybridSongPath) {
      syncCleanUrl({ page: 'music', itemId: track.id }, 'replace');
    }
  }, [tracks, playTrack, openMusic]);

  useEffect(() => {
    if (currentPage !== 'music') return;
    if (pendingSongRef.current) return;
    const isHybridSongPath = /\/song\/[^/]+/i.test(window.location.pathname);
    if (isHybridSongPath && !currentId) return;
    syncCleanUrl({ page: 'music', itemId: currentId || undefined }, 'replace');
  }, [currentPage, currentId]);
}
