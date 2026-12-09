import {
  BUCKET_SIZE,
  PIN_COLORS,
  TORCH_BAY_HEIGHT,
  TORCH_TOP_OFFSET,
} from '../constants/roomConfig';
import type {
  RoomItem,
  RoomLayoutEntry,
  RoomWallLayoutResult,
} from '../types/roomTypes';

const SKYLINE_STEP = 8;
const TORCH_BAY_CLEAR_TOP = 38;
const TORCH_BAY_CLEAR_BOTTOM = 134;

export function hashStr(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getItemTiltDeg(id: string): number {
  const h = hashStr(id);
  const raw = (h % 841) / 100 - 4.2;
  return Math.round(raw * 100) / 100;
}

export function getPinColor(id: string): string {
  const h = hashStr(`${id}:pin`);
  return PIN_COLORS[h % PIN_COLORS.length];
}

export function getNoteAutoMetrics(
  item: Pick<RoomItem, 'title' | 'body'>,
): { width: number; fontSize: number } {
  const titleLen = item.title ? item.title.trim().length : 0;
  const bodyLen = item.body ? item.body.trim().length : 0;
  const totalChars = titleLen + bodyLen;

  if (totalChars <= 45) return { width: 205, fontSize: 19 };
  if (totalChars <= 105) return { width: 252, fontSize: 18 };
  if (totalChars <= 180) return { width: 295, fontSize: 17 };
  return { width: 332, fontSize: 16 };
}

export function getOrganicWidth(item: RoomItem, vw: number): number {
  const isMobile = vw < 640;
  const isTablet = vw >= 640 && vw < 1024;
  const maxContentW = isMobile
    ? Math.max(200, Math.min(336, vw - 76))
    : isTablet
      ? Math.max(240, Math.min(344, vw - 110))
      : 356;

  const layoutKey = item.clientSeed || item.id;
  const h = hashStr(`${layoutKey}:w`);

  switch (item.type) {
    case 'note': {
      const { width } = getNoteAutoMetrics(item);
      return Math.min(width, maxContentW);
    }
    case 'photo': {
      const style = item.style ?? 'polaroid';
      let base = 260;
      if (style === 'gold_museum') base = 258 + (h % 48);
      else if (style === 'walnut_wood') base = 248 + (h % 44);
      else if (style === 'film_35mm') base = 274 + (h % 38);
      else if (style === 'washi_tape') base = 238 + (h % 46);
      else if (style === 'polaroid') base = 228 + (h % 36);
      else base = 246 + (h % 44);
      return Math.min(base, maxContentW);
    }
    case 'photos': {
      const base = 258 + (h % 42);
      return Math.min(base, maxContentW);
    }
    case 'card':
      return Math.min(330, maxContentW);
    case 'voice':
      return Math.min(292, maxContentW);
    case 'audio':
    case 'song': {
      const style = item.style ?? 'cassette';
      if (style === 'vinyl') return Math.min(268, maxContentW);
      if (style === 'glass') return Math.min(296, maxContentW);
      if (style === 'voice_card') return Math.min(292, maxContentW);
      return Math.min(304, maxContentW);
    }
    case 'video':
    case 'youtube': {
      const base = 308 + (h % 40);
      return Math.min(base, maxContentW);
    }
    case 'movie':
    case 'series':
    case 'anime':
    case 'manga':
    case 'art': {
      const base = 220 + (h % 29);
      return Math.min(base, maxContentW);
    }
  }
}

function countWrappedLines(text: string | undefined, charsPerLine: number): number {
  if (!text || !text.trim()) return 0;
  const safeCpl = Math.max(10, charsPerLine);
  const paragraphs = text.split(/\r?\n/);
  let total = 0;
  for (let i = 0; i < paragraphs.length; i += 1) {
    const len = paragraphs[i].trim().length;
    total += Math.max(1, Math.ceil(len / safeCpl));
  }
  return total;
}

export function estimateItemHeight(item: RoomItem, w: number): number {
  const layoutKey = item.clientSeed || item.id;
  const sigExtra = item.signature && item.signature.trim().length > 0 ? 56 : 0;
  const hSeed = hashStr(`${layoutKey}:h`);
  let baseHeight = 220;

  switch (item.type) {
    case 'note': {
      const { fontSize } = getNoteAutoMetrics(item);
      const innerW = Math.max(110, w - 44);
      const cpl = Math.max(12, Math.floor(innerW / (fontSize * 0.54)));
      const titleLines = countWrappedLines(item.title, Math.max(10, cpl - 2));
      const bodyLines = Math.max(1, countWrappedLines(item.body, cpl));
      const titleH = titleLines > 0 ? titleLines * (fontSize * 1.32) + 12 : 0;
      const bodyH = bodyLines * (fontSize * 1.52);
      const subH = item.subtitle && item.subtitle.trim() ? 26 : 0;
      baseHeight = Math.max(168, Math.round(64 + titleH + bodyH + subH));
      break;
    }
    case 'photo': {
      const style = item.style ?? 'polaroid';
      const captionLines = countWrappedLines(item.caption, Math.floor((w - 32) / 7.6));
      const captionH = captionLines > 0 ? captionLines * 20 + 10 : 0;
      const hasStoredAr =
        typeof item.aspectRatio === 'number' &&
        Number.isFinite(item.aspectRatio) &&
        item.aspectRatio > 0;
      const arHeightFactor = hasStoredAr
        ? Math.max(0.5, Math.min(1.8, 1 / item.aspectRatio!))
        : 0.92 + ((hSeed % 34) / 100);
      if (style === 'gold_museum') {
        const imgH = Math.min(360, Math.round((w - 52) * arHeightFactor));
        baseHeight = Math.round(56 + imgH + captionH);
      } else if (style === 'walnut_wood') {
        const imgH = Math.min(360, Math.round((w - 50) * arHeightFactor));
        baseHeight = Math.round(52 + imgH + captionH);
      } else if (style === 'film_35mm') {
        const imgH = Math.min(360, Math.round((w - 24) * (hasStoredAr ? arHeightFactor : 0.82)));
        baseHeight = Math.round(64 + imgH + captionH);
      } else if (style === 'washi_tape') {
        const imgH = Math.min(360, Math.round((w - 18) * arHeightFactor));
        baseHeight = Math.round(30 + imgH + captionH);
      } else if (style === 'bw_stack') {
        const imgH = Math.min(360, Math.round((w - 44) * arHeightFactor));
        baseHeight = Math.round(48 + imgH + captionH);
      } else {
        const wellH = Math.round((w - 26) * 0.75);
        baseHeight = Math.round(52 + wellH + captionH);
      }
      break;
    }
    case 'photos': {
      const captionLines = countWrappedLines(item.caption, Math.floor((w - 30) / 7.6));
      const captionH = captionLines > 0 ? captionLines * 20 + 10 : 0;
      const hasStoredAr =
        typeof item.aspectRatio === 'number' &&
        Number.isFinite(item.aspectRatio) &&
        item.aspectRatio > 0;
      const arHeightFactor = hasStoredAr
        ? Math.max(0.5, Math.min(1.8, 1 / item.aspectRatio!))
        : 0.95;
      const imgH = Math.min(360, Math.round((w - 44) * arHeightFactor));
      baseHeight = Math.round(66 + imgH + captionH);
      break;
    }
    case 'card': {
      const titleLines = countWrappedLines(item.title, Math.floor((w - 56) / 10));
      const bodyLines = countWrappedLines(item.body, Math.floor((w - 56) / 8));
      baseHeight = Math.round(136 + titleLines * 26 + bodyLines * 22);
      break;
    }
    case 'voice': {
      const capLines = countWrappedLines(item.caption ?? item.title, Math.floor((w - 40) / 8));
      baseHeight = Math.round(104 + Math.min(3, capLines) * 20);
      break;
    }
    case 'audio':
    case 'song': {
      const style = item.style ?? 'cassette';
      if (style === 'vinyl') {
        baseHeight = 204;
      } else if (style === 'glass') {
        baseHeight = 86;
      } else if (style === 'voice_card') {
        baseHeight = 104;
      } else {
        baseHeight = Math.round(200 * Math.min(1, w / 304));
      }
      break;
    }
    case 'video':
    case 'youtube': {
      const titleLines = countWrappedLines(
        item.title ?? item.youtubeMeta?.title,
        Math.floor((w - 28) / 8.2),
      );
      const capLines = countWrappedLines(item.caption, Math.floor((w - 28) / 7.8));
      const posterH = Math.round((w - 20) * 0.5625);
      baseHeight = Math.round(34 + posterH + Math.max(1, titleLines) * 21 + capLines * 19);
      break;
    }
    case 'movie':
    case 'series':
    case 'anime':
    case 'manga':
    case 'art': {
      const hasStoredAr =
        typeof item.aspectRatio === 'number' &&
        Number.isFinite(item.aspectRatio) &&
        item.aspectRatio > 0;
      const ar = hasStoredAr
        ? item.aspectRatio!
        : item.type === 'art'
          ? 0.78
          : 0.6667;
      const heightFactor = Math.max(0.55, Math.min(1.75, 1 / ar));
      baseHeight = Math.round(w * heightFactor + 4);
      break;
    }
  }

  return baseHeight + sigExtra;
}

export function getTorchDocX(vw: number): number {
  const rightInset = vw < 640 ? 10 : Math.max(14, Math.min(34, vw * 0.022));
  const halfMount = vw < 640 ? 22 : 28;
  return vw - rightInset - halfMount;
}

function resolveTorchClearY(candidateY: number, h: number): number {
  let y = candidateY;
  const firstK = Math.max(
    0,
    Math.floor((y - (TORCH_TOP_OFFSET + TORCH_BAY_CLEAR_BOTTOM)) / TORCH_BAY_HEIGHT),
  );
  const lastK = Math.max(
    firstK,
    Math.floor((y + h - (TORCH_TOP_OFFSET - TORCH_BAY_CLEAR_TOP)) / TORCH_BAY_HEIGHT),
  );

  for (let k = firstK; k <= lastK; k += 1) {
    const bayCenterY = TORCH_TOP_OFFSET + k * TORCH_BAY_HEIGHT;
    const bayTop = bayCenterY - TORCH_BAY_CLEAR_TOP;
    const bayBottom = bayCenterY + TORCH_BAY_CLEAR_BOTTOM;
    if (y + h > bayTop && y < bayBottom) {
      y = bayBottom + 8;
    }
  }
  return y;
}

function buildStaticShadow(
  x: number,
  y: number,
  w: number,
  h: number,
  torchDocX: number,
  litTorchCount: number,
): {
  cx: string;
  cy: string;
  sx: string;
  sy: string;
  sb: string;
  pinSx: string;
  pinSy: string;
} {
  const itemCx = x + w * 0.5;
  const itemCy = y + h * 0.5;
  const maxIdx = Math.max(0, litTorchCount - 1);
  const nearestIdx = Math.max(
    0,
    Math.min(maxIdx, Math.round((itemCy - TORCH_TOP_OFFSET) / TORCH_BAY_HEIGHT)),
  );

  let startK = Math.max(0, nearestIdx - 2);
  const endK = Math.min(maxIdx, startK + 4);
  startK = Math.max(0, endK - 4);

  let vx = 0;
  let vy = 0;
  let wSum = 0;

  for (let k = startK; k <= endK; k += 1) {
    const tx = torchDocX;
    const ty = TORCH_TOP_OFFSET + k * TORCH_BAY_HEIGHT + 16;
    const dx = itemCx - tx;
    const dy = itemCy - ty;
    const distSq = Math.max(6400, dx * dx + dy * dy);
    const dist = Math.sqrt(distSq);
    const weight = 1 / distSq;
    vx += (dx / dist) * weight;
    vy += (dy / dist) * weight;
    wSum += weight;
  }

  const vLen = Math.hypot(vx, vy) || 1;
  const ux = vx / vLen;
  const uy = vy / vLen;

  const strength = Math.min(1, wSum * 165000);
  const cLen = 2.0 + strength * 2.2;
  const sLen = Math.max(5.5, Math.min(13.5, 5.5 + (1 - strength * 0.3) * 8.0));
  const sBlur = Math.max(7, Math.min(14, 7 + (1 - strength * 0.4) * 7));

  return {
    cx: `${(ux * cLen).toFixed(2)}px`,
    cy: `${(uy * cLen).toFixed(2)}px`,
    sx: `${(ux * sLen).toFixed(2)}px`,
    sy: `${(uy * sLen).toFixed(2)}px`,
    sb: `${sBlur.toFixed(1)}px`,
    pinSx: `${(ux * 3.5).toFixed(2)}px`,
    pinSy: `${(uy * 3.5).toFixed(2)}px`,
  };
}

interface PlacedRect {
  item: RoomItem;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function computeRoomWallLayout(
  items: readonly RoomItem[],
  vw: number,
  measuredHeights?: ReadonlyMap<string, number>,
): RoomWallLayoutResult {
  const safeVw = Math.max(320, Math.round(vw));
  const isMobile = safeVw < 640;
  const torchDocX = getTorchDocX(safeVw);
  const torchZoneLeft = Math.max(0, torchDocX - (isMobile ? 42 : 66));

  const leftMargin = isMobile ? 16 : Math.max(24, Math.min(48, Math.round(safeVw * 0.03)));
  const rightMargin = isMobile ? 20 : Math.max(68, safeVw - torchZoneLeft);
  const topPad = isMobile ? 18 : 28;
  const gapX = isMobile ? 18 : 26;
  const gapY = isMobile ? 22 : 28;
  const padX = 14;
  const padY = 16;

  const cols = Math.max(1, Math.floor(safeVw / SKYLINE_STEP));
  const skyline = new Float64Array(cols);
  skyline.fill(topPad);

  const placed: PlacedRect[] = [];
  const COLLISION_BUCKET_H = 240;
  const placedBuckets = new Map<number, PlacedRect[]>();
  let contentMaxY = 0;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const layoutKey = item.clientSeed || item.id;
    const w = getOrganicWidth(item, safeVw);
    const measured =
      measuredHeights?.get(item.id) ??
      (item.clientSeed ? measuredHeights?.get(item.clientSeed) : undefined);
    const h =
      typeof measured === 'number' && Number.isFinite(measured) && measured > 40
        ? Math.ceil(measured)
        : estimateItemHeight(item, w);
    const hSeed = hashStr(`${layoutKey}:pos`);

    const usableMaxX = Math.max(leftMargin, safeVw - rightMargin - w);
    const cMin = Math.max(0, Math.floor(leftMargin / SKYLINE_STEP));
    const cMax = Math.max(cMin, Math.floor(usableMaxX / SKYLINE_STEP));
    const spanCols = Math.max(1, Math.min(cols, Math.ceil((w + gapX) / SKYLINE_STEP)));

    let bestCol = cMin;
    let bestY = Number.POSITIVE_INFINITY;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let c = cMin; c <= cMax; c += 1) {
      const endC = Math.min(cols, c + spanCols);
      let maxColY = topPad;
      for (let k = c; k < endC; k += 1) {
        if (skyline[k] > maxColY) maxColY = skyline[k];
      }

      const candX = c * SKYLINE_STEP;
      const adjustedY =
        candX + w > torchZoneLeft ? resolveTorchClearY(maxColY, h) : maxColY;

      const organicBias = ((hashStr(`${layoutKey}:${c}`) % 17) - 8) * 1.1;
      const score = adjustedY + organicBias;

      if (score < bestScore) {
        bestScore = score;
        bestY = adjustedY;
        bestCol = c;
      }
    }

    const jitterX = cMax > cMin ? (hSeed % 7) - 3 : 0;
    const jitterY = hSeed % 11;
    const finalX = Math.round(
      Math.max(
        leftMargin,
        Math.min(Math.max(leftMargin, safeVw - rightMargin - w), bestCol * SKYLINE_STEP + jitterX),
      ),
    );
    let finalY = Math.round(bestY + jitterY);
    if (finalX + w > torchZoneLeft) {
      finalY = resolveTorchClearY(finalY, h);
    }

    // O(1) amortized bucketed AABB collision-free nudge against nearby placed rects
    let hasCollision = true;
    let guard = 0;
    while (hasCollision && guard < 64) {
      hasCollision = false;
      guard += 1;
      const cb0 = Math.max(0, Math.floor((finalY - padY) / COLLISION_BUCKET_H));
      const cb1 = Math.max(cb0, Math.floor((finalY + h + padY) / COLLISION_BUCKET_H));
      for (let cb = cb0; cb <= cb1; cb += 1) {
        const nearby = placedBuckets.get(cb);
        if (!nearby) continue;
        for (let p = 0; p < nearby.length; p += 1) {
          const prev = nearby[p];
          const overlapsX = finalX < prev.x + prev.w + padX && finalX + w + padX > prev.x;
          const overlapsY = finalY < prev.y + prev.h + padY && finalY + h + padY > prev.y;
          if (overlapsX && overlapsY) {
            finalY = Math.max(finalY, prev.y + prev.h + padY);
            if (finalX + w > torchZoneLeft) {
              finalY = resolveTorchClearY(finalY, h);
            }
            hasCollision = true;
          }
        }
      }
    }

    const occupyStart = Math.max(0, Math.floor(finalX / SKYLINE_STEP));
    const occupyEnd = Math.min(cols, Math.ceil((finalX + w + gapX) / SKYLINE_STEP));
    const nextSkyY = finalY + h + gapY;
    for (let c = occupyStart; c < occupyEnd; c += 1) {
      if (nextSkyY > skyline[c]) skyline[c] = nextSkyY;
    }

    if (finalY + h > contentMaxY) {
      contentMaxY = finalY + h;
    }
    const newRect: PlacedRect = { item, x: finalX, y: finalY, w, h };
    placed.push(newRect);

    const pb0 = Math.max(0, Math.floor(finalY / COLLISION_BUCKET_H));
    const pb1 = Math.max(pb0, Math.floor((finalY + h) / COLLISION_BUCKET_H));
    for (let pb = pb0; pb <= pb1; pb += 1) {
      let list = placedBuckets.get(pb);
      if (!list) {
        list = [];
        placedBuckets.set(pb, list);
      }
      list.push(newRect);
    }
  }

  const litTorchCount =
    items.length === 0
      ? 1
      : Math.max(
          1,
          Math.floor((contentMaxY + 120 - TORCH_TOP_OFFSET) / TORCH_BAY_HEIGHT) + 1,
        );

  const entries: RoomLayoutEntry[] = new Array(placed.length);
  const spatialBuckets = new Map<number, RoomLayoutEntry[]>();

  for (let i = 0; i < placed.length; i += 1) {
    const rect = placed[i];
    const shadow = buildStaticShadow(
      rect.x,
      rect.y,
      rect.w,
      rect.h,
      torchDocX,
      litTorchCount,
    );
    const entry: RoomLayoutEntry = {
      item: rect.item,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      tiltDeg: getItemTiltDeg(rect.item.clientSeed || rect.item.id),
      pinColor: getPinColor(rect.item.clientSeed || rect.item.id),
      cx: shadow.cx,
      cy: shadow.cy,
      sx: shadow.sx,
      sy: shadow.sy,
      sb: shadow.sb,
      pinSx: shadow.pinSx,
      pinSy: shadow.pinSy,
      cassScale: Math.min(1, rect.w / 304).toFixed(3),
    };

    entries[i] = entry;

    const b0 = Math.floor(entry.y / BUCKET_SIZE);
    const b1 = Math.floor((entry.y + entry.h) / BUCKET_SIZE);
    for (let b = b0; b <= b1; b += 1) {
      let bucket = spatialBuckets.get(b);
      if (!bucket) {
        bucket = [];
        spatialBuckets.set(b, bucket);
      }
      bucket.push(entry);
    }
  }

  return {
    entries,
    spatialBuckets,
    contentMaxY: items.length === 0 ? 0 : contentMaxY,
    litTorchCount,
  };
}
