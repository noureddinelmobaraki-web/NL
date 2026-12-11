// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BattleCompetitor } from '../../types/battleTypes';
import {
  BATTLE_WORKER_BASE,
  resolveBatchPreviewsViaWorker,
  workerHybridCatalogProvider,
} from '../battleApiClient';
import {
  clearBattleCatalogOrchestratorCache,
  fetchBattleRoster,
  prewarmBatchPreviewRefresh,
} from '../battleCatalogOrchestrator';
import { clearItunesCatalogCache } from '../itunesGlobalCatalogProvider';

const originalFetch = globalThis.fetch;

const TEST_MA_ARTISTS = [
  'ElGrandeToto',
  'Draganov',
  'Dizzy DROS',
  'Inkonnu',
  'Lbenj',
  '7liwa',
  'Stormy',
  'Tagne',
  'Lmorphine',
  'Madd',
  'SmallX',
  'Snor',
];

function makeWorkerCatalogPayload(count = 10) {
  const validItems = Array.from({ length: count }, (_, idx) => ({
    id: `deezer:${5000 + idx}`,
    provider: 'deezer',
    externalId: String(5000 + idx),
    title: `Worker Track ${idx + 1}`,
    artistName: idx < 3 ? 'ElGrandeToto' : TEST_MA_ARTISTS[idx % TEST_MA_ARTISTS.length],
    artistExternalId: idx < 3 ? '900' : String(900 + idx),
    albumTitle: `Volume ${idx + 1}`,
    releaseYear: 2024,
    countryCode: 'MA',
    coverUrl: `https://e-cdns-images.dzcdn.net/images/cover/${5000 + idx}-500x500.jpg`,
    previewUrl: `https://cdns-preview-d.dzcdn.net/stream/c-${5000 + idx}.mp3`,
    storeUrl: `https://www.deezer.com/track/${5000 + idx}`,
    backupSources: [
      {
        provider: 'deezer',
        externalId: String(5000 + idx),
        title: `Worker Track ${idx + 1}`,
        previewUrl: `https://cdns-preview-d.dzcdn.net/stream/c-${5000 + idx}.mp3`,
        coverUrl: `https://e-cdns-images.dzcdn.net/images/cover/${5000 + idx}-500x500.jpg`,
      },
      {
        provider: 'itunes',
        externalId: String(7000 + idx),
        title: `Worker Track ${idx + 1}`,
        previewUrl: `https://audio-ssl.itunes.apple.com/itunes-backup-${7000 + idx}.m4a`,
        coverUrl: `https://is1-ssl.mzstatic.com/image/thumb/art-${7000 + idx}/600x600bb.jpg`,
      },
    ],
  }));

  return {
    ok: true,
    countryCode: 'MA',
    genreId: 'hiphop_rap',
    scope: 'track',
    total: count + 2,
    items: [
      ...validItems,
      {
        id: 'deezer:99001',
        provider: 'deezer',
        externalId: '99001',
        title: 'Foreign Rap Track',
        artistName: 'Kevin Gates',
        releaseYear: 2024,
        countryCode: 'MA',
        previewUrl: 'https://cdns-preview-d.dzcdn.net/stream/c-99001.mp3',
      },
      {
        id: 'deezer:99002',
        provider: 'deezer',
        externalId: '99002',
        title: 'Compilation Hits',
        artistName: 'UMUSIC',
        releaseYear: 2024,
        countryCode: 'MA',
        previewUrl: 'https://cdns-preview-d.dzcdn.net/stream/c-99002.mp3',
      },
    ],
  };
}

function makeDirectItunesPayload(count = 10) {
  return {
    resultCount: count,
    results: Array.from({ length: count }, (_, idx) => ({
      wrapperType: 'track',
      kind: 'song',
      artistId: 300 + idx,
      trackId: 8000 + idx,
      artistName: TEST_MA_ARTISTS[idx % TEST_MA_ARTISTS.length],
      collectionName: `Fallback Album ${idx + 1}`,
      trackName: `Fallback Song ${idx + 1}`,
      trackViewUrl: `https://music.apple.com/track/${8000 + idx}`,
      previewUrl: `https://audio-ssl.itunes.apple.com/fallback-${8000 + idx}.m4a`,
      artworkUrl100: `https://is1-ssl.mzstatic.com/image/thumb/fb-${idx}/100x100bb.jpg`,
      releaseDate: '2024-05-01T00:00:00Z',
    })),
  };
}

describe('Music Battle Stage 09 — Worker Hybrid API Client & Orchestrator Fallback', () => {
  beforeEach(() => {
    clearBattleCatalogOrchestratorCache();
    clearItunesCatalogCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('fetches and normalizes hybrid catalog from /battle/catalog for both track and artist scopes while rejecting foreign/junk noise', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url.startsWith(`${BATTLE_WORKER_BASE}/battle/catalog`)).toBe(true);
      return new Response(JSON.stringify(makeWorkerCatalogPayload(10)), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const trackItems = await workerHybridCatalogProvider.fetchCatalog({
      countryCode: 'MA',
      genreId: 'hiphop_rap',
      scope: 'track',
      limit: 12,
    });

    expect(trackItems.length).toBe(10);
    expect(trackItems.some((c) => c.artistName === 'Kevin Gates')).toBe(false);
    expect(trackItems.some((c) => c.artistName === 'UMUSIC')).toBe(false);
    expect(trackItems[0].provider).toBe('deezer');
    expect(trackItems[0].backupSources.length).toBe(2);
    expect(trackItems[0].backupSources[1].provider).toBe('itunes');

    const artistItems = await workerHybridCatalogProvider.fetchCatalog({
      countryCode: 'MA',
      genreId: 'hiphop_rap',
      scope: 'artist',
      limit: 10,
    });

    const headline = artistItems.find((c) => c.artistName === 'ElGrandeToto');
    expect(headline).toBeDefined();
    expect(headline?.competitorType).toBe('artist');
    expect(headline?.backupSources.length).toBeGreaterThanOrEqual(3);
  });

  it('gracefully falls back from workerHybridCatalogProvider to itunesGlobalCatalogProvider on HTTP 404 or network failure', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/battle/catalog')) {
        return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404 });
      }
      if (url.includes('itunes.apple.com/search')) {
        return new Response(JSON.stringify(makeDirectItunesPayload(12)), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await fetchBattleRoster({
      countryCode: 'MA',
      genreId: 'hiphop_rap',
      scope: 'track',
      limit: 12,
    });

    expect(result.provider).toBe('itunes');
    expect(result.competitors.length).toBeGreaterThanOrEqual(8);
    expect(result.competitors[0].provider).toBe('itunes');
  });

  it('caps resolveBatchPreviewsViaWorker at 16 tokens and updates competitors via prewarmBatchPreviewRefresh', async () => {
    let capturedBatchParam = '';
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const parsed = new URL(String(input));
      capturedBatchParam = parsed.searchParams.get('batch') ?? '';
      return new Response(
        JSON.stringify({
          ok: true,
          resolved: {
            'deezer:1001': 'https://cdns-preview-d.dzcdn.net/stream/fresh-1001.mp3',
            'itunes:2002': 'https://audio-ssl.itunes.apple.com/fresh-2002.m4a',
          },
        }),
        { status: 200 },
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const twentyCompetitors: BattleCompetitor[] = Array.from({ length: 20 }, (_, i) => ({
      id: i === 1 ? 'itunes:2002' : `deezer:${1001 + i}`,
      provider: i === 1 ? 'itunes' : 'deezer',
      externalId: i === 1 ? '2002' : String(1001 + i),
      backupSources: [],
      competitorType: 'track',
      title: `Track ${i}`,
      artistName: `Artist ${i}`,
      countryCode: 'MA',
      previewUrl: `https://old.example.com/${i}.mp3`,
      eloRating: 1500,
      rd: 350,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      votesFor: 0,
      votesAgainst: 0,
      division: 1,
      recentForm: [],
      isActive: true,
      isPinned: false,
    }));

    const resolvedMap = await prewarmBatchPreviewRefresh(twentyCompetitors);
    const requestedTokens = capturedBatchParam.split(',').filter(Boolean);
    expect(requestedTokens.length).toBe(16);
    expect(resolvedMap['deezer:1001']).toBe(
      'https://cdns-preview-d.dzcdn.net/stream/fresh-1001.mp3',
    );
    expect(twentyCompetitors[0].previewUrl).toBe(
      'https://cdns-preview-d.dzcdn.net/stream/fresh-1001.mp3',
    );
    expect(twentyCompetitors[1].previewUrl).toBe(
      'https://audio-ssl.itunes.apple.com/fresh-2002.m4a',
    );

    const singleResolved = await workerHybridCatalogProvider.resolveFreshPreview?.(
      twentyCompetitors[0],
    );
    expect(singleResolved).toBe('https://cdns-preview-d.dzcdn.net/stream/fresh-1001.mp3');

    // Also verify graceful empty return on 500 error
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('Error', { status: 500 })) as unknown as typeof fetch;
    const failedMap = await resolveBatchPreviewsViaWorker(twentyCompetitors.slice(0, 2));
    expect(failedMap).toEqual({});
  });

  it('enforces zero emojis across Stage 09 TypeScript files', () => {
    const filesToScan = [
      'src/features/musicBattle/services/battleApiClient.ts',
      'src/features/musicBattle/services/battleCatalogOrchestrator.ts',
      'src/features/musicBattle/services/__tests__/battleApiClient.test.ts',
    ];
    const emojiRegex = /\p{Extended_Pictographic}/u;
    for (const relPath of filesToScan) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(emojiRegex.test(content), `Found emoji in ${relPath}`).toBe(false);
    }
  });
});
