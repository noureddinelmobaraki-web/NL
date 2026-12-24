import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdmin } from '../../../config/admin';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import {
  evictMediaUrlsFromSw,
  subscribeNlEvents,
} from '../../../utils/nlBroadcastSync';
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

const ROOM_PAGE_SIZE = 30;

function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'AbortError') {
    return true;
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return true;
  }
  return false;
}

function revokeUrlsAfterImageLoad(
  previewUrls: string[],
  finalUrls: string[],
  registry?: Set<string>,
): void {
  if (previewUrls.length === 0) return;
  const revokeAll = () => {
    for (let i = 0; i < previewUrls.length; i += 1) {
      const target = previewUrls[i];
      registry?.delete(target);
      try {
        URL.revokeObjectURL(target);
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
  const callerIsAdmin = isAdmin(auth?.user?.email);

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
  const paginationAbortRef = useRef<AbortController | null>(null);
  const activePreviewUrlsRef = useRef<Set<string>>(new Set());

  // Guarantee zero object URL memory leaks if component unmounts during in-flight uploads
  useEffect(() => {
    const registry = activePreviewUrlsRef.current;
    return () => {
      registry.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore revoke error
        }
      });
      registry.clear();
    };
  }, []);

  // Zero-network cross-tab sync for Room wall additions and deletions
  useEffect(() => {
    return subscribeNlEvents((event) => {
      if (event.type === 'ROOM_ITEM_ADDED') {
        setItems((prev) => {
          if (prev.some((it) => it.id === event.item.id)) return prev;
          nextOffsetRef.current += 1;
          return [...prev, event.item];
        });
      } else if (event.type === 'ROOM_ITEM_DELETED') {
        if (event.mediaUrls && event.mediaUrls.length > 0) {
          evictMediaUrlsFromSw(event.mediaUrls);
        }
        setItems((prev) => {
          const next = prev.filter((it) => it.id !== event.itemId);
          if (next.length !== prev.length) {
            nextOffsetRef.current = Math.max(0, nextOffsetRef.current - 1);
          }
          return next;
        });
      }
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    paginationAbortRef.current?.abort();
    paginationAbortRef.current = null;
    loadingMoreRef.current = false;

    setIsLoadingInitial(true);
    setIsLoadingMore(false);
    nextOffsetRef.current = 0;
    hasMoreRef.current = false;

    void fetchRoomItemsPage(0, ROOM_PAGE_SIZE, {
      signal: controller.signal,
      isAdminMode: callerIsAdmin,
    })
      .then((res) => {
        if (cancelled || controller.signal.aborted) return;
        setItems(res.items);
        nextOffsetRef.current = res.items.length;
        hasMoreRef.current = res.hasMore;
        setHasMore(res.hasMore);
      })
      .catch((err) => {
        if (cancelled || controller.signal.aborted || isAbortError(err)) return;
        setItems([]);
        hasMoreRef.current = false;
        setHasMore(false);
      })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setIsLoadingInitial(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
      paginationAbortRef.current?.abort();
      paginationAbortRef.current = null;
    };
  }, [callerIsAdmin]);

  const loadNextPage = useCallback(async () => {
    if (!hasMoreRef.current || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);

    paginationAbortRef.current?.abort();
    const controller = new AbortController();
    paginationAbortRef.current = controller;

    try {
      const res = await fetchRoomItemsPage(nextOffsetRef.current, ROOM_PAGE_SIZE, {
        signal: controller.signal,
        isAdminMode: callerIsAdmin,
      });
      if (controller.signal.aborted) return;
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
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      throw err;
    } finally {
      if (paginationAbortRef.current === controller) {
        paginationAbortRef.current = null;
      }
      loadingMoreRef.current = false;
      if (!controller.signal.aborted) {
        setIsLoadingMore(false);
      }
    }
  }, [callerIsAdmin]);

  const pinItem = useCallback(
    async (draft: RoomDraftPayload, files: File[]): Promise<RoomItem> => {
      const optimisticId = `optimistic_${crypto.randomUUID()}`;
      const localPreviewObjectUrls =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? files.map((file) => {
              const objUrl = URL.createObjectURL(file);
              activePreviewUrlsRef.current.add(objUrl);
              return objUrl;
            })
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
        revokeUrlsAfterImageLoad(
          localPreviewObjectUrls,
          settledItem.mediaUrls,
          activePreviewUrlsRef.current,
        );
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
        revokeUrlsAfterImageLoad(
          localPreviewObjectUrls,
          [],
          activePreviewUrlsRef.current,
        );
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
