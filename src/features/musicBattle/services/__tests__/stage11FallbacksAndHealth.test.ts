// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  extractValidYoutubeId,
  YouTubeAudioFallback,
} from '../../audio/YouTubeAudioFallback';
import { workerHybridCatalogProvider } from '../battleApiClient';
import {
  clearBattleCatalogOrchestratorCache,
  fetchBattleRoster,
} from '../battleCatalogOrchestrator';
import {
  clearItunesCatalogCache,
  itunesGlobalCatalogProvider,
} from '../itunesGlobalCatalogProvider';
import {
  loadSharatAnimeOstCompetitors,
  openverseArchiveFallbackProvider,
} from '../openverseArchiveFallbackProvider';

const originalFetch = globalThis.fetch;

describe('Music Battle Stage 11 — Secondary Fallbacks, YouTube Audio-Only & Zero-Emoji', () => {
  beforeEach(() => {
    clearBattleCatalogOrchestratorCache();
    clearItunesCatalogCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('validates 11-character YouTube IDs and standard YouTube URLs and manages hidden youtube-nocookie iframe lifecycle', () => {
    expect(extractValidYoutubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractValidYoutubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s')).toBe(
      'dQw4w9WgXcQ',
    );
    expect(extractValidYoutubeId('https://youtu.be/9bZkp7q19f0?si=xyz')).toBe('9bZkp7q19f0');
    expect(
      extractValidYoutubeId('https://www.youtube-nocookie.com/embed/kJQP7kiw5Fk?autoplay=1'),
    ).toBe('kJQP7kiw5Fk');

    expect(extractValidYoutubeId('')).toBeNull();
    expect(extractValidYoutubeId('short')).toBeNull();
    expect(extractValidYoutubeId('too_long_video_id_12345')).toBeNull();
    expect(extractValidYoutubeId('https://evil.example.com/watch?v=dQw4w9WgXcQ')).toBeNull();

    const fallback = new YouTubeAudioFallback();
    expect(fallback.isPlaying()).toBe(false);

    const started = fallback.play('dQw4w9WgXcQ', 5);
    expect(started).toBe(true);
    expect(fallback.isPlaying()).toBe(true);
    expect(fallback.getActiveVideoId()).toBe('dQw4w9WgXcQ');

    const iframesDuringPlay = document.querySelectorAll('iframe[src*="youtube-nocookie.com"]');
    expect(iframesDuringPlay.length).toBe(1);

    fallback.dispose();
    expect(fallback.isPlaying()).toBe(false);
    expect(document.querySelectorAll('iframe[src*="youtube-nocookie.com"]').length).toBe(0);
  });

  it('maintains strict provider priority hierarchy (Worker 100 > iTunes 50 > Openverse 10) and parses Openverse JSON', async () => {
    expect(workerHybridCatalogProvider.priority).toBe(100);
    expect(itunesGlobalCatalogProvider.priority).toBe(50);
    expect(openverseArchiveFallbackProvider.priority).toBe(10);
    expect(workerHybridCatalogProvider.priority).toBeGreaterThan(
      itunesGlobalCatalogProvider.priority,
    );
    expect(itunesGlobalCatalogProvider.priority).toBeGreaterThan(
      openverseArchiveFallbackProvider.priority,
    );

    const openversePayload = {
      results: [
        {
          id: 'ov-101',
          title: 'Atlas Synth Horizon',
          creator: 'Casablanca Beat Lab',
          url: 'https://cdn.openverse.org/audio/ov-101.mp3',
          thumbnail: 'https://cdn.openverse.org/thumbs/ov-101.jpg',
          foreign_landing_url: 'https://openverse.org/audio/ov-101',
        },
        {
          id: 'ov-102',
          title: 'Desert Breakbeat',
          creator: 'Maghreb Synth',
          url: 'https://cdn.openverse.org/audio/ov-102.ogg',
          thumbnail: 'https://cdn.openverse.org/thumbs/ov-102.jpg',
        },
        {
          id: 'ov-invalid',
          title: 'Missing Audio URL',
          creator: 'No Audio',
        },
      ],
    };

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.openverse.org')) {
        return new Response(JSON.stringify(openversePayload), { status: 200 });
      }
      // Simulate Worker + iTunes unavailable so orchestrator falls back to Openverse
      return new Response('Unavailable', { status: 503 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const directItems = await openverseArchiveFallbackProvider.fetchCatalog({
      countryCode: 'MA',
      genreId: 'electronic',
      scope: 'track',
      limit: 10,
    });

    expect(directItems.length).toBe(2);
    expect(directItems[0].provider).toBe('openverse');
    expect(directItems[0].previewUrl).toBe('https://cdn.openverse.org/audio/ov-101.mp3');

    const fallbackRoster = await fetchBattleRoster({
      countryCode: 'MA',
      genreId: 'electronic',
      scope: 'track',
      limit: 10,
    });
    expect(fallbackRoster.provider).toBe('openverse');
    expect(fallbackRoster.competitors.length).toBe(2);
  });

  it('lazily loads verified anime_ost competitors from SHARAT_VERIFIED_CATALOG', async () => {
    const sharatItems = await loadSharatAnimeOstCompetitors(8);
    expect(sharatItems.length).toBeGreaterThan(0);
    expect(sharatItems.length).toBeLessThanOrEqual(8);
    expect(sharatItems[0].countryCode).toBe('JP');
    expect(sharatItems[0].previewUrl?.startsWith('https://')).toBe(true);
  });

  it('enforces zero emojis across all Stage 11 files', () => {
    const filesToScan = [
      'src/features/musicBattle/audio/YouTubeAudioFallback.ts',
      'src/features/musicBattle/audio/DualBattleAudioDeck.ts',
      'src/features/musicBattle/services/openverseArchiveFallbackProvider.ts',
      'src/features/musicBattle/services/battleCatalogOrchestrator.ts',
      'src/features/musicBattle/services/itunesGlobalCatalogProvider.ts',
      'src/features/musicBattle/admin/BattleHealthCheckerPanel.tsx',
      'src/features/musicBattle/admin/AdminMusicBattleTab.tsx',
      'src/features/musicBattle/admin/adminBattleTypes.ts',
      'src/features/musicBattle/services/__tests__/stage11FallbacksAndHealth.test.ts',
    ];
    const emojiRegex = /\p{Extended_Pictographic}/u;
    for (const relPath of filesToScan) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(emojiRegex.test(content), `Found emoji in ${relPath}`).toBe(false);
    }
  });
});
