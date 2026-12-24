import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  BUCKET_SIZE,
  INFINITE_CHUNK,
  TORCH_BAY_HEIGHT,
  TORCH_TOP_OFFSET,
  VIEWPORT_OVERSCAN,
} from '../constants/roomConfig';
import type {
  RoomItem,
  RoomLayoutEntry,
  RoomVirtualTorch,
  RoomWallLayoutResult,
} from '../types/roomTypes';
import { computeRoomWallLayout } from '../utils/roomLayoutMath';
import { useRoomLightingCanvas } from './useRoomLightingCanvas';
import { useIsTimeFrozen } from '../../../hooks/useTimeFreeze';
import { isTimeFrozen } from '../../../utils/timeFreezeController';

export interface UseRoomVirtualWallOptions {
  items: readonly RoomItem[];
  lightsOn: boolean;
  shadowCanvasRef: RefObject<HTMLCanvasElement | null>;
  bloomCanvasRef: RefObject<HTMLCanvasElement | null>;
  onNearContentBottom?: () => void;
}

export interface UseRoomVirtualWallResult {
  viewportWidth: number;
  wallTotalHeight: number;
  visibleItems: RoomLayoutEntry[];
  visibleTorches: RoomVirtualTorch[];
  contentMaxY: number;
  litTorchCount: number;
  reportItemHeight: (id: string, height: number) => void;
}

function collectVisibleSlice(
  scrollY: number,
  viewportHeight: number,
  wallHeight: number,
  layout: RoomWallLayoutResult,
): {
  entries: RoomLayoutEntry[];
  entriesKey: string;
  torches: RoomVirtualTorch[];
  torchesKey: string;
} {
  const topBound = scrollY - VIEWPORT_OVERSCAN;
  const bottomBound = scrollY + viewportHeight + VIEWPORT_OVERSCAN;

  const b0 = Math.max(0, Math.floor(topBound / BUCKET_SIZE));
  const b1 = Math.max(b0, Math.floor(bottomBound / BUCKET_SIZE));

  const seen = new Set<string>();
  const entries: RoomLayoutEntry[] = [];
  for (let b = b0; b <= b1; b += 1) {
    const bucket = layout.spatialBuckets.get(b);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i += 1) {
      const entry = bucket[i];
      if (seen.has(entry.item.id)) continue;
      if (entry.y + entry.h >= topBound && entry.y <= bottomBound) {
        seen.add(entry.item.id);
        entries.push(entry);
      }
    }
  }

  entries.sort((a, b) => a.y - b.y || a.x - b.x);
  const entriesKey = entries
    .map((e) => `${e.item.id}@${e.x},${e.y},${e.h}`)
    .join('|');

  const t0 = Math.max(
    0,
    Math.floor((topBound - TORCH_TOP_OFFSET) / TORCH_BAY_HEIGHT),
  );
  const maxTorchIdx = Math.max(
    0,
    Math.floor((wallHeight - TORCH_TOP_OFFSET) / TORCH_BAY_HEIGHT),
  );
  const t1 = Math.min(
    maxTorchIdx,
    Math.max(t0, Math.ceil((bottomBound - TORCH_TOP_OFFSET) / TORCH_BAY_HEIGHT)),
  );

  const torches: RoomVirtualTorch[] = [];
  for (let idx = t0; idx <= t1; idx += 1) {
    torches.push({
      index: idx,
      topPx: TORCH_TOP_OFFSET + idx * TORCH_BAY_HEIGHT,
      isLit: idx < layout.litTorchCount,
    });
  }
  const torchesKey = `${t0}:${t1}:${layout.litTorchCount}`;

  return { entries, entriesKey, torches, torchesKey };
}

export function useRoomVirtualWall({
  items,
  lightsOn,
  shadowCanvasRef,
  bloomCanvasRef,
  onNearContentBottom,
}: UseRoomVirtualWallOptions): UseRoomVirtualWallResult {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const measuredHeightsRef = useRef<Map<string, number>>(new Map());
  const [layoutMeasureRev, setLayoutMeasureRev] = useState<number>(0);
  const measureDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reportItemHeight = useCallback((id: string, height: number) => {
    if (!id || !Number.isFinite(height) || height <= 40) return;
    const roundedH = Math.ceil(height);
    const prev = measuredHeightsRef.current.get(id);
    if (prev !== undefined && Math.abs(prev - roundedH) < 6) {
      return;
    }
    measuredHeightsRef.current.set(id, roundedH);
    if (measureDebounceTimerRef.current !== null) {
      clearTimeout(measureDebounceTimerRef.current);
    }
    measureDebounceTimerRef.current = setTimeout(() => {
      measureDebounceTimerRef.current = null;
      setLayoutMeasureRev((rev) => rev + 1);
    }, 80);
  }, []);

  useEffect(() => {
    return () => {
      if (measureDebounceTimerRef.current !== null) {
        clearTimeout(measureDebounceTimerRef.current);
        measureDebounceTimerRef.current = null;
      }
    };
  }, []);

  const layout = useMemo(() => {
    void layoutMeasureRev;
    return computeRoomWallLayout(items, viewportWidth, measuredHeightsRef.current);
  }, [items, viewportWidth, layoutMeasureRev]);

  const initialWallHeight = useMemo(() => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    return Math.max(
      Math.round(vh * 2.6),
      Math.round(layout.contentMaxY + vh * 2.2),
    );
  }, [layout.contentMaxY]);

  const [wallTotalHeight, setWallTotalHeight] = useState<number>(initialWallHeight);
  const [visibleItems, setVisibleItems] = useState<RoomLayoutEntry[]>([]);
  const [visibleTorches, setVisibleTorches] = useState<RoomVirtualTorch[]>([]);

  const wallHeightRef = useRef<number>(initialWallHeight);
  const layoutRef = useRef<RoomWallLayoutResult>(layout);
  const visibleEntriesKeyRef = useRef<string>('');
  const visibleTorchesKeyRef = useRef<string>('');
  const nearBottomCallbackRef = useRef<(() => void) | undefined>(onNearContentBottom);
  const nearBottomTriggeredMaxYRef = useRef<number>(-1);
  const lastNearBottomTriggerAtRef = useRef<number>(0);
  const rafPendingRef = useRef<boolean>(false);

  layoutRef.current = layout;
  nearBottomCallbackRef.current = onNearContentBottom;

  const { paintLightingNow, resizeCanvases } = useRoomLightingCanvas({
    shadowCanvasRef,
    bloomCanvasRef,
    lightsOn,
    litTorchCount: layout.litTorchCount,
  });

  const syncViewportSlice = useCallback(() => {
    if (typeof window === 'undefined') return;
    const sy = window.scrollY;
    const vh = window.innerHeight;
    const currentLayout = layoutRef.current;

    if (sy + vh > wallHeightRef.current - 1600) {
      const extended = wallHeightRef.current + INFINITE_CHUNK;
      wallHeightRef.current = extended;
      setWallTotalHeight(extended);
    }

    if (
      sy > 80 &&
      currentLayout.contentMaxY > 0 &&
      sy + vh > currentLayout.contentMaxY - 450 &&
      nearBottomTriggeredMaxYRef.current !== currentLayout.contentMaxY &&
      Date.now() - lastNearBottomTriggerAtRef.current >= 1000
    ) {
      nearBottomTriggeredMaxYRef.current = currentLayout.contentMaxY;
      lastNearBottomTriggerAtRef.current = Date.now();
      nearBottomCallbackRef.current?.();
    }

    const slice = collectVisibleSlice(sy, vh, wallHeightRef.current, currentLayout);
    if (slice.entriesKey !== visibleEntriesKeyRef.current) {
      visibleEntriesKeyRef.current = slice.entriesKey;
      setVisibleItems(slice.entries);
    }
    if (slice.torchesKey !== visibleTorchesKeyRef.current) {
      visibleTorchesKeyRef.current = slice.torchesKey;
      setVisibleTorches(slice.torches);
    }
  }, []);

  useEffect(() => {
    if (initialWallHeight > wallHeightRef.current) {
      wallHeightRef.current = initialWallHeight;
      setWallTotalHeight(initialWallHeight);
    }
    resizeCanvases();
    syncViewportSlice();
    paintLightingNow();
  }, [initialWallHeight, layout, lightsOn, resizeCanvases, syncViewportSlice, paintLightingNow]);

  const frozen = useIsTimeFrozen();

  useEffect(() => {
    if (typeof window === 'undefined' || frozen) return;

    let rafId = 0;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    const handleScroll = () => {
      if (isTimeFrozen() || rafPendingRef.current) return;
      rafPendingRef.current = true;
      rafId = window.requestAnimationFrame(() => {
        rafPendingRef.current = false;
        if (isTimeFrozen()) return;
        syncViewportSlice();
        paintLightingNow();
      });
    };

    const handleResize = () => {
      if (isTimeFrozen()) return;
      if (resizeTimer !== null) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (isTimeFrozen()) return;
        setViewportWidth(window.innerWidth);
        resizeCanvases();
        syncViewportSlice();
        paintLightingNow();
      }, 110);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    // Resync once when unfreezing so scroll/lighting are crisp
    syncViewportSlice();
    paintLightingNow();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeTimer !== null) clearTimeout(resizeTimer);
      rafPendingRef.current = false;
    };
  }, [frozen, syncViewportSlice, resizeCanvases, paintLightingNow]);

  return {
    viewportWidth,
    wallTotalHeight,
    visibleItems,
    visibleTorches,
    contentMaxY: layout.contentMaxY,
    litTorchCount: layout.litTorchCount,
    reportItemHeight,
  };
}
