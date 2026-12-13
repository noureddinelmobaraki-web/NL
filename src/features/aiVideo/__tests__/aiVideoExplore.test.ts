import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioModelManagerHandle } from '../../studioAdmin/useStudioModelManager';

vi.mock('../../studioAdmin/StudioAdminModelToolbar', () => ({
  StudioAdminModelToolbar: () => null,
}));

vi.mock('../../universalVault/components/AdminArchiveDrawerButton', () => ({
  AdminArchiveDrawerButton: () => null,
}));

import { AiVideoHeader } from '../components/AiVideoHeader';
import {
  fetchExploreVideos,
  loadLocalVideoExploreRatings,
  publishVideoToExploreVault,
  rateExploreVideo,
  saveLocalVideoExploreRating,
} from '../services/aiVideoExploreClient';
import type { VaultVideoRecord } from '../types/aiVideo.types';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const SAMPLE_RECORD: VaultVideoRecord = {
  id: 'vid_101',
  userKey: 'u_1234567890abcdef1234567890abcdef',
  authorName: 'نورالدين',
  isGuest: false,
  videoPath: 'user_vault/u_1234567890abcdef1234567890abcdef/videos/vid_101.mp4',
  videoUrl: 'https://worker.example/studio/videos/file?path=sample.mp4',
  prompt: 'مشهد سينمائي لشروق الشمس فوق الجبال',
  modelId: 'ltx_2_5',
  modelTitleAr: 'LTX-2.5 سينمائي',
  mode: 't2v',
  aspectRatio: '16:9',
  durationSec: 6,
  syncAudio: true,
  isPublic: true,
  featured: true,
  starsCount: 4,
  avgRating: 4.75,
  createdAt: '2026-04-01T12:00:00.000Z',
};

describe('AI Video Explore Gallery & Admin Moderation', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('persists and clamps local explore ratings within 1..5', () => {
    expect(loadLocalVideoExploreRatings()).toEqual({});

    saveLocalVideoExploreRating('vid_a', 9);
    saveLocalVideoExploreRating('vid_b', 0.4);
    saveLocalVideoExploreRating('vid_c', 4);
    expect(loadLocalVideoExploreRatings()).toEqual({
      vid_a: 5,
      vid_b: 1,
      vid_c: 4,
    });

    // Deleting rating when <= 0
    saveLocalVideoExploreRating('vid_c', 0);
    expect(loadLocalVideoExploreRatings()).toEqual({
      vid_a: 5,
      vid_b: 1,
    });

    // Filters out invalid manual storage entries
    localStorage.setItem(
      'nl_studio_video_explore_ratings_v1',
      JSON.stringify({ ok: 3, tooHigh: 8, tooLow: 0, fractional: 2.5, text: 'bad' }),
    );
    expect(loadLocalVideoExploreRatings()).toEqual({ ok: 3 });
  });

  it('sends sourceUrl JSON payload and X-NL-User-Id header when publishing remote video URLs', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, item: SAMPLE_RECORD }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const saved = await publishVideoToExploreVault({
      videoUrl: 'https://cdn.example.com/generated/clip.mp4',
      userId: 'user-42',
      authorName: 'نورالدين',
      prompt: 'مشهد ليلي ممطر',
      negativePrompt: 'تشويش',
      modelId: 'ltx_2_5',
      modelTitleAr: 'LTX-2.5 سينمائي',
      mode: 't2v',
      aspectRatio: '16:9',
      durationSec: 6,
      syncAudio: true,
      isPublic: true,
    });

    expect(saved.id).toBe('vid_101');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/studio\/videos\/save$/);
    expect(init.method).toBe('POST');

    const headers = init.headers as Record<string, string>;
    expect(headers['X-NL-User-Id']).toBe('user-42');
    expect(headers['Content-Type']).toBe('application/json');

    const parsedBody = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(parsedBody.sourceUrl).toBe('https://cdn.example.com/generated/clip.mp4');
    expect(parsedBody.prompt).toBe('مشهد ليلي ممطر');
    expect(parsedBody.isPublic).toBe(true);
  });

  it('parses fetchExploreVideos and rateExploreVideo responses and stores user rating', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, items: [SAMPLE_RECORD] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          starsCount: 5,
          avgRating: 4.8,
          userRating: 5,
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const items = await fetchExploreVideos('top');
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('vid_101');
    expect(String(fetchMock.mock.calls[0][0])).toContain('/studio/videos/explore?sort=top');

    const ratingRes = await rateExploreVideo({
      videoId: 'vid_101',
      rating: 5,
      userId: 'user-42',
    });
    expect(ratingRes).toEqual({
      starsCount: 5,
      avgRating: 4.8,
      userRating: 5,
    });
    expect(loadLocalVideoExploreRatings()).toEqual({ vid_101: 5 });
  });

  it('renders الاستكشاف for all users and إدارة المعرض strictly when isAdminUser is true', () => {
    const stubAdminManager = {
      isAdmin: false,
      isEditMode: false,
    } as unknown as StudioModelManagerHandle;

    const regularHtml = renderToStaticMarkup(
      React.createElement(AiVideoHeader, {
        activeTab: 'generate',
        activeWindowKey: 'generate',
        onSelectTab: () => {},
        onOpenHistory: () => {},
        onClose: () => {},
        adminManager: stubAdminManager,
        hiddenCount: 0,
        galleryCount: 2,
        isAdminUser: false,
      }),
    );

    expect(regularHtml).toContain('الاستكشاف');
    expect(regularHtml).not.toContain('إدارة المعرض');

    const adminHtml = renderToStaticMarkup(
      React.createElement(AiVideoHeader, {
        activeTab: 'admin',
        activeWindowKey: 'generate',
        onSelectTab: () => {},
        onOpenHistory: () => {},
        onClose: () => {},
        adminManager: stubAdminManager,
        hiddenCount: 0,
        galleryCount: 2,
        isAdminUser: true,
      }),
    );

    expect(adminHtml).toContain('الاستكشاف');
    expect(adminHtml).toContain('إدارة المعرض');
  });
});
