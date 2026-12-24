import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowSquareOut,
  BookmarkSimple,
  Check,
  CircleNotch,
  DownloadSimple,
  ListPlus,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  Palette,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from '@phosphor-icons/react';
import type { ArtMuseumPiece, ColorHarmonyMode } from '../types/art.types';
import { useBackToClose } from '../../../hooks/useBackToClose';
import { getMuseumBadgeLabel } from '../services/artMuseumService';
import { downloadArtworkDirect } from '../services/artDownloadHelper';
import { artAmbientAudioController } from '../services/artAmbientAudioController';
import { useColorPaletteExtractor } from '../hooks/useColorPaletteExtractor';
import { QuickLogSheet } from '../../cinema/community/QuickLogSheet';
import { PinToRoomButton } from '../../room/components/PinToRoomButton';
import { SendToToolMenu } from '../../sendTo/SendToToolMenu';
import { buildNlUrl } from '../../../utils/nlRouter';

export interface ArtLightboxViewerModalProps {
  artwork: ArtMuseumPiece | null;
  onClose: () => void;
  isSaved?: boolean;
  onToggleSave?: (artwork: ArtMuseumPiece) => void;
}

const HARMONY_MODES: readonly { id: ColorHarmonyMode; label: string }[] = [
  { id: 'analogic', label: 'Analogic' },
  { id: 'complement', label: 'Complement' },
  { id: 'triad', label: 'Triad' },
];

const FALLBACK_PIGMENT_SEEDS = ['#FF5A36', '#2563EB', '#D97706', '#0D9488', '#7C3AED', '#B91C1C'];

function resolveSeedHex(artwork: ArtMuseumPiece | null): string {
  if (!artwork) return '#FF5A36';
  const raw = artwork.dominantHex?.trim();
  if (raw && /^#?[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.startsWith('#') ? raw.toUpperCase() : `#${raw.toUpperCase()}`;
  }
  let hash = 0;
  const key = `${artwork.source}:${artwork.id}`;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PIGMENT_SEEDS[hash % FALLBACK_PIGMENT_SEEDS.length];
}

/**
 * Gallery Zine Neo-Brutalist Exhibition Lightbox Inspector.
 * Preserves instant thumbnail -> progressive HD upgrade, direct CC0 Blob download,
 * wheel-zoom (1x-4x), double-click toggle zoom (1x / 2.25x), pointer drag-to-pan,
 * ambient gallery audio control, color harmony palette extractor, PinToRoom, and QuickLog.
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
  const [activeSrc, setActiveSrc] = useState<string>('');
  const [isUpgradingHd, setIsUpgradingHd] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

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
  const derivedSeedHex = useMemo(() => resolveSeedHex(artwork), [artwork]);
  const {
    setSeedHex,
    harmonyMode,
    setHarmonyMode,
    swatches,
    loading: paletteLoading,
  } = useColorPaletteExtractor(derivedSeedHex);

  useEffect(() => {
    setSeedHex(derivedSeedHex);
  }, [derivedSeedHex, setSeedHex]);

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

  useEffect(() => {
    if (!artwork) return;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    setIsDownloading(false);
    setCopiedHex(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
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
    setIsDownloading(true);
    try {
      await downloadArtworkDirect(artwork);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((prev) => {
      const next = Math.min(4, Math.max(1, +(prev + delta).toFixed(2)));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoom((prev) => {
      const next = prev > 1 ? 1 : 2.25;
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    e.stopPropagation();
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

  const handleCopyHex = (hex: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(hex).catch(() => {});
    }
    setCopiedHex(hex);
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hex ? null : prev));
    }, 1800);
  };

  const displaySrc = activeSrc || artwork.thumbnailUrl || artwork.imageUrl;
  const museumLabel = getMuseumBadgeLabel(artwork.source);
  const zoomPercent = Math.round(zoom * 100);

  return (
    <div
      data-nl-skin="neobrutal-art"
      role="dialog"
      aria-modal="true"
      aria-label={artwork.title}
      className="fixed inset-0 z-[10500] w-full h-[100dvh] bg-[#111111]/80 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] px-3 sm:p-5 flex items-center justify-center overflow-hidden select-none"
      dir="ltr"
      onClick={() => {
        if (!isDragging) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="art-nb-scroll w-full max-w-[1280px] max-h-[calc(100dvh-5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain rounded-[6px] border-[3px] border-[#111111] bg-[#F5F1E6] text-[#111111] shadow-[8px_8px_0_0_#111111] flex flex-col"
      >
        {/* Top Exhibition Toolbar */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#111111] bg-[#ECE6D6] px-3 sm:px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="art-nb-mono rounded-[4px] border-2 border-[#111111] bg-[#FFD23F] px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#111111] shadow-[2px_2px_0_0_#111111]">
              {museumLabel}
            </span>
            <span className="art-nb-mono rounded-[4px] border-2 border-[#111111] bg-white px-2 py-1 text-[11px] font-bold text-[#111111]">
              {zoomPercent}%
            </span>
            {isUpgradingHd && (
              <span
                aria-live="polite"
                className="art-nb-mono inline-flex items-center gap-1.5 rounded-[4px] border-2 border-[#111111] bg-[#A3E635] px-2 py-1 text-[11px] font-bold text-[#111111]"
              >
                <CircleNotch size={12} weight="bold" className="animate-spin" aria-hidden="true" />
                <span>HD Loading</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onToggleSave && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSave(artwork);
                }}
                aria-label={isSaved ? 'Remove from saved artworks' : 'Save artwork'}
                aria-pressed={isSaved}
                className={`art-nb-btn px-3 ${isSaved ? 'art-nb-btn-yellow' : ''}`}
              >
                <BookmarkSimple size={16} weight={isSaved ? 'fill' : 'duotone'} aria-hidden="true" />
                <span className="hidden md:inline">{isSaved ? 'Saved' : 'Save'}</span>
              </button>
            )}

            <div className="art-nb-pin-slot">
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
                  museum: museumLabel,
                  routeUrl: buildNlUrl({ page: 'art', itemId: artwork.id }),
                }}
              />
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setQuickLogOpen(true);
              }}
              aria-label="Log artwork or add to custom list"
              title="Log / Add to List"
              className="art-nb-btn px-3"
            >
              <ListPlus size={16} weight="duotone" aria-hidden="true" />
              <span className="hidden sm:inline">Log / List</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                artAmbientAudioController.toggleMute();
              }}
              aria-label={
                isAmbientMuted
                  ? 'Unmute ambient gallery audio'
                  : 'Mute ambient gallery audio'
              }
              aria-pressed={isAmbientMuted}
              className={`art-nb-btn min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-0 px-2.5 ${!isAmbientMuted ? 'art-nb-btn-lime' : ''}`}
            >
              {isAmbientMuted ? (
                <SpeakerSlash size={17} weight="duotone" aria-hidden="true" />
              ) : (
                <SpeakerHigh size={17} weight="duotone" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, +(z + 0.35).toFixed(2)))}
              aria-label="Zoom in"
              className="art-nb-btn min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-0 px-2.5"
            >
              <MagnifyingGlassPlus size={17} weight="bold" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.35).toFixed(2)))}
              aria-label="Zoom out"
              className="art-nb-btn min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-0 px-2.5"
            >
              <MagnifyingGlassMinus size={17} weight="bold" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              aria-label="Download High-Res Masterpiece"
              className="art-nb-btn art-nb-btn-yellow px-3.5"
            >
              {isDownloading ? (
                <>
                  <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                  <span>Downloading...</span>
                </>
              ) : (
                <>
                  <DownloadSimple size={15} weight="bold" aria-hidden="true" />
                  <span>Download CC0</span>
                </>
              )}
            </button>

            <SendToToolMenu
              payload={{
                kind: 'image',
                url: displaySrc,
                title: artwork.title,
                filename: `${artwork.id}.jpg`,
              }}
              isRtl={false}
              excludePages={['art']}
              buttonClassName="art-nb-btn px-3"
            />

            {artwork.externalUrl && (
              <a
                href={artwork.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Museum Source"
                className="art-nb-btn min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-0 px-2.5 no-underline"
              >
                <ArrowSquareOut size={17} weight="bold" aria-hidden="true" />
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="art-nb-btn art-nb-btn-vermilion min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-0 px-2.5"
            >
              <X size={18} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Main Exhibition Stage + Placard Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0">
          {/* Framed Artwork Canvas */}
          <div
            onWheel={handleWheel}
            className="lg:col-span-8 relative flex items-center justify-center bg-[#FFFFFF] border-b-[3px] lg:border-b-0 lg:border-r-[3px] border-[#111111] p-4 sm:p-6 min-h-[300px] sm:min-h-[420px] lg:min-h-[540px] overflow-hidden"
          >
            <div className="relative flex items-center justify-center w-full h-full max-h-[68dvh] overflow-hidden rounded-[4px] border-2 border-[#111111] bg-[#ECE6D6]/60 p-2 sm:p-3">
              <img
                src={displaySrc}
                alt={artwork.title}
                draggable={false}
                onDoubleClick={handleDoubleClick}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`max-w-full max-h-[62dvh] w-auto h-auto object-contain ${
                  isDragging
                    ? 'cursor-grabbing'
                    : zoom > 1
                      ? 'cursor-grab transition-transform duration-150'
                      : 'cursor-zoom-in transition-transform duration-200'
                }`}
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                }}
              />
            </div>

            <span className="art-nb-mono pointer-events-none absolute bottom-3 left-4 max-w-[calc(100%-2rem)] truncate rounded-[4px] border-[1.5px] border-[#111111] bg-[#F5F1E6] px-2 py-0.5 text-[10px] font-bold text-[#111111]">
              Scroll or double-click to zoom · Drag to pan
            </span>
          </div>

          {/* Museum Placard + Color Palette Chips */}
          <aside className="lg:col-span-4 flex flex-col gap-4 bg-[#F5F1E6] p-4 sm:p-5">
            {/* Exhibition Placard */}
            <div className="rounded-[6px] border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0_0_#111111] space-y-3">
              <div className="space-y-1">
                <div className="art-nb-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#44403C]">
                  Exhibition Placard
                </div>
                <h2 className="art-nb-display text-xl sm:text-2xl leading-tight text-[#111111] m-0">
                  {artwork.title}
                </h2>
                <p className="text-sm font-bold text-[#111111] m-0">
                  {artwork.artist || 'Unknown Artist'}
                </p>
              </div>

              <dl className="grid grid-cols-1 gap-2 border-t-2 border-[#111111]/15 pt-3 m-0 text-xs">
                {artwork.dateDisplay && (
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="art-nb-mono text-[10px] font-bold uppercase tracking-wider text-[#44403C]">
                      Date
                    </dt>
                    <dd className="m-0 text-right font-semibold text-[#111111]">
                      {artwork.dateDisplay}
                    </dd>
                  </div>
                )}
                {artwork.mediumDisplay && (
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="art-nb-mono text-[10px] font-bold uppercase tracking-wider text-[#44403C] shrink-0">
                      Medium
                    </dt>
                    <dd className="m-0 text-right font-semibold text-[#111111]">
                      {artwork.mediumDisplay}
                    </dd>
                  </div>
                )}
                {artwork.dimensions && (
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="art-nb-mono text-[10px] font-bold uppercase tracking-wider text-[#44403C] shrink-0">
                      Size
                    </dt>
                    <dd className="m-0 text-right font-semibold text-[#111111]">
                      {artwork.dimensions}
                    </dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="art-nb-mono text-[10px] font-bold uppercase tracking-wider text-[#44403C] shrink-0">
                    Collection
                  </dt>
                  <dd className="m-0 text-right font-semibold text-[#111111]">
                    {museumLabel}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Color Palette Paint Chips */}
            <div className="rounded-[6px] border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0_0_#111111] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Palette size={17} weight="duotone" className="text-[#111111]" aria-hidden="true" />
                  <span className="art-nb-mono text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                    Color Palette
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {HARMONY_MODES.map((mode) => {
                    const active = harmonyMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setHarmonyMode(mode.id)}
                        aria-pressed={active}
                        className={`art-nb-mono min-h-[44px] sm:min-h-0 rounded-[4px] border-[1.5px] border-[#111111] px-2 sm:px-1.5 py-1 sm:py-0.5 text-[10px] font-bold uppercase cursor-pointer transition ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-[#ECE6D6] text-[#111111] hover:bg-[#FFD23F]'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {paletteLoading && swatches.length === 0 ? (
                <div className="flex items-center gap-2 py-3 text-xs font-semibold text-[#44403C]">
                  <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                  <span>Extracting exhibition pigment harmony...</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {swatches.map((swatch) => {
                    const isCopied = copiedHex === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => handleCopyHex(swatch.hex)}
                        aria-label={`Copy hex color ${swatch.hex}`}
                        className="flex items-center gap-2 rounded-[5px] border-2 border-[#111111] bg-[#F5F1E6] p-1.5 text-left shadow-[2px_2px_0_0_#111111] hover:bg-white hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition cursor-pointer min-w-0"
                      >
                        <span
                          className="h-7 w-7 shrink-0 rounded-[3px] border-2 border-[#111111]"
                          style={{ backgroundColor: swatch.hex }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="art-nb-mono flex items-center gap-1 text-[11px] font-bold text-[#111111] truncate">
                            <span>{isCopied ? 'COPIED' : swatch.hex}</span>
                            {isCopied && <Check size={11} weight="bold" aria-hidden="true" />}
                          </div>
                          <div className="text-[10px] font-medium text-[#44403C] truncate">
                            {swatch.name}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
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
            museum: museumLabel,
            dateDisplay: artwork.dateDisplay,
          },
        }}
      />
    </div>
  );
};
