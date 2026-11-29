import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useShallow } from 'zustand/react/shallow';
import {
  X,
  Search,
  Play,
  Pause,
  Check,
  Music2,
  Disc3,
  Library,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { supabase } from '../../../config/supabase';
import { useAuth } from '../../../context/AuthContext';
import { invalidateProfile } from '../../accounts/profileCache';
import { useMusicStore } from '../../music/store/musicStore';
import { selectDisplayTracks } from '../../music/store/selectors';
import { getInitials } from '../../music/utils/cover';
import { loadAlbums } from '../../liquid-glass/services/albums';
import { SHARAT_VERIFIED_CATALOG } from '../../sharat/catalog/sharatVerifiedCatalog';
import {
  attachUniversalAudioSource,
  type ThemeSongMeta,
  type ThemeSongSource,
} from '../themeSongTypes';
import '../../../styles/components/theme-song-picker.css';

interface PickerSongItem {
  id: string;
  source: ThemeSongSource;
  title: string;
  artist: string;
  url: string;
  coverUrl?: string;
}

interface RawMySong {
  id: number | string;
  title?: string;
  artist?: string;
  url?: string;
  coverUrl?: string;
}

let cachedMySongs: PickerSongItem[] | null = null;
let cachedAlbumTracks: PickerSongItem[] | null = null;

async function fetchMySongsCatalog(): Promise<PickerSongItem[]> {
  if (cachedMySongs) return cachedMySongs;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  const res = await fetch(`${base}data/songs.json`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = (await res.json()) as RawMySong[];
  cachedMySongs = (Array.isArray(raw) ? raw : [])
    .filter((s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
    .map((s) => ({
      id: `mysong-${s.id}`,
      source: 'my-songs' as const,
      title: String(s.title ?? `Track ${s.id}`),
      artist: s.artist ? String(s.artist) : 'My Songs (NL)',
      url: String(s.url),
      coverUrl: s.coverUrl && /^https?:\/\//i.test(s.coverUrl) ? s.coverUrl : undefined,
    }));
  return cachedMySongs;
}

async function fetchOgAlbumsCatalog(): Promise<PickerSongItem[]> {
  if (cachedAlbumTracks) return cachedAlbumTracks;
  const albums = await loadAlbums();
  const flattened: PickerSongItem[] = [];
  for (const album of albums) {
    for (const track of album.tracks) {
      if (!track.url || !/^https?:\/\//i.test(track.url)) continue;
      flattened.push({
        id: `album-${album.id}-${track.num}`,
        source: 'og-albums',
        title: track.title,
        artist: `${album.artist} · ${album.title}`,
        url: track.url,
        coverUrl: album.coverUrl || undefined,
      });
    }
  }
  cachedAlbumTracks = flattened;
  return flattened;
}

const SHARAT_PICKER_ITEMS: PickerSongItem[] = SHARAT_VERIFIED_CATALOG.map((t) => {
  const playableUrl = t.archiveUrl || t.rawAudioOggUrl || t.rawWebmUrl || '';
  return {
    id: t.id,
    source: 'sharat' as const,
    title: `${t.seriesAr} — ${t.titleAr}`,
    artist: t.artistAr || t.originalTitle,
    url: playableUrl,
    coverUrl: t.posterUrl || t.backdropFallbackUrl || undefined,
  };
}).filter((item) => /^https?:\/\//i.test(item.url));

const TABS: Array<{ id: ThemeSongSource; label: string; icon: typeof Music2 }> = [
  { id: 'nl-music', label: 'NL Music', icon: Music2 },
  { id: 'my-songs', label: 'My Songs', icon: Disc3 },
  { id: 'og-albums', label: 'OG Albums', icon: Library },
  { id: 'sharat', label: 'Sharat', icon: Sparkles },
];

export function ThemeSongPicker({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const nlTracks = useMusicStore(useShallow(selectDisplayTracks));
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ThemeSongSource>('nl-music');
  const [q, setQ] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [mySongs, setMySongs] = useState<PickerSongItem[]>(cachedMySongs ?? []);
  const [albumTracks, setAlbumTracks] = useState<PickerSongItem[]>(cachedAlbumTracks ?? []);
  const [loadingTab, setLoadingTab] = useState<ThemeSongSource | null>(null);

  // Universal audio preview (supports both standard audio and .m3u8 HLS)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewHlsCleanupRef = useRef<(() => void) | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const stopPreview = () => {
    try {
      previewHlsCleanupRef.current?.();
    } catch {
      /* noop */
    }
    previewHlsCleanupRef.current = null;
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      } catch {
        /* noop */
      }
      previewAudioRef.current = null;
    }
    setPreviewId(null);
  };

  useEffect(() => {
    if (!open) {
      stopPreview();
      return;
    }
    if (useMusicStore.getState().tracks.length === 0) {
      void useMusicStore.getState().hydrateTracks();
    }
    return () => {
      stopPreview();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    if (activeTab === 'my-songs' && mySongs.length === 0) {
      setLoadingTab('my-songs');
      void fetchMySongsCatalog()
        .then((items) => {
          if (!cancelled) setMySongs(items);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingTab(null);
        });
    } else if (activeTab === 'og-albums' && albumTracks.length === 0) {
      setLoadingTab('og-albums');
      void fetchOgAlbumsCatalog()
        .then((items) => {
          if (!cancelled) setAlbumTracks(items);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingTab(null);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, mySongs.length, albumTracks.length]);

  const nlItems = useMemo<PickerSongItem[]>(
    () =>
      nlTracks.map((t) => ({
        id: t.id,
        source: 'nl-music',
        title: t.title,
        artist: t.artist ?? '',
        url: t.src,
        coverUrl: t.coverUrl,
      })),
    [nlTracks],
  );

  const activeItems = useMemo(() => {
    switch (activeTab) {
      case 'nl-music':
        return nlItems;
      case 'my-songs':
        return mySongs;
      case 'og-albums':
        return albumTracks;
      case 'sharat':
        return SHARAT_PICKER_ITEMS;
    }
  }, [activeTab, nlItems, mySongs, albumTracks]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = term
      ? activeItems.filter(
          (t) =>
            t.title.toLowerCase().includes(term) ||
            t.artist.toLowerCase().includes(term),
        )
      : activeItems;
    // Cap rendered rows slightly if OG Albums has 1000+ tracks without search query
    return term ? list.slice(0, 160) : list.slice(0, 120);
  }, [activeItems, q]);

  if (!open) return null;

  const close = () => {
    stopPreview();
    setQ('');
    setSavingId(null);
    setSaveError(null);
    onClose();
  };

  const togglePreview = async (item: PickerSongItem) => {
    if (previewId === item.id) {
      stopPreview();
      return;
    }
    stopPreview();
    setPreviewId(item.id);
    const audio = new Audio();
    audio.volume = 0.75;
    audio.crossOrigin = 'anonymous';
    previewAudioRef.current = audio;
    audio.addEventListener('ended', () => {
      if (previewAudioRef.current === audio) {
        setPreviewId(null);
      }
    });
    const cleanup = await attachUniversalAudioSource(audio, item.url);
    if (previewAudioRef.current !== audio) {
      cleanup();
      return;
    }
    previewHlsCleanupRef.current = cleanup;
    audio.play().catch(() => {
      if (previewAudioRef.current === audio) {
        setPreviewId(null);
      }
    });
  };

  const choose = async (item: PickerSongItem) => {
    if (!user || savingId) return;
    setSavingId(item.id);
    setSaveError(null);
    stopPreview();
    const meta: ThemeSongMeta = {
      source: item.source,
      id: item.id,
      title: item.title,
      artist: item.artist || undefined,
      url: item.url,
      coverUrl: item.coverUrl,
    };
    try {
      const { error: rpcError } = await supabase.rpc('set_theme_song_universal', {
        p_song_id: item.id,
        p_meta: meta,
        p_start: 0,
        p_end: 0,
      });
      if (rpcError) {
        // Fallback: direct profile update (supports all sources)
        const { error: updErr } = await supabase
          .from('profiles')
          .update({
            theme_song_id: item.id,
            theme_song_meta: meta,
            theme_song_start: 0,
            theme_song_end: 0,
            theme_song_autoplay: true,
          })
          .eq('id', user.id);
        if (updErr) throw updErr;
      }
      invalidateProfile(user.id);
      onSaved?.();
      close();
    } catch (err) {
      console.error('[ThemeSongPicker] save failed', err);
      setSaveError(err instanceof Error ? err.message : 'Could not save theme song.');
      setSavingId(null);
    }
  };

  const tabCount = (id: ThemeSongSource): number | null => {
    if (id === 'nl-music') return nlItems.length || null;
    if (id === 'my-songs') return mySongs.length || null;
    if (id === 'og-albums') return albumTracks.length || null;
    if (id === 'sharat') return SHARAT_PICKER_ITEMS.length;
    return null;
  };

  return createPortal(
    <div className="nl-tsp-overlay" onMouseDown={close}>
      <div className="nl-tsp" onMouseDown={(e) => e.stopPropagation()}>
        <header className="nl-tsp__head">
          <h3>
            <Music2 size={17} /> Profile Theme Song
          </h3>
          <button
            type="button"
            className="nl-tsp__x"
            onClick={close}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </header>

        <div className="nl-tsp__tabs" role="tablist" aria-label="Music sources">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const count = tabCount(tab.id);
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`nl-tsp__tab${active ? ' is-active' : ''}`}
                onClick={() => {
                  stopPreview();
                  setActiveTab(tab.id);
                }}
              >
                <Icon size={13} />
                <span>{tab.label}</span>
                {count !== null && (
                  <span className="nl-tsp__tab-count">{count}</span>
                )}
              </button>
            );
          })}
        </div>

        <label className="nl-tsp__search">
          <Search size={15} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by song, album, or artist..."
          />
        </label>

        {saveError && (
          <p className="text-xs text-rose-300 px-1 m-0">{saveError}</p>
        )}

        <div className="nl-tsp__list">
          {loadingTab === activeTab ? (
            <div className="nl-tsp__empty flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin" />
              <span>Loading tracks...</span>
            </div>
          ) : (
            <>
              {filtered.map((t) => {
                const isPlaying = previewId === t.id;
                const isSaving = savingId === t.id;
                return (
                  <div key={`${t.source}:${t.id}`} className="nl-tsp__row">
                    <button
                      type="button"
                      className="nl-tsp__play"
                      onClick={() => void togglePreview(t)}
                      aria-label={isPlaying ? 'Stop preview' : 'Preview song'}
                    >
                      {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                    </button>
                    <span className="nl-tsp__cover bg-white/10">
                      {t.coverUrl ? (
                        <img
                          src={t.coverUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <span>{getInitials(t.title)}</span>
                      )}
                    </span>
                    <span className="nl-tsp__meta">
                      <span className="nl-tsp__title">{t.title}</span>
                      {t.artist && (
                        <span className="nl-tsp__artist">{t.artist}</span>
                      )}
                    </span>
                    <button
                      type="button"
                      className="nl-tsp__choose"
                      onClick={() => void choose(t)}
                      disabled={Boolean(savingId)}
                      aria-label="Select"
                    >
                      {isSaving ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <>
                          Select <Check size={14} />
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
              {filtered.length === 0 && (
                <p className="nl-tsp__empty">No matching songs found.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
