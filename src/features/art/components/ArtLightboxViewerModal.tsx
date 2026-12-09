import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  Download,
  ExternalLink,
  Loader2,
  Volume2,
  VolumeX,
  Bookmark,
  BookmarkCheck,
  ListPlus,
} from 'lucide-react';
import type { ArtMuseumPiece } from '../types/art.types';
import { useBackToClose } from '../../../hooks/useBackToClose';
import { getMuseumBadgeLabel } from '../services/artMuseumService';
import { downloadArtworkDirect } from '../services/artDownloadHelper';
import { artAmbientAudioController } from '../services/artAmbientAudioController';
import { QuickLogSheet } from '../../cinema/community/QuickLogSheet';
import { PinToRoomButton } from '../../room/components/PinToRoomButton';
import { buildNlUrl } from '../../../utils/nlRouter';

export interface ArtLightboxViewerModalProps {
  artwork: ArtMuseumPiece | null;
  onClose: () => void;
  isSaved?: boolean;
  onToggleSave?: (artwork: ArtMuseumPiece) => void;
}

/**
 * 100% Fullscreen Edge-to-Edge Museum Lightbox (`fixed inset-0 z-[10500] w-screen h-[100dvh] bg-black/95`)
 * with instant thumbnail preview -> progressive full-HD upgrade, direct Blob download,
 * interactive wheel-zoom (1x to 4x), double-click toggle zoom (1x / 2.25x), pointer drag-to-pan,
 * and windowless floating golden typography (`#f5d061`) that auto-fades after 2.2s of pointer inactivity.
 */
export const ArtLightboxViewerModal: React.FC<ArtLightboxViewerModalProps> = ({
  artwork,
  onClose,
  isSaved = false,
  onToggleSave,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [activeSrc, setActiveSrc] = useState<string>('');
  const [isUpgradingHd, setIsUpgradingHd] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);

  const idleTimerRef = useRef<number | null>(null);
  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);

  const isAmbientMuted = useSyncExternalStore(
    artAmbientAudioController.subscribe,
    artAmbientAudioController.isMuted,
    () => false,
  );

  const artworkId = artwork?.id ?? null;

  useEffect(() => {
    if (!artworkId) return;
    artAmbientAudioController.openSession();
    return () => {
      artAmbientAudioController.closeSession();
    };
  }, [artworkId]);

  useBackToClose(Boolean(artwork), onClose, {
    priority: 25,
    layerId: 'nl-art-lightbox',
  });

  const wakeHud = () => {
    setHudVisible(true);
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      setHudVisible(false);
    }, 2200);
  };

  useEffect(() => {
    if (!artwork) return;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    setIsDownloading(false);
    wakeHud();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [artwork, onClose]);

  // Progressive HD upgrade: display cached grid thumbnail immediately (0ms),
  // then decode highResUrl in the background and swap seamlessly without resetting zoom/pan.
  useEffect(() => {
    if (!artwork) {
      setActiveSrc('');
      setIsUpgradingHd(false);
      return;
    }

    const thumbSrc = artwork.thumbnailUrl || artwork.imageUrl;
    const fullSrc = artwork.highResUrl || artwork.imageUrl;

    setActiveSrc(thumbSrc);

    if (!fullSrc || fullSrc === thumbSrc) {
      setIsUpgradingHd(false);
      return;
    }

    let cancelled = false;
    setIsUpgradingHd(true);

    const loadCandidate = (candidateUrl: string, fallbackUrl?: string) => {
      const hdImg = new Image();
      hdImg.decoding = 'async';
      hdImg.onload = () => {
        const decodePromise =
          typeof hdImg.decode === 'function'
            ? hdImg.decode().catch(() => {})
            : Promise.resolve();
        void decodePromise.then(() => {
          if (cancelled) return;
          setActiveSrc(candidateUrl);
          setIsUpgradingHd(false);
        });
      };
      hdImg.onerror = () => {
        if (cancelled) return;
        if (fallbackUrl && fallbackUrl !== candidateUrl && fallbackUrl !== thumbSrc) {
          loadCandidate(fallbackUrl);
        } else {
          setIsUpgradingHd(false);
        }
      };
      hdImg.src = candidateUrl;
    };

    loadCandidate(fullSrc, artwork.imageUrl);

    return () => {
      cancelled = true;
    };
  }, [artwork]);

  useEffect(() => {
    if (zoom <= 1) {
      setPan({ x: 0, y: 0 });
    }
  }, [zoom]);

  if (!artwork) return null;

  const handleDownload = async () => {
    if (isDownloading) return;
    wakeHud();
    setIsDownloading(true);
    try {
      await downloadArtworkDirect(artwork);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    wakeHud();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((prev) => {
      const next = Math.min(4, Math.max(1, +(prev + delta).toFixed(2)));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    wakeHud();
    setZoom((prev) => {
      const next = prev > 1 ? 1 : 2.25;
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    e.stopPropagation();
    wakeHud();
    if (zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    wakeHud();
    if (!isDragging || !dragOriginRef.current || zoom <= 1) return;
    const dx = e.clientX - dragOriginRef.current.startX;
    const dy = e.clientY - dragOriginRef.current.startY;
    setPan({
      x: dragOriginRef.current.panX + dx,
      y: dragOriginRef.current.panY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLImageElement>) => {
    if (isDragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore capture release errors
      }
      setIsDragging(false);
      dragOriginRef.current = null;
    }
  };

  const displaySrc = activeSrc || artwork.thumbnailUrl || artwork.imageUrl;

  return (
    <div
      className="fixed inset-0 z-[10500] w-screen h-[100dvh] bg-black/95 flex items-center justify-center overflow-hidden select-none"
      dir="ltr"
      onPointerMove={wakeHud}
      onWheel={handleWheel}
      onClick={() => {
        if (!isDragging) onClose();
      }}
    >
      {/* Discreet Progressive HD Upgrade Pill */}
      <div
        className={`fixed top-5 left-6 z-20 pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 border border-[#f5d061]/35 text-[11px] font-semibold text-[#f5d061] backdrop-blur-md transition-opacity duration-300 ${
          isUpgradingHd ? 'opacity-100' : 'opacity-0'
        }`}
        aria-live="polite"
      >
        <Loader2 size={12} className="animate-spin" />
        <span>Loading Full HD...</span>
      </div>

      {/* Edge-to-Edge Fullscreen High-Res Canvas with Wheel-Zoom & Drag-to-Pan */}
      <img
        src={displaySrc}
        alt={artwork.title}
        draggable={false}
        onClick={(e) => {
          e.stopPropagation();
          wakeHud();
        }}
        onDoubleClick={handleDoubleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`max-w-[96vw] max-h-[94dvh] w-auto h-auto object-contain ${
          isDragging
            ? 'cursor-grabbing'
            : zoom > 1
              ? 'cursor-grab transition-transform duration-150'
              : 'cursor-zoom-in transition-transform duration-300'
        }`}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      />

      {/* Top-Right Floating Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed top-5 right-6 z-20 flex items-center gap-2.5 transition-opacity duration-500 ${
          hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              wakeHud();
              onToggleSave(artwork);
            }}
            aria-label={isSaved ? 'Remove from saved artworks' : 'Save artwork'}
            aria-pressed={isSaved}
            className={`h-10 w-10 rounded-full backdrop-blur-md border transition cursor-pointer flex items-center justify-center ${
              isSaved
                ? 'bg-[#f5d061]/25 text-[#f5d061] border-[#f5d061]/65 shadow-lg'
                : 'bg-black/45 hover:bg-black/75 text-white/85 hover:text-[#f5d061] border-white/25 hover:border-[#f5d061]/45'
            }`}
          >
            {isSaved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
          </button>
        )}
        <PinToRoomButton
          variant="art"
          meta={{
            kind: 'art',
            sourceId: artwork.id,
            title: artwork.title,
            posterUrl: artwork.thumbnailUrl || artwork.imageUrl,
            backdropUrl: artwork.highResUrl || artwork.imageUrl,
            year: artwork.dateDisplay || undefined,
            overview:
              [artwork.mediumDisplay, artwork.dimensions].filter(Boolean).join(' · ') ||
              undefined,
            artist: artwork.artist || undefined,
            museum: getMuseumBadgeLabel(artwork.source),
            routeUrl: buildNlUrl({ page: 'art', itemId: artwork.id }),
          }}
        />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            wakeHud();
            setQuickLogOpen(true);
          }}
          aria-label="Log artwork or add to custom list"
          title="Log / Add to List"
          className="h-10 px-3 rounded-full bg-black/50 hover:bg-black/80 text-[#f5d061] border border-[#f5d061]/45 backdrop-blur-md transition cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold"
        >
          <ListPlus size={16} />
          <span className="hidden sm:inline">+ Log / List</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            wakeHud();
            artAmbientAudioController.toggleMute();
          }}
          aria-label={
            isAmbientMuted
              ? 'Unmute ambient gallery audio'
              : 'Mute ambient gallery audio'
          }
          aria-pressed={isAmbientMuted}
          className={`h-10 w-10 rounded-full bg-black/35 hover:bg-black/65 backdrop-blur-md border transition cursor-pointer flex items-center justify-center ${
            isAmbientMuted
              ? 'text-white/60 border-white/20'
              : 'text-[#f5d061] border-[#f5d061]/35'
          }`}
        >
          {isAmbientMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(4, +(z + 0.35).toFixed(2)))}
          aria-label="Zoom in"
          className="h-10 w-10 rounded-full bg-black/50 hover:bg-black/80 text-[#f5d061] border border-[#f5d061]/35 flex items-center justify-center transition cursor-pointer"
        >
          <ZoomIn size={18} />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(1, +(z - 0.35).toFixed(2)))}
          aria-label="Zoom out"
          className="h-10 w-10 rounded-full bg-black/50 hover:bg-black/80 text-[#f5d061] border border-[#f5d061]/35 flex items-center justify-center transition cursor-pointer"
        >
          <ZoomOut size={18} />
        </button>
        <button
          type="button"
          onClick={handleDownload}
          disabled={isDownloading}
          aria-label="Download High-Res Masterpiece"
          className="nl-glass-download-capsule cursor-pointer disabled:opacity-65"
        >
          {isDownloading ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              <span>Downloading...</span>
            </>
          ) : (
            <>
              <Download size={14} className="nl-glass-download-icon" />
              <span>Download CC0</span>
            </>
          )}
        </button>
        {artwork.externalUrl && (
          <a
            href={artwork.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Museum Source"
            className="h-10 w-10 rounded-full bg-black/50 hover:bg-black/80 text-[#f5d061] border border-[#f5d061]/35 flex items-center justify-center transition"
          >
            <ExternalLink size={16} />
          </a>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="h-10 w-10 rounded-full bg-black/60 hover:bg-black/85 text-white border border-white/30 flex items-center justify-center transition cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Windowless Floating Golden Typography Overlay (Zero Card/Box Frame) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed bottom-7 left-7 right-7 z-20 pointer-events-none flex flex-col items-start gap-1 transition-opacity duration-500 ${
          hudVisible ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          textShadow: '0 2px 18px rgba(0,0,0,0.95), 0 1px 4px rgba(0,0,0,0.9)',
        }}
      >
        <span className="text-[11px] uppercase tracking-[0.22em] font-bold text-[#f5d061]/85">
          {getMuseumBadgeLabel(artwork.source)}
        </span>
        <h2 className="text-xl sm:text-3xl font-serif font-bold text-[#f5d061] tracking-wide max-w-4xl">
          {artwork.title}
        </h2>
        <p className="text-xs sm:text-sm font-medium text-[#f5d061]/90">
          {artwork.artist}
          {artwork.dateDisplay ? ` · ${artwork.dateDisplay}` : ''}
          {artwork.mediumDisplay ? ` · ${artwork.mediumDisplay}` : ''}
          {artwork.dimensions ? ` · ${artwork.dimensions}` : ''}
        </p>
      </div>

      <QuickLogSheet
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        item={{
          category: 'art',
          itemId: artwork.id,
          title: artwork.title,
          subtitle: artwork.artist,
          coverUrl: artwork.thumbnailUrl || artwork.imageUrl,
          metadata: {
            source: artwork.source,
            museum: getMuseumBadgeLabel(artwork.source),
            dateDisplay: artwork.dateDisplay,
          },
        }}
      />
    </div>
  );
};
