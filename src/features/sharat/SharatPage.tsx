import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useAppActions } from '../../context/AppContext';
import { useViewportSize } from '../../hooks/useViewportSize';
import { useBackToClose } from '../../hooks/useBackToClose';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
} from '../../context/profileDeepLinkBus';
import { parseNlLocation, syncCleanUrl } from '../../utils/nlRouter';
import type { LiquidGlassAlbum } from '../liquid-glass/albumsData';
import { FisheyeMeshViewport } from '../liquid-glass/stages/SunAlbumsStage/FisheyeMeshViewport';
import { LiquidGlassBooksBackdrop } from '../liquid-glass/shared/LiquidGlassBooksBackdrop';
import '../liquid-glass/stages/orbs/portal.lens.css';
import type { SharatTrack } from './types/sharat.types';
import { SHARAT_VERIFIED_CATALOG } from './catalog/sharatVerifiedCatalog';
import { SharatAscendedWorkspace } from './components/SharatAscendedWorkspace';
import { resolveFullSharatArchiveCatalog } from './services/sharatArchiveResolver';
import { trackVaultActivity } from '../universalVault/vaultActivityQueue';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl';

export const SharatPage: React.FC = () => {
  const { navigateTo } = useAppActions();
  const { width: viewportWidth, height: viewportHeight } = useViewportSize();
  const [catalogTracks, setCatalogTracks] = useState<SharatTrack[]>(
    SHARAT_VERIFIED_CATALOG,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTrack, setActiveTrack] = useState<SharatTrack | null>(null);

  useEffect(() => {
    let cancelled = false;
    void resolveFullSharatArchiveCatalog(SHARAT_VERIFIED_CATALOG).then(
      (resolved) => {
        if (!cancelled && resolved.length > 0) {
          setCatalogTracks(resolved);
          setActiveTrack((prev) => {
            if (!prev) return null;
            return resolved.find((t) => t.id === prev.id) || prev;
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalogTracks;
    return catalogTracks.filter(
      (track) =>
        track.seriesAr.toLowerCase().includes(q) ||
        track.titleAr.toLowerCase().includes(q) ||
        track.artistAr.toLowerCase().includes(q) ||
        track.originalTitle.toLowerCase().includes(q),
    );
  }, [catalogTracks, searchQuery]);

  const brickAlbums = useMemo<LiquidGlassAlbum[]>(
    () =>
      filteredTracks.map((track, idx) => ({
        id: track.id,
        index: idx,
        title: track.seriesAr,
        artist: track.artistAr,
        subtitle: `${track.titleAr} · ${track.artistAr}`,
        coverUrl: track.posterUrl,
        fallbackCoverUrl: track.backdropFallbackUrl,
        tracks: [],
      })),
    [filteredTracks],
  );

  const trackById = useMemo(() => {
    const map = new Map<string, SharatTrack>();
    for (const track of filteredTracks) {
      map.set(track.id, track);
    }
    return map;
  }, [filteredTracks]);

  const handleSelectBrick = useCallback(
    (album: LiquidGlassAlbum) => {
      const hit = trackById.get(album.id);
      if (hit) setActiveTrack(hit);
    },
    [trackById],
  );

  const handleStepTrack = useCallback(
    (delta: number) => {
      if (!activeTrack || filteredTracks.length === 0) return;
      const idx = filteredTracks.findIndex((t) => t.id === activeTrack.id);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + delta + filteredTracks.length) % filteredTracks.length;
      setActiveTrack(filteredTracks[nextIdx]);
    },
    [activeTrack, filteredTracks],
  );

  const sharatRef = useRef({
    searchQuery,
    activeTrack,
    filteredTracks,
    setSearchQuery,
    setActiveTrack,
    handleStepTrack,
  });
  sharatRef.current = {
    searchQuery,
    activeTrack,
    filteredTracks,
    setSearchQuery,
    setActiveTrack,
    handleStepTrack,
  };

  useEffect(() => {
    const readSharatState = () => ({
      searchQuery: sharatRef.current.searchQuery,
      tracksCount: sharatRef.current.filteredTracks.length,
      activeTrack: sharatRef.current.activeTrack
        ? {
            id: sharatRef.current.activeTrack.id,
            seriesAr: sharatRef.current.activeTrack.seriesAr,
            titleAr: sharatRef.current.activeTrack.titleAr,
          }
        : null,
    });
    const unregHandler = registerPageCommandHandler('sharat', (command, params = {}) => {
      const cmd = (command || '').trim().toLowerCase();
      const s = sharatRef.current;
      if (cmd === 'read_state') return { ok: true, message: 'Read Sharat state.', data: readSharatState() };
      if (cmd === 'search') {
        const q = String(params.query ?? params.text ?? '').trim();
        s.setSearchQuery(q);
        return { ok: true, message: q ? `Searching Sharat for "${q}".` : 'Cleared Sharat search.' };
      }
      if (cmd === 'select' || cmd === 'play') {
        const q = String(params.query || params.title || params.id || '').trim().toLowerCase();
        const hit = s.filteredTracks.find(
          (t) => t.id === q || t.seriesAr.toLowerCase().includes(q) || t.titleAr.toLowerCase().includes(q) || t.originalTitle.toLowerCase().includes(q),
        );
        if (!hit) return { ok: false, message: `No Sharat track matching "${q}".` };
        s.setActiveTrack(hit);
        return { ok: true, message: `Playing ${hit.seriesAr} — ${hit.titleAr}.`, data: { id: hit.id } };
      }
      if (cmd === 'next') { s.handleStepTrack(1); return { ok: true, message: 'Next Sharat track.' }; }
      if (cmd === 'prev') { s.handleStepTrack(-1); return { ok: true, message: 'Previous Sharat track.' }; }
      if (cmd === 'close') { s.setActiveTrack(null); return { ok: true, message: 'Closed Sharat player.' }; }
      return { ok: false, message: `Unsupported sharat command "${cmd}".` };
    });
    const unregReader = registerPageStateReader('sharat', readSharatState);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

  useEffect(() => {
    if (!activeTrack) return;
    trackVaultActivity({
      domain: 'cinema',
      tool: 'sharat',
      action: 'play_sharat',
      title: `${activeTrack.seriesAr} · ${activeTrack.titleAr}`,
      itemId: activeTrack.id,
      meta: { artist: activeTrack.artistAr || null },
    });
  }, [activeTrack?.id, activeTrack?.seriesAr, activeTrack?.titleAr, activeTrack?.artistAr]);

  const handleBack = useCallback(() => {
    if (activeTrack) {
      setActiveTrack(null);
    } else {
      navigateTo('home');
    }
  }, [activeTrack, navigateTo]);

  const closeActiveTrack = useCallback(() => setActiveTrack(null), []);
  useBackToClose(Boolean(activeTrack), closeActiveTrack, {
    priority: 25,
    layerId: 'nl-sharat-player',
  });

  useOverlayPageFrame({
    onClose: () => navigateTo('home'),
    isInnerLayerOpen: () => Boolean(activeTrack),
  });

  useEffect(() => {
    if (!activeTrack) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setActiveTrack(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeTrack]);

  const pendingDeepLinkIdRef = useRef<string | null>(null);
  useEffect(() => {
    const busTarget = consumePendingDeepLink('sharat');
    if (busTarget?.itemId) {
      pendingDeepLinkIdRef.current = busTarget.itemId;
      return;
    }
    const parsed = parseNlLocation();
    if (parsed.page === 'sharat' && parsed.itemId) {
      pendingDeepLinkIdRef.current = parsed.itemId;
    }
  }, []);

  useEffect(() => {
    return subscribeDeepLink((target) => {
      if (target.category !== 'sharat') return;
      consumePendingDeepLink('sharat');
      const matched = catalogTracks.find((t) => t.id === target.itemId);
      if (matched) {
        pendingDeepLinkIdRef.current = null;
        setActiveTrack(matched);
      } else {
        pendingDeepLinkIdRef.current = target.itemId;
      }
    });
  }, [catalogTracks]);

  useEffect(() => {
    const targetId = pendingDeepLinkIdRef.current;
    if (!targetId || catalogTracks.length === 0) return;
    const matched = catalogTracks.find((t) => t.id === targetId);
    if (matched) {
      pendingDeepLinkIdRef.current = null;
      setActiveTrack(matched);
    }
  }, [catalogTracks]);

  useEffect(() => {
    if (pendingDeepLinkIdRef.current) return;
    syncCleanUrl({ page: 'sharat', itemId: activeTrack?.id }, 'replace');
  }, [activeTrack]);

  return (
    <div
      className="fixed inset-0 z-[10050] w-full h-[100dvh] text-white select-none overflow-hidden pointer-events-auto bg-slate-950"
      dir="rtl"
    >
      <LiquidGlassBooksBackdrop dimmerOpacity={0.58} />

      <div className="lg-sun-fullstage">
        <div className="lg-sun-backdrop-dim" aria-hidden="true" />

        {/* Clean Floating Top Bar — Search + Close Only (No Lists, No Planets) */}
        <div className="fixed top-4 max-md:top-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] inset-x-4 max-md:left-[max(1rem,env(safe-area-inset-left,0px))] max-md:right-[max(1rem,env(safe-area-inset-right,0px))] z-[120] flex items-center justify-between gap-3 pointer-events-none">
          <button
            type="button"
            onClick={handleBack}
            aria-label="العودة"
            className="pointer-events-auto h-11 w-11 rounded-full bg-black/70 hover:bg-black/85 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            style={{
              backdropFilter: 'var(--nl-glass-blur-sm)',
              WebkitBackdropFilter: 'var(--nl-glass-blur-sm)',
            }}
          >
            <ArrowRight size={18} />
          </button>

          <div className="pointer-events-auto relative w-full max-w-sm">
            <Search
              size={15}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/55 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن شارة أو عمل..."
              className="w-full pr-10 pl-9 py-2.5 rounded-full bg-black/70 border border-white/20 focus:border-amber-400/70 text-base sm:text-sm text-white placeholder:text-white/50 outline-none transition-colors"
              style={{
                backdropFilter: 'var(--nl-glass-blur-sm)',
                WebkitBackdropFilter: 'var(--nl-glass-blur-sm)',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                data-compact-touch="true"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="absolute left-1 top-1/2 -translate-y-1/2 h-11 w-11 sm:h-7 sm:w-7 rounded-full text-white/60 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="w-11 shrink-0" aria-hidden="true" />
        </div>

        {brickAlbums.length > 0 ? (
          <FisheyeMeshViewport
            albums={brickAlbums}
            viewportWidth={viewportWidth}
            viewportHeight={viewportHeight}
            onSelectAlbum={handleSelectBrick}
            onBackToOrbs={() => navigateTo('home')}
          />
        ) : (
          <div className="relative z-10 text-center text-sm text-white/70 px-6">
            لا توجد شارات مطابقة لبحثك.
          </div>
        )}
      </div>

      {activeTrack && (
        <SharatAscendedWorkspace
          track={activeTrack}
          onClose={() => setActiveTrack(null)}
          onNext={() => handleStepTrack(1)}
          onPrev={() => handleStepTrack(-1)}
        />
      )}
    </div>
  );
};

export default SharatPage;
