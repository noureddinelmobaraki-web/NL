import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pin, Check, Loader2, X, ExternalLink } from 'lucide-react';
import type { RoomCatalogMeta } from '../types/roomTypes';
import { pinCatalogWorkToRoom } from '../services/roomService';
import { fetchTmdbTitleLogo } from '../services/roomCatalogSearch';
import { useAuthSessionOptional } from '../../../context/AuthContext';

export interface PinToRoomButtonProps {
  meta: RoomCatalogMeta;
  variant?: 'cinema' | 'manga' | 'art';
  className?: string;
}

interface PopoverCoords {
  top: number;
  left: number;
}

const POPOVER_WIDTH = 288;
const POPOVER_EST_HEIGHT = 216;
const VIEWPORT_MARGIN = 12;

function navigateSpaToRoom(): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState({}, '', '/room');
    window.dispatchEvent(new PopStateEvent('popstate'));
  } catch {
    window.location.assign('/room');
  }
}

export const PinToRoomButton: React.FC<PinToRoomButtonProps> = ({
  meta,
  variant = 'cinema',
  className = '',
}) => {
  const auth = useAuthSessionOptional();
  const userId = auth?.user?.id ?? null;

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<PopoverCoords | null>(null);
  const [caption, setCaption] = useState('');
  const [signature, setSignature] = useState('');
  const [isPinning, setIsPinning] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const updatePopoverPosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const anchor = buttonRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(POPOVER_WIDTH, vw - VIEWPORT_MARGIN * 2);

    // Align popover edge with trigger button, clamped cleanly inside viewport
    let left =
      variant === 'art'
        ? rect.left
        : rect.right - width;
    left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(left, vw - width - VIEWPORT_MARGIN),
    );

    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;
    const preferBelow = variant === 'art' || (spaceAbove < POPOVER_EST_HEIGHT && spaceBelow >= spaceAbove);

    let top = preferBelow
      ? rect.bottom + 8
      : rect.top - POPOVER_EST_HEIGHT - 8;
    top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(top, vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN),
    );

    setPopoverCoords({ top: Math.round(top), left: Math.round(left) });
  }, [variant]);

  // Reset pinned state if source item changes
  useEffect(() => {
    setIsPinned(false);
    setPopoverOpen(false);
    setErrorMsg(null);
  }, [meta.kind, meta.sourceId]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (!popoverOpen) {
      setPopoverCoords(null);
      return;
    }
    updatePopoverPosition();
    const handleReposition = () => updatePopoverPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [popoverOpen, updatePopoverPosition]);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!popoverOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setPopoverOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopoverOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [popoverOpen]);

  const handleConfirmPin = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPinning) return;

    setIsPinning(true);
    setErrorMsg(null);

    try {
      let enrichedMeta: RoomCatalogMeta = { ...meta };
      if (
        (enrichedMeta.kind === 'movie' || enrichedMeta.kind === 'series') &&
        !enrichedMeta.logoUrl &&
        enrichedMeta.sourceId
      ) {
        const fetchedLogo = await fetchTmdbTitleLogo(
          enrichedMeta.kind === 'series' ? 'tv' : 'movie',
          enrichedMeta.sourceId,
        );
        if (fetchedLogo) {
          enrichedMeta = { ...enrichedMeta, logoUrl: fetchedLogo };
        }
      }

      await pinCatalogWorkToRoom(enrichedMeta, {
        caption: caption.trim() || undefined,
        signature: signature.trim() || undefined,
        userId,
      });

      setIsPinned(true);
      setPopoverOpen(false);
      setCaption('');
      setToastMsg('تم التعليق على جدار الغرفة');
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastMsg(null);
        toastTimerRef.current = null;
      }, 4200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر التعليق في الغرفة');
    } finally {
      setIsPinning(false);
    }
  };

  const buttonClasses = (() => {
    if (variant === 'manga') {
      return `flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all cursor-pointer ${
        isPinned
          ? 'border-[#d4af37]/55 bg-[#d4af37]/20 text-[#f5d67b]'
          : 'border-white/15 bg-white/5 text-white/80 hover:border-[#d4af37]/45 hover:bg-[#d4af37]/12 hover:text-[#f5d67b]'
      }`;
    }
    if (variant === 'art') {
      return `flex items-center gap-1.5 rounded-full border md:backdrop-blur-md px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
        isPinned
          ? 'border-[#d4af37]/60 bg-[#d4af37]/25 text-[#f5d67b]'
          : 'border-white/15 bg-black/50 text-white/85 hover:border-[#d4af37]/55 hover:bg-black/75 hover:text-[#f5d67b]'
      }`;
    }
    // default: 'cinema' — matches CinemaDetailModal glass pills
    return `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-all duration-200 cursor-pointer md:backdrop-blur-md ${
      isPinned
        ? 'bg-[#d4af37]/25 border-[#d4af37]/65 text-[#f5d67b] shadow-md'
        : 'bg-white/6 border-white/15 text-white/80 hover:border-[#d4af37]/55 hover:bg-[#d4af37]/12 hover:text-[#f5d67b]'
    }`;
  })();

  const portalRoot = typeof document !== 'undefined' ? document.body : null;

  const toastNode =
    toastMsg && portalRoot
      ? createPortal(
          <div
            className="fixed bottom-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+1rem))] left-1/2 -translate-x-1/2 z-[10060] flex max-w-[calc(100vw-1.5rem)] items-center gap-2.5 rounded-full border border-[#d4af37]/55 bg-zinc-950/95 px-4 py-2 text-xs font-semibold text-[#f5d67b] shadow-[0_14px_34px_rgba(0,0,0,0.85)] md:backdrop-blur-md"
            dir="rtl"
            role="status"
            aria-live="polite"
            onClick={(e) => e.stopPropagation()}
          >
            <Check size={14} className="text-[#d4af37] shrink-0" />
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setToastMsg(null);
                navigateSpaToRoom();
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[#d4af37]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#f5d67b] hover:bg-[#d4af37]/30 transition-colors cursor-pointer"
            >
              <span>زيارة الغرفة</span>
              <ExternalLink size={11} />
            </button>
          </div>,
          portalRoot,
        )
      : null;

  const popoverNode =
    popoverOpen && popoverCoords && portalRoot
      ? createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: `${popoverCoords.top}px`,
              left: `${popoverCoords.left}px`,
              width: `min(${POPOVER_WIDTH}px, calc(100vw - ${VIEWPORT_MARGIN * 2}px))`,
            }}
            className="z-[10055] rounded-2xl border border-[#d4af37]/45 bg-zinc-950/96 p-3.5 text-right shadow-[0_24px_54px_rgba(0,0,0,0.92)] md:backdrop-blur-xl"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#f5d67b] flex items-center gap-1.5">
                <Pin size={13} />
                <span>تعليق على جدار الغرفة</span>
              </span>
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                aria-label="إغلاق"
              >
                <X size={13} />
              </button>
            </div>

            <form onSubmit={handleConfirmPin} className="flex flex-col gap-2">
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="تعليق اختياري..."
                maxLength={220}
                className="min-h-[44px] w-full rounded-xl border border-white/12 bg-black/60 px-3 py-1.5 text-base text-white placeholder-zinc-500 outline-none focus:border-[#d4af37]/65 sm:min-h-0 sm:text-xs"
              />
              <input
                type="text"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder="توقيع اختياري..."
                maxLength={80}
                className="min-h-[44px] w-full rounded-xl border border-white/12 bg-black/60 px-3 py-1.5 text-base text-white placeholder-zinc-500 outline-none focus:border-[#d4af37]/65 sm:min-h-0 sm:text-xs"
              />
              {errorMsg && (
                <div className="text-[11px] text-red-400 px-1">{errorMsg}</div>
              )}
              <button
                type="submit"
                disabled={isPinning}
                className="mt-1 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b58922] px-3 py-2 text-xs font-bold text-black shadow-md hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer sm:min-h-0"
              >
                {isPinning ? <Loader2 size={14} className="animate-spin" /> : <Pin size={14} />}
                <span>{isPinning ? 'جاري التعليق...' : 'تعليق في الغرفة'}</span>
              </button>
            </form>
          </div>,
          portalRoot,
        )
      : null;

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setPopoverOpen((prev) => !prev);
        }}
        className={buttonClasses}
        title="تعليق في الغرفة (/room)"
      >
        {isPinned ? <Check size={14} /> : <Pin size={14} />}
        <span>{isPinned ? 'تم التعليق' : 'تعليق في الغرفة'}</span>
      </button>

      {toastNode}
      {popoverNode}
    </div>
  );
};
