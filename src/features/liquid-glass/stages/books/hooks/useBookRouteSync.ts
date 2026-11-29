/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef } from 'react';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
  type PendingDeepLinkTarget,
} from '../../../../../context/profileDeepLinkBus';
import { parseNlLocation, syncCleanUrl } from '../../../../../utils/nlRouter';
import type { BookItem } from '../../../booksAudioService';
import { reconstructBookFromMetadata } from './useBookmarks';

interface UseBookRouteSyncOptions {
  books: BookItem[];
  savedBooksCache: BookItem[];
  selectedBook: BookItem | null;
  openBookReader: (book: BookItem) => Promise<void>;
}

export function useBookRouteSync({
  books,
  savedBooksCache,
  selectedBook,
  openBookReader,
}: UseBookRouteSyncOptions) {
  const pendingDeepLinkIdRef = useRef<string | null>(null);

  useEffect(() => {
    const applyProfileTarget = (target: PendingDeepLinkTarget | null) => {
      if (!target || target.category !== 'books') return;
      pendingDeepLinkIdRef.current = null;
      const inCatalog = books.find((b) => b.id === target.itemId);
      const bookObj =
        inCatalog ??
        reconstructBookFromMetadata(
          target.itemId,
          target.title || 'Book',
          target.coverUrl,
          target.metadata,
        );
      void openBookReader(bookObj);
    };

    const initialTarget = consumePendingDeepLink('books');
    if (initialTarget) {
      applyProfileTarget(initialTarget);
    } else {
      const parsed = parseNlLocation();
      if (parsed.page === 'liquidGlass' && parsed.liquidGlassMode === 'books' && parsed.itemId) {
        pendingDeepLinkIdRef.current = parsed.itemId;
      }
    }

    return subscribeDeepLink((target) => {
      if (target.category === 'books') {
        applyProfileTarget(consumePendingDeepLink('books') ?? target);
      }
    });
  }, [books, openBookReader]);

  useEffect(() => {
    const targetId = pendingDeepLinkIdRef.current;
    if (!targetId) return;
    const matched =
      books.find((b) => b.id === targetId) ||
      savedBooksCache.find((b) => b.id === targetId);
    if (matched) {
      pendingDeepLinkIdRef.current = null;
      void openBookReader(matched);
    }
  }, [books, savedBooksCache, openBookReader]);

  useEffect(() => {
    if (pendingDeepLinkIdRef.current) return;
    syncCleanUrl(
      {
        page: 'liquidGlass',
        liquidGlassMode: 'books',
        itemId: selectedBook?.id,
      },
      'replace',
    );
  }, [selectedBook]);
}
