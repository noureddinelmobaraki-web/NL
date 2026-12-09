import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import type { RoomDraftPayload } from '../components/RoomDirectEditor';
import type {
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

export function mapRowToRoomItem(row: Record<string, unknown>): RoomItem {
  const rawType = typeof row.type === 'string' ? row.type.trim() : '';
  const type: RoomItemType = ALLOWED_ITEM_TYPES.has(rawType as RoomItemType)
    ? (rawType as RoomItemType)
    : 'note';

  const rawStyle = asOptionalStr(row.style);

  return {
    id: String(row.id ?? ''),
    type,
    style: rawStyle as RoomItemStyle | undefined,
    title: asOptionalStr(row.title),
    subtitle: asOptionalStr(row.subtitle),
    badge: asOptionalStr(row.badge),
    body: asOptionalStr(row.body),
    caption: asOptionalStr(row.caption),
    artist: asOptionalStr(row.artist),
    duration: asOptionalStr(row.duration),
    mediaUrls: asStringArray(row.media_urls),
    posterUrl: asOptionalStr(row.poster_url),
    youtubeId: asOptionalStr(row.youtube_id),
    youtubeMeta: parseYouTubeMeta(row.youtube_meta),
    songMeta: parseSongMeta(row.song_meta),
    signature: asOptionalStr(row.signature),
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

  const { data, error } = await supabase
    .from('room_wall_items')
    .select('*')
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .range(safeOffset, safeOffset + safeLimit - 1);

  if (error) {
    throw new Error(error.message || 'Failed to fetch Room memories.');
  }

  const rows = Array.isArray(data) ? data : [];
  return {
    items: rows.map((row) => mapRowToRoomItem(row as Record<string, unknown>)),
    hasMore: rows.length === safeLimit,
  };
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
  const form = new FormData();
  form.append('folder', folder);
  form.append('file', preparedFile, preparedFile.name || `${folder}.bin`);

  const response = await fetch(`${ROOM_WORKER_BASE}/api/room/upload`, {
    method: 'POST',
    body: form,
  });

  const data = (await response.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    url?: string;
    hfPath?: string;
  } | null;

  if (!response.ok || !data?.ok || !data.url || !data.hfPath) {
    throw new Error(data?.error || `Media upload failed (${response.status}).`);
  }

  return {
    url: data.url,
    hfPath: data.hfPath,
  };
}

async function uploadBatchWithConcurrency(
  files: File[],
  folder: RoomUploadFolder,
  maxConcurrency = 3,
): Promise<{ url: string; hfPath: string }[]> {
  if (files.length === 0) return [];
  const results = new Array<{ url: string; hfPath: string }>(files.length);
  let cursor = 0;

  const workerCount = Math.min(maxConcurrency, files.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < files.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await uploadRoomMedia(files[idx], folder);
    }
  });

  await Promise.all(workers);
  return results;
}

export async function fetchRoomYouTubeMeta(videoId: string): Promise<RoomYouTubeMeta> {
  const cleanId = videoId.trim();
  const response = await fetch(
    `${ROOM_WORKER_BASE}/api/room/youtube-meta?id=${encodeURIComponent(cleanId)}`,
    { method: 'GET' },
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

  if (files.length > 0) {
    const folder = resolveUploadFolder(draft.type);
    if (!folder) {
      throw new Error(`Type "${draft.type}" does not support file uploads.`);
    }
    const uploaded = await uploadBatchWithConcurrency(files, folder, 3);
    mediaUrls = uploaded.map((item) => item.url);
    hfPaths = uploaded.map((item) => item.hfPath);
  }

  const posterUrl =
    draft.songMeta?.coverUrl ||
    draft.youtubeMeta?.thumbnailUrl ||
    null;

  const insertPayload = {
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

  const { data, error } = await supabase
    .from('room_wall_items')
    .insert(insertPayload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to pin memory to the wall.');
  }

  return mapRowToRoomItem(data as Record<string, unknown>);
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
