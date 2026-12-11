import type {
  BattleCompetitor,
  BattleDurationTierSec,
  BattleFormat,
} from '../../types/battleTypes';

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
}

const POSTER_W = 1080;
const POSTER_H = 1350;
const IMAGE_LOAD_TIMEOUT_MS = 3000;

const ARABIC_TRANSLIT: Record<string, string> = {
  أ: 'a', إ: 'i', آ: 'a', ا: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'j',
  ح: 'h', خ: 'kh', د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh',
  ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q',
  ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'w', ي: 'y', ى: 'a',
};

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

function loadCorsImage(url?: string): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null);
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

    const timerId = setTimeout(() => finish(null), IMAGE_LOAD_TIMEOUT_MS);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function drawRoundedRectPath(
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

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}...`;
}

function drawBackdropAndFrame(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  const goldGlow = ctx.createRadialGradient(220, 180, 40, 220, 180, 680);
  goldGlow.addColorStop(0, 'rgba(245, 158, 11, 0.30)');
  goldGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  const cyanGlow = ctx.createRadialGradient(880, 1140, 40, 880, 1140, 620);
  cyanGlow.addColorStop(0, 'rgba(6, 182, 212, 0.24)');
  cyanGlow.addColorStop(1, 'rgba(6, 182, 212, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  drawRoundedRectPath(ctx, 36, 36, POSTER_W - 72, POSTER_H - 72, 34);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.52)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawArtworkOrMonogram(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  champion: BattleCompetitor,
): void {
  const artSize = 510;
  const artX = (POSTER_W - artSize) / 2;
  const artY = 232;

  ctx.save();
  drawRoundedRectPath(ctx, artX, artY, artSize, artSize, 28);
  ctx.clip();

  if (img) {
    try {
      ctx.drawImage(img, artX, artY, artSize, artSize);
    } catch {
      drawMonogramFallback(ctx, artX, artY, artSize, champion);
    }
  } else {
    drawMonogramFallback(ctx, artX, artY, artSize, champion);
  }
  ctx.restore();

  drawRoundedRectPath(ctx, artX, artY, artSize, artSize, 28);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawMonogramFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  champion: BattleCompetitor,
): void {
  const grad = ctx.createLinearGradient(x, y, x + size, y + size);
  grad.addColorStop(0, '#1c1917');
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, size, size);

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();

  const initials = (champion.artistName || champion.title || 'NL')
    .trim()
    .slice(0, 2)
    .toUpperCase();
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 116px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, x + size / 2, y + size / 2);
}

function formatModeLabel(format: BattleFormat, bracketSize: number): string {
  if (format === 'knockout') return `KO-${bracketSize}`;
  if (format === 'year_cup') return `YEAR-${bracketSize}`;
  if (format === 'season_league') return 'LEAGUE';
  return 'ELO DUEL';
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

  drawBackdropAndFrame(ctx);

  // Header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 24px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('NL MUSIC BATTLE ARENA', POSTER_W / 2, 102);

  // Champion Pill
  drawRoundedRectPath(ctx, POSTER_W / 2 - 126, 138, 252, 52, 26);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 24px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('CHAMPION', POSTER_W / 2, 165);

  const artImg = await loadCorsImage(payload.champion.coverUrl);
  drawArtworkOrMonogram(ctx, artImg, payload.champion);

  // Artist & Track Title
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    truncateTextToWidth(ctx, payload.champion.artistName, POSTER_W - 140),
    POSTER_W / 2,
    816,
  );

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    truncateTextToWidth(ctx, payload.champion.title, POSTER_W - 160),
    POSTER_W / 2,
    876,
  );

  // Stat Strip
  const statText = [
    payload.countryCode.toUpperCase(),
    payload.genreLabel,
    formatModeLabel(payload.format, payload.bracketSize),
    `${payload.durationTierSec}S`,
    `${Math.round(payload.champion.eloRating)} ELO`,
    `${payload.champion.wins}W`,
  ].join('  |  ');

  drawRoundedRectPath(ctx, 84, 938, POSTER_W - 168, 76, 18);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#fcd34d';
  ctx.font = '600 22px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(truncateTextToWidth(ctx, statText, POSTER_W - 210), POSTER_W / 2, 976);

  // Path to the Crown
  ctx.fillStyle = '#67e8f9';
  ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('PATH TO THE CROWN', POSTER_W / 2, 1074);

  const rivalsLine =
    payload.defeatedRivals.length > 0
      ? payload.defeatedRivals.join('  >  ')
      : `${payload.totalMatches} Duels Completed`;
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '500 25px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateTextToWidth(ctx, rivalsLine, POSTER_W - 150), POSTER_W / 2, 1122);

  if (payload.upsetCount > 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 20px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `${payload.leagueTitle} · ${payload.upsetCount} Upsets Recorded`,
      POSTER_W / 2,
      1172,
    );
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '500 22px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('noureddinelmobaraki.pages.dev/music-battle', POSTER_W / 2, 1266);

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
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return true;
  } catch {
    return false;
  }
}
