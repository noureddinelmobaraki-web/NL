/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback, useMemo, useState } from 'react';
import { z } from 'zod';
import { readStore, writeStore } from '../../../../../utils/storage';
import { type BookItem, BookItemSchema } from '../../../services/types';
import { useUserLibrary, type UserLibraryItem } from '../../../../account/useUserLibrary';
import { buildNlUrl } from '../../../../../utils/nlRouter';

const BOOKMARKS_KEY = 'nl_liquid_glass_saved_books_v3';
const BookmarkIdsSchema = z.array(z.string());
const BookmarkItemsSchema = z.array(BookItemSchema);

export function reconstructBookFromMetadata(
  itemId: string,
  title: string,
  coverUrl?: string,
  metadata?: Record<string, unknown>,
): BookItem {
  const m = metadata ?? {};
  return {
    id: itemId,
    title: (typeof m.title === 'string' && m.title) || title || 'Untitled Book',
    author: (typeof m.author === 'string' && m.author) || 'Unknown Author',
    year:
      typeof m.year === 'string' || typeof m.year === 'number'
        ? m.year
        : undefined,
    language: typeof m.language === 'string' ? m.language : undefined,
    coverUrl: (typeof m.coverUrl === 'string' && m.coverUrl) || coverUrl,
    highResCoverUrl:
      typeof m.highResCoverUrl === 'string' ? m.highResCoverUrl : undefined,
    isbn: typeof m.isbn === 'string' ? m.isbn : undefined,
    md5: typeof m.md5 === 'string' ? m.md5 : undefined,
    iaId: typeof m.iaId === 'string' ? m.iaId : undefined,
    gutenbergId: typeof m.gutenbergId === 'string' ? m.gutenbergId : undefined,
    doi: typeof m.doi === 'string' ? m.doi : undefined,
    description: typeof m.description === 'string' ? m.description : undefined,
    rating: typeof m.rating === 'string' ? m.rating : undefined,
    pages: typeof m.pages === 'number' ? m.pages : undefined,
    filesize: typeof m.filesize === 'string' ? m.filesize : undefined,
    ext: typeof m.ext === 'string' ? m.ext : undefined,
    source: typeof m.source === 'string' ? m.source : undefined,
    directReadFormats:
      m.directReadFormats && typeof m.directReadFormats === 'object'
        ? (m.directReadFormats as BookItem['directReadFormats'])
        : undefined,
  };
}

export function useBookmarks() {
  const library = useUserLibrary();
  const [localSavedIds, setLocalSavedIds] = useState<Set<string>>(() => {
    const ids = readStore(BOOKMARKS_KEY, BookmarkIdsSchema, []);
    return new Set(ids);
  });

  const [localSavedBooksCache, setLocalSavedBooksCache] = useState<BookItem[]>(() => {
    return readStore(`${BOOKMARKS_KEY}_items`, BookmarkItemsSchema, []);
  });

  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const cloudBooks = library.getByCategory('books');

  const savedIds = useMemo(() => {
    if (library.isAuthenticated) {
      return new Set(cloudBooks.map((item: UserLibraryItem) => item.item_id));
    }
    return localSavedIds;
  }, [library.isAuthenticated, cloudBooks, localSavedIds]);

  const savedBooksCache = useMemo(() => {
    if (library.isAuthenticated) {
      return cloudBooks.map((rec) =>
        reconstructBookFromMetadata(rec.item_id, rec.title, rec.cover_url, rec.metadata),
      );
    }
    return localSavedBooksCache;
  }, [library.isAuthenticated, cloudBooks, localSavedBooksCache]);

  const toggleBookmark = useCallback(
    (book: BookItem, e?: React.MouseEvent) => {
      e?.stopPropagation();
      e?.preventDefault();

      if (library.isAuthenticated) {
        void library.toggle({
          category: 'books',
          item_id: book.id,
          title: book.title,
          subtitle: book.author,
          cover_url: book.coverUrl || book.highResCoverUrl,
          route_url: buildNlUrl({
            page: 'liquidGlass',
            liquidGlassMode: 'books',
            itemId: book.id,
          }),
          metadata: {
            title: book.title,
            author: book.author,
            year: book.year,
            language: book.language,
            coverUrl: book.coverUrl,
            highResCoverUrl: book.highResCoverUrl,
            isbn: book.isbn,
            md5: book.md5,
            iaId: book.iaId,
            gutenbergId: book.gutenbergId,
            doi: book.doi,
            description: book.description,
            pages: book.pages,
            ext: book.ext,
            source: book.source,
            directReadFormats: book.directReadFormats,
          },
        });
        return;
      }

      setLocalSavedIds((prev) => {
        const next = new Set(prev);
        if (next.has(book.id)) next.delete(book.id);
        else next.add(book.id);
        writeStore(BOOKMARKS_KEY, Array.from(next));
        return next;
      });

      setLocalSavedBooksCache((prev) => {
        const exists = prev.some((b) => b.id === book.id);
        const next = exists ? prev.filter((b) => b.id !== book.id) : [book, ...prev];
        writeStore(`${BOOKMARKS_KEY}_items`, next.slice(0, 100));
        return next;
      });
    },
    [library],
  );

  return {
    savedIds,
    savedBooksCache,
    showSavedOnly,
    setShowSavedOnly,
    toggleBookmark,
  };
}
