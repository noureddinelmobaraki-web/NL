export type CoverMediaType = 'image' | 'gif' | 'video';
export type CoverRotationMode = 'random' | 'sequential' | 'pinned';

export interface ProfileCoverPlaylistItem {
  id: string;
  url: string;
  archivePath?: string | null;
  mediaType: CoverMediaType;
  /** Optional per-item display duration in seconds (min 3s, max 86400s). Null = use playlist defaultIntervalSec. */
  durationSec?: number | null;
  label?: string | null;
  addedAt: number;
}

export interface ProfileCoverPlaylist {
  enabled: boolean;
  mode: CoverRotationMode;
  pinnedItemId: string | null;
  /** Default timer in seconds (min 3s, max 86400s). */
  defaultIntervalSec: number;
  epochMs: number;
  items: ProfileCoverPlaylistItem[];
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov)(?:$|[?#])/i;
const GIF_EXT_RE = /\.gif(?:$|[?#])/i;

export function inferCoverMediaType(url: string, mime?: string | null): CoverMediaType {
  if (mime) {
    if (mime.startsWith('video/')) return 'video';
    if (mime === 'image/gif') return 'gif';
    if (mime.startsWith('image/')) return 'image';
  }
  const check = (() => {
    try {
      const parsed = new URL(url, 'https://example.com');
      const pathParam = parsed.searchParams.get('path');
      return pathParam ? decodeURIComponent(pathParam) : parsed.pathname;
    } catch {
      return url;
    }
  })();
  if (VIDEO_EXT_RE.test(check)) return 'video';
  if (GIF_EXT_RE.test(check)) return 'gif';
  return 'image';
}

export function clampCoverIntervalSec(val: unknown, fallback = 15): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(3, Math.min(86400, Math.round(n)));
}

export function createEmptyCoverPlaylist(seedCoverUrl?: string | null): ProfileCoverPlaylist {
  const now = Date.now();
  const items: ProfileCoverPlaylistItem[] = seedCoverUrl
    ? [
        {
          id: `cov_${now}_0`,
          url: seedCoverUrl,
          archivePath: null,
          mediaType: inferCoverMediaType(seedCoverUrl),
          durationSec: null,
          addedAt: now,
        },
      ]
    : [];
  return {
    enabled: items.length > 1,
    mode: 'random',
    pinnedItemId: null,
    defaultIntervalSec: 15,
    epochMs: now,
    items,
  };
}

export function normalizeCoverPlaylist(raw: unknown): ProfileCoverPlaylist | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: ProfileCoverPlaylistItem[] = [];
  const seen = new Set<string>();

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const url = typeof e.url === 'string' ? e.url.trim() : '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const id =
      typeof e.id === 'string' && e.id.trim() ? e.id.trim() : `cov_${items.length}_${Date.now()}`;
    const mediaType: CoverMediaType =
      e.mediaType === 'video' || e.mediaType === 'gif' || e.mediaType === 'image'
        ? e.mediaType
        : inferCoverMediaType(url);
    const durationSec =
      e.durationSec === null || e.durationSec === undefined || e.durationSec === ''
        ? null
        : clampCoverIntervalSec(e.durationSec, 15);
    items.push({
      id,
      url,
      archivePath: typeof e.archivePath === 'string' ? e.archivePath : null,
      mediaType,
      durationSec,
      label: typeof e.label === 'string' ? e.label : null,
      addedAt: Number.isFinite(Number(e.addedAt)) ? Number(e.addedAt) : Date.now(),
    });
  }

  const mode: CoverRotationMode =
    obj.mode === 'sequential' || obj.mode === 'pinned' || obj.mode === 'random'
      ? obj.mode
      : 'random';

  const pinnedItemId =
    typeof obj.pinnedItemId === 'string' && items.some((i) => i.id === obj.pinnedItemId)
      ? obj.pinnedItemId
      : null;

  return {
    enabled: Boolean(obj.enabled),
    mode,
    pinnedItemId,
    defaultIntervalSec: clampCoverIntervalSec(obj.defaultIntervalSec, 15),
    epochMs: Number.isFinite(Number(obj.epochMs)) ? Number(obj.epochMs) : Date.now(),
    items,
  };
}
