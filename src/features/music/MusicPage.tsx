import { useCallback, useEffect, useState } from 'react';
import { useBackToClose } from '../../hooks/useBackToClose';
import { useMusicStore } from './store/musicStore';
import { useHotkeys } from './hooks/useHotkeys';
import { useSongDeepLink } from './hooks/useSongDeepLink';
import { fetchLyrics, prefetchMany } from './data/lyrics';
import { listSavedUrls, ensurePersistentStorage } from './data/offline';
import { SongList } from './components/SongList';
import { PlayerScreen } from './components/PlayerScreen';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingOverlay } from './components/NowPlayingOverlay';
import styles from './music.module.css';
import { songSurfaceBus } from '../../audio/songSurfaceBus';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl';

export default function MusicPage() {
  useHotkeys();    // اختصارات لوحة المفاتيح
  useSongDeepLink(); // معالجة الروابط العميقة للأغاني

  // إعلان "سطح أغنية معروض" → النوتش يعرض نسخة مصغّرة (اسم فقط) هنا، والمشغّل الكامل في بقية الصفحات.
  useEffect(() => songSurfaceBus.enter(), []);

  const hasCurrent = useMusicStore((s) => Boolean(s.currentId));
  const currentId = useMusicStore((s) => s.currentId);
  const allTracks = useMusicStore((s) => s.tracks);
  const hydrateTracks = useMusicStore((s) => s.hydrateTracks);

  useEffect(() => {
    void hydrateTracks();
  }, [hydrateTracks]);

  const [isMobile, setIsMobile] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const closeNowPlaying = useCallback(() => setNowPlayingOpen(false), []);
  useBackToClose(isMobile && nowPlayingOpen, closeNowPlaying, {
    priority: 25,
    layerId: 'nl-music-now-playing',
  });

  useEffect(() => {
    // تحديد ما إذا كان الجهاز محمولاً بناءً على عرض الشاشة
    const mq = window.matchMedia('(max-width: 1023px)');
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [allTracks]); // Re-run when allTracks arrive

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensurePersistentStorage();
      const urls = await listSavedUrls();
      if (cancelled) return;
      const tracks = allTracks;
      const ids = tracks
        .filter((t) => urls.includes(t.src) || (t.srcFallback && urls.includes(t.srcFallback)))
        .map((t) => t.id);
      useMusicStore.getState().actions.setDownloaded(ids);
    })();
    return () => { cancelled = true; };
  }, [allTracks]);

  // Layer 1 (reliable): whenever the current track changes, fetch its lyrics now.
  useEffect(() => {
    if (!currentId) return;
    const track = allTracks.find((t) => t.id === currentId);
    if (track) fetchLyrics(track);
  }, [currentId, allTracks]);

  // Layer 2: on open, prefetch lyrics for songs the user interacts with
  // (favorites + recently played). Bounded set — do NOT prefetch the whole catalog.
  useEffect(() => {
    const s = useMusicStore.getState();
    const byId = new Map(allTracks.map((t) => [t.id, t]));
    const ids = Array.from(new Set([...s.favorites, ...s.history]));
    const interacted = ids.map((id) => byId.get(id)).filter(Boolean) as typeof allTracks;
    if (interacted.length) prefetchMany(interacted);
  }, [allTracks]);

  useEffect(() => {
    const readMusicState = () => {
      const s = useMusicStore.getState();
      const current = s.tracks.find((t) => t.id === s.currentId) ?? null;
      return {
        isPlaying: s.isPlaying,
        currentTrack: current ? { id: current.id, title: current.title, artist: current.artist, genre: current.genre } : null,
        totalTracks: s.tracks.length,
        shuffle: s.shuffle,
        repeat: s.repeat,
        volume: Number(s.volume.toFixed(2)),
        muted: s.muted,
      };
    };

    const unregHandler = registerPageCommandHandler('music', (command, params = {}) => {
      const cmd = (command || '').trim().toLowerCase();
      const s = useMusicStore.getState();
      const acts = s.actions as unknown as Record<string, (...args: unknown[]) => unknown>;

      if (cmd === 'read_state') return { ok: true, message: 'Read NL Music state.', data: readMusicState() };
      if (cmd === 'toggle_play') { s.actions.togglePlay(); return { ok: true, message: 'Toggled music playback.', data: readMusicState() }; }
      if (cmd === 'next') { s.actions.next(); return { ok: true, message: 'Skipped to next song.', data: readMusicState() }; }
      if (cmd === 'prev') { s.actions.prev(); return { ok: true, message: 'Returned to previous song.', data: readMusicState() }; }
      if (cmd === 'play_track') {
        const q = String(params.query || params.title || params.id || '').trim().toLowerCase();
        const found = s.tracks.find((t) => t.id === q || t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q));
        if (!found) return { ok: false, message: `No song matching "${q}".` };
        void s.actions.playTrack(found.id);
        return { ok: true, message: `Playing "${found.title}" by ${found.artist}.`, data: { id: found.id, title: found.title, artist: found.artist } };
      }
      if (cmd === 'search') {
        const q = String(params.query ?? params.text ?? '').trim();
        acts.setQuery?.(q);
        return { ok: true, message: q ? `Searching music for "${q}".` : 'Cleared music search.', data: { query: q } };
      }
      if (cmd === 'set_tab') {
        const tab = String(params.tab || params.query || '').trim().toLowerCase();
        if (typeof acts.setTab === 'function') {
          acts.setTab(tab);
          return { ok: true, message: `Switched music tab to ${tab}.`, data: { tab } };
        }
      }
      if (cmd === 'toggle_shuffle') {
        acts.toggleShuffle?.();
        return { ok: true, message: 'Toggled shuffle.', data: { shuffle: useMusicStore.getState().shuffle } };
      }
      if (cmd === 'cycle_repeat') {
        acts.cycleRepeat?.();
        return { ok: true, message: 'Cycled repeat mode.', data: { repeat: useMusicStore.getState().repeat } };
      }
      if (cmd === 'set_volume') {
        const v = Number(params.value ?? params.volume);
        if (Number.isFinite(v)) {
          acts.setVolume?.(Math.max(0, Math.min(1, v)));
          return { ok: true, message: `Set music volume to ${Math.round(Math.max(0, Math.min(1, v)) * 100)}%.` };
        }
      }
      if (cmd === 'toggle_mute') {
        acts.toggleMute?.();
        return { ok: true, message: 'Toggled music mute.', data: { muted: useMusicStore.getState().muted } };
      }
      return { ok: false, message: `Unsupported music command "${cmd}".` };
    });

    const unregReader = registerPageStateReader('music', readMusicState);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

  return (
    <div className={'nl-music-root h-[100dvh] w-full overflow-hidden ' + styles['nlp-root']}>
      <div className="flex flex-col lg:grid lg:grid-cols-[minmax(360px,1fr)_minmax(380px,520px)] lg:gap-4 h-full p-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[env(safe-area-inset-bottom,0px)] lg:p-4">
        <div className="nl-music-list-panel flex-1 lg:h-full min-h-0 lg:p-3 lg:rounded-3xl overflow-hidden">
          <SongList onOpenPlayer={isMobile ? () => setNowPlayingOpen(true) : undefined} />
        </div>
        <div className="hidden lg:block nl-music-player-panel h-full rounded-3xl overflow-hidden shadow-2xl">
          <PlayerScreen />
        </div>
        {isMobile && hasCurrent && !nowPlayingOpen && (
          <div className="lg:hidden shrink-0 py-2">
            <MiniPlayer onOpen={() => setNowPlayingOpen(true)} />
          </div>
        )}
      </div>

      {isMobile && (
        <NowPlayingOverlay open={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
      )}
    </div>
  );
}
