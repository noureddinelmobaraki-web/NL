import { useEffect, useRef } from 'react';
import { useMusicStore } from '../store/musicStore';
import { useAppContext } from '../../../context/AppContext';
import { parseNlLocation, syncCleanUrl } from '../../../utils/nlRouter';

const PENDING_SONG_KEY = 'nl:pending-song';

export function useSongDeepLink() {
  const tracks = useMusicStore((s) => s.tracks);
  const currentId = useMusicStore((s) => s.currentId);
  const playTrack = useMusicStore((s) => s.actions.playTrack);
  const { openMusic, currentPage } = useAppContext();
  const pendingSongRef = useRef<string | null>(null);

  useEffect(() => {
    const parsed = parseNlLocation();
    const fromRoute = parsed.page === 'music' ? parsed.itemId : undefined;
    const fromStorage = sessionStorage.getItem(PENDING_SONG_KEY);
    const raw = fromRoute || fromStorage;
    if (raw) {
      pendingSongRef.current = raw;
    }
  }, []);

  useEffect(() => {
    if (!tracks.length) return;
    const raw = pendingSongRef.current || sessionStorage.getItem(PENDING_SONG_KEY);
    if (!raw) return;
    const track = tracks.find((t) => t.id === raw);
    if (!track) return;

    pendingSongRef.current = null;
    openMusic();
    void playTrack(track.id, true); // startAutoplay = true

    sessionStorage.removeItem(PENDING_SONG_KEY);
    syncCleanUrl({ page: 'music', itemId: track.id }, 'replace');
  }, [tracks, playTrack, openMusic]);

  useEffect(() => {
    if (currentPage !== 'music') return;
    if (pendingSongRef.current) return;
    syncCleanUrl({ page: 'music', itemId: currentId || undefined }, 'replace');
  }, [currentPage, currentId]);
}
