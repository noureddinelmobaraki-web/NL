/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback, useMemo, useState } from 'react';
import { z } from 'zod';
import { readStore, writeStore } from '../../../utils/storage';
import { type BookItem, BookItemSchema } from '../../liquid-glass/services/types';
import { reconstructBookFromMetadata } from '../../liquid-glass/stages/books/hooks/useBookmarks';
import { useUserLibrary, type UserLibraryItem } from '../../account/useUserLibrary';
import { buildNlUrl } from '../../../utils/nlRouter';

const MAGAZINE_BOOKMARKS_KEY = 'nl_magazines_bookmarks_v1';
const MagazineBookmarkIdsSchema = z.array(z.string());
const MagazineBookmarkItemsSchema = z.array(BookItemSchema);

export function useMagazineBookmarks() {
  const library = useUserLibrary();
  const [localSavedIds, setLocalSavedIds] = useState<Set<string>>(() => {
    const ids = readStore(MAGAZINE_BOOKMARKS_KEY, MagazineBookmarkIdsSchema, []);
    return new Set(ids);
  });

  const [localSavedMagazinesCache, setLocalSavedMagazinesCache] = useState<BookItem[]>(() => {
    return readStore(`${MAGAZINE_BOOKMARKS_KEY}_items`, MagazineBookmarkItemsSchema, []);
  });

  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const cloudMagazines = library.getByCategory('magazines');

  const savedIds = useMemo(() => {
    if (library.isAuthenticated) {
      return new Set(cloudMagazines.map((item: UserLibraryItem) => item.item_id));
    }
    return localSavedIds;
  }, [library.isAuthenticated, cloudMagazines, localSavedIds]);

  const savedMagazinesCache = useMemo(() => {
    if (library.isAuthenticated) {
      return cloudMagazines.map((rec) =>
        reconstructBookFromMetadata(rec.item_id, rec.title, rec.cover_url, rec.metadata),
      );
    }
    return localSavedMagazinesCache;
  }, [library.isAuthenticated, cloudMagazines, localSavedMagazinesCache]);

  const toggleBookmark = useCallback(
    (magazine: BookItem, e?: React.MouseEvent) => {
      e?.stopPropagation();
      e?.preventDefault();

      if (library.isAuthenticated) {
        void library.toggle({
          category: 'magazines',
          item_id: magazine.id,
          title: magazine.title,
          subtitle: magazine.author,
          cover_url: magazine.coverUrl || magazine.highResCoverUrl,
          route_url: buildNlUrl({ page: 'magazines', itemId: magazine.id }),
          metadata: {
            title: magazine.title,
            author: magazine.author,
            year: magazine.year,
            language: magazine.language,
            coverUrl: magazine.coverUrl,
            highResCoverUrl: magazine.highResCoverUrl,
            iaId: magazine.iaId,
            md5: magazine.md5,
            description: magazine.description,
            pages: magazine.pages,
            ext: magazine.ext,
            source: magazine.source,
            directReadFormats: magazine.directReadFormats,
          },
        });
        return;
      }

      setLocalSavedIds((prev) => {
        const next = new Set(prev);
        if (next.has(magazine.id)) next.delete(magazine.id);
        else next.add(magazine.id);
        writeStore(MAGAZINE_BOOKMARKS_KEY, Array.from(next));
        return next;
      });

      setLocalSavedMagazinesCache((prev) => {
        const exists = prev.some((m) => m.id === magazine.id);
        const next = exists ? prev.filter((m) => m.id !== magazine.id) : [magazine, ...prev];
        writeStore(`${MAGAZINE_BOOKMARKS_KEY}_items`, next.slice(0, 100));
        return next;
      });
    },
    [library],
  );

  return {
    savedIds,
    savedMagazinesCache,
    showSavedOnly,
    setShowSavedOnly,
    toggleBookmark,
  };
}
