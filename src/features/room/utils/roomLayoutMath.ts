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
      const style = item.style ?? 'curled';
      const { width } = getNoteAutoMetrics(item);
      if (style === 'thermal_receipt') return Math.min(238, maxContentW);
      if (style === 'ticket_stub') return Math.min(Math.max(width, 286), maxContentW);
      if (style === 'vintage_telegram' || style === 'blueprint_slip' || style === 'airmail_slip') {
        return Math.min(Math.max(width, 272), maxContentW);
      }
      if (style === 'matchbook_note') return Math.min(Math.max(226, width - 24), maxContentW);
      return Math.min(width, maxContentW);
    }
    case 'photo': {
      const style = item.style ?? 'polaroid';
      let base = 260;
      if (style === 'gold_museum' || style === 'baroque_ornate' || style === 'museum_mat') {
        base = 262 + (h % 44);
      } else if (style === 'walnut_wood' || style === 'wetplate_brass' || style === 'shoji_lattice') {
        base = 252 + (h % 40);
      } else if (style === 'film_35mm' || style === 'slr_viewfinder' || style === 'contact_sheet') {
        base = 278 + (h % 36);
      } else if (style === 'kodak_slide') {
        base = 248 + (h % 28);
      } else if (style === 'washi_tape' || style === 'deckle_washi' || style === 'cyanotype_print') {
        base = 244 + (h % 42);
      } else if (style === 'botanical_taped') {
        base = 258 + (h % 32);
      } else if (style === 'polaroid' || style === 'vintage_polaroid_89') {
        base = 232 + (h % 34);
      } else {
        base = 246 + (h % 44);
      }
      return Math.min(base, maxContentW);
    }
    case 'photos': {
      const base = 262 + (h % 40);
      return Math.min(base, maxContentW);
    }
    case 'card':
      return Math.min(330, maxContentW);
    case 'voice': {
      const style = item.style ?? 'voice_card';
      if (style === 'broadcast_mic') return Math.min(236, maxContentW);
      if (style === 'condenser_tag') return Math.min(242, maxContentW);
      if (style === 'reel_box') return Math.min(258, maxContentW);
      if (style === 'oscilloscope_strip' || style === 'patchbay_plate') {
        return Math.min(312, maxContentW);
      }
      if (style === 'micro_dictaphone' || style === 'field_recorder' || style === 'dictaphone_cart') {
        return Math.min(286, maxContentW);
      }
      if (style === 'telephone_memo') return Math.min(264, maxContentW);
      return Math.min(292, maxContentW);
    }
    case 'audio':
    case 'song': {
      const style = item.style ?? 'cassette';
      if (style === 'vinyl' || style === 'sage_turntable') return Math.min(268, maxContentW);
      if (style === 'cd_jewel' || style === 'minidisc_shell') return Math.min(276, maxContentW);
      if (style === 'vinyl_peek_lp' || style === 'matte_sleeve') return Math.min(296, maxContentW);
      if (style === 'vu_plaque' || style === 'cassette_jcard' || style === 'apple_dark_pill') {
        return Math.min(314, maxContentW);
      }
      if (style === 'spotify_mini_bar') return Math.min(306, maxContentW);
      if (style === 'eight_track') return Math.min(288, maxContentW);
      if (style === 'sheet_folio') return Math.min(278, maxContentW);
      if (style === 'glass') return Math.min(296, maxContentW);
      if (style === 'voice_card') return Math.min(292, maxContentW);
      return Math.min(304, maxContentW);
    }
    case 'video':
    case 'youtube': {
      const style = item.style ?? 'classic_video';
      if (style === 'crt_woodgrain' || style === 'broadcast_pvm' || style === 'cinema_marquee') {
        return Math.min(324 + (h % 28), maxContentW);
      }
      if (style === 'vhs_slipcase' || style === 'cinema_clapper' || style === 'super8_gate' || style === 'hi8_camcorder') {
        return Math.min(316 + (h % 32), maxContentW);
      }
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
      const style = item.style ?? 'curled';
      const { fontSize } = getNoteAutoMetrics(item);
      const innerW = Math.max(110, w - (style === 'ticket_stub' ? 96 : 48));
      const cpl = Math.max(12, Math.floor(innerW / (fontSize * 0.54)));
      const titleLines = countWrappedLines(item.title, Math.max(10, cpl - 2));
      const bodyLines = Math.max(1, countWrappedLines(item.body, cpl));
      const titleH = titleLines > 0 ? titleLines * (fontSize * 1.32) + 12 : 0;
      const bodyH = bodyLines * (fontSize * 1.52);
      const subH = item.subtitle && item.subtitle.trim() ? 26 : 0;
      let chromeExtra = 64;
      if (style === 'thermal_receipt') chromeExtra = 112;
      else if (style === 'vintage_telegram' || style === 'blueprint_slip' || style === 'airmail_slip') {
        chromeExtra = 96;
      } else if (style === 'library_wax_card' || style === 'archival_stamp' || style === 'matchbook_note') {
        chromeExtra = 92;
      } else if (style === 'ticket_stub') {
        chromeExtra = 78;
      }
      baseHeight = Math.max(176, Math.round(chromeExtra + titleH + bodyH + subH));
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
      if (
        style === 'gold_museum' ||
        style === 'baroque_ornate' ||
        style === 'museum_mat' ||
        style === 'wetplate_brass'
      ) {
        const imgH = Math.min(360, Math.round((w - 56) * arHeightFactor));
        baseHeight = Math.round(74 + imgH + captionH);
      } else if (style === 'walnut_wood' || style === 'shoji_lattice') {
        const imgH = Math.min(360, Math.round((w - 50) * arHeightFactor));
        baseHeight = Math.round(62 + imgH + captionH);
      } else if (
        style === 'film_35mm' ||
        style === 'slr_viewfinder' ||
        style === 'contact_sheet'
      ) {
        const imgH = Math.min(360, Math.round((w - 28) * (hasStoredAr ? arHeightFactor : 0.8)));
        baseHeight = Math.round(74 + imgH + captionH);
      } else if (style === 'kodak_slide') {
        const imgH = Math.round((w - 44) * 0.68);
        baseHeight = Math.round(84 + imgH + captionH);
      } else if (
        style === 'washi_tape' ||
        style === 'deckle_washi' ||
        style === 'cyanotype_print'
      ) {
        const imgH = Math.min(360, Math.round((w - 28) * arHeightFactor));
        baseHeight = Math.round(52 + imgH + captionH);
      } else if (style === 'botanical_taped') {
        const imgH = Math.min(360, Math.round((w - 48) * arHeightFactor));
        baseHeight = Math.round(68 + imgH + captionH);
      } else if (style === 'bw_stack') {
        const imgH = Math.min(360, Math.round((w - 44) * arHeightFactor));
        baseHeight = Math.round(48 + imgH + captionH);
      } else {
        const wellH = Math.round((w - 26) * 0.78);
        baseHeight = Math.round(64 + wellH + captionH);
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
      const imgH = Math.min(360, Math.round((w - 48) * arHeightFactor));
      baseHeight = Math.round(82 + imgH + captionH);
      break;
    }
    case 'card': {
      const titleLines = countWrappedLines(item.title, Math.floor((w - 56) / 10));
      const bodyLines = countWrappedLines(item.body, Math.floor((w - 56) / 8));
      baseHeight = Math.round(136 + titleLines * 26 + bodyLines * 22);
      break;
    }
    case 'voice': {
      const style = item.style ?? 'voice_card';
      const capLines = countWrappedLines(item.caption ?? item.title, Math.floor((w - 40) / 8));
      if (style === 'broadcast_mic') baseHeight = 258;
      else if (style === 'condenser_tag') baseHeight = 228;
      else if (style === 'reel_box') baseHeight = 238;
      else if (style === 'micro_dictaphone') baseHeight = 168;
      else if (style === 'oscilloscope_strip') baseHeight = 172;
      else if (style === 'field_recorder') baseHeight = 192;
      else if (style === 'dictaphone_cart') baseHeight = 186;
      else if (style === 'telephone_memo') baseHeight = 204;
      else if (style === 'patchbay_plate') baseHeight = 148;
      else if (style === 'cassette') baseHeight = Math.round(200 * Math.min(1, w / 304));
      else baseHeight = Math.round(104 + Math.min(3, capLines) * 20);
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
      } else if (style === 'cd_jewel') {
        baseHeight = Math.round(w * 0.88) + 18;
      } else if (style === 'minidisc_shell') {
        baseHeight = 236;
      } else if (style === 'vinyl_peek_lp') {
        baseHeight = 228;
      } else if (style === 'vu_plaque') {
        baseHeight = 196;
      } else if (style === 'matte_sleeve') {
        baseHeight = 248;
      } else if (style === 'cassette_jcard') {
        baseHeight = 202;
      } else if (style === 'apple_dark_pill') {
        baseHeight = 148;
      } else if (style === 'spotify_mini_bar') {
        baseHeight = 96;
      } else if (style === 'sage_turntable') {
        baseHeight = 266;
      } else if (style === 'eight_track') {
        baseHeight = 212;
      } else if (style === 'sheet_folio') {
        baseHeight = 220;
      } else {
        baseHeight = Math.round(200 * Math.min(1, w / 304));
      }
      break;
    }
    case 'video':
    case 'youtube': {
      const style = item.style ?? 'classic_video';
      const titleLines = countWrappedLines(
        item.title ?? item.youtubeMeta?.title,
        Math.floor((w - 28) / 8.2),
      );
      const capLines = countWrappedLines(item.caption, Math.floor((w - 28) / 7.8));
      const posterH = Math.round((w - 24) * 0.5625);
      let chromeExtra = 34;
      if (style === 'cinema_clapper') chromeExtra = 92;
      else if (style === 'vhs_slipcase') chromeExtra = 96;
      else if (style === 'crt_woodgrain') chromeExtra = 54;
      else if (style === 'broadcast_pvm') chromeExtra = 78;
      else if (style === 'super8_gate') chromeExtra = 58;
      else if (style === 'cinema_marquee') chromeExtra = 84;
      else if (style === 'hi8_camcorder') chromeExtra = 72;
      baseHeight = Math.round(
        chromeExtra + posterH + Math.max(1, titleLines) * 21 + capLines * 19,
      );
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
