import type {
  BattleCompetitor,
  BattleDurationTierSec,
  BattleFormat,
} from '../../types/battleTypes';

export interface ChampionPathStepPayload {
  roundLabel: string;
  rivalName: string;
  isUpset?: boolean;
}

export interface ChampionExportPayload {
  champion: BattleCompetitor;
  leagueTitle: string;
  countryCode: string;
  genreLabel: string;
  format: BattleFormat;
  durationTierSec: BattleDurationTierSec;
  bracketSize: number;
  totalMatches: number;
  upsetCount: number;
  defeatedRivals: string[];
  /** Structured round-by-round path for pill rendering (preferred over plain defeatedRivals). */
  defeatedRivalSteps?: readonly ChampionPathStepPayload[];
  /** Admin-configured page background image URL from usePageSkinBackground('music-battle'). */
  siteBackgroundUrl?: string | null;
  /** Optional veil opacity (0..0.95) configured by admin for the page background. */
  siteBackgroundVeilOpacity?: number;
  /** Optional fallback artist backdrop URL when no admin image background is set. */
  artistBackdropUrl?: string | null;
  /** Optional liquid-plastic metallic sheen texture URL (defaults to CHAMPION_METAL_SHEEN_URL). */
  cardSheenUrl?: string | null;
}

const POSTER_W = 1080;
const POSTER_H = 1350;
const CARD_X = 64;
const CARD_Y = 72;
const CARD_W = 952;
const CARD_H = 1206;
const CARD_R = 36;

const DEFAULT_LIQUID_SHEEN_URL =
  'https://images.unsplash.com/photo-1786870376519-7987d1c29755?fm=webp&q=75&w=960&auto=format&fit=crop';

const FONT_DISPLAY = '"Archivo", "DM Sans", system-ui, sans-serif';
const FONT_BODY = '"DM Sans", system-ui, -apple-system, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

const SIGNED_QUERY_RE = /(?:^|[?&])(?:X-Amz-Signature|Signature|token)=/i;

const ARABIC_TRANSLIT: Record<string, string> = {
  أ: 'a', إ: 'i', آ: 'a', ا: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'j',
  ح: 'h', خ: 'kh', د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh',
  ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q',
  ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'w', ي: 'y', ى: 'a',
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toAsciiSlug(raw: string): string {
  const normalized = raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  let mapped = '';
  for (const ch of normalized) {
    if (ARABIC_TRANSLIT[ch]) {
      mapped += ARABIC_TRANSLIT[ch];
    } else {
      mapped += ch;
    }
  }
  return mapped
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 56);
}

export function buildChampionExportFilename(
  champion: Pick<BattleCompetitor, 'artistName' | 'title'>,
): string {
  const combined = `${champion.artistName ?? ''} ${champion.title ?? ''}`.trim();
  const slug = toAsciiSlug(combined) || 'winner';
  return `nl-music-battle-champion-${slug}.png`;
}

function buildFlagSvgUrl(countryCode: string): string | null {
  const clean = (countryCode || '').trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(clean)) return null;
  return `https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.2.3/flags/4x3/${clean}.svg`;
}

async function ensurePosterFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.allSettled([
      document.fonts.load('italic 900 68px "Archivo"'),
      document.fonts.load('700 28px "DM Sans"'),
      document.fonts.load('600 24px "DM Sans"'),
      document.fonts.load('700 32px "JetBrains Mono"'),
      document.fonts.load('600 18px "JetBrains Mono"'),
    ]);
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => setTimeout(resolve, 1800)),
    ]);
  } catch {
    // Proceed gracefully with loaded subset
  }
}

function isSupportedImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:')
  );
}

function loadSingleCorsAttempt(
  url: string,
  timeoutMs: number,
): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    const finish = (result: HTMLImageElement | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timerId);
      resolve(result);
    };

    const timerId = setTimeout(() => finish(null), timeoutMs);
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      finish(iw > 0 && ih > 0 ? img : null);
    };
    img.onerror = () => finish(null);
    img.src = url;
  });
}

async function loadCorsImage(
  url: string | null | undefined,
  timeoutMs = 6500,
): Promise<HTMLImageElement | null> {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || !isSupportedImageUrl(trimmed)) return null;

  const firstAttempt = await loadSingleCorsAttempt(trimmed, timeoutMs);
  if (firstAttempt) return firstAttempt;

  const isHttp = trimmed.startsWith('https://') || trimmed.startsWith('http://');
  if (!isHttp || SIGNED_QUERY_RE.test(trimmed)) {
    return null;
  }

  const cacheBusted = `${trimmed}${trimmed.includes('?') ? '&' : '?'}nl_cors=1`;
  return loadSingleCorsAttempt(cacheBusted, timeoutMs);
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  alignY = 0.5,
): boolean {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return false;

  const targetRatio = w / h;
  const sourceRatio = iw / ih;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (sourceRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) * 0.5;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) * clamp(alignY, 0, 1);
  }

  try {
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    return true;
  } catch {
    return false;
  }
}

function drawRoundedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  alignY = 0.5,
): void {
  ctx.save();
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  drawCoverImage(ctx, img, x, y, w, h, alignY);
  ctx.restore();
}

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number,
): number {
  if (!text) return 0;
  if (letterSpacing === 0) return ctx.measureText(text).width;
  let total = 0;
  for (let i = 0; i < text.length; i += 1) {
    total += ctx.measureText(text[i]).width;
    if (i < text.length - 1) total += letterSpacing;
  }
  return total;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  align: 'left' | 'center' | 'right' = 'left',
): void {
  if (!text) return;
  const totalWidth = measureTrackedText(ctx, text, letterSpacing);
  let cursorX = x;
  if (align === 'center') cursorX = x - totalWidth / 2;
  else if (align === 'right') cursorX = x - totalWidth;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + letterSpacing;
  }
  ctx.textAlign = prevAlign;
}

function drawVectorCrown(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const halfW = size * 0.52;
  const halfH = size * 0.42;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, size * 0.08);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy + halfH * 0.55);
  ctx.lineTo(cx - halfW * 1.06, cy - halfH * 0.45);
  ctx.lineTo(cx - halfW * 0.48, cy + halfH * 0.05);
  ctx.lineTo(cx, cy - halfH * 0.92);
  ctx.lineTo(cx + halfW * 0.48, cy + halfH * 0.05);
  ctx.lineTo(cx + halfW * 1.06, cy - halfH * 0.45);
  ctx.lineTo(cx + halfW, cy + halfH * 0.55);
  ctx.closePath();
  ctx.fill();

  roundedRectPath(
    ctx,
    cx - halfW,
    cy + halfH * 0.68,
    halfW * 2,
    Math.max(2, size * 0.14),
    1.5,
  );
  ctx.fill();
  ctx.restore();
}

function drawVectorTrophy(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const s = size * 0.5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, size * 0.1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Cup bowl
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.62, cy - s * 0.78);
  ctx.lineTo(cx + s * 0.62, cy - s * 0.78);
  ctx.lineTo(cx + s * 0.52, cy - s * 0.05);
  ctx.quadraticCurveTo(cx + s * 0.44, cy + s * 0.34, cx, cy + s * 0.36);
  ctx.quadraticCurveTo(cx - s * 0.44, cy + s * 0.34, cx - s * 0.52, cy - s * 0.05);
  ctx.closePath();
  ctx.stroke();

  // Left handle
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.62, cy - s * 0.58);
  ctx.quadraticCurveTo(cx - s * 1.05, cy - s * 0.54, cx - s * 0.96, cy - s * 0.12);
  ctx.quadraticCurveTo(cx - s * 0.88, cy + s * 0.14, cx - s * 0.48, cy + s * 0.08);
  ctx.stroke();

  // Right handle
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.62, cy - s * 0.58);
  ctx.quadraticCurveTo(cx + s * 1.05, cy - s * 0.54, cx + s * 0.96, cy - s * 0.12);
  ctx.quadraticCurveTo(cx + s * 0.88, cy + s * 0.14, cx + s * 0.48, cy + s * 0.08);
  ctx.stroke();

  // Stem & base
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.36);
  ctx.lineTo(cx, cy + s * 0.74);
  ctx.moveTo(cx - s * 0.48, cy + s * 0.78);
  ctx.lineTo(cx + s * 0.48, cy + s * 0.78);
  ctx.stroke();
  ctx.restore();
}

function drawVectorChevron(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const halfW = size * 0.28;
  const halfH = size * 0.44;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, size * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy - halfH);
  ctx.lineTo(cx + halfW, cy);
  ctx.lineTo(cx - halfW, cy + halfH);
  ctx.stroke();
  ctx.restore();
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = 'rgba(245, 227, 176, 0.72)';
  ctx.shadowBlur = Math.max(8, outerR * 0.75);
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  ctx.quadraticCurveTo(cx + innerR * 0.25, cy - innerR * 0.25, cx + outerR, cy);
  ctx.quadraticCurveTo(cx + innerR * 0.25, cy + innerR * 0.25, cx, cy + outerR);
  ctx.quadraticCurveTo(cx - innerR * 0.25, cy + innerR * 0.25, cx - outerR, cy);
  ctx.quadraticCurveTo(cx - innerR * 0.25, cy - innerR * 0.25, cx, cy - outerR);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHardwareRivet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
): void {
  ctx.save();
  // Outer bevel ring
  ctx.beginPath();
  ctx.arc(cx, cy, r + 1.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(4, 7, 14, 0.72)';
  ctx.fill();

  // Metallic chrome cap
  const grad = ctx.createRadialGradient(
    cx - r * 0.35,
    cy - r * 0.35,
    r * 0.1,
    cx,
    cy,
    r,
  );
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.42, '#94a3b8');
  grad.addColorStop(0.82, '#334155');
  grad.addColorStop(1, '#1e293b');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle dark inner ring
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Tiny top-left white specular highlight
  ctx.beginPath();
  ctx.arc(cx - r * 0.32, cy - r * 0.32, Math.max(1.1, r * 0.22), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fill();
  ctx.restore();
}

function compactRoundLabel(rawLabel: string): string {
  const clean = (rawLabel || '').trim();
  if (!clean) return 'RD';
  if (/round of 128/i.test(clean) || /\br128\b/i.test(clean)) return 'R128';
  if (/round of 64/i.test(clean) || /\br64\b/i.test(clean)) return 'R64';
  if (/round of 32/i.test(clean) || /\br32\b/i.test(clean)) return 'R32';
  if (/round of 16/i.test(clean) || /\br16\b/i.test(clean)) return 'R16';
  if (/quarter/i.test(clean) || /\bqf\b/i.test(clean)) return 'QF';
  if (/semi/i.test(clean) || /\bsf\b/i.test(clean)) return 'SF';
  if (/final/i.test(clean)) return 'FINAL';
  return clean.toUpperCase().slice(0, 6);
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

function wrapTitleLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): { fontSize: number; lines: string[] } {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (!normalized) return { fontSize: 66, lines: ['CHAMPION'] };

  const candidateSizes = [66, 60, 54, 48, 44, 40];

  for (const fontSize of candidateSizes) {
    ctx.font = `italic 900 ${fontSize}px ${FONT_DISPLAY}`;
    if (ctx.measureText(normalized).width <= maxWidth) {
      return { fontSize, lines: [normalized] };
    }

    if (maxLines <= 1) continue;

    const words = normalized.split(' ');
    if (words.length < 2) continue;

    const lines: string[] = [];
    let current = '';
    let fits = true;

    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        if (!current) {
          fits = false;
          break;
        }
        lines.push(current);
        current = word;
        if (lines.length >= maxLines) {
          fits = false;
          break;
        }
        if (ctx.measureText(word).width > maxWidth) {
          fits = false;
          break;
        }
      }
    }

    if (fits && current) {
      lines.push(current);
      if (lines.length <= maxLines) {
        return { fontSize, lines };
      }
    }
  }

  // Fallback at minimum font size (40px): cleanly fit into up to maxLines with ellipsis
  const minSize = 40;
  ctx.font = `italic 900 ${minSize}px ${FONT_DISPLAY}`;
  const words = normalized.split(' ');
  if (words.length < 2 || maxLines <= 1) {
    return { fontSize: minSize, lines: [truncateTextToWidth(ctx, normalized, maxWidth)] };
  }

  let firstLine = '';
  let splitIndex = 0;
  for (let i = 0; i < words.length; i += 1) {
    const candidate = firstLine ? `${firstLine} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width <= maxWidth) {
      firstLine = candidate;
      splitIndex = i + 1;
    } else {
      break;
    }
  }

  if (!firstLine) {
    return { fontSize: minSize, lines: [truncateTextToWidth(ctx, normalized, maxWidth)] };
  }

  const remainder = words.slice(splitIndex).join(' ');
  if (!remainder) {
    return { fontSize: minSize, lines: [firstLine] };
  }

  return {
    fontSize: minSize,
    lines: [firstLine, truncateTextToWidth(ctx, remainder, maxWidth)],
  };
}

function formatModeLabel(format: BattleFormat, bracketSize: number): string {
  if (format === 'knockout') return `KO-${bracketSize}`;
  if (format === 'year_cup') return `YEAR-${bracketSize}`;
  if (format === 'season_league') return 'LEAGUE';
  return 'ELO DUEL';
}

function inferRoundLabelsForCount(count: number): string[] {
  const standardFromFinal = ['FINAL', 'SF', 'QF', 'R16', 'R32', 'R64', 'R128'];
  const sliced = standardFromFinal.slice(0, Math.min(count, standardFromFinal.length)).reverse();
  while (sliced.length < count) {
    sliced.unshift(`R${sliced.length + 1}`);
  }
  return sliced;
}

function resolvePathSteps(payload: ChampionExportPayload): ChampionPathStepPayload[] {
  if (payload.defeatedRivalSteps && payload.defeatedRivalSteps.length > 0) {
    return payload.defeatedRivalSteps.slice(-7).map((step) => ({
      roundLabel: compactRoundLabel(step.roundLabel),
      rivalName: step.rivalName.trim(),
      isUpset: Boolean(step.isUpset),
    }));
  }

  const rivals = payload.defeatedRivals
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(-7);
  if (rivals.length === 0) return [];

  const inferredLabels = inferRoundLabelsForCount(rivals.length);
  return rivals.map((rivalName, idx) => ({
    roundLabel: inferredLabels[idx] ?? `R${idx + 1}`,
    rivalName,
    isUpset: false,
  }));
}

function drawLayer1Backdrop(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null,
  veilOpacity?: number,
): void {
  ctx.fillStyle = '#070911';
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  let drewBg = false;
  if (bgImg) {
    drewBg = drawCoverImage(ctx, bgImg, 0, 0, POSTER_W, POSTER_H, 0.45);
  }

  if (drewBg) {
    const veilAlpha = clamp((veilOpacity ?? 0.36) * 0.65, 0.22, 0.48);
    ctx.fillStyle = `rgba(6, 9, 18, ${veilAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);

    const vignette = ctx.createRadialGradient(
      POSTER_W * 0.5,
      POSTER_H * 0.48,
      POSTER_W * 0.22,
      POSTER_W * 0.5,
      POSTER_H * 0.5,
      POSTER_H * 0.68,
    );
    vignette.addColorStop(0, 'rgba(6, 9, 18, 0.05)');
    vignette.addColorStop(1, 'rgba(5, 7, 14, 0.78)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  } else {
    const obsidianBase = ctx.createLinearGradient(0, 0, POSTER_W, POSTER_H);
    obsidianBase.addColorStop(0, '#0a0d17');
    obsidianBase.addColorStop(0.5, '#070911');
    obsidianBase.addColorStop(1, '#090f1a');
    ctx.fillStyle = obsidianBase;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);

    const amberGlow = ctx.createRadialGradient(210, 200, 30, 210, 200, 680);
    amberGlow.addColorStop(0, 'rgba(232, 184, 88, 0.26)');
    amberGlow.addColorStop(0.55, 'rgba(180, 120, 42, 0.08)');
    amberGlow.addColorStop(1, 'rgba(232, 184, 88, 0)');
    ctx.fillStyle = amberGlow;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);

    const cyanGlow = ctx.createRadialGradient(890, 1140, 30, 890, 1140, 640);
    cyanGlow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    cyanGlow.addColorStop(0.55, 'rgba(14, 116, 144, 0.08)');
    cyanGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = cyanGlow;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  }

  // Ultra-subtle 36px studio architectural hairline grid
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 36; x < POSTER_W; x += 36) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, POSTER_H);
  }
  for (let y = 36; y < POSTER_H; y += 36) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(POSTER_W, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

function drawLayer2CollectorCard(
  ctx: CanvasRenderingContext2D,
  sheenImg: HTMLImageElement | null,
): void {
  // Outer drop shadow
  ctx.save();
  roundedRectPath(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, CARD_R);
  ctx.fillStyle = '#0f0d17';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.76)';
  ctx.shadowBlur = 64;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 26;
  ctx.fill();
  ctx.restore();

  // Clipped card interior
  ctx.save();
  roundedRectPath(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, CARD_R);
  ctx.clip();

  // Base liquid obsidian gradient (155deg)
  const cardGrad = ctx.createLinearGradient(
    CARD_X + CARD_W * 0.2,
    CARD_Y,
    CARD_X + CARD_W * 0.85,
    CARD_Y + CARD_H,
  );
  cardGrad.addColorStop(0, '#181322');
  cardGrad.addColorStop(0.52, '#0d1019');
  cardGrad.addColorStop(1, '#16111f');
  ctx.fillStyle = cardGrad;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, CARD_H);

  // Swirling liquid-plastic sheen photo
  if (sheenImg) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    drawCoverImage(ctx, sheenImg, CARD_X, CARD_Y, CARD_W, CARD_H, 0.5);
    ctx.restore();
  }

  // Procedural liquid-plastic specular silk ribbons
  ctx.save();
  const ribbon1Grad = ctx.createLinearGradient(CARD_X, CARD_Y + 90, CARD_X + CARD_W, CARD_Y + 560);
  ribbon1Grad.addColorStop(0, 'rgba(255, 255, 255, 0.075)');
  ribbon1Grad.addColorStop(0.48, 'rgba(180, 160, 220, 0.045)');
  ribbon1Grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = ribbon1Grad;
  ctx.beginPath();
  ctx.moveTo(CARD_X - 40, CARD_Y + 190);
  ctx.bezierCurveTo(
    CARD_X + CARD_W * 0.28,
    CARD_Y + 20,
    CARD_X + CARD_W * 0.65,
    CARD_Y + 410,
    CARD_X + CARD_W + 40,
    CARD_Y + 240,
  );
  ctx.lineTo(CARD_X + CARD_W + 40, CARD_Y + 420);
  ctx.bezierCurveTo(
    CARD_X + CARD_W * 0.64,
    CARD_Y + 570,
    CARD_X + CARD_W * 0.26,
    CARD_Y + 180,
    CARD_X - 40,
    CARD_Y + 340,
  );
  ctx.closePath();
  ctx.fill();

  const ribbon2Grad = ctx.createLinearGradient(CARD_X, CARD_Y + 720, CARD_X + CARD_W, CARD_Y + CARD_H);
  ribbon2Grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  ribbon2Grad.addColorStop(0.5, 'rgba(180, 160, 220, 0.045)');
  ribbon2Grad.addColorStop(1, 'rgba(255, 255, 255, 0.068)');
  ctx.fillStyle = ribbon2Grad;
  ctx.beginPath();
  ctx.moveTo(CARD_X - 40, CARD_Y + 860);
  ctx.bezierCurveTo(
    CARD_X + CARD_W * 0.35,
    CARD_Y + 720,
    CARD_X + CARD_W * 0.7,
    CARD_Y + 1060,
    CARD_X + CARD_W + 40,
    CARD_Y + 900,
  );
  ctx.lineTo(CARD_X + CARD_W + 40, CARD_Y + 1070);
  ctx.bezierCurveTo(
    CARD_X + CARD_W * 0.66,
    CARD_Y + 1190,
    CARD_X + CARD_W * 0.32,
    CARD_Y + 860,
    CARD_X - 40,
    CARD_Y + 1010,
  );
  ctx.closePath();
  ctx.fill();

  // Subtle diagonal vinyl highlight streak
  const vinylGrad = ctx.createLinearGradient(CARD_X + 80, CARD_Y, CARD_X + 540, CARD_Y + 460);
  vinylGrad.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
  vinylGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.015)');
  vinylGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = vinylGrad;
  ctx.beginPath();
  ctx.moveTo(CARD_X, CARD_Y);
  ctx.lineTo(CARD_X + 420, CARD_Y);
  ctx.lineTo(CARD_X, CARD_Y + 460);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Top-center warm gold radial bloom
  const goldBloom = ctx.createRadialGradient(
    CARD_X + CARD_W * 0.5,
    CARD_Y + 150,
    20,
    CARD_X + CARD_W * 0.5,
    CARD_Y + 210,
    460,
  );
  goldBloom.addColorStop(0, 'rgba(232, 198, 112, 0.17)');
  goldBloom.addColorStop(1, 'rgba(232, 198, 112, 0)');
  ctx.fillStyle = goldBloom;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, CARD_H);

  // Bottom-right cool cyan radial bloom
  const cyanBloom = ctx.createRadialGradient(
    CARD_X + CARD_W * 0.84,
    CARD_Y + CARD_H * 0.86,
    20,
    CARD_X + CARD_W * 0.84,
    CARD_Y + CARD_H * 0.86,
    420,
  );
  cyanBloom.addColorStop(0, 'rgba(56, 189, 248, 0.11)');
  cyanBloom.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = cyanBloom;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, CARD_H);

  // Subtle inner glass highlight
  roundedRectPath(ctx, CARD_X + 2, CARD_Y + 2, CARD_W - 4, CARD_H - 4, CARD_R - 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore(); // end interior clip

  // Outer metallic gold foil border
  ctx.save();
  const goldBorder = ctx.createLinearGradient(
    CARD_X,
    CARD_Y,
    CARD_X + CARD_W,
    CARD_Y + CARD_H,
  );
  goldBorder.addColorStop(0, '#f6e5b5');
  goldBorder.addColorStop(0.32, '#c9a14a');
  goldBorder.addColorStop(0.68, '#7a5c1d');
  goldBorder.addColorStop(1, '#e8c670');
  roundedRectPath(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, CARD_R);
  ctx.strokeStyle = goldBorder;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  // 4 chrome hardware corner rivets inset 22px
  const rivetInset = 22;
  drawHardwareRivet(ctx, CARD_X + rivetInset, CARD_Y + rivetInset, 5.5);
  drawHardwareRivet(ctx, CARD_X + CARD_W - rivetInset, CARD_Y + rivetInset, 5.5);
  drawHardwareRivet(ctx, CARD_X + rivetInset, CARD_Y + CARD_H - rivetInset, 5.5);
  drawHardwareRivet(ctx, CARD_X + CARD_W - rivetInset, CARD_Y + CARD_H - rivetInset, 5.5);

  // Top-right gold 4-point sparkles
  drawFourPointSparkle(ctx, CARD_X + CARD_W - 44, CARD_Y + 46, 20, 4.5, '#f5e3b0');
  drawFourPointSparkle(ctx, CARD_X + CARD_W - 24, CARD_Y + 76, 10, 2.5, '#f5e3b0');
}

function drawLayer3HeaderBar(
  ctx: CanvasRenderingContext2D,
  payload: ChampionExportPayload,
  leagueFlagImg: HTMLImageElement | null,
): void {
  const pillY = 114;
  const pillH = 44;
  const pillR = 22;
  const centerY = pillY + pillH / 2;

  const isArtistMode = payload.champion.competitorType === 'artist';
  const isAlbumMode = payload.champion.competitorType === 'album';
  const modeLabel = isArtistMode
    ? 'ARTIST CHAMPION'
    : isAlbumMode
      ? 'ALBUM CHAMPION'
      : 'TRACK CHAMPION';

  // Left — Champion Mode Pill
  ctx.save();
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  const modeTextW = measureTrackedText(ctx, modeLabel, 1.3);
  const crownSize = 18;
  const leftPillX = CARD_X + 44;
  const leftPillW = Math.ceil(20 + crownSize + 10 + modeTextW + 22);

  const leftGrad = ctx.createLinearGradient(leftPillX, pillY, leftPillX, pillY + pillH);
  leftGrad.addColorStop(0, '#1c2f42');
  leftGrad.addColorStop(1, '#132130');
  roundedRectPath(ctx, leftPillX, pillY, leftPillW, pillH, pillR);
  ctx.fillStyle = leftGrad;
  ctx.fill();
  ctx.strokeStyle = '#c9a14a';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawVectorCrown(ctx, leftPillX + 20 + crownSize * 0.5, centerY, crownSize, '#f0d07a');
  ctx.fillStyle = '#f7e8bc';
  drawTrackedText(ctx, modeLabel, leftPillX + 20 + crownSize + 10, centerY + 0.5, 1.3, 'left');
  ctx.restore();

  // Right — Arena Metadata Pill (aligned right to CARD_X + CARD_W - 76 to stay clear of sparkles)
  ctx.save();
  ctx.font = `600 15px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const ccText = (payload.countryCode || 'WW').toUpperCase();
  const modeSuffix = formatModeLabel(payload.format, payload.bracketSize);
  const durationText = `${payload.durationTierSec}S`;
  const sepText = ' · ';
  const flagW = leagueFlagImg ? 24 : 0;
  const flagGap = leagueFlagImg ? 9 : 0;
  const padX = 18;

  const rightEdge = CARD_X + CARD_W - 76;
  const maxRightPillW = Math.min(460, rightEdge - (leftPillX + leftPillW + 18));

  const fixedSegmentsW =
    padX * 2 +
    flagW +
    flagGap +
    ctx.measureText(ccText).width +
    ctx.measureText(sepText).width * 3 +
    ctx.measureText(modeSuffix).width +
    ctx.measureText(durationText).width;
  const maxGenreW = Math.max(48, maxRightPillW - fixedSegmentsW);
  const safeGenre = truncateTextToWidth(ctx, payload.genreLabel || 'All Genres', maxGenreW);

  const rightPillW = Math.min(
    maxRightPillW,
    Math.ceil(fixedSegmentsW + ctx.measureText(safeGenre).width),
  );
  const rightPillX = rightEdge - rightPillW;

  roundedRectPath(ctx, rightPillX, pillY, rightPillW, pillH, pillR);
  ctx.fillStyle = 'rgba(10, 15, 26, 0.66)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let cursorX = rightPillX + padX;
  if (leagueFlagImg) {
    drawRoundedImage(ctx, leagueFlagImg, cursorX, centerY - 9, 24, 18, 3, 0.5);
    cursorX += 24 + flagGap;
  }

  const drawSegment = (text: string, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillText(text, cursorX, centerY + 0.5);
    cursorX += ctx.measureText(text).width;
  };

  drawSegment(ccText, '#e2e8f0');
  drawSegment(sepText, '#7dd3fc');
  drawSegment(safeGenre, '#e2e8f0');
  drawSegment(sepText, '#7dd3fc');
  drawSegment(modeSuffix, '#e2e8f0');
  drawSegment(sepText, '#7dd3fc');
  drawSegment(durationText, '#e2e8f0');
  ctx.restore();
}

function drawVinylFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  const cx = x + size / 2;
  const cy = y + size / 2;

  const bgGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, size * 0.72);
  bgGrad.addColorStop(0, '#1f374f');
  bgGrad.addColorStop(1, '#101d2c');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(x, y, size, size);

  const ringRadii = [size * 0.4, size * 0.31, size * 0.22, size * 0.13];
  ringRadii.forEach((radius, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle =
      idx % 2 === 0 ? 'rgba(232, 198, 112, 0.44)' : 'rgba(232, 198, 112, 0.22)';
    ctx.lineWidth = idx === 0 ? 2.5 : 1.5;
    ctx.stroke();
  });

  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.085, 0, Math.PI * 2);
  ctx.fillStyle = '#c9a14a';
  ctx.fill();

  ctx.fillStyle = '#f5e3b0';
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, 'CHAMPION', cx, y + size - 44, 3.2, 'center');
}

function drawLayer4HeroArtwork(
  ctx: CanvasRenderingContext2D,
  champion: BattleCompetitor,
  coverImg: HTMLImageElement | null,
  portraitBadgeImg: HTMLImageElement | null,
): void {
  const artSize = 430;
  const artX = (POSTER_W - artSize) / 2;
  const artY = 196;
  const artR = 28;
  const isArtistMode = champion.competitorType === 'artist';

  // Ambient gold-cyan halo behind frame
  const halo = ctx.createRadialGradient(
    POSTER_W / 2,
    artY + artSize / 2,
    60,
    POSTER_W / 2,
    artY + artSize / 2,
    285,
  );
  halo.addColorStop(0, 'rgba(232, 198, 112, 0.22)');
  halo.addColorStop(0.62, 'rgba(56, 189, 248, 0.08)');
  halo.addColorStop(1, 'rgba(232, 198, 112, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(artX - 110, artY - 110, artSize + 220, artSize + 220);

  // Frame drop shadow
  ctx.save();
  roundedRectPath(ctx, artX, artY, artSize, artSize, artR);
  ctx.fillStyle = '#142232';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 18;
  ctx.fill();
  ctx.restore();

  // Clipped artwork + jewel-case reflection
  ctx.save();
  roundedRectPath(ctx, artX, artY, artSize, artSize, artR);
  ctx.clip();

  const drewCover = coverImg
    ? drawCoverImage(ctx, coverImg, artX, artY, artSize, artSize, isArtistMode ? 0.18 : 0.5)
    : false;
  if (!drewCover) {
    drawVinylFallback(ctx, artX, artY, artSize);
  }

  // Subtle diagonal plastic jewel-case reflection across top-left ~18%
  const glossGrad = ctx.createLinearGradient(artX, artY, artX + artSize * 0.48, artY + artSize * 0.48);
  glossGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  glossGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.04)');
  glossGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glossGrad;
  ctx.beginPath();
  ctx.moveTo(artX, artY);
  ctx.lineTo(artX + artSize * 0.62, artY);
  ctx.lineTo(artX, artY + artSize * 0.58);
  ctx.closePath();
  ctx.fill();

  // Subtle 1px inner highlight
  roundedRectPath(ctx, artX + 2, artY + 2, artSize - 4, artSize - 4, artR - 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();

  // Metallic gold rim
  ctx.save();
  const rimGrad = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
  rimGrad.addColorStop(0, '#f5e3b0');
  rimGrad.addColorStop(0.52, '#c9a14a');
  rimGrad.addColorStop(1, '#9d792c');
  roundedRectPath(ctx, artX, artY, artSize, artSize, artR);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.restore();

  // Optional bottom-right circular artist portrait mini-badge
  if (!isArtistMode && portraitBadgeImg) {
    const badgeR = 34;
    const badgeCx = artX + artSize - 14 - badgeR;
    const badgeCy = artY + artSize - 14 - badgeR;

    ctx.save();
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeR, 0, Math.PI * 2);
    ctx.clip();
    drawCoverImage(
      ctx,
      portraitBadgeImg,
      badgeCx - badgeR,
      badgeCy - badgeR,
      badgeR * 2,
      badgeR * 2,
      0.18,
    );
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeR, 0, Math.PI * 2);
    ctx.strokeStyle = '#e8c670';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
}

function drawLayer5TitleAndSubtitle(
  ctx: CanvasRenderingContext2D,
  champion: BattleCompetitor,
  champFlagImg: HTMLImageElement | null,
): void {
  const isArtistMode = champion.competitorType === 'artist';
  const isAlbumMode = champion.competitorType === 'album';
  const primaryTitle = (isAlbumMode ? champion.title : champion.artistName || champion.title || 'CHAMPION').toUpperCase();

  const { fontSize, lines } = wrapTitleLines(ctx, primaryTitle, CARD_W - 120, 2);
  const lineHeight = Math.round(fontSize * 1.12);
  const cx = POSTER_W / 2;
  const firstLineCenterY = lines.length === 1 ? 698 : 680;

  ctx.save();
  ctx.font = `italic 900 ${fontSize}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  lines.forEach((line, index) => {
    const lineY = firstLineCenterY + index * lineHeight;

    // Cyan chromatic split
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0, 240, 255, 0.78)';
    ctx.fillText(line, cx - 3.5, lineY);

    // Crimson chromatic split
    ctx.fillStyle = 'rgba(255, 36, 102, 0.78)';
    ctx.fillText(line, cx + 3.5, lineY);

    // Pure-white main title
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
    ctx.fillText(line, cx, lineY);
  });
  ctx.restore();

  // Subtitle row 22px below last title line
  const lastLineBottomY =
    firstLineCenterY + (lines.length - 1) * lineHeight + fontSize * 0.5;
  const subtitleCenterY = Math.min(800, Math.round(lastLineBottomY + 22 + 14));

  const subtitleRaw = isArtistMode
    ? `${(champion.countryCode || 'WW').toUpperCase()}${champion.debutYear ? ` · Since ${champion.debutYear}` : ''}`
    : isAlbumMode
      ? `${champion.artistName}${champion.albumTrackCount ? ` · ${champion.albumTrackCount} Tracks` : ''}`
      : champion.title;

  ctx.save();
  ctx.font = `600 28px ${FONT_BODY}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const flagW = champFlagImg ? 28 : 0;
  const flagH = 21;
  const flagGap = champFlagImg ? 12 : 0;
  const maxTextW = CARD_W - 140 - flagW - flagGap;
  const safeSubtitle = truncateTextToWidth(ctx, subtitleRaw, maxTextW);
  const textW = ctx.measureText(safeSubtitle).width;
  const totalW = flagW + flagGap + textW;
  let cursorX = cx - totalW / 2;

  if (champFlagImg) {
    drawRoundedImage(ctx, champFlagImg, cursorX, subtitleCenterY - flagH / 2, flagW, flagH, 4, 0.5);
    cursorX += flagW + flagGap;
  }

  ctx.fillStyle = '#bae6fd';
  ctx.fillText(safeSubtitle, cursorX, subtitleCenterY + 1);
  ctx.restore();
}

function drawLayer6KpiCards(
  ctx: CanvasRenderingContext2D,
  payload: ChampionExportPayload,
): void {
  const y = 836;
  const h = 114;
  const gap = 18;
  const tileW = 274;
  const totalW = tileW * 3 + gap * 2;
  const startX = CARD_X + Math.round((CARD_W - totalW) / 2);
  const r = 18;

  const cards = [
    {
      label: 'FINAL ELO',
      value: `${Math.round(payload.champion.eloRating)}`,
      valueColor: '#f5e3b0',
      borderColor: 'rgba(232, 198, 112, 0.42)',
    },
    {
      label: 'RECORD',
      value: `${payload.champion.wins}-${payload.champion.losses}`,
      valueColor: '#ffffff',
      borderColor: 'rgba(124, 211, 232, 0.28)',
    },
    {
      label: 'UPSETS',
      value: `${payload.upsetCount}`,
      valueColor: '#38bdf8',
      borderColor: 'rgba(124, 211, 232, 0.28)',
    },
  ];

  cards.forEach((card, index) => {
    const x = startX + index * (tileW + gap);

    ctx.save();
    const fillGrad = ctx.createLinearGradient(x, y, x, y + h);
    fillGrad.addColorStop(0, 'rgba(14, 24, 38, 0.82)');
    fillGrad.addColorStop(1, 'rgba(9, 15, 26, 0.90)');
    roundedRectPath(ctx, x, y, tileW, h, r);
    ctx.fillStyle = fillGrad;
    ctx.fill();
    ctx.strokeStyle = card.borderColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Top 1px specular inner bevel
    ctx.beginPath();
    ctx.moveTo(x + r, y + 1.5);
    ctx.lineTo(x + tileW - r, y + 1.5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Top label
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `600 13px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, card.label, x + tileW / 2, y + 32, 1.5, 'center');

    // Value
    ctx.fillStyle = card.valueColor;
    ctx.font = `700 38px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.value, x + tileW / 2, y + 76);
    ctx.restore();
  });
}

interface MeasuredPathPill {
  roundLabel: string;
  rivalText: string;
  isUpset: boolean;
  roundW: number;
  nameW: number;
  width: number;
}

function drawLayer7PathToCrown(
  ctx: CanvasRenderingContext2D,
  payload: ChampionExportPayload,
): void {
  // Subtle horizontal divider at y = 974
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(CARD_X + 48, 974.5);
  ctx.lineTo(CARD_X + CARD_W - 48, 974.5);
  ctx.stroke();
  ctx.restore();

  // Section header at y = 1004 (centered)
  const headerY = 1004;
  const titleText = 'PATH TO THE CROWN';
  ctx.save();
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  const titleW = measureTrackedText(ctx, titleText, 1.8);
  const trophySize = 18;
  const headerTotalW = trophySize + 10 + titleW;
  const headerStartX = POSTER_W / 2 - headerTotalW / 2;

  drawVectorTrophy(ctx, headerStartX + trophySize / 2, headerY, trophySize, '#38bdf8');
  ctx.fillStyle = '#38bdf8';
  drawTrackedText(ctx, titleText, headerStartX + trophySize + 10, headerY + 0.5, 1.8, 'left');
  ctx.restore();

  const steps = resolvePathSteps(payload);
  const pillH = 40;
  const pillR = 12;
  const padX = 14;
  const innerGap = 8;
  const maxRowW = CARD_W - 96; // 856px
  const chevronSlotW = 24;
  const rowGap = 14;

  if (steps.length === 0) {
    // Fallback pill when no defeated rivals were recorded
    const fallbackText = `${payload.totalMatches} Duels Completed`;
    ctx.save();
    ctx.font = `600 16px ${FONT_BODY}`;
    const pillW = Math.min(maxRowW, Math.ceil(ctx.measureText(fallbackText).width + 40));
    const pillX = POSTER_W / 2 - pillW / 2;
    const pillY = 1082;

    roundedRectPath(ctx, pillX, pillY, pillW, pillH, pillR);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.065)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#f1f5f9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fallbackText, POSTER_W / 2, pillY + pillH / 2 + 0.5);
    ctx.restore();
    return;
  }

  // Measure each pill
  const measured: MeasuredPathPill[] = steps.map((step) => {
    ctx.font = `600 13px ${FONT_MONO}`;
    const roundW = ctx.measureText(step.roundLabel).width;
    ctx.font = `600 16px ${FONT_BODY}`;
    const rivalText = truncateTextToWidth(ctx, step.rivalName, 175);
    const nameW = ctx.measureText(rivalText).width;
    const width = Math.ceil(padX * 2 + roundW + innerGap + nameW);
    return {
      roundLabel: step.roundLabel,
      rivalText,
      isUpset: Boolean(step.isUpset),
      roundW,
      nameW,
      width,
    };
  });

  // Pack pills into up to 2 balanced rows within maxRowW (856px)
  const rows: MeasuredPathPill[][] = [[]];
  let currentRowW = 0;

  for (let i = 0; i < measured.length; i += 1) {
    const pill = measured[i];
    const currentRow = rows[rows.length - 1];
    const addedW = currentRow.length === 0 ? pill.width : chevronSlotW + pill.width;

    if (currentRow.length > 0 && currentRowW + addedW > maxRowW && rows.length < 2) {
      rows.push([pill]);
      currentRowW = pill.width;
    } else {
      currentRow.push(pill);
      currentRowW += addedW;
    }
  }

  // If row 2 still overflows (e.g. 7 very wide names), softly scale down rival name truncation
  const secondRow = rows[1];
  if (secondRow) {
    const row2Total =
      secondRow.reduce((sum, p) => sum + p.width, 0) +
      Math.max(0, secondRow.length - 1) * chevronSlotW;
    if (row2Total > maxRowW) {
      const overflowPerPill = Math.ceil((row2Total - maxRowW) / secondRow.length);
      for (const pill of secondRow) {
        const nextMaxNameW = Math.max(68, pill.nameW - overflowPerPill - 6);
        ctx.font = `600 16px ${FONT_BODY}`;
        pill.rivalText = truncateTextToWidth(ctx, pill.rivalText, nextMaxNameW);
        pill.nameW = ctx.measureText(pill.rivalText).width;
        pill.width = Math.ceil(padX * 2 + pill.roundW + innerGap + pill.nameW);
      }
    }
  }

  const totalBlockH = rows.length * pillH + (rows.length - 1) * rowGap;
  const areaTop = 1032;
  const areaBottom = 1176;
  const startY = Math.round(areaTop + (areaBottom - areaTop - totalBlockH) / 2);

  rows.forEach((row, rowIdx) => {
    const hasTrailingChevron = rowIdx === 0 && rows.length > 1;
    const rowW =
      row.reduce((sum, p) => sum + p.width, 0) +
      Math.max(0, row.length - 1) * chevronSlotW +
      (hasTrailingChevron ? chevronSlotW * 0.75 : 0);

    let cursorX = Math.round(POSTER_W / 2 - rowW / 2);
    const pillY = startY + rowIdx * (pillH + rowGap);
    const pillCenterY = pillY + pillH / 2;

    row.forEach((pill, pillIdx) => {
      ctx.save();
      roundedRectPath(ctx, cursorX, pillY, pill.width, pillH, pillR);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.065)';
      ctx.fill();
      ctx.strokeStyle = pill.isUpset
        ? 'rgba(245, 198, 112, 0.45)'
        : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      ctx.font = `600 13px ${FONT_MONO}`;
      ctx.fillStyle = pill.isUpset ? '#f5e3b0' : '#94a3b8';
      ctx.fillText(pill.roundLabel, cursorX + padX, pillCenterY + 0.5);

      ctx.font = `600 16px ${FONT_BODY}`;
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(pill.rivalText, cursorX + padX + pill.roundW + innerGap, pillCenterY + 0.5);
      ctx.restore();

      cursorX += pill.width;

      if (pillIdx < row.length - 1) {
        drawVectorChevron(ctx, cursorX + chevronSlotW / 2, pillCenterY, 12, '#64748b');
        cursorX += chevronSlotW;
      } else if (hasTrailingChevron) {
        drawVectorChevron(ctx, cursorX + chevronSlotW * 0.45, pillCenterY, 12, '#64748b');
      }
    });
  });
}

function drawLayer8FooterBar(ctx: CanvasRenderingContext2D): void {
  // Subtle hairline divider at y = 1196
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(CARD_X + 48, 1196.5);
  ctx.lineTo(CARD_X + CARD_W - 48, 1196.5);
  ctx.stroke();

  const footerY = 1234;
  ctx.textBaseline = 'middle';

  // Left brand label
  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(245, 227, 176, 0.72)';
  drawTrackedText(ctx, 'NL MUSIC BATTLE ARENA', CARD_X + 48, footerY, 1.4, 'left');

  // Right domain label
  ctx.font = `500 14px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(203, 213, 225, 0.58)';
  ctx.textAlign = 'right';
  ctx.fillText('noureddinelmobaraki.pages.dev/music-battle', CARD_X + CARD_W - 48, footerY);
  ctx.restore();
}

export async function renderChampionPosterToBlob(
  payload: ChampionExportPayload,
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas export requires a browser document context.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas rendering context.');
  }

  const { champion } = payload;
  const isArtistMode = champion.competitorType === 'artist';
  const sameFlagCode =
    (champion.countryCode || '').trim().toLowerCase() ===
    (payload.countryCode || '').trim().toLowerCase();

  const loadBackground = async (): Promise<HTMLImageElement | null> => {
    const siteBg = await loadCorsImage(payload.siteBackgroundUrl);
    if (siteBg) return siteBg;
    return loadCorsImage(payload.artistBackdropUrl);
  };

  const loadCover = async (): Promise<HTMLImageElement | null> => {
    if (isArtistMode) {
      const portrait = await loadCorsImage(champion.artistPortraitUrl || champion.coverUrl);
      if (portrait) return portrait;
      if (champion.artistPortraitUrl && champion.coverUrl && champion.coverUrl !== champion.artistPortraitUrl) {
        return loadCorsImage(champion.coverUrl);
      }
      return null;
    }
    return loadCorsImage(champion.coverUrl);
  };

  const [, bgImg, sheenImg, coverImg, portraitBadgeImg, leagueFlagImg, separateChampFlagImg] =
    await Promise.all([
      ensurePosterFontsLoaded(),
      loadBackground(),
      loadCorsImage(payload.cardSheenUrl ?? DEFAULT_LIQUID_SHEEN_URL),
      loadCover(),
      !isArtistMode && champion.artistPortraitUrl
        ? loadCorsImage(champion.artistPortraitUrl)
        : Promise.resolve(null),
      loadCorsImage(buildFlagSvgUrl(payload.countryCode)),
      sameFlagCode
        ? Promise.resolve(null)
        : loadCorsImage(buildFlagSvgUrl(champion.countryCode)),
    ]);

  const champFlagImg = sameFlagCode ? leagueFlagImg : separateChampFlagImg;

  // 8-Layer Collector Poster Composition (1080 × 1350)
  drawLayer1Backdrop(ctx, bgImg, payload.siteBackgroundVeilOpacity);
  drawLayer2CollectorCard(ctx, sheenImg);
  drawLayer3HeaderBar(ctx, payload, leagueFlagImg);
  drawLayer4HeroArtwork(ctx, champion, coverImg, portraitBadgeImg);
  drawLayer5TitleAndSubtitle(ctx, champion, champFlagImg);
  drawLayer6KpiCards(ctx, payload);
  drawLayer7PathToCrown(ctx, payload);
  drawLayer8FooterBar(ctx);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode champion poster PNG.'));
    }, 'image/png');
  });
}

export async function downloadChampionPosterPng(
  payload: ChampionExportPayload,
): Promise<boolean> {
  try {
    const blob = await renderChampionPosterToBlob(payload);
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = buildChampionExportFilename(payload.champion);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return true;
  } catch {
    return false;
  }
}
