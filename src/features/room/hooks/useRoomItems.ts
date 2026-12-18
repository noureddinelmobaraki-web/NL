import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import type { RoomDraftPayload } from '../components/RoomDirectEditor';
import {
  adminDeleteRoomItem,
  adminUpdateRoomSignature,
  createRoomItem,
  fetchRoomItemsPage,
  readImageAspectRatio,
  reportRoomItem,
} from '../services/roomService';
import type { RoomItem } from '../types/roomTypes';

const ROOM_PAGE_SIZE = 60;

function revokeUrlsAfterImageLoad(
  previewUrls: string[],
  finalUrls: string[],
): void {
  if (previewUrls.length === 0) return;
  const revokeAll = () => {
    for (let i = 0; i < previewUrls.length; i += 1) {
      try {
        URL.revokeObjectURL(previewUrls[i]);
      } catch {
        // ignore revoke error
      }
    }
  };

  if (typeof window === 'undefined' || typeof Image === 'undefined' || finalUrls.length === 0) {
    globalThis.setTimeout(revokeAll, 1500);
    return;
  }

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    revokeAll();
  };

  const guard = window.setTimeout(finish, 8000);
  const probe = new Image();
  probe.onload = () => {
    window.clearTimeout(guard);
    finish();
  };
  probe.onerror = () => {
    window.clearTimeout(guard);
    finish();
  };
  probe.src = finalUrls[0];
}

export interface FailedPinState {
  draft: RoomDraftPayload;
  files: File[];
  error: string;
}

export interface UseRoomItemsResult {
  items: RoomItem[];
  isLoadingInitial: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  isSubmitting: boolean;
  pendingUploadsCount: number;
  lastFailedPin: FailedPinState | null;
  loadNextPage: () => Promise<void>;
  pinItem: (draft: RoomDraftPayload, files: File[]) => Promise<RoomItem>;
  retryLastFailedPin: () => Promise<RoomItem | null>;
  clearLastFailedPin: () => void;
  reportItem: (itemId: string, reason: string) => Promise<void>;
  updateSignature: (itemId: string, signature: string) => Promise<RoomItem>;
  deleteItem: (item: RoomItem) => Promise<void>;
}

export function useRoomItems(): UseRoomItemsResult {
  const auth = useAuthSessionOptional();
  const userId = auth?.user?.id ?? null;

  const [items, setItems] = useState<RoomItem[]>([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [pendingUploadsCount, setPendingUploadsCount] = useState<number>(0);
  const [lastFailedPin, setLastFailedPin] = useState<FailedPinState | null>(null);
  const lastFailedPinRef = useRef<FailedPinState | null>(null);

  const isSubmitting = pendingUploadsCount > 0;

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
      const optimisticId = `optimistic_${crypto.randomUUID()}`;
      const localPreviewObjectUrls =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? files.map((file) => URL.createObjectURL(file))
          : [];

      const isPhotoDraft = draft.type === 'photo' || draft.type === 'photos';
      const optimisticPosterUrl = isPhotoDraft
        ? draft.posterUrl || localPreviewObjectUrls[0]
        : draft.posterUrl ||
          draft.catalogMeta?.posterUrl ||
          draft.songMeta?.coverUrl ||
          draft.youtubeMeta?.thumbnailUrl ||
          (draft.type === 'card' ? localPreviewObjectUrls[0] : undefined);

      const optimisticItem: RoomItem = {
        id: optimisticId,
        clientSeed: optimisticId,
        type: draft.type,
        style: draft.style,
        title: draft.title,
        subtitle: draft.subtitle,
        badge: draft.badge,
        body: draft.body,
        caption: draft.caption,
        artist: draft.artist,
        duration: draft.duration,
        aspectRatio: draft.aspectRatio,
        mediaUrls: localPreviewObjectUrls,
        posterUrl: optimisticPosterUrl,
        youtubeId: draft.youtubeId,
        youtubeMeta: draft.youtubeMeta,
        songMeta: draft.songMeta,
        signature: draft.signature,
        catalogMeta: draft.catalogMeta,
        isPendingUpload: true,
        hfPaths: [],
        authorUserId: userId,
        createdAt: new Date().toISOString(),
      };

      lastFailedPinRef.current = null;
      setLastFailedPin(null);
      setItems((prev) => [...prev, optimisticItem]);
      setPendingUploadsCount((count) => count + 1);

      let enrichedDraft = draft;
      if (
        files.length > 0 &&
        draft.aspectRatio === undefined &&
        (draft.type === 'photo' || draft.type === 'photos' || draft.type === 'card')
      ) {
        const ratio = await readImageAspectRatio(files[0]);
        if (ratio !== undefined) {
          enrichedDraft = { ...draft, aspectRatio: ratio };
          setItems((prev) =>
            prev.map((it) =>
              it.id === optimisticId ? { ...it, aspectRatio: ratio } : it,
            ),
          );
        }
      }

      try {
        const created = await createRoomItem(enrichedDraft, files, userId);
        const settledItem: RoomItem = { ...created, clientSeed: optimisticId };
        setItems((prev) => {
          const hasOptimistic = prev.some((it) => it.id === optimisticId);
          if (hasOptimistic) {
            return prev.map((it) => (it.id === optimisticId ? settledItem : it));
          }
          return prev.some((it) => it.id === settledItem.id)
            ? prev
            : [...prev, settledItem];
        });
        nextOffsetRef.current += 1;
        revokeUrlsAfterImageLoad(localPreviewObjectUrls, settledItem.mediaUrls);
        return settledItem;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to pin memory.';
        const failedState: FailedPinState = {
          draft: enrichedDraft,
          files,
          error: errorMessage,
        };
        lastFailedPinRef.current = failedState;
        setLastFailedPin(failedState);
        setItems((prev) => prev.filter((it) => it.id !== optimisticId));
        revokeUrlsAfterImageLoad(localPreviewObjectUrls, []);
        throw err;
      } finally {
        setPendingUploadsCount((count) => Math.max(0, count - 1));
      }
    },
    [userId],
  );

  const clearLastFailedPin = useCallback(() => {
    lastFailedPinRef.current = null;
    setLastFailedPin(null);
  }, []);

  const retryLastFailedPin = useCallback(async (): Promise<RoomItem | null> => {
    const failed = lastFailedPinRef.current;
    if (!failed) return null;
    return pinItem(failed.draft, failed.files);
  }, [pinItem]);

  const reportItem = useCallback(
    async (itemId: string, reason: string): Promise<void> => {
      await reportRoomItem(itemId, reason, userId);
    },
    [userId],
  );

  const updateSignature = useCallback(
    async (itemId: string, signature: string): Promise<RoomItem> => {
      const updated = await adminUpdateRoomSignature(itemId, signature);
      setItems((prev) =>
        prev.map((it) =>
          it.id === updated.id
            ? { ...updated, clientSeed: it.clientSeed ?? updated.clientSeed }
            : it,
        ),
      );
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
    pendingUploadsCount,
    lastFailedPin,
    loadNextPage,
    pinItem,
    retryLastFailedPin,
    clearLastFailedPin,
    reportItem,
    updateSignature,
    deleteItem,
  };
}
