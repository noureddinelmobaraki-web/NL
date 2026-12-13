import { isSupabaseConfigured, supabase } from '../../../config/supabase';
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

const DEFAULT_WORKER_BASE = 'https://broad-block-7bd7.nordinegb2018.workers.dev';
const ROOM_WORKER_BASE = String(
  import.meta.env.VITE_WORKER_URL || DEFAULT_WORKER_BASE,
).replace(/\/+$/, '');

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

export async function fetchRoomItemsPage(
  offset: number,
  limit = 60,
): Promise<{ items: RoomItem[]; hasMore: boolean }> {
  if (!isSupabaseConfigured) {
    return { items: [], hasMore: false };
  }

  const safeOffset = Math.max(0, Math.floor(offset));
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));

  let { data, error } = await supabase
    .from('room_wall_items')
    .select('*')
    .or('is_hidden.is.null,is_hidden.eq.false')
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .range(safeOffset, safeOffset + safeLimit - 1);

  if (
    error &&
    (error.code === 'PGRST204' ||
      error.code === '42703' ||
      /is_hidden/i.test(error.message || ''))
  ) {
    const fallbackRes = await supabase
      .from('room_wall_items')
      .select('*')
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
  return {
    items: rows
      .map((row) => mapRowToRoomItem(row as Record<string, unknown>))
      .filter((item) => !item.isHidden),
    hasMore: rows.length === safeLimit,
  };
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

export async function uploadRoomMedia(
  file: File,
  folder: RoomUploadFolder,
): Promise<{ url: string; hfPath: string }> {
  if (!UPLOAD_FOLDERS.has(folder)) {
    throw new Error(`Unsupported upload folder: ${folder}`);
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

export async function uploadRoomMediaBatch(
  files: File[],
  folder: RoomUploadFolder,
): Promise<{ url: string; hfPath: string }[]> {
  if (!UPLOAD_FOLDERS.has(folder)) {
    throw new Error(`Unsupported upload folder: ${folder}`);
  }
  if (files.length === 0) return [];

  if (files.length === 1) {
    const single = await uploadRoomMedia(files[0], folder);
    return [single];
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
      // Graceful sequential fallback (concurrency = 1) if Worker route is not yet deployed
      const sequentialResults: { url: string; hfPath: string }[] = [];
      for (let i = 0; i < preparedFiles.length; i += 1) {
        if (i > 0) {
          await sleepMs(350);
        }
        const uploaded = await uploadRoomMedia(preparedFiles[i], folder);
        sequentialResults.push(uploaded);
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
    const uploaded = await uploadRoomMediaBatch(files, folder);
    mediaUrls = uploaded.map((item) => item.url);
    hfPaths = uploaded.map((item) => item.hfPath);
  }

  const isPhotoDraft = draft.type === 'photo' || draft.type === 'photos';
  const posterUrl = isPhotoDraft
    ? draft.posterUrl || mediaUrls[0] || null
    : draft.posterUrl ||
      draft.catalogMeta?.posterUrl ||
      draft.songMeta?.coverUrl ||
      draft.youtubeMeta?.thumbnailUrl ||
      null;

  if (mediaUrls.length === 0 && draft.type === 'card' && posterUrl) {
    mediaUrls = [posterUrl];
  }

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
    author_user_id: userId ?? null,
  };

  const insertPayload = {
    ...basePayload,
    aspect_ratio: resolvedAspectRatio ?? null,
    catalog_meta: draft.catalogMeta ?? null,
  };

  let { data, error } = await supabase
    .from('room_wall_items')
    .insert(insertPayload)
    .select('*')
    .single();

  if (
    error &&
    (error.code === 'PGRST204' ||
      /aspect_ratio|catalog_meta/i.test(error.message || ''))
  ) {
    const fallbackRes = await supabase
      .from('room_wall_items')
      .insert(basePayload)
      .select('*')
      .single();
    data = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error || !data) {
    throw new Error(error?.message || 'Failed to pin memory to the wall.');
  }

  const mapped = mapRowToRoomItem(data as Record<string, unknown>);
  if (mapped.aspectRatio === undefined && resolvedAspectRatio !== undefined) {
    mapped.aspectRatio = resolvedAspectRatio;
  }
  if (mapped.catalogMeta === undefined && draft.catalogMeta) {
    mapped.catalogMeta = draft.catalogMeta;
  }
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

  const { error } = await supabase.from('room_wall_reports').insert({
    item_id: itemId,
    reason: trimmedReason,
    reporter_user_id: userId ?? null,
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

  const { data, error } = await supabase
    .from('room_wall_items')
    .update({ signature: signature.trim() || null })
    .eq('id', itemId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to update signature.');
  }

  return mapRowToRoomItem(data as Record<string, unknown>);
}

export async function adminDeleteRoomItem(item: RoomItem): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }

  const { error } = await supabase
    .from('room_wall_items')
    .delete()
    .eq('id', item.id);

  if (error) {
    throw new Error(error.message || 'Failed to delete memory.');
  }

  const roomHfPaths = item.hfPaths.filter(
    (p) => typeof p === 'string' && p.startsWith('room-wall/'),
  );
  if (roomHfPaths.length === 0) return;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token ?? '';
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
