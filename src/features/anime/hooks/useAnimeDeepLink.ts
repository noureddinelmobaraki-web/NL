/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Synchronizes Anime selection & episode number with clean URL routes (`/NL/anime/:id/e/:ep`).
 */

import { useEffect, useRef } from 'react';
import type { AnimeItem } from '../types/anime.types';
import { parseNlLocation, syncCleanUrl } from '../../../utils/nlRouter';

export function useAnimeDeepLink({
  selectedAnime,
  selectedEpisode,
  onSelectFromUrl,
}: {
  selectedAnime: AnimeItem | null;
  selectedEpisode: number;
  onSelectFromUrl: (animeIdParam: string, epParam: number) => void;
}) {
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const parsed = parseNlLocation();
      if (parsed.page === 'anime' && parsed.itemId) {
        onSelectFromUrl(parsed.itemId, Math.max(1, parsed.episode || 1));
      }
    } catch {
      // ignore URL parsing errors
    } finally {
      hydratedRef.current = true;
    }
  }, [onSelectFromUrl]);

  useEffect(() => {
    if (typeof window === 'undefined' || !hydratedRef.current) return;
    if (selectedAnime) {
      const key = String(selectedAnime.malId || selectedAnime.anilistId || selectedAnime.id);
      syncCleanUrl(
        { page: 'anime', itemId: key, episode: selectedEpisode > 0 ? selectedEpisode : undefined },
        'replace',
      );
    } else {
      syncCleanUrl({ page: 'anime' }, 'replace');
    }
  }, [selectedAnime, selectedEpisode]);
}
