/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import type { YouTubeFeed, YouTubeVideo } from './types';

const CHANNEL_URL = 'https://www.youtube.com/@nourdin_el_mobaraki';
const REMOTE_FEED_URL =
  'https://raw.githubusercontent.com/noureddinelmobaraki-web/NL/data/youtube/public/data/youtube.json';
let cache: YouTubeFeed | null = null;
let inflight: Promise<YouTubeFeed> | null = null;

const EMPTY: YouTubeFeed = {
  channelId: '',
  channelHandle: '@nourdin_el_mobaraki',
  updatedAt: '',
  count: 0,
  videos: [],
};

export function getChannelUrl(): string {
  return CHANNEL_URL;
}

function hydrateVideo(v: Partial<YouTubeVideo> & { id: string }): YouTubeVideo {
  return {
    id: v.id,
    title: v.title || '',
    publishedAt: v.publishedAt || '',
    description: v.description || '',
    thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`,
    duration: v.duration,
    viewCount: v.viewCount,
    likeCount: v.likeCount,
  };
}

async function fetchFeedJson(url: string): Promise<YouTubeFeed | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    const data = (await res.json()) as YouTubeFeed;
    if (!data || !Array.isArray(data.videos)) return null;
    return {
      ...data,
      videos: data.videos.filter((v) => v && v.id).map(hydrateVideo),
    };
  } catch {
    return null;
  }
}

export async function loadYoutubeFeed(): Promise<YouTubeFeed> {
  if (cache) return cache;
  if (inflight) return inflight;
  const localUrl = import.meta.env.BASE_URL + 'data/youtube.json';
  inflight = (async () => {
    const remote = await fetchFeedJson(REMOTE_FEED_URL);
    if (remote && remote.videos.length > 0) {
      cache = remote;
      return remote;
    }
    const local = await fetchFeedJson(localUrl);
    if (local) {
      cache = local;
      return local;
    }
    return EMPTY;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
