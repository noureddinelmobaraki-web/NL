import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthOptional } from '../../../context/AuthContext';
import type { RoomDraftPayload } from '../components/RoomDirectEditor';
import {
  adminDeleteRoomItem,
  adminUpdateRoomSignature,
  createRoomItem,
  fetchRoomItemsPage,
  reportRoomItem,
} from '../services/roomService';
import type { RoomItem } from '../types/roomTypes';

const ROOM_PAGE_SIZE = 60;

export interface UseRoomItemsResult {
  items: RoomItem[];
  isLoadingInitial: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  isSubmitting: boolean;
  loadNextPage: () => Promise<void>;
  pinItem: (draft: RoomDraftPayload, files: File[]) => Promise<RoomItem>;
  reportItem: (itemId: string, reason: string) => Promise<void>;
  updateSignature: (itemId: string, signature: string) => Promise<RoomItem>;
  deleteItem: (item: RoomItem) => Promise<void>;
}

export function useRoomItems(): UseRoomItemsResult {
  const auth = useAuthOptional();
  const userId = auth?.user?.id ?? null;

  const [items, setItems] = useState<RoomItem[]>([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const nextOffsetRef = useRef<number>(0);
  const hasMoreRef = useRef<boolean>(false);
  const loadingMoreRef = useRef<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingInitial(true);
    nextOffsetRef.current = 0;
    hasMoreRef.current = false;

    void fetchRoomItemsPage(0, ROOM_PAGE_SIZE)
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        nextOffsetRef.current = res.items.length;
        hasMoreRef.current = res.hasMore;
        setHasMore(res.hasMore);
      })
      .catch(() => {
        if (cancelled) return;
        setItems([]);
        hasMoreRef.current = false;
        setHasMore(false);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingInitial(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const loadNextPage = useCallback(async () => {
    if (!hasMoreRef.current || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);

    try {
      const res = await fetchRoomItemsPage(nextOffsetRef.current, ROOM_PAGE_SIZE);
      nextOffsetRef.current += res.items.length;
      hasMoreRef.current = res.hasMore;
      setHasMore(res.hasMore);

      if (res.items.length > 0) {
        setItems((prev) => {
          const existingIds = new Set(prev.map((it) => it.id));
          const appended = res.items.filter((it) => !existingIds.has(it.id));
          return appended.length > 0 ? [...prev, ...appended] : prev;
        });
      }
    } finally {
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  }, []);

  const pinItem = useCallback(
    async (draft: RoomDraftPayload, files: File[]): Promise<RoomItem> => {
      setIsSubmitting(true);
      try {
        const created = await createRoomItem(draft, files, userId);
        setItems((prev) =>
          prev.some((it) => it.id === created.id) ? prev : [...prev, created],
        );
        nextOffsetRef.current += 1;
        return created;
      } finally {
        setIsSubmitting(false);
      }
    },
    [userId],
  );

  const reportItem = useCallback(
    async (itemId: string, reason: string): Promise<void> => {
      await reportRoomItem(itemId, reason, userId);
    },
    [userId],
  );

  const updateSignature = useCallback(
    async (itemId: string, signature: string): Promise<RoomItem> => {
      const updated = await adminUpdateRoomSignature(itemId, signature);
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      return updated;
    },
    [],
  );

  const deleteItem = useCallback(async (item: RoomItem): Promise<void> => {
    await adminDeleteRoomItem(item);
    setItems((prev) => prev.filter((it) => it.id !== item.id));
    nextOffsetRef.current = Math.max(0, nextOffsetRef.current - 1);
  }, []);

  return {
    items,
    isLoadingInitial,
    isLoadingMore,
    hasMore,
    isSubmitting,
    loadNextPage,
    pinItem,
    reportItem,
    updateSignature,
    deleteItem,
  };
}
