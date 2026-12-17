/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Universal Profile Theme Song metadata types & HLS-aware audio attachment helper.
 */

import { getHlsClass } from '../../audio/hlsPool';

export type ThemeSongSource =
  | 'nl-music'
  | 'my-songs'
  | 'og-albums'
  | 'sharat'
  | 'itunes'
  | 'open-music';

export interface ThemeSongMeta {
  source: ThemeSongSource;
  id: string;
  title: string;
  artist?: string;
  url: string;
  coverUrl?: string;
}

const VALID_SOURCES = new Set<ThemeSongSource>([
  'nl-music',
  'my-songs',
  'og-albums',
  'sharat',
  'itunes',
  'open-music',
]);

export function normalizeThemeSongAssetUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${trimmed}`
      : trimmed;
  }
  return undefined;
}

export function sanitizeThemeSongArtist(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .replace(/\s*[·•|-]\s*itunes(?:\s*[·•|-]?\s*30s(?:\s*loop)?)?/gi, '')
    .replace(/^\s*itunes(?:\s*[·•|-]?\s*30s(?:\s*loop)?)?\s*$/gi, '')
    .trim();
  return cleaned || undefined;
}

export function normalizeThemeSongMeta(raw: unknown): ThemeSongMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const url = normalizeThemeSongAssetUrl(obj.url);
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  if (!url || !title || !id) return null;

  const rawSource = typeof obj.source === 'string' ? obj.source.trim() : '';
  const source: ThemeSongSource = VALID_SOURCES.has(rawSource as ThemeSongSource)
    ? (rawSource as ThemeSongSource)
    : 'nl-music';

  const artist = sanitizeThemeSongArtist(obj.artist);
  const coverUrl = normalizeThemeSongAssetUrl(obj.coverUrl);

  return { source, id, title, artist, url, coverUrl };
}

export function isHlsStreamUrl(url: string): boolean {
  return /\.m3u8(\?|$)/i.test(url);
}

/**
 * Attaches either a standard audio/media URL or an `.m3u8` HLS stream to an HTMLAudioElement.
 * Returns a cleanup callback that destroys any temporary Hls.js instance.
 */
export async function attachUniversalAudioSource(
  audio: HTMLAudioElement,
  url: string,
): Promise<() => void> {
  if (!isHlsStreamUrl(url)) {
    audio.src = url;
    audio.load();
    return () => {};
  }

  // Native HLS (Safari / iOS)
  if (audio.canPlayType('application/vnd.apple.mpegurl')) {
    audio.src = url;
    audio.load();
    return () => {};
  }

  // Hls.js fallback for Chromium / Firefox
  try {
    const HlsConstructor = await getHlsClass();
    if (HlsConstructor.isSupported()) {
      const hls = new HlsConstructor({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 20,
      });
      hls.loadSource(url);
      hls.attachMedia(audio);
      return () => {
        try {
          hls.stopLoad();
          hls.detachMedia();
          hls.destroy();
        } catch {
          // ignore cleanup error
        }
      };
    }
  } catch {
    // Fallback to direct assignment below
  }

  audio.src = url;
  audio.load();
  return () => {};
}
