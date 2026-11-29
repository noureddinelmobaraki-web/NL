/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef } from 'react';
import { useBackToClose } from '../../../../../hooks/useBackToClose';
import { parseNlLocation, syncCleanUrl } from '../../../../../utils/nlRouter';
import type { AudiobookItem } from '../../../booksAudioService';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
  type PendingDeepLinkTarget,
} from '../../../../../context/profileDeepLinkBus';
import { reconstructAudiobookFromMetadata } from '../AudiobooksStage';

export function useAudiobookRouteSync({
  audiobooks,
  selectedBook,
  openAudiobook,
  handleBackNavigation,
}: {
  audiobooks: AudiobookItem[];
  selectedBook: AudiobookItem | null;
  openAudiobook: (book: AudiobookItem, autoResume?: boolean) => Promise<void>;
  handleBackNavigation: () => void;
}) {
  useBackToClose(Boolean(selectedBook), handleBackNavigation, {
    priority: 25,
    layerId: 'nl-audiobooks-player',
  });

  const pendingDeepLinkIdRef = useRef<string | null>(null);

  useEffect(() => {
    const applyProfileTarget = (target: PendingDeepLinkTarget | null) => {
      if (!target || target.category !== 'audiobooks') return;
      pendingDeepLinkIdRef.current = null;
      const inCatalog = audiobooks.find((b) => b.id === target.itemId);
      const item =
        inCatalog ??
        reconstructAudiobookFromMetadata(
          target.itemId,
          target.title || 'Audiobook',
          target.coverUrl,
          target.metadata,
        );
      void openAudiobook(item, true);
    };

    const initial = consumePendingDeepLink('audiobooks');
    if (initial) {
      applyProfileTarget(initial);
    } else {
      const parsed = parseNlLocation();
      if (
        parsed.page === 'liquidGlass' &&
        parsed.liquidGlassMode === 'audiobooks' &&
        parsed.itemId
      ) {
        pendingDeepLinkIdRef.current = parsed.itemId;
      }
    }

    return subscribeDeepLink((target) => {
      if (target.category === 'audiobooks') {
        applyProfileTarget(consumePendingDeepLink('audiobooks') ?? target);
      }
    });
  }, [audiobooks, openAudiobook]);

  useEffect(() => {
    const targetId = pendingDeepLinkIdRef.current;
    if (!targetId || audiobooks.length === 0) return;
    const matched = audiobooks.find((b) => b.id === targetId);
    if (matched) {
      pendingDeepLinkIdRef.current = null;
      void openAudiobook(matched, true);
    }
  }, [audiobooks, openAudiobook]);

  useEffect(() => {
    if (pendingDeepLinkIdRef.current) return;
    syncCleanUrl(
      {
        page: 'liquidGlass',
        liquidGlassMode: 'audiobooks',
        itemId: selectedBook?.id,
      },
      'replace',
    );
  }, [selectedBook]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedBook) {
        e.stopPropagation();
        e.preventDefault();
        handleBackNavigation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [selectedBook, handleBackNavigation]);
}
