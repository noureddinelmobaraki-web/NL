/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Worldwide 30s iTunes Preview audio resolver (`.m4a`) shared by `/` Elohim Sanctum
 * and `/call` via `itunes_song` and as an automatic fallback for `music_song`.
 */

import type { ResolvedCallMediaResult } from './callMediaCatalog';
import type { CallOrbAudioPayload } from './callTypes';

const RANDOM_ITUNES_SEEDS = [
  'Fairuz',
  'Umm Kulthum',
  'ElGrandeToto',
  'Maitre Gims',
  'The Weeknd',
  'Daft Punk',
  'Nujabes',
  'Hans Zimmer',
  'Radiohead',
  'Kendrick Lamar',
  'Tame Impala',
  'Cheb Khaled',
  'Saad Lamjarred',
  'Frank Ocean',
  'Massive Attack',
  'Billie Eilish',
] as const;

let lastItunesUrl = '';

interface ItunesSearchTrack {
  trackName?: string;
  artistName?: string;
  previewUrl?: string;
}

interface ItunesSearchResponse {
  results?: ItunesSearchTrack[];
}

export async function resolveItunesSong(
  query?: string,
  random?: boolean,
  fullListenAndEndCall?: boolean,
): Promise<ResolvedCallMediaResult> {
  const trimmed = query && !random ? query.trim() : '';
  const term =
    trimmed || RANDOM_ITUNES_SEEDS[Math.floor(Math.random() * RANDOM_ITUNES_SEEDS.length)];

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=12`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) {
      return {
        ok: false,
        mediaType: 'itunes_song',
        payload: null,
        message: 'تعذّر الاتصال بمكتبة iTunes حالياً.',
      };
    }

    const data = (await res.json()) as ItunesSearchResponse;
    const tracks = (data.results ?? []).filter(
      (t): t is Required<Pick<ItunesSearchTrack, 'previewUrl' | 'trackName'>> & ItunesSearchTrack =>
        typeof t.previewUrl === 'string' &&
        /^https:\/\//i.test(t.previewUrl) &&
        typeof t.trackName === 'string' &&
        t.trackName.trim().length > 0,
    );

    if (tracks.length === 0) {
      return {
        ok: false,
        mediaType: 'itunes_song',
        payload: null,
        message: 'لم يتم العثور على مقطع مطابق في iTunes.',
      };
    }

    let chosen: (typeof tracks)[number];
    if (trimmed) {
      chosen = tracks.find((t) => t.previewUrl !== lastItunesUrl) ?? tracks[0];
    } else {
      const fresh = tracks.filter((t) => t.previewUrl !== lastItunesUrl);
      const pool = fresh.length > 0 ? fresh : tracks;
      chosen = pool[Math.floor(Math.random() * pool.length)];
    }

    lastItunesUrl = chosen.previewUrl;

    const payload: CallOrbAudioPayload = {
      kind: 'audio',
      url: chosen.previewUrl,
      title: chosen.trackName.trim(),
      artist: chosen.artistName?.trim() || 'iTunes Preview',
      autoplay: true,
    };

    return {
      ok: true,
      mediaType: 'itunes_song',
      payload,
      title: payload.title,
      artist: payload.artist,
      fullListenAndEndCall: Boolean(fullListenAndEndCall),
    };
  } catch {
    return {
      ok: false,
      mediaType: 'itunes_song',
      payload: null,
      message: 'تعذّر البحث في iTunes حالياً.',
    };
  }
}
