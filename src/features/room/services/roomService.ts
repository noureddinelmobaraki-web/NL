import { isAdmin } from '../../../config/admin';
import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import {
  canUploadFileDirectToR2,
  getWorkerApiBase,
  isR2DirectUploadEnabled,
  isR2MediaUrl,
  purgeEdgeCacheTags,
  releaseR2Media,
  uploadMediaDirectToR2,
} from '../../../services/r2DirectUploadService';
import {
  broadcastNlEvent,
  evictMediaUrlsFromSw,
} from '../../../utils/nlBroadcastSync';
import type { RoomDraftPayload } from '../components/RoomDirectEditor';
import type {
  RoomCatalogKind,
  RoomCatalogMeta,
  RoomItem,
  RoomItemStyle,
  RoomItemType,
  RoomSongMeta,
  RoomUploadFolder,
  RoomYouTubeMeta,
} from '../types/roomTypes';
import {
  compressRoomAudio,
  compressRoomImage,
  compressRoomVideo,
} from '../utils/roomMediaCompress';

const ROOM_WORKER_BASE = getWorkerApiBase();

const ALLOWED_ITEM_TYPES = new Set<RoomItemType>([
  'note',
  'photo',
  'photos',
  'card',
  'voice',
  'audio',
  'song',
  'video',
  'youtube',
  'movie',
  'series',
  'anime',
  'manga',
  'art',
]);

const CATALOG_KINDS = new Set<RoomCatalogKind>([
  'movie',
  'series',
  'anime',
  'manga',
  'art',
]);

const UPLOAD_FOLDERS = new Set<RoomUploadFolder>([
  'photo',
  'photos',
  'card',
  'voice',
  'audio',
  'video',
]);

function asOptionalStr(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (let i = 0; i < val.length; i += 1) {
    const entry = val[i];
    if (typeof entry === 'string' && entry.trim().length > 0) {
      out.push(entry.trim());
    }
  }
  return out;
}

function asOptionalThumbhashArray(val: unknown): string[] | undefined {
  if (!Array.isArray(val)) return undefined;
  const out = val.map((entry) => (typeof entry === 'string' ? entry.trim() : ''));
  return out.some((entry) => entry.length > 0) ? out : undefined;
}

function parseYouTubeMeta(val: unknown): RoomYouTubeMeta | undefined {
  if (!val || typeof val !== 'object') return undefined;
  const obj = val as Record<string, unknown>;
  const videoId = asOptionalStr(obj.videoId);
  if (!videoId) return undefined;
  return {
    videoId,
    title: asOptionalStr(obj.title),
    channelTitle: asOptionalStr(obj.channelTitle),
    duration: asOptionalStr(obj.duration),
    thumbnailUrl: asOptionalStr(obj.thumbnailUrl),
  };
}

function parseSongMeta(val: unknown): RoomSongMeta | undefined {
  if (!val || typeof val !== 'object') return undefined;
  const obj = val as Record<string, unknown>;
  const url = asOptionalStr(obj.url);
  const title = asOptionalStr(obj.title);
  const id = asOptionalStr(obj.id);
  const source = asOptionalStr(obj.source);
  if (!url || !title || !id || !source) return undefined;
  return {
    source,
    id,
    title,
    artist: asOptionalStr(obj.artist),
    url,
    coverUrl: asOptionalStr(obj.coverUrl),
  };
}

function asOptionalNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val;
  }
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function parseCatalogMeta(
  val: unknown,
  fallbackType?: RoomItemType,
  fallbackTitle?: string,
  fallbackPoster?: string,
): RoomCatalogMeta | undefined {
  if (!val || typeof val !== 'object') {
    if (
      fallbackType &&
      CATALOG_KINDS.has(fallbackType as RoomCatalogKind) &&
      fallbackPoster
    ) {
      return {
        kind: fallbackType as RoomCatalogKind,
        sourceId: '',
        title: fallbackTitle || 'Work',
        posterUrl: fallbackPoster,
        routeUrl: '/',
      };
    }
    return undefined;
  }
  const obj = val as Record<string, unknown>;
  const rawKind = asOptionalStr(obj.kind);
  const kind: RoomCatalogKind =
    rawKind && CATALOG_KINDS.has(rawKind as RoomCatalogKind)
      ? (rawKind as RoomCatalogKind)
      : fallbackType && CATALOG_KINDS.has(fallbackType as RoomCatalogKind)
        ? (fallbackType as RoomCatalogKind)
        : 'movie';
  const posterUrl = asOptionalStr(obj.posterUrl) || fallbackPoster || '';
  const title = asOptionalStr(obj.title) || fallbackTitle || 'Untitled';
  const sourceId = asOptionalStr(obj.sourceId) || String(obj.sourceId ?? '');
  const routeUrl = asOptionalStr(obj.routeUrl) || '/';
  const ratingVal =
    typeof obj.rating === 'number' && Number.isFinite(obj.rating) && obj.rating > 0
      ? obj.rating
      : undefined;
  const genres = asStringArray(obj.genres);

  return {
    kind,
    sourceId,
    title,
    originalTitle: asOptionalStr(obj.originalTitle),
    posterUrl,
    logoUrl: asOptionalStr(obj.logoUrl),
    backdropUrl: asOptionalStr(obj.backdropUrl),
    rating: ratingVal,
    year: asOptionalStr(obj.year),
    overview: asOptionalStr(obj.overview),
    genres: genres.length > 0 ? genres : undefined,
    artist: asOptionalStr(obj.artist),
    museum: asOptionalStr(obj.museum),
    routeUrl,
  };
}

export function mapRowToRoomItem(row: Record<string, unknown>): RoomItem {
  const rawType = typeof row.type === 'string' ? row.type.trim() : '';
  const type: RoomItemType = ALLOWED_ITEM_TYPES.has(rawType as RoomItemType)
    ? (rawType as RoomItemType)
    : 'note';

  const rawStyle = asOptionalStr(row.style);
  const title = asOptionalStr(row.title);
  const posterUrl = asOptionalStr(row.poster_url);
  const catalogMeta = parseCatalogMeta(row.catalog_meta, type, title, posterUrl);

  return {
    id: String(row.id ?? ''),
    type,
    style: rawStyle as RoomItemStyle | undefined,
    title,
    subtitle: asOptionalStr(row.subtitle),
    badge: asOptionalStr(row.badge),
    body: asOptionalStr(row.body),
    caption: asOptionalStr(row.caption),
    artist: asOptionalStr(row.artist),
    duration: asOptionalStr(row.duration),
    aspectRatio: asOptionalNumber(row.aspect_ratio),
    isHidden: Boolean(row.is_hidden),
    mediaUrls: asStringArray(row.media_urls),
    posterUrl: posterUrl || catalogMeta?.posterUrl,
    posterThumbhash: asOptionalStr(row.poster_thumbhash),
    mediaThumbhashes: asOptionalThumbhashArray(row.media_thumbhashes),
    youtubeId: asOptionalStr(row.youtube_id),
    youtubeMeta: parseYouTubeMeta(row.youtube_meta),
    songMeta: parseSongMeta(row.song_meta),
    signature: asOptionalStr(row.signature),
    catalogMeta,
    hfPaths: asStringArray(row.hf_paths),
    authorUserId: typeof row.author_user_id === 'string' ? row.author_user_id : null,
    createdAt:
      typeof row.created_at === 'string' && row.created_at
        ? row.created_at
        : new Date().toISOString(),
  };
}

const ROOM_ITEM_COLUMNS =
  'id, type, style, title, subtitle, badge, body, caption, artist, duration, aspect_ratio, is_hidden, media_urls, poster_url, poster_thumbhash, media_thumbhashes, youtube_id, youtube_meta, song_meta, signature, catalog_meta, hf_paths, author_user_id, created_at';
const ROOM_ITEM_FALLBACK_COLUMNS =
  'id, type, style, title, subtitle, badge, body, caption, artist, duration, media_urls, poster_url, youtube_id, youtube_meta, song_meta, signature, hf_paths, author_user_id, created_at';

const ROOM_PAGE_CACHE_TTL_MS = 60_000;
const roomPageCache = new Map<
  string,
  { items: RoomItem[]; hasMore: boolean; fetchedAt: number }
>();
const roomPageInFlight = new Map<string, Promise<{ items: RoomItem[]; hasMore: boolean }>>();

function isEdgePublicProxyEnabled(): boolean {
  try {
    return (
      String(import.meta.env.VITE_ENABLE_EDGE_PUBLIC_PROXY ?? '')
        .trim()
        .toLowerCase() === 'true'
    );
  } catch {
    return false;
  }
}

function createAbortError(): Error {
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

function clearRoomPageCache(): void {
  roomPageCache.clear();
}

export interface FetchRoomItemsPageOptions {
  signal?: AbortSignal;
  isAdminMode?: boolean;
}

async function fetchRoomItemsFromEdgeProxy(
  offset: number,
  limit: number,
): Promise<{ items: RoomItem[]; hasMore: boolean } | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => {
    controller.abort();
  }, 15_000);
  try {
    const url = `${ROOM_WORKER_BASE}/api/public/room-items?limit=${encodeURIComponent(
      String(limit),
    )}&offset=${encodeURIComponent(String(offset))}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      items?: unknown[];
      hasMore?: boolean;
    } | null;
    if (!payload?.ok || !Array.isArray(payload.items)) {
      return null;
    }
    const mapped = payload.items
      .map((row) => mapRowToRoomItem(row as Record<string, unknown>))
      .filter((item) => !item.isHidden);
    const hasMore =
      typeof payload.hasMore === 'boolean'
        ? payload.hasMore
        : payload.items.length === limit;
    return { items: mapped, hasMore };
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchRoomItemsPage(
  offset: number,
  limit = 30,
  options?: FetchRoomItemsPageOptions,
): Promise<{ items: RoomItem[]; hasMore: boolean }> {
  if (options?.signal?.aborted) {
    throw createAbortError();
  }

  const isAdminMode = Boolean(options?.isAdminMode);
  const useEdgeProxy = !isAdminMode && isEdgePublicProxyEnabled();

  if (!isSupabaseConfigured && !useEdgeProxy) {
    return { items: [], hasMore: false };
  }

  const safeOffset = Math.max(0, Math.floor(offset));
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const cacheKey = `${isAdminMode ? 'admin' : 'public'}:${safeOffset}:${safeLimit}`;
  const cached = roomPageCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < ROOM_PAGE_CACHE_TTL_MS) {
    return { items: cached.items, hasMore: cached.hasMore };
  }

  const existing = roomPageInFlight.get(cacheKey);
  if (existing) {
    return raceWithAbort(existing, options?.signal);
  }

  const task = (async (): Promise<{ items: RoomItem[]; hasMore: boolean }> => {
    if (useEdgeProxy) {
      const edgeResult = await fetchRoomItemsFromEdgeProxy(safeOffset, safeLimit);
      if (edgeResult) {
        roomPageCache.set(cacheKey, { ...edgeResult, fetchedAt: Date.now() });
        return edgeResult;
      }
      if (!isSupabaseConfigured) {
        throw new Error('Failed to fetch Room memories.');
      }
    }

    let query = supabase
      .from('room_wall_items')
      .select(ROOM_ITEM_COLUMNS);

    if (!isAdminMode) {
      query = query.or('is_hidden.is.null,is_hidden.eq.false');
    }

    const initialRes = await query
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(safeOffset, safeOffset + safeLimit - 1);

    let data: unknown[] | null = initialRes.data;
    let error = initialRes.error;

    if (
      error &&
      (error.code === 'PGRST204' ||
        error.code === '42703' ||
        /is_hidden|aspect_ratio|catalog_meta|poster_thumbhash|media_thumbhashes/i.test(error.message || ''))
    ) {
      const fallbackRes = await supabase
        .from('room_wall_items')
        .select(ROOM_ITEM_FALLBACK_COLUMNS)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(safeOffset, safeOffset + safeLimit - 1);
      data = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error) {
      throw new Error(error.message || 'Failed to fetch Room memories.');
    }

    const rows = Array.isArray(data) ? data : [];
    const mappedItems = rows.map((row) => mapRowToRoomItem(row as Record<string, unknown>));
    const result = {
      items: isAdminMode ? mappedItems : mappedItems.filter((item) => !item.isHidden),
      hasMore: rows.length === safeLimit,
    };
    roomPageCache.set(cacheKey, { ...result, fetchedAt: Date.now() });
    return result;
  })().finally(() => {
    roomPageInFlight.delete(cacheKey);
  });

  roomPageInFlight.set(cacheKey, task);
  return raceWithAbort(task, options?.signal);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 45000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Upload timed out. Please check your connection and try again.');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

function isRetryableUploadStatus(status: number): boolean {
  return (
    status === 409 ||
    status === 412 ||
    status === 429 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

function formatRoomUploadError(rawError: string | undefined, status: number): string {
  const code = String(rawError || '').trim().toLowerCase();
  switch (code) {
    case 'file_too_large':
      return 'File exceeds the 25 MB limit. Please choose a smaller file.';
    case 'batch_too_large':
      return 'Selected photos exceed the 45 MB total batch limit. Try fewer photos at once.';
    case 'too_many_files':
      return 'You can upload up to 6 photos at a time.';
    case 'empty_file':
    case 'no_files_provided':
      return 'No valid file was detected for upload.';
    case 'invalid_folder':
    case 'invalid_form_data':
      return 'Upload request could not be processed. Please try again.';
    case 'hf_token_missing':
      return 'Cloud media storage is temporarily unavailable.';
    case 'hf_upload_failed':
      return 'Cloud storage is momentarily busy. Tap Retry to finish saving.';
    default:
      if (status === 413) {
        return 'Upload payload is too large. Please try smaller or fewer files.';
      }
      if (status === 429 || status === 502 || status === 503 || status === 504) {
        return 'Cloud storage is momentarily busy. Please tap Retry.';
      }
      return rawError || `Media upload failed (${status}).`;
  }
}

export async function readImageAspectRatio(file: File): Promise<number | undefined> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return undefined;
  }
  if (!file || (file.type && !file.type.startsWith('image/'))) {
    return undefined;
  }
  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
    const ratio = await new Promise<number | undefined>((resolve) => {
      const img = new Image();
      const timeout = window.setTimeout(() => {
        resolve(undefined);
      }, 1500);
      img.onload = () => {
        window.clearTimeout(timeout);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(Math.round((img.naturalWidth / img.naturalHeight) * 1000) / 1000);
        } else {
          resolve(undefined);
        }
      };
      img.onerror = () => {
        window.clearTimeout(timeout);
        resolve(undefined);
      };
      img.src = objectUrl;
    });
    return ratio;
  } catch {
    return undefined;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

async function compressForFolder(file: File, folder: RoomUploadFolder): Promise<File> {
  if (folder === 'photo' || folder === 'photos' || folder === 'card') {
    return compressRoomImage(file);
  }
  if (folder === 'video') {
    return compressRoomVideo(file);
  }
  return compressRoomAudio(file);
}

export interface RoomMediaUploadResult {
  url: string;
  hfPath: string;
  thumbhash?: string | null;
  posterUrl?: string | null;
  posterThumbhash?: string | null;
  posterR2Key?: string | null;
  r2Key?: string | null;
}

export async function uploadRoomMedia(
  file: File,
  folder: RoomUploadFolder,
): Promise<RoomMediaUploadResult> {
  if (!UPLOAD_FOLDERS.has(folder)) {
    throw new Error(`Unsupported upload folder: ${folder}`);
  }

  if (isR2DirectUploadEnabled() && canUploadFileDirectToR2(file, 'room')) {
    const uploaded = await uploadMediaDirectToR2({
      file,
      category: 'room',
    });
    return {
      url: uploaded.publicUrl,
      hfPath: uploaded.r2Key,
      r2Key: uploaded.r2Key,
      thumbhash: uploaded.thumbhash,
      posterUrl: uploaded.posterUrl ?? null,
      posterThumbhash: uploaded.posterThumbhash ?? null,
      posterR2Key: uploaded.posterR2Key ?? null,
    };
  }

  const preparedFile = await compressForFolder(file, folder);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const form = new FormData();
    form.append('folder', folder);
    form.append('file', preparedFile, preparedFile.name || `${folder}.bin`);

    const response = await fetchWithTimeout(
      `${ROOM_WORKER_BASE}/api/room/upload`,
      {
        method: 'POST',
        body: form,
      },
      45000,
    );

    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      status?: number;
      url?: string;
      hfPath?: string;
    } | null;

    if (response.ok && data?.ok && data.url && data.hfPath) {
      return {
        url: data.url,
        hfPath: data.hfPath,
      };
    }

    const upstreamStatus = data?.status || response.status;
    if (attempt === 0 && (isRetryableUploadStatus(response.status) || isRetryableUploadStatus(upstreamStatus))) {
      await sleepMs(450 + Math.floor(Math.random() * 200));
      continue;
    }

    throw new Error(formatRoomUploadError(data?.error, upstreamStatus));
  }

  throw new Error('Cloud storage is momentarily busy. Please tap Retry.');
}

async function uploadRoomLegacyBatch(
  files: File[],
  folder: RoomUploadFolder,
): Promise<RoomMediaUploadResult[]> {
  if (files.length === 0) return [];
  if (files.length === 1) {
    const preparedFile = await compressForFolder(files[0], folder);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const form = new FormData();
      form.append('folder', folder);
      form.append('file', preparedFile, preparedFile.name || `${folder}.bin`);
      const response = await fetchWithTimeout(
        `${ROOM_WORKER_BASE}/api/room/upload`,
        { method: 'POST', body: form },
        45000,
      );
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        status?: number;
        url?: string;
        hfPath?: string;
      } | null;
      if (response.ok && data?.ok && data.url && data.hfPath) {
        return [{ url: data.url, hfPath: data.hfPath }];
      }
      const upstreamStatus = data?.status || response.status;
      if (attempt === 0 && (isRetryableUploadStatus(response.status) || isRetryableUploadStatus(upstreamStatus))) {
        await sleepMs(450 + Math.floor(Math.random() * 200));
        continue;
      }
      throw new Error(formatRoomUploadError(data?.error, upstreamStatus));
    }
    throw new Error('Cloud storage is momentarily busy. Please tap Retry.');
  }

  const preparedFiles = await Promise.all(
    files.map((file) => compressForFolder(file, folder)),
  );

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const form = new FormData();
    form.append('folder', folder);
    for (let i = 0; i < preparedFiles.length; i += 1) {
      const f = preparedFiles[i];
      form.append('files', f, f.name || `${folder}_${i}.bin`);
    }

    const response = await fetchWithTimeout(
      `${ROOM_WORKER_BASE}/api/room/upload-batch`,
      {
        method: 'POST',
        body: form,
      },
      60000,
    );

    if (response.status === 404) {
      const sequentialResults: RoomMediaUploadResult[] = [];
      for (let i = 0; i < preparedFiles.length; i += 1) {
        if (i > 0) {
          await sleepMs(350);
        }
        const single = await uploadRoomLegacyBatch([preparedFiles[i]], folder);
        sequentialResults.push(single[0]);
      }
      return sequentialResults;
    }

    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      status?: number;
      items?: { url?: string; hfPath?: string }[];
    } | null;

    if (
      response.ok &&
      data?.ok &&
      Array.isArray(data.items) &&
      data.items.length === preparedFiles.length &&
      data.items.every((item) => Boolean(item?.url && item?.hfPath))
    ) {
      return data.items.map((item) => ({
        url: String(item.url),
        hfPath: String(item.hfPath),
      }));
    }

    const upstreamStatus = data?.status || response.status;
    if (
      attempt === 0 &&
      (isRetryableUploadStatus(response.status) || isRetryableUploadStatus(upstreamStatus))
    ) {
      await sleepMs(500 + Math.floor(Math.random() * 250));
      continue;
    }

    throw new Error(formatRoomUploadError(data?.error, upstreamStatus));
  }

  throw new Error('Cloud storage is momentarily busy. Please tap Retry.');
}

export async function uploadRoomMediaBatch(
  files: File[],
  folder: RoomUploadFolder,
): Promise<RoomMediaUploadResult[]> {
  if (!UPLOAD_FOLDERS.has(folder)) {
    throw new Error(`Unsupported upload folder: ${folder}`);
  }
  if (files.length === 0) return [];

  if (files.length === 1) {
    const single = await uploadRoomMedia(files[0], folder);
    return [single];
  }

  if (isR2DirectUploadEnabled()) {
    const results = new Array<RoomMediaUploadResult>(files.length);
    const r2Entries: { idx: number; file: File }[] = [];
    const legacyEntries: { idx: number; file: File }[] = [];

    for (let i = 0; i < files.length; i += 1) {
      if (canUploadFileDirectToR2(files[i], 'room')) {
        r2Entries.push({ idx: i, file: files[i] });
      } else {
        legacyEntries.push({ idx: i, file: files[i] });
      }
    }

    if (r2Entries.length > 0) {
      // Upload R2 files sequentially if guest (so Turnstile runs cleanly), or concurrently when signed in
      const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const authToken = sessionData?.session?.access_token ?? null;

      if (authToken) {
        const uploadedList = await Promise.all(
          r2Entries.map(({ file }) =>
            uploadMediaDirectToR2({ file, category: 'room', authToken }).then((u): RoomMediaUploadResult => ({
              url: u.publicUrl,
              hfPath: u.r2Key,
              r2Key: u.r2Key,
              thumbhash: u.thumbhash,
              posterUrl: u.posterUrl ?? null,
              posterThumbhash: u.posterThumbhash ?? null,
              posterR2Key: u.posterR2Key ?? null,
            })),
          ),
        );
        for (let k = 0; k < r2Entries.length; k += 1) {
          results[r2Entries[k].idx] = uploadedList[k];
        }
      } else {
        for (let k = 0; k < r2Entries.length; k += 1) {
          const u = await uploadMediaDirectToR2({ file: r2Entries[k].file, category: 'room' });
          results[r2Entries[k].idx] = {
            url: u.publicUrl,
            hfPath: u.r2Key,
            r2Key: u.r2Key,
            thumbhash: u.thumbhash,
            posterUrl: u.posterUrl ?? null,
            posterThumbhash: u.posterThumbhash ?? null,
            posterR2Key: u.posterR2Key ?? null,
          };
        }
      }
    }

    if (legacyEntries.length > 0) {
      const legacyUploaded = await uploadRoomLegacyBatch(
        legacyEntries.map((e) => e.file),
        folder,
      );
      for (let k = 0; k < legacyEntries.length; k += 1) {
        results[legacyEntries[k].idx] = legacyUploaded[k];
      }
    }

    return results;
  }

  return uploadRoomLegacyBatch(files, folder);
}

export async function fetchRoomYouTubeMeta(videoId: string): Promise<RoomYouTubeMeta> {
  const cleanId = videoId.trim();
  const response = await fetchWithTimeout(
    `${ROOM_WORKER_BASE}/api/room/youtube-meta?id=${encodeURIComponent(cleanId)}`,
    { method: 'GET' },
    12000,
  );

  const data = (await response.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    videoId?: string;
    title?: string;
    channelTitle?: string;
    duration?: string;
    thumbnailUrl?: string;
  } | null;

  if (!response.ok || !data?.ok) {
    throw new Error(data?.error || `YouTube metadata failed (${response.status}).`);
  }

  return {
    videoId: data.videoId || cleanId,
    title: asOptionalStr(data.title),
    channelTitle: asOptionalStr(data.channelTitle),
    duration: asOptionalStr(data.duration),
    thumbnailUrl: asOptionalStr(data.thumbnailUrl),
  };
}

function resolveUploadFolder(type: RoomItemType): RoomUploadFolder | null {
  if (UPLOAD_FOLDERS.has(type as RoomUploadFolder)) {
    return type as RoomUploadFolder;
  }
  return null;
}

export async function createRoomItem(
  draft: RoomDraftPayload,
  files: File[],
  userId?: string | null,
): Promise<RoomItem> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }

  let mediaUrls: string[] = [];
  let hfPaths: string[] = [];
  let uploadedResults: RoomMediaUploadResult[] = [];
  let resolvedAspectRatio = draft.aspectRatio;

  if (files.length > 0) {
    const folder = resolveUploadFolder(draft.type);
    if (!folder) {
      throw new Error(`Type "${draft.type}" does not support file uploads.`);
    }
    if (
      resolvedAspectRatio === undefined &&
      (folder === 'photo' || folder === 'photos' || folder === 'card')
    ) {
      resolvedAspectRatio = await readImageAspectRatio(files[0]);
    }
    uploadedResults = await uploadRoomMediaBatch(files, folder);
    mediaUrls = uploadedResults.map((item) => item.url);
    hfPaths = uploadedResults.map((item) => item.hfPath);
  }

  const isPhotoDraft = draft.type === 'photo' || draft.type === 'photos';
  const extractedVideoPosterUrl =
    draft.type === 'video' ? uploadedResults[0]?.posterUrl || null : null;
  const posterUrl = isPhotoDraft
    ? draft.posterUrl || mediaUrls[0] || null
    : draft.posterUrl ||
      extractedVideoPosterUrl ||
      draft.catalogMeta?.posterUrl ||
      draft.songMeta?.coverUrl ||
      draft.youtubeMeta?.thumbnailUrl ||
      null;

  if (mediaUrls.length === 0 && draft.type === 'card' && posterUrl) {
    mediaUrls = [posterUrl];
  }

  const hasPhotoThumbhashes =
    (isPhotoDraft || draft.type === 'card') &&
    uploadedResults.some((item) => Boolean(item.thumbhash));
  const mediaThumbhashes = hasPhotoThumbhashes
    ? uploadedResults.map((item) => item.thumbhash || '')
    : null;
  const posterThumbhash =
    draft.type === 'video'
      ? uploadedResults[0]?.posterThumbhash || null
      : isPhotoDraft || draft.type === 'card'
        ? uploadedResults[0]?.thumbhash || null
        : null;

  const basePayload = {
    type: draft.type,
    style: draft.style ?? null,
    title: draft.title ?? null,
    subtitle: draft.subtitle ?? null,
    badge: draft.badge ?? null,
    body: draft.body ?? null,
    caption: draft.caption ?? null,
    artist: draft.artist ?? null,
    duration: draft.duration ?? null,
    media_urls: mediaUrls,
    poster_url: posterUrl,
    youtube_id: draft.youtubeId ?? null,
    youtube_meta: draft.youtubeMeta ?? null,
    song_meta: draft.songMeta ?? null,
    signature: draft.signature ?? null,
    hf_paths: hfPaths,
    author_user_id:
      (await supabase.auth.getSession()).data.session?.user?.id ?? userId ?? null,
  };

  const insertPayload = {
    ...basePayload,
    aspect_ratio: resolvedAspectRatio ?? null,
    catalog_meta: draft.catalogMeta ?? null,
    ...(posterThumbhash ? { poster_thumbhash: posterThumbhash } : {}),
    ...(mediaThumbhashes ? { media_thumbhashes: mediaThumbhashes } : {}),
  };

  const initialRes = await supabase
    .from('room_wall_items')
    .insert(insertPayload)
    .select(ROOM_ITEM_COLUMNS)
    .single();

  let data: unknown = initialRes.data;
  let error = initialRes.error;

  if (
    error &&
    (error.code === 'PGRST204' ||
      error.code === '42703' ||
      /aspect_ratio|catalog_meta|poster_thumbhash|media_thumbhashes/i.test(error.message || ''))
  ) {
    const fallbackRes = await supabase
      .from('room_wall_items')
      .insert(basePayload)
      .select(ROOM_ITEM_FALLBACK_COLUMNS)
      .single();
    data = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error || !data) {
    throw new Error(error?.message || 'Failed to pin memory to the wall.');
  }

  clearRoomPageCache();
  void purgeEdgeCacheTags(['room-items']);
  const mapped = mapRowToRoomItem(data as Record<string, unknown>);
  if (mapped.aspectRatio === undefined && resolvedAspectRatio !== undefined) {
    mapped.aspectRatio = resolvedAspectRatio;
  }
  if (mapped.catalogMeta === undefined && draft.catalogMeta) {
    mapped.catalogMeta = draft.catalogMeta;
  }
  if (!mapped.posterThumbhash && posterThumbhash) {
    mapped.posterThumbhash = posterThumbhash;
  }
  if (!mapped.mediaThumbhashes && mediaThumbhashes) {
    mapped.mediaThumbhashes = mediaThumbhashes;
  }
  broadcastNlEvent({ type: 'ROOM_ITEM_ADDED', item: mapped });
  return mapped;
}

export async function pinCatalogWorkToRoom(
  meta: RoomCatalogMeta,
  options?: {
    caption?: string;
    signature?: string;
    userId?: string | null;
  },
): Promise<RoomItem> {
  return createRoomItem(
    {
      type: meta.kind,
      title: meta.title,
      posterUrl: meta.posterUrl,
      caption: options?.caption?.trim() || undefined,
      signature: options?.signature?.trim() || undefined,
      catalogMeta: meta,
      aspectRatio: meta.kind === 'art' ? undefined : 0.6667,
    },
    [],
    options?.userId ?? null,
  );
}

export async function reportRoomItem(
  itemId: string,
  reason: string,
  userId?: string | null,
): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }

  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw new Error('Please enter a report reason.');
  }

  const {
    data: { session: reporterSession },
  } = await supabase.auth.getSession();
  const { error } = await supabase.from('room_wall_reports').insert({
    item_id: itemId,
    reason: trimmedReason,
    reporter_user_id: reporterSession?.user?.id ?? userId ?? null,
  });

  if (error) {
    throw new Error(error.message || 'Failed to submit report.');
  }
}

export async function adminUpdateRoomSignature(
  itemId: string,
  signature: string,
): Promise<RoomItem> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session || !isAdmin(session.user?.email)) {
    throw new Error('Admin privileges required.');
  }

  const { data, error } = await supabase
    .from('room_wall_items')
    .update({ signature: signature.trim() || null })
    .eq('id', itemId)
    .select(ROOM_ITEM_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to update signature.');
  }

  clearRoomPageCache();
  void purgeEdgeCacheTags(['room-items']);
  return mapRowToRoomItem(data as Record<string, unknown>);
}

export async function adminDeleteRoomItem(item: RoomItem): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const callerIsAdmin = isAdmin(session?.user?.email);
  if (!session || !callerIsAdmin) {
    throw new Error('Admin privileges required.');
  }

  const { error } = await supabase
    .from('room_wall_items')
    .delete()
    .eq('id', item.id);

  if (error) {
    throw new Error(error.message || 'Failed to delete memory.');
  }

  clearRoomPageCache();
  const accessToken = session.access_token ?? '';

  // Always purge Room edge cache immediately after delete
  void purgeEdgeCacheTags(['room-items'], accessToken || null);

  const deletedMediaUrls = Array.from(
    new Set(
      [
        ...(Array.isArray(item.mediaUrls) ? item.mediaUrls : []),
        item.posterUrl || '',
      ]
        .map((val) => String(val || '').trim())
        .filter((val) => val.startsWith('http://') || val.startsWith('https://')),
    ),
  );
  if (deletedMediaUrls.length > 0) {
    evictMediaUrlsFromSw(deletedMediaUrls);
  }
  broadcastNlEvent({
    type: 'ROOM_ITEM_DELETED',
    itemId: item.id,
    mediaUrls: deletedMediaUrls.length > 0 ? deletedMediaUrls : undefined,
  });

  // Release any R2-hosted media URLs (including video poster URL) and R2 blob keys
  const r2Candidates = Array.from(
    new Set(
      [
        ...(Array.isArray(item.mediaUrls) ? item.mediaUrls : []),
        item.posterUrl || '',
        ...(Array.isArray(item.hfPaths) ? item.hfPaths : []),
      ]
        .map((val) => String(val || '').trim())
        .filter((val) => val.length > 0 && isR2MediaUrl(val)),
    ),
  );

  if (r2Candidates.length > 0 && accessToken) {
    await Promise.allSettled(
      r2Candidates.map((target) =>
        releaseR2Media({
          url: target.startsWith('http://') || target.startsWith('https://') ? target : undefined,
          r2Key:
            !target.startsWith('http://') && !target.startsWith('https://') ? target : undefined,
          authToken: accessToken,
          isAdminPurge: callerIsAdmin,
        }),
      ),
    );
  }

  const roomHfPaths = item.hfPaths.filter(
    (p) => typeof p === 'string' && p.startsWith('room-wall/'),
  );
  if (roomHfPaths.length === 0) return;

  if (!accessToken) {
    throw new Error('Admin session expired; remote media could not be purged.');
  }

  const response = await fetch(`${ROOM_WORKER_BASE}/api/room/delete-media`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'X-NL-Supabase-Url': import.meta.env.VITE_SUPABASE_URL || '',
      'X-NL-Supabase-Anon-Key': import.meta.env.VITE_SUPABASE_ANON_KEY || '',
    },
    body: JSON.stringify({ hfPaths: roomHfPaths }),
  });

  const data = (await response.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
  } | null;

  if (!response.ok || !data?.ok) {
    throw new Error(data?.error || `Failed to delete remote media (${response.status}).`);
  }
}
