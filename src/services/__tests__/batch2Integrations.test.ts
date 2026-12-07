/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unit tests for Batch 2 Free API Key integrations:
 * - Unified Stock & B-Roll client (graceful empty fallback, URL sanitization, session cache)
 * - Fanart.tv ClearLogo client (graceful null fallback, HTTPS sanitization, session cache)
 * - Speechify HD TTS helpers & MP3 blob pass-through / stitching
 * - NL site knowledge routing for Stock/B-Roll, Speechify HD, and ClearLogo
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearStockSearchCache,
  sanitizeExternalMediaUrl,
  searchStockMedia,
} from '../stockMediaClient';
import { clearFanartCache, fetchFanartMeta } from '../fanartClient';
import { isSpeechifyVoiceId } from '../../features/txtToAudio/ttsConstants';
import {
  encodeWavBlobToMp3Blob,
  stitchWavBlobs,
} from '../../features/txtToAudio/ttsAudioUtils';
import { NL_SITE_SECTIONS, routeSiteKnowledgeByQuery } from '../../config/nlSiteKnowledge';

describe('Batch 2 Free API Integrations', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearStockSearchCache();
    clearFanartCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sanitizes external stock media URLs and rejects javascript/data schemes', () => {
    expect(sanitizeExternalMediaUrl('https://images.unsplash.com/photo-123')).toBe(
      'https://images.unsplash.com/photo-123',
    );
    expect(sanitizeExternalMediaUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeExternalMediaUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeExternalMediaUrl('not-a-url')).toBe('');
  });

  it('gracefully handles unconfigured Stock providers without throwing or caching empty responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        configuredProviders: [],
        items: [],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const first = await searchStockMedia({ type: 'photo', q: 'morocco desert' });
    expect(first.ok).toBe(true);
    expect(first.configuredProviders).toEqual([]);
    expect(first.items).toEqual([]);

    // Empty result should not lock cache so newly added Cloudflare secrets work immediately
    await searchStockMedia({ type: 'photo', q: 'morocco desert' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('filters out unsafe URLs in Stock search responses and caches valid results', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        configuredProviders: ['unsplash', 'pexels'],
        items: [
          {
            id: 'unsafe-1',
            provider: 'unsplash',
            type: 'photo',
            title: 'Bad',
            thumbUrl: 'javascript:alert(1)',
            fullUrl: 'https://images.unsplash.com/ok',
            width: 1200,
            height: 800,
            authorName: 'Bad Actor',
            authorUrl: 'javascript:alert(2)',
            attributionText: 'Bad',
          },
          {
            id: 'safe-1',
            provider: 'pexels',
            type: 'video',
            title: 'Ocean Waves',
            thumbUrl: 'https://images.pexels.com/videos/1/thumb.jpg',
            fullUrl: 'https://videos.pexels.com/video-files/1/hd.mp4',
            videoPreviewUrl: 'https://videos.pexels.com/video-files/1/sd.mp4',
            width: 1920,
            height: 1080,
            authorName: 'Pexels Creator',
            authorUrl: 'https://www.pexels.com/@creator',
            attributionText: 'Video by Pexels Creator on Pexels',
          },
        ],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const first = await searchStockMedia({ type: 'video', q: 'ocean' });
    expect(first.items).toHaveLength(1);
    expect(first.items[0].id).toBe('safe-1');
    expect(first.items[0].provider).toBe('pexels');

    // Second identical query hits session cache
    const second = await searchStockMedia({ type: 'video', q: 'ocean' });
    expect(second.items).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gracefully degrades Fanart.tv ClearLogo when key is unset and caches valid HTTPS logos', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true,
        clearLogoUrl: 'https://assets.fanart.tv/fanart/movies/27205/hdmovielogo/inception.png',
        hdBackdropUrl: 'http://insecure.example.com/backdrop.jpg',
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const meta = await fetchFanartMeta({ type: 'movie', id: 27205 });
    expect(meta.clearLogoUrl).toBe(
      'https://assets.fanart.tv/fanart/movies/27205/hdmovielogo/inception.png',
    );
    // Non-HTTPS URLs must be rejected by Fanart sanitizer
    expect(meta.hdBackdropUrl).toBeNull();

    // Cached repeat call
    const cached = await fetchFanartMeta({ type: 'movie', id: 27205 });
    expect(cached.clearLogoUrl).toBe(meta.clearLogoUrl);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Network failure gracefully returns nulls
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    const failed = await fetchFanartMeta({ type: 'tv', id: 1396 });
    expect(failed.clearLogoUrl).toBeNull();
    expect(failed.hdBackdropUrl).toBeNull();
  });

  it('identifies Speechify voices and cleanly stitches/passes through MP3 blobs', async () => {
    expect(isSpeechifyVoiceId('speechify_george')).toBe(true);
    expect(isSpeechifyVoiceId('SPEECHIFY_CARLY')).toBe(true);
    expect(isSpeechifyVoiceId('Charon')).toBe(false);

    const mp3Part1 = new Blob([new Uint8Array([0x49, 0x44, 0x33, 0x03])], {
      type: 'audio/mpeg',
    });
    const mp3Part2 = new Blob([new Uint8Array([0xff, 0xfb, 0x90, 0x64])], {
      type: 'audio/mpeg',
    });

    const stitched = await stitchWavBlobs([mp3Part1, mp3Part2]);
    expect(stitched.type).toBe('audio/mpeg');
    expect(stitched.size).toBe(8);

    const passedThrough = await encodeWavBlobToMp3Blob(stitched);
    expect(passedThrough.type).toBe('audio/mpeg');
    expect(passedThrough.size).toBe(8);
  });

  it('includes Batch 2 capabilities in /call NL site knowledge routing', () => {
    expect(NL_SITE_SECTIONS.creative_tools_media_design).toContain('Speechify HD');
    expect(NL_SITE_SECTIONS.creative_tools_media_design).toContain('Stock B-Roll');
    expect(NL_SITE_SECTIONS.movies_series_cinema).toContain('ClearLogo');
    expect(NL_SITE_SECTIONS.culture_poetry_art_accounts).toContain('Stock & B-Roll');

    const speechifyRoutes = routeSiteKnowledgeByQuery('Where can I use Speechify voices?');
    expect(speechifyRoutes.some((r) => r.id === 'creative_tools_media_design')).toBe(true);

    const clearLogoRoutes = routeSiteKnowledgeByQuery('Does /movies show ClearLogo from fanart?');
    expect(clearLogoRoutes.some((r) => r.id === 'movies_series_cinema')).toBe(true);
  });
});
