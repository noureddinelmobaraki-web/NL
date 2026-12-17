import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { SpiritConstellationSlot } from '../spiritCardTypes';

interface ViewportSize {
  width: number;
  height: number;
}

const DEFAULT_VIEWPORT: ViewportSize = { width: 1280, height: 720 };

function readViewportSize(): ViewportSize {
  if (typeof window === 'undefined') return DEFAULT_VIEWPORT;
  return {
    width: Math.max(320, window.innerWidth),
    height: Math.max(480, window.innerHeight),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    onChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

function useViewportSize(enabled: boolean): ViewportSize {
  const [size, setSize] = useState<ViewportSize>(readViewportSize);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    let rafId: number | null = null;
    const handleResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const next = readViewportSize();
        setSize((prev) =>
          prev.width === next.width && prev.height === next.height ? prev : next,
        );
      });
    };
    handleResize();
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [enabled]);

  return size;
}

interface ComputedConstellation {
  slots: readonly SpiritConstellationSlot[];
  stageWidth: number;
  stageHeight: number;
}

/**
 * Computes organic 2-column staggered orbital arc slots for 5, 7, and 8 cards
 * (with graceful scaling for any count). Safely clamped against actual available
 * column-2 width from 900px through 1440px+ so Column 1 cards never clip.
 */
function computeDesktopOrbitalSlots(
  itemCount: number,
  viewport: ViewportSize,
  reducedMotion: boolean,
): ComputedConstellation {
  if (itemCount <= 0) {
    return { slots: [], stageWidth: 0, stageHeight: 0 };
  }

  const isCompactHeight = viewport.height <= 760;

  // Match .mwh-root.mwh-split-mode .mwh-orbital-layout geometry to prevent 900px-940px clipping
  const layoutPadX = clamp(viewport.width * 0.032, 20, 44) * 2;
  const layoutGap = clamp(viewport.width * 0.03, 20, 48);
  const usableLayoutW = Math.max(0, Math.min(viewport.width, 1280) - layoutPadX - layoutGap);
  const wheelColMinW = Math.min(380, usableLayoutW * 0.46);
  const availableCol2Width = Math.max(
    340,
    Math.floor(Math.min(usableLayoutW - wheelColMinW, viewport.width * 0.48) - 16),
  );

  const maxFieldWidth = clamp(availableCol2Width, 340, 620);
  const maxFieldHeight = clamp(viewport.height - (isCompactHeight ? 216 : 240), 340, 560);

  const isEightCard = itemCount >= 8;
  const isFiveCard = itemCount <= 5;

  const colGap = clamp(Math.round(maxFieldWidth * 0.055), 14, 36);
  const maxBowBudget = clamp(Math.round((viewport.width - 900) / 14), 6, 32);
  const baseCardWidth = clamp(
    Math.floor((maxFieldWidth - colGap - maxBowBudget - 12) / 2),
    152,
    244,
  );

  // Split items between Inner Orbit (column 0, closer to wheel) and Outer Orbit (column 1)
  const innerCount = Math.ceil(itemCount / 2);
  const outerCount = itemCount - innerCount;
  const maxRows = Math.max(innerCount, outerCount);

  const targetCardHeight = isEightCard
    ? isCompactHeight
      ? 88
      : 94
    : isFiveCard
      ? isCompactHeight
        ? 98
        : 104
      : isCompactHeight
        ? 94
        : 102;

  const rowGap = isEightCard ? (isCompactHeight ? 12 : 14) : isFiveCard ? 18 : 16;
  const outerStaggerY = isEightCard
    ? isCompactHeight
      ? 14
      : 18
    : isFiveCard
      ? 36
      : 24;

  // Ensure total height fits comfortably inside maxFieldHeight (zero 720p overflow)
  const rawTotalHeight =
    maxRows * targetCardHeight + Math.max(0, maxRows - 1) * rowGap + outerStaggerY;
  const heightScale = rawTotalHeight > maxFieldHeight ? maxFieldHeight / rawTotalHeight : 1;

  const cardHeight = Math.max(78, Math.floor(targetCardHeight * heightScale));
  const scaledRowGap = Math.max(10, Math.floor(rowGap * heightScale));
  const scaledStaggerY = Math.floor(outerStaggerY * heightScale);
  const pitchY = cardHeight + scaledRowGap;

  // Inner-orbit horizontal arc offsets curve outward at top/bottom, tucking near wheel equator
  const innerArcXPresets: Record<number, readonly number[]> = {
    3: [24, 4, 26],
    4: [26, 4, 8, 30],
  };
  const outerArcXPresets: Record<number, readonly number[]> = {
    2: [10, 14],
    3: [14, 0, 18],
    4: [14, 0, 16, 32],
  };

  const innerRotPresets = [-1.4, -0.4, 0.5, 1.5] as const;
  const outerRotPresets = [1.2, 0.3, -0.5, -1.3] as const;

  const slots: SpiritConstellationSlot[] = [];
  let maxX = 0;
  let maxY = 0;

  for (let idx = 0; idx < itemCount; idx += 1) {
    // Interleave order visually: Row 0 Col 0, Row 0 Col 1, Row 1 Col 0, ...
    // so keyboard hotkey order 1-9 reads naturally left-to-right, top-to-bottom.
    const column: 0 | 1 = idx % 2 === 0 ? 0 : 1;
    const row = Math.floor(idx / 2);

    const colRowCount = column === 0 ? innerCount : outerCount;
    const normalizedRow = colRowCount > 1 ? row / (colRowCount - 1) : 0.5;
    // Parabolic curvature fallback for unusual item counts
    const fallbackArc = Math.round(Math.pow((normalizedRow - 0.5) * 2, 2) * 24 + 4);

    const presetTable = column === 0 ? innerArcXPresets : outerArcXPresets;
    const arcOffsetX = presetTable[colRowCount]?.[row] ?? fallbackArc;

    // Scale and clamp horizontal bow against available column-2 width
    const widthScale = clamp((viewport.width - 900) / 380, 0.2, 1);
    const maxSlotBow = Math.max(
      0,
      column === 0
        ? maxFieldWidth - baseCardWidth - 12
        : maxFieldWidth - baseCardWidth * 2 - colGap - 12,
    );
    const bowX = Math.min(Math.round(arcOffsetX * widthScale), maxSlotBow);

    const x = column === 0 ? bowX : baseCardWidth + colGap + bowX;
    const baseY = row * pitchY + (column === 1 ? scaledStaggerY : 0);
    const y = baseY;

    const rawRotate =
      column === 0
        ? (innerRotPresets[row % innerRotPresets.length] ?? 0)
        : (outerRotPresets[row % outerRotPresets.length] ?? 0);

    // Golden-ratio phase offset so idle breathing feels organic and never synchronized
    const floatDelayMs = Math.round(((idx * 970) % 5200) * -1);
    const floatDurationMs = 4800 + ((idx * 430) % 1600);

    slots.push({
      x,
      y,
      rotate: reducedMotion ? 0 : rawRotate,
      staggerMs: reducedMotion ? 0 : idx * 38,
      floatDelayMs,
      floatDurationMs,
      column,
      row,
      cardWidth: baseCardWidth,
      cardHeight,
    });

    maxX = Math.max(maxX, x + baseCardWidth);
    maxY = Math.max(maxY, y + cardHeight);
  }

  return {
    slots,
    stageWidth: Math.min(maxFieldWidth, maxX + 12),
    stageHeight: maxY + 12,
  };
}

export interface UseSpiritConstellationMotionOptions {
  sliceId: string;
  itemCount: number;
  isDesktop: boolean;
}

export interface UseSpiritConstellationMotionResult {
  slots: readonly SpiritConstellationSlot[];
  stageWidth: number;
  stageHeight: number;
  hoveredId: string | null;
  focusedId: string | null;
  activeHighlightId: string | null;
  prefersReducedMotion: boolean;
  setHoveredId: (id: string | null) => void;
  setFocusedId: (id: string | null) => void;
  isCardDimmed: (itemId: string) => boolean;
}

export function useSpiritConstellationMotion({
  sliceId,
  itemCount,
  isDesktop,
}: UseSpiritConstellationMotionOptions): UseSpiritConstellationMotionResult {
  const prefersReducedMotion = usePrefersReducedMotion();
  const viewport = useViewportSize(isDesktop);

  const [hoveredId, setHoveredIdState] = useState<string | null>(null);
  const [focusedId, setFocusedIdState] = useState<string | null>(null);

  // Reset hover/focus cleanly when switching world slices
  useEffect(() => {
    setHoveredIdState(null);
    setFocusedIdState(null);
  }, [sliceId, isDesktop]);

  const setHoveredId = useCallback((id: string | null) => {
    setHoveredIdState(id);
  }, []);

  const setFocusedId = useCallback((id: string | null) => {
    setFocusedIdState(id);
  }, []);

  const activeHighlightId = hoveredId ?? focusedId;

  const isCardDimmed = useCallback(
    (itemId: string): boolean => {
      if (!isDesktop || activeHighlightId === null) return false;
      return activeHighlightId !== itemId;
    },
    [activeHighlightId, isDesktop],
  );

  // Desktop orbital geometry
  const constellation = useMemo(
    () =>
      isDesktop
        ? computeDesktopOrbitalSlots(itemCount, viewport, prefersReducedMotion)
        : { slots: [], stageWidth: 0, stageHeight: 0 },
    [isDesktop, itemCount, viewport, prefersReducedMotion],
  );

  return {
    slots: constellation.slots,
    stageWidth: constellation.stageWidth,
    stageHeight: constellation.stageHeight,
    hoveredId,
    focusedId,
    activeHighlightId,
    prefersReducedMotion,
    setHoveredId,
    setFocusedId,
    isCardDimmed,
  };
}
