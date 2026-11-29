/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback, useMemo, useState } from 'react';
import { buildNlUrl } from '../../../../../utils/nlRouter';
import { useUserLibrary } from '../../../../account/useUserLibrary';
import type { AudiobookItem } from '../../../booksAudioService';

export function reconstructAudiobookFromMetadata(
  itemId: string,
  title: string,
  coverUrl?: string,
  metadata?: Record<string, unknown>,
): AudiobookItem {
  const m = metadata ?? {};
  return {
    id: itemId,
    librivoxId: typeof m.librivoxId === 'string' ? m.librivoxId : undefined,
    iaId: typeof m.iaId === 'string' ? m.iaId : undefined,
    title: (typeof m.title === 'string' && m.title) || title || 'Audiobook',
    author: (typeof m.author === 'string' && m.author) || 'Unknown Author',
    description: typeof m.description === 'string' ? m.description : undefined,
    language: typeof m.language === 'string' ? m.language : undefined,
    runtime: typeof m.runtime === 'string' ? m.runtime : undefined,
    year: typeof m.year === 'string' || typeof m.year === 'number' ? m.year : undefined,
    coverUrl: (typeof m.coverUrl === 'string' && m.coverUrl) || coverUrl,
    fallbackCoverUrl: typeof m.fallbackCoverUrl === 'string' ? m.fallbackCoverUrl : undefined,
    source: (typeof m.source === 'string' && m.source) || 'librivox',
    chapterCount: typeof m.chapterCount === 'number' ? m.chapterCount : undefined,
    rssUrl: typeof m.rssUrl === 'string' ? m.rssUrl : undefined,
    externalUrl: typeof m.externalUrl === 'string' ? m.externalUrl : undefined,
  };
}

export function useAudiobooksLibrary(audiobooks: AudiobookItem[]) {
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const library = useUserLibrary();
  const savedCloudAudiobooks = library.getByCategory('audiobooks');

  const toggleAudiobookSave = useCallback(
    (item: AudiobookItem, e?: React.MouseEvent) => {
      e?.stopPropagation();
      e?.preventDefault();
      void library.toggle({
        category: 'audiobooks',
        item_id: item.id,
        title: item.title,
        subtitle: item.author,
        cover_url: item.coverUrl || item.fallbackCoverUrl,
        route_url: buildNlUrl({
          page: 'liquidGlass',
          liquidGlassMode: 'audiobooks',
          itemId: item.id,
        }),
        metadata: {
          title: item.title,
          author: item.author,
          librivoxId: item.librivoxId,
          iaId: item.iaId,
          runtime: item.runtime,
          year: item.year,
          language: item.language,
          coverUrl: item.coverUrl,
          fallbackCoverUrl: item.fallbackCoverUrl,
          source: item.source,
          chapterCount: item.chapterCount,
          rssUrl: item.rssUrl,
          externalUrl: item.externalUrl,
        },
      });
    },
    [library],
  );

  const displayedAudiobooks = useMemo(
    () =>
      showSavedOnly
        ? savedCloudAudiobooks.map((rec) => {
            const inCatalog = audiobooks.find((b) => b.id === rec.item_id);
            return (
              inCatalog ??
              reconstructAudiobookFromMetadata(
                rec.item_id,
                rec.title,
                rec.cover_url,
                rec.metadata,
              )
            );
          })
        : audiobooks,
    [showSavedOnly, savedCloudAudiobooks, audiobooks],
  );

  const isSaved = useCallback(
    (id: string) => library.has('audiobooks', id),
    [library],
  );

  return {
    showSavedOnly,
    setShowSavedOnly,
    savedCount: savedCloudAudiobooks.length,
    isSaved,
    toggleAudiobookSave,
    displayedAudiobooks,
  };
}
