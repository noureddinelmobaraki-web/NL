// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MotionConfig } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAudioPriority,
  getFadeDurationForSource,
  NP_LABELS,
  RICH_NP,
} from '../../../../audio/audioHelpers';
import { nowPlayingBus, SOURCE_ACCENTS } from '../../../../audio/nowPlayingBus';
import { createChampionshipSession } from '../../engine/championshipEngine';
import { battleAudioPrewarmer } from '../../preload/BattleAudioPrewarmer';
import {
  clearImagePipelineCache,
  isImageDecoded,
  predecodeImage,
} from '../../preload/InstantImagePipeline';
import {
  getRoundReadiness,
  resetLookaheadPipeline,
  syncSessionLookahead,
} from '../../preload/RoundLookaheadPipeline';
import {
  clearBattleCatalogOrchestratorCache,
  fetchBattleRoster,
  resolveBackupPreviewUrl,
} from '../../services/battleCatalogOrchestrator';
import {
  clearItunesCatalogCache,
  itunesGlobalCatalogProvider,
} from '../../services/itunesGlobalCatalogProvider';
import {
  clearMusicAtlasCache,
  hydrateCompetitorPreviews,
  hydratePairIdsViaWorker,
  resolveExactAudioViaWorker,
} from '../../services/musicAtlasClient';
import type {
  BattleCompetitor,
  BattleCountryEntry,
  BattleSessionConfig,
} from '../../types/battleTypes';
import { BattleIntroSplash } from '../../components/stage/BattleIntroSplash';
import { BattleMenuPortal } from '../../components/topbar/BattleMenuPortal';
import { DualBattleAudioDeck, STALL_WATCHDOG_MS } from '../DualBattleAudioDeck';
import { battleSfxSynth } from '../battleSfxSynth';

function makeItunesRows(count: number, sameArtist = false) {
  return Array.from({ length: count }, (_, idx) => {
    const id = 1000 + idx;
    return {
      wrapperType: 'track',
      kind: 'song',
      artistId: sameArtist ? 999 : 5000 + idx,
      trackId: id,
      artistName: sameArtist ? 'Shared Artist' : `Artist ${idx + 1}`,
      collectionName: `Album ${idx + 1}`,
      trackName: `Song ${idx + 1}`,
      trackViewUrl: `https://music.apple.com/track/${id}`,
      previewUrl: `https://audio-ssl.itunes.apple.com/preview-${id}.m4a`,
      artworkUrl100: `https://is1-ssl.mzstatic.com/image/thumb/art-${id}/100x100bb.jpg`,
      releaseDate: '2024-03-10T08:00:00Z',
    };
  });
}

function makeCompetitor(index: number): BattleCompetitor {
  return {
    id: `itunes:${2000 + index}`,
    provider: 'itunes',
    externalId: String(2000 + index),
    backupSources: [
      {
        provider: 'itunes',
        externalId: `alt-${2000 + index}`,
        title: `Alt Track ${index}`,
        previewUrl: `https://audio-ssl.itunes.apple.com/backup-${2000 + index}.m4a`,
      },
    ],
    competitorType: 'track',
    title: `Arena Track ${index}`,
    artistName: `Arena Artist ${index}`,
    releaseYear: 2024,
    countryCode: 'MA',
    coverUrl: `https://is1-ssl.mzstatic.com/image/thumb/cover-${index}/600x600bb.jpg`,
    previewUrl: `https://audio-ssl.itunes.apple.com/main-${2000 + index}.m4a`,
    eloRating: 1500 + index * 15,
    rd: 220,
    matchesPlayed: 2,
    wins: 1,
    draws: 0,
    losses: 1,
    votesFor: 2,
    votesAgainst: 1,
    division: 1,
    recentForm: ['W', 'L'],
    isActive: true,
    isPinned: false,
  };
}

function createMockImageConstructor() {
  return class MockImage {
    decoding = '';
    referrerPolicy = '';
    fetchPriority = '';
    complete = false;
    naturalWidth = 600;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private _src = '';

    set src(val: string) {
      this._src = val;
      queueMicrotask(() => {
        this.complete = true;
        this.onload?.();
      });
    }
    get src(): string {
      return this._src;
    }
    decode(): Promise<void> {
      return Promise.resolve();
    }
  };
}

const originalFetch = globalThis.fetch;
const originalImage = globalThis.Image;

function resetAllTestState(): void {
  clearItunesCatalogCache();
  clearBattleCatalogOrchestratorCache();
  clearMusicAtlasCache();
  clearImagePipelineCache();
  resetLookaheadPipeline();
  battleAudioPrewarmer.disposeAll();
  nowPlayingBus.clear();
  vi.restoreAllMocks();
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
}

function restoreGlobals(): void {
  globalThis.fetch = originalFetch;
  globalThis.Image = originalImage;
  battleAudioPrewarmer.disposeAll();
  resetLookaheadPipeline();
  nowPlayingBus.clear();
}

describe('Music Battle Stage 04 — Audio Registration & Global Catalog', () => {
  beforeEach(resetAllTestState);
  afterEach(restoreGlobals);

  it('registers musicBattle with priority 11, 0ms fade, RICH_NP, NP_LABELS, and SOURCE_ACCENTS', () => {
    expect(getAudioPriority('musicBattle')).toBe(11);
    expect(getAudioPriority('musicBattle')).toBeGreaterThan(getAudioPriority('song'));
    expect(getAudioPriority('musicBattle')).toBeGreaterThan(getAudioPriority('radio'));
    expect(getFadeDurationForSource('musicBattle')).toBe(0);
    expect(RICH_NP.has('musicBattle')).toBe(true);
    expect(NP_LABELS.musicBattle).toBe('Music Battle');
    expect(SOURCE_ACCENTS.musicBattle).toBe('#F59E0B');
  });

  it('normalizes iTunes catalog results, filters junk/foreign noise, upgrades 600x600 artwork, builds artist backupSources, and caches repeat queries', async () => {
    const validMaRows = [
      ...makeItunesRows(4, true).map((row) => ({
        ...row,
        artistId: 999,
        artistName: 'ElGrandeToto',
      })),
      ...makeItunesRows(1, false).map((row, idx) => ({
        ...row,
        trackId: 2100 + idx,
        artistId: 5100 + idx,
        artistName: 'Draganov',
        trackName: 'Draganov Track',
      })),
      ...makeItunesRows(1, false).map((row, idx) => ({
        ...row,
        trackId: 2200 + idx,
        artistId: 5200 + idx,
        artistName: 'Dizzy DROS',
        trackName: 'Dizzy Track',
      })),
      {
        wrapperType: 'track',
        kind: 'song',
        trackId: 9998,
        artistName: 'Kevin Gates',
        trackName: 'Foreign US Track',
        previewUrl: 'https://audio-ssl.itunes.apple.com/kevin-gates.m4a',
        artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/kg/100x100bb.jpg',
        releaseDate: '2024-03-10T08:00:00Z',
      },
      {
        wrapperType: 'track',
        kind: 'song',
        trackId: 9997,
        artistName: 'UMUSIC',
        trackName: 'Compilation Mix',
        previewUrl: 'https://audio-ssl.itunes.apple.com/umusic.m4a',
        artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/um/100x100bb.jpg',
        releaseDate: '2024-03-10T08:00:00Z',
      },
      {
        wrapperType: 'track',
        kind: 'song',
        trackId: 9999,
        artistName: 'Inkonnu',
        trackName: 'No Preview Track',
        artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/no-prev/100x100bb.jpg',
      },
    ];

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/lookup')) {
        return new Response(
          JSON.stringify({
            resultCount: 1,
            results: [{ trackId: 1000, previewUrl: 'https://audio-ssl.itunes.apple.com/fresh-1000.m4a' }],
          }),
          { status: 200 },
        );
      }
      if (url.includes('term=ElGrandeToto')) {
        return new Response(JSON.stringify({ resultCount: validMaRows.length, results: validMaRows }), { status: 200 });
      }
      return new Response(JSON.stringify({ resultCount: 0, results: [] }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const artistRoster = await itunesGlobalCatalogProvider.fetchCatalog({
      countryCode: 'MA',
      genreId: 'hiphop_rap',
      scope: 'artist',
      limit: 16,
    });

    expect(artistRoster.length).toBe(3);
    const headlineArtist = artistRoster.find((c) => c.artistName === 'ElGrandeToto');
    expect(headlineArtist).toBeDefined();
    expect(headlineArtist?.coverUrl).toContain('/600x600bb.jpg');
    expect(headlineArtist?.backupSources.length).toBeGreaterThanOrEqual(4);
    expect(artistRoster.some((c) => c.title === 'No Preview Track')).toBe(false);
    expect(artistRoster.some((c) => c.artistName === 'Kevin Gates')).toBe(false);
    expect(artistRoster.some((c) => c.artistName === 'UMUSIC')).toBe(false);

    const callsBeforeRepeat = fetchMock.mock.calls.length;
    const cachedRoster = await itunesGlobalCatalogProvider.fetchCatalog({
      countryCode: 'MA',
      genreId: 'hiphop_rap',
      scope: 'artist',
      limit: 16,
    });

    expect(cachedRoster).toEqual(artistRoster);
    expect(fetchMock.mock.calls.length).toBe(callsBeforeRepeat);

    const freshPreview = await itunesGlobalCatalogProvider.resolveFreshPreview?.(artistRoster[0]);
    expect(freshPreview).toBe('https://audio-ssl.itunes.apple.com/fresh-1000.m4a');
  });

  it('enforces strict country isolation without US blending, relaxes only era when sparse, and resolves backupSources', async () => {
    const maArtists = [
      'ElGrandeToto',
      'Draganov',
      'Dizzy DROS',
      'Inkonnu',
      'Lbenj',
      '7liwa',
      'Stormy',
      'Tagne',
      'Lferda',
      'Madd',
    ];
    const requestedUrls: string[] = [];

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/battle/catalog')) {
        return new Response(JSON.stringify({ error: 'Offline' }), { status: 503 });
      }
      const rows = maArtists.map((artistName, i) => ({
        wrapperType: 'track',
        kind: 'song',
        artistId: 6000 + i,
        trackId: 8000 + i,
        artistName,
        collectionName: `MA Album ${i}`,
        trackName: `MA Song ${i}`,
        trackViewUrl: `https://music.apple.com/track/${8000 + i}`,
        previewUrl: `https://audio-ssl.itunes.apple.com/ma-preview-${8000 + i}.m4a`,
        artworkUrl100: `https://is1-ssl.mzstatic.com/image/thumb/ma-${i}/100x100bb.jpg`,
        releaseDate: i < 2 ? '2024-03-10T08:00:00Z' : '2016-06-01T08:00:00Z',
      }));
      return new Response(JSON.stringify({ resultCount: rows.length, results: rows }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const query = {
      countryCode: 'MA',
      genreId: 'hiphop_rap',
      scope: 'track' as const,
      limit: 16,
      yearFilter: { from: 2020, to: 2026 },
    };

    const [res1, res2] = await Promise.all([fetchBattleRoster(query), fetchBattleRoster(query)]);
    expect(res1.competitors.length).toBeGreaterThanOrEqual(8);
    expect(res2.competitors.length).toBe(res1.competitors.length);
    expect(res1.competitors.every((c) => c.countryCode === 'MA')).toBe(true);
    expect(res1.eraExpandedNotice).toContain('Expanded era window');
    expect(res1.eraExpandedNotice).toContain('Morocco');
    expect(requestedUrls.some((u) => u.includes('country=us'))).toBe(false);

    const repeat = await fetchBattleRoster(query);
    expect(repeat.fromCache).toBe(true);

    const sample = makeCompetitor(1);
    const failover = await resolveBackupPreviewUrl(sample, sample.previewUrl);
    expect(failover).toBe('https://audio-ssl.itunes.apple.com/backup-2001.m4a');
  });
});

describe('Music Battle Stage 04 — Lookahead Prewarm, Dual Deck & Zero-Emoji', () => {
  beforeEach(resetAllTestState);
  afterEach(restoreGlobals);

  it('prewarms Round N immediately and schedules Round N+1 and N+2 lookahead prewarming', async () => {
    globalThis.Image = createMockImageConstructor() as unknown as typeof Image;
    const prewarmSpy = vi.spyOn(battleAudioPrewarmer, 'prewarmCompetitor').mockResolvedValue('ready');
    vi.spyOn(battleAudioPrewarmer, 'getAudioWarmStatus').mockReturnValue('ready');

    const roster = Array.from({ length: 8 }, (_, idx) => makeCompetitor(idx + 1));
    const config: BattleSessionConfig = {
      leagueSlug: 'global-all',
      leagueTitleEn: 'Global Arena',
      leagueTitleAr: 'الساحة العالمية',
      format: 'knockout',
      scope: 'track',
      durationTierSec: 5,
      bracketSize: 8,
      countryCode: 'ALL',
      genreId: 'all',
      blindMode: false,
    };
    const session = createChampionshipSession(config, roster, { seed: 42 });

    syncSessionLookahead(session);
    await new Promise((resolve) => setTimeout(resolve, 120));

    expect(prewarmSpy).toHaveBeenCalledTimes(6);
    expect(prewarmSpy).toHaveBeenNthCalledWith(1, expect.anything(), 'immediate');
    expect(prewarmSpy).toHaveBeenNthCalledWith(2, expect.anything(), 'immediate');
    expect(prewarmSpy).toHaveBeenNthCalledWith(3, expect.anything(), 'lookahead');

    const current = session.roundMatchups[0];
    await predecodeImage(current.competitorA.coverUrl, 'high');
    await predecodeImage(current.competitorB.coverUrl, 'high');
    expect(isImageDecoded(current.competitorA.coverUrl)).toBe(true);
    const readiness = getRoundReadiness(current);
    expect(readiness.ready).toBe(true);

    const prewarmedEl = battleAudioPrewarmer.acquireAudioElement(current.competitorA);
    expect(prewarmedEl.getAttribute('crossorigin')).toBeNull();
    expect(prewarmedEl.crossOrigin ?? '').toBe('');
  });

  it('enforces Blind Mode privacy on nowPlayingBus and cleans up on dispose', async () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

    const compA = makeCompetitor(1);
    const compB = makeCompetitor(2);
    const matchup = {
      matchId: 'm-1',
      roundNumber: 1,
      roundLabel: 'Quarterfinals',
      slotIndex: 0,
      competitorA: compA,
      competitorB: compB,
    };

    const deck = new DualBattleAudioDeck({
      durationTierSec: 5,
      blindMode: true,
    });
    deck.loadMatchup(matchup);

    await deck.playSide('A');
    expect(playSpy).toHaveBeenCalled();

    const blindState = nowPlayingBus.get();
    expect(blindState?.source).toBe('musicBattle');
    expect(blindState?.title).toBe('Blind Audio Duel');
    expect(blindState?.subtitle).toBe('Contender A');
    expect(blindState?.artworkUrl).toBeUndefined();
    expect(blindState?.accent).toBe('#F59E0B');

    deck.updateOptions({ durationTierSec: 5, blindMode: false });
    const revealedState = nowPlayingBus.get();
    expect(revealedState?.title).toBe(compA.title);
    expect(revealedState?.subtitle).toBe(compA.artistName);
    expect(revealedState?.artworkUrl).toBe(compA.coverUrl);

    deck.dispose();
    expect(pauseSpy).toHaveBeenCalled();
    expect(nowPlayingBus.get()).toBeNull();
  });

  it('reloads audio when a new tournament reuses matchId with different competitors and clears state on resetForNewSession', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

    const compA1 = makeCompetitor(10);
    const compB1 = makeCompetitor(11);
    const compA2 = makeCompetitor(20);
    const compB2 = makeCompetitor(21);

    const deck = new DualBattleAudioDeck({
      durationTierSec: 5,
      blindMode: false,
    });

    deck.loadMatchup({
      matchId: 'r1-s0',
      roundNumber: 1,
      roundLabel: 'Quarterfinals',
      slotIndex: 0,
      competitorA: compA1,
      competitorB: compB1,
    });

    await deck.playSide('A');
    expect(nowPlayingBus.get()?.title).toBe(compA1.title);

    deck.resetForNewSession();
    expect(deck.getSnapshot().matchId).toBe('');
    expect(nowPlayingBus.get()).toBeNull();

    // Load a different pair reusing the exact same matchId without early-returning
    deck.loadMatchup({
      matchId: 'r1-s0',
      roundNumber: 1,
      roundLabel: 'Quarterfinals',
      slotIndex: 0,
      competitorA: compA2,
      competitorB: compB2,
    });

    await deck.playSide('A');
    expect(nowPlayingBus.get()?.title).toBe(compA2.title);
    expect(nowPlayingBus.get()?.subtitle).toBe(compA2.artistName);

    // Even without calling resetForNewSession, different competitors with identical matchId must reload
    const compA3 = makeCompetitor(30);
    const compB3 = makeCompetitor(31);
    deck.loadMatchup({
      matchId: 'r1-s0',
      roundNumber: 1,
      roundLabel: 'Quarterfinals',
      slotIndex: 0,
      competitorA: compA3,
      competitorB: compB3,
    });

    await deck.playSide('A');
    expect(nowPlayingBus.get()?.title).toBe(compA3.title);

    deck.dispose();
  });

  it('triggers battleSfxSynth safely without throwing and contains zero emojis in Stage 04 files', () => {
    expect(() => {
      battleSfxSynth.setMuted(false);
      battleSfxSynth.playSwitchSide();
      battleSfxSynth.playVoteLock();
      battleSfxSynth.playUpset();
      battleSfxSynth.playChampionFanfare();
    }).not.toThrow();

    const filesToScan = [
      'src/features/musicBattle/services/battleCatalogTypes.ts',
      'src/features/musicBattle/services/itunesGlobalCatalogProvider.ts',
      'src/features/musicBattle/services/battleCatalogOrchestrator.ts',
      'src/features/musicBattle/preload/InstantImagePipeline.ts',
      'src/features/musicBattle/preload/BattleAudioPrewarmer.ts',
      'src/features/musicBattle/preload/RoundLookaheadPipeline.ts',
      'src/features/musicBattle/audio/DualBattleAudioDeck.ts',
      'src/features/musicBattle/audio/battleSfxSynth.ts',
      'src/features/musicBattle/audio/__tests__/zeroLatencyPipeline.test.ts',
    ];

    const emojiRegex = /\p{Extended_Pictographic}/u;
    for (const relPath of filesToScan) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(emojiRegex.test(content), `Found emoji in ${relPath}`).toBe(false);
    }
  });

  it('triggers DualBattleAudioDeck stall watchdog after 3500ms to fail over across providers and /battle/resolve-audio', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
      vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

      // Tier 1: Primary URL stalls at readyState 0 -> watchdog swaps to alternate iTunes URL
      const compA1: BattleCompetitor = {
        ...makeCompetitor(50),
        provider: 'deezer',
        previewUrl: 'https://cdnt-preview.dzcdn.net/stalled-50.mp3',
        deezerPreviewUrl: 'https://cdnt-preview.dzcdn.net/stalled-50.mp3',
        itunesPreviewUrl: 'https://audio-ssl.itunes.apple.com/alt-50.m4a',
        backupSources: [],
      };
      const compB1 = makeCompetitor(51);

      const deck = new DualBattleAudioDeck({
        durationTierSec: 5,
        blindMode: false,
      });
      deck.loadMatchup({
        matchId: 'stall-tier1',
        roundNumber: 1,
        roundLabel: 'Quarterfinals',
        slotIndex: 0,
        competitorA: compA1,
        competitorB: compB1,
      });

      const elA1 = battleAudioPrewarmer.acquireAudioElement(compA1);
      Object.defineProperty(elA1, 'readyState', { value: 0, configurable: true });

      await deck.playSide('A');
      expect(elA1.src).toBe('https://cdnt-preview.dzcdn.net/stalled-50.mp3');

      await vi.advanceTimersByTimeAsync(STALL_WATCHDOG_MS + 100);
      expect(elA1.src).toBe('https://audio-ssl.itunes.apple.com/alt-50.m4a');
      expect(deck.getSnapshot().isPlaying).toBe(true);
      expect(deck.getSnapshot().errorSide).toBeNull();

      // Tier 3: No alternate local URL -> stall watchdog calls /battle/resolve-audio
      const resolveAudioCalls: string[] = [];
      globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/battle/resolve-audio')) {
          resolveAudioCalls.push(url);
          return new Response(
            JSON.stringify({
              ok: true,
              provider: 'audius',
              previewUrl: 'https://audius.example.com/stream-60.mp3',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ ok: true, resolved: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as unknown as typeof fetch;

      const compA2: BattleCompetitor = {
        ...makeCompetitor(60),
        provider: 'deezer',
        externalId: 'dz-60',
        previewUrl: 'https://cdnt-preview.dzcdn.net/stalled-60.mp3',
        deezerPreviewUrl: undefined,
        itunesPreviewUrl: undefined,
        backupSources: [],
      };
      const compB2 = makeCompetitor(61);

      deck.loadMatchup({
        matchId: 'stall-tier3',
        roundNumber: 1,
        roundLabel: 'Quarterfinals',
        slotIndex: 0,
        competitorA: compA2,
        competitorB: compB2,
      });

      const elA2 = battleAudioPrewarmer.acquireAudioElement(compA2);
      Object.defineProperty(elA2, 'readyState', { value: 0, configurable: true });

      await deck.playSide('A');
      expect(elA2.src).toBe('https://cdnt-preview.dzcdn.net/stalled-60.mp3');

      await vi.advanceTimersByTimeAsync(STALL_WATCHDOG_MS + 150);
      expect(resolveAudioCalls.length).toBeGreaterThanOrEqual(1);
      expect(elA2.src).toBe('https://audius.example.com/stream-60.mp3');
      expect(deck.getSnapshot().isPlaying).toBe(true);
      expect(deck.getSnapshot().errorSide).toBeNull();

      deck.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('transitions BattleIntroSplash from the 3-card glass fan into the setup console and back', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ portraits: {}, countries: {}, global: { artists: 0, tracks: 0, albums: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    const countries: BattleCountryEntry[] = [
      {
        code: 'ALL',
        nameEn: 'Global',
        nameAr: 'العالم',
        region: 'MENA',
        appleStorefront: 'us',
        deezerHint: 'global',
        featuredGenres: ['hiphop_rap', 'pop'],
        isPinned: true,
      },
      {
        code: 'MA',
        nameEn: 'Morocco',
        nameAr: 'المغرب',
        region: 'MENA',
        appleStorefront: 'ma',
        deezerHint: 'morocco',
        featuredGenres: ['hiphop_rap', 'arab_oriental'],
        isPinned: true,
      },
    ];
    const config: BattleSessionConfig = {
      leagueSlug: 'ma-hiphop-rap',
      leagueTitleEn: 'Morocco Rap',
      leagueTitleAr: 'راب المغرب',
      format: 'knockout',
      scope: 'track',
      durationTierSec: 5,
      bracketSize: 16,
      countryCode: 'MA',
      genreId: 'hiphop_rap',
      blindMode: false,
    };
    const roster = Array.from({ length: 16 }, (_, idx) => makeCompetitor(idx + 1));
    const session = createChampionshipSession(config, roster, { seed: 7 });
    const onUpdateConfig = vi.fn();
    const onEnterArena = vi.fn();

    render(
      React.createElement(
        MotionConfig,
        { reducedMotion: 'always' },
        React.createElement(BattleIntroSplash, {
          countries,
          config,
          status: 'ready',
          errorMessage: null,
          eraExpandedNotice: null,
          session,
          atlasManifest: {
            v: 1,
            generatedAt: '2026-12-14T00:00:00Z',
            genres: {},
            global: { artists: 240, tracks: 1850, albums: 320 },
            countries: {
              MA: {
                artists: 120,
                tracks: 940,
                albums: 140,
                updatedAt: '2026-12-14T00:00:00Z',
              },
            },
          },
          onUpdateConfig,
          onEnterArena,
          onRestart: vi.fn(),
          onBroadenFilters: vi.fn(),
        }),
      ),
    );

    // Step 1: 3-card glass fan is shown; setup console CTA is not mounted yet
    const artistsCard = screen.getByRole('button', { name: /Select Artists mode/i });
    expect(artistsCard).toBeTruthy();
    expect(screen.getByRole('button', { name: /Select Tracks mode/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Select Albums mode/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /ENTER THE ARENA/i })).toBeNull();

    // Click Artists card -> transitions to Step 2 setup console
    fireEvent.click(artistsCard);
    expect(onUpdateConfig).toHaveBeenCalledWith({ scope: 'artist' });

    const enterButton = await waitFor(() =>
      screen.getByRole('button', { name: /ENTER THE ARENA/i }),
    );
    expect(enterButton).toBeTruthy();
    const changeModeButton = screen.getByRole('button', { name: /Change Mode/i });
    expect(changeModeButton).toBeTruthy();

    fireEvent.click(enterButton);
    expect(onEnterArena).toHaveBeenCalledTimes(1);

    // Clicking Change Mode returns to the 3-card glass fan
    fireEvent.click(changeModeButton);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Select Tracks mode/i })).toBeTruthy();
    });

    cleanup();
  });

  it('falls back to direct browser iTunes CORS search across MA -> FR -> US when Worker /battle/resolve-audio fails and rejects wrong tracks', async () => {
    const requestedUrls: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/battle/resolve-audio')) {
        return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404 });
      }
      if (url.includes('country=ma')) {
        return new Response(
          JSON.stringify({
            resultCount: 1,
            results: [
              {
                artistName: 'Completely Different Artist',
                trackName: 'Unrelated Song',
                previewUrl: 'https://audio-ssl.itunes.apple.com/wrong.m4a',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('country=fr')) {
        return new Response(
          JSON.stringify({
            resultCount: 2,
            results: [
              {
                artistName: 'Mister You',
                trackName: 'Emmene-Moi (Karaoke Version)',
                previewUrl: 'https://audio-ssl.itunes.apple.com/karaoke.m4a',
              },
              {
                artistName: 'Mister You',
                trackName: 'Emmène-Moi',
                previewUrl: 'https://audio-ssl.itunes.apple.com/mister-you-emmene-moi.m4a',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ resultCount: 0, results: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const resolved = await resolveExactAudioViaWorker('Mister You', 'Emmene-Moi', 'MA');
    expect(resolved?.provider).toBe('itunes');
    expect(resolved?.previewUrl).toBe('https://audio-ssl.itunes.apple.com/mister-you-emmene-moi.m4a');
    expect(requestedUrls.some((u) => u.includes('country=ma'))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('country=fr'))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('country=us'))).toBe(false);
  });

  it('preserves active side A playback and listenAMs when loadMatchup is called after competitorB previewUrl hydrates', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
      const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

      const compA = makeCompetitor(70);
      const compB = { ...makeCompetitor(71), previewUrl: '' };

      const deck = new DualBattleAudioDeck({
        durationTierSec: 5,
        blindMode: false,
      });

      const initialMatchup = {
        matchId: 'hydrate-preserve-1',
        roundNumber: 1,
        roundLabel: 'Quarterfinals',
        slotIndex: 0,
        competitorA: compA,
        competitorB: compB,
      };
      deck.loadMatchup(initialMatchup);

      const elA = battleAudioPrewarmer.acquireAudioElement(compA);
      Object.defineProperty(elA, 'readyState', { value: 4, configurable: true });
      Object.defineProperty(elA, 'paused', { value: false, configurable: true });

      await deck.playSide('A');
      await vi.advanceTimersByTimeAsync(1200);
      const beforeHydrate = deck.getSnapshot();
      expect(beforeHydrate.isPlaying).toBe(true);
      expect(beforeHydrate.activeSide).toBe('A');
      expect(beforeHydrate.listenAMs).toBeGreaterThan(0);

      pauseSpy.mockClear();

      // Simulate background hydration mutating competitorB.previewUrl and re-running loadMatchup
      const updatedMatchup = {
        ...initialMatchup,
        competitorB: {
          ...compB,
          previewUrl: 'https://audio-ssl.itunes.apple.com/hydrated-b-71.m4a',
        },
      };
      deck.loadMatchup(updatedMatchup);

      const afterHydrate = deck.getSnapshot();
      expect(afterHydrate.isPlaying).toBe(true);
      expect(afterHydrate.activeSide).toBe('A');
      expect(afterHydrate.listenAMs).toBe(beforeHydrate.listenAMs);
      expect(pauseSpy).not.toHaveBeenCalledWith();

      deck.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores transient stalled events on the active audio element without blacklisting or prematurely failing over', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

    const compA: BattleCompetitor = {
      ...makeCompetitor(80),
      provider: 'deezer',
      previewUrl: 'https://cdnt-preview.dzcdn.net/working-80.mp3',
      deezerPreviewUrl: 'https://cdnt-preview.dzcdn.net/working-80.mp3',
      itunesPreviewUrl: 'https://audio-ssl.itunes.apple.com/alt-80.m4a',
      backupSources: [],
    };
    const compB = makeCompetitor(81);

    const deck = new DualBattleAudioDeck({
      durationTierSec: 5,
      blindMode: false,
    });
    deck.loadMatchup({
      matchId: 'transient-stalled-1',
      roundNumber: 1,
      roundLabel: 'Quarterfinals',
      slotIndex: 0,
      competitorA: compA,
      competitorB: compB,
    });

    const elA = battleAudioPrewarmer.acquireAudioElement(compA);
    Object.defineProperty(elA, 'readyState', { value: 3, configurable: true });

    await deck.playSide('A');
    expect(elA.src).toBe('https://cdnt-preview.dzcdn.net/working-80.mp3');

    // Fire transient browser stalled event — must NOT trigger failover or replace working src
    elA.dispatchEvent(new Event('stalled'));
    await Promise.resolve();

    expect(elA.src).toBe('https://cdnt-preview.dzcdn.net/working-80.mp3');
    expect(deck.getSnapshot().isPlaying).toBe(true);
    expect(deck.getSnapshot().errorSide).toBeNull();

    deck.dispose();
  });

  it('retains newly resolved audio src and exposes needsGestureSide when play rejects with NotAllowedError', async () => {
    const notAllowed = new DOMException('Autoplay prevented', 'NotAllowedError');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(notAllowed);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/battle/resolve-audio')) {
        return new Response(
          JSON.stringify({
            ok: true,
            provider: 'itunes',
            previewUrl: 'https://audio-ssl.itunes.apple.com/resolved-90.m4a',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ ok: true, resolved: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    const compA: BattleCompetitor = {
      ...makeCompetitor(90),
      previewUrl: '',
      itunesPreviewUrl: undefined,
      deezerPreviewUrl: undefined,
      backupSources: [],
    };
    const compB = makeCompetitor(91);

    const deck = new DualBattleAudioDeck({
      durationTierSec: 5,
      blindMode: false,
    });
    deck.loadMatchup({
      matchId: 'gesture-retry-1',
      roundNumber: 1,
      roundLabel: 'Quarterfinals',
      slotIndex: 0,
      competitorA: compA,
      competitorB: compB,
    });

    const elA = battleAudioPrewarmer.acquireAudioElement(compA);
    await deck.playSide('A');

    expect(elA.src).toBe('https://audio-ssl.itunes.apple.com/resolved-90.m4a');
    const snap = deck.getSnapshot();
    expect(snap.isPlaying).toBe(false);
    expect(snap.isBuffering).toBe(false);
    expect(snap.errorSide).toBeNull();
    expect(snap.needsGestureSide).toBe('A');

    deck.dispose();
  });

  it('resolves it: IDs via direct browser itunes.apple.com/lookup when Worker /battle/hydrate returns {} and hydrates artist audition pills', async () => {
    const requestedUrls: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/battle/hydrate')) {
        return new Response(JSON.stringify({ ok: true, resolved: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('https://itunes.apple.com/lookup') && url.includes('country=ma')) {
        return new Response(
          JSON.stringify({
            resultCount: 2,
            results: [
              {
                trackId: 1414912286,
                previewUrl: 'https://audio-ssl.itunes.apple.com/direct-ma-1414912286.m4a',
              },
              {
                trackId: 1533652910,
                previewUrl: 'https://audio-ssl.itunes.apple.com/direct-ma-1533652910.m4a',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('https://itunes.apple.com/lookup') && url.includes('country=us')) {
        return new Response(
          JSON.stringify({
            resultCount: 1,
            results: [
              {
                trackId: 1477315472,
                previewUrl: 'https://audio-ssl.itunes.apple.com/direct-us-1477315472.m4a',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ resultCount: 0, results: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const directMap = await hydratePairIdsViaWorker(
      ['it:1414912286', 'it:1533652910', 'it:1477315472'],
      undefined,
      'MA',
    );
    expect(directMap['it:1414912286']?.previewUrl).toBe(
      'https://audio-ssl.itunes.apple.com/direct-ma-1414912286.m4a',
    );
    expect(directMap['it:1533652910']?.previewUrl).toBe(
      'https://audio-ssl.itunes.apple.com/direct-ma-1533652910.m4a',
    );
    expect(directMap['it:1477315472']?.previewUrl).toBe(
      'https://audio-ssl.itunes.apple.com/direct-us-1477315472.m4a',
    );
    expect(requestedUrls.some((u) => u.includes('https://itunes.apple.com/lookup'))).toBe(true);

    // Also verify Artist Mode auditionTracks (first 3 pills) hydrate in the same batch
    clearMusicAtlasCache();
    const artistComp: BattleCompetitor = {
      ...makeCompetitor(101),
      competitorType: 'artist',
      externalId: '1414912286',
      previewUrl: '',
      itunesPreviewUrl: undefined,
      deezerPreviewUrl: undefined,
      backupSources: [
        { provider: 'itunes', externalId: '1414912286', itunesId: '1414912286', title: 'El Mabda2' },
        { provider: 'itunes', externalId: '1533652910', itunesId: '1533652910', title: 'Santana' },
        { provider: 'itunes', externalId: '1477315472', itunesId: '1477315472', title: 'Track 3' },
      ],
      auditionTracks: [
        { provider: 'itunes', externalId: '1414912286', itunesId: '1414912286', title: 'El Mabda2' },
        { provider: 'itunes', externalId: '1533652910', itunesId: '1533652910', title: 'Santana' },
        { provider: 'itunes', externalId: '1477315472', itunesId: '1477315472', title: 'Track 3' },
      ],
    };

    await hydrateCompetitorPreviews([artistComp]);
    expect(artistComp.previewUrl).toBe(
      'https://audio-ssl.itunes.apple.com/direct-ma-1414912286.m4a',
    );
    expect(artistComp.auditionTracks?.[0]?.previewUrl).toBe(
      'https://audio-ssl.itunes.apple.com/direct-ma-1414912286.m4a',
    );
    expect(artistComp.auditionTracks?.[1]?.previewUrl).toBe(
      'https://audio-ssl.itunes.apple.com/direct-ma-1533652910.m4a',
    );
    expect(artistComp.auditionTracks?.[2]?.previewUrl).toBe(
      'https://audio-ssl.itunes.apple.com/direct-us-1477315472.m4a',
    );
  });

  it('never pauses, clears, or replaces an HTMLAudioElement already acquired by DualBattleAudioDeck during dual-race prewarming', async () => {
    const createdAudios: HTMLAudioElement[] = [];
    const OriginalAudio = globalThis.Audio;
    class TrackedAudio extends OriginalAudio {
      constructor(src?: string) {
        super(src);
        createdAudios.push(this);
      }
    }
    globalThis.Audio = TrackedAudio as unknown as typeof Audio;

    try {
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
      const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

      const dualComp: BattleCompetitor = {
        ...makeCompetitor(120),
        previewUrl: 'https://audio-ssl.itunes.apple.com/primary-120.m4a',
        itunesPreviewUrl: 'https://audio-ssl.itunes.apple.com/primary-120.m4a',
        deezerPreviewUrl: 'https://cdnt-preview.dzcdn.net/challenger-120.mp3',
      };
      const opponent = makeCompetitor(121);

      // Start dual-race prewarm before DualBattleAudioDeck acquires the element
      const warmPromise = battleAudioPrewarmer.prewarmCompetitor(dualComp, 'immediate');
      expect(createdAudios.length).toBeGreaterThanOrEqual(2);
      const primaryEl = createdAudios[0];
      const challengerEl = createdAudios[1];

      const deck = new DualBattleAudioDeck({
        durationTierSec: 5,
        blindMode: false,
      });
      deck.loadMatchup({
        matchId: 'stable-el-1',
        roundNumber: 1,
        roundLabel: 'Quarterfinals',
        slotIndex: 0,
        competitorA: dualComp,
        competitorB: opponent,
      });

      const acquiredEl = battleAudioPrewarmer.acquireAudioElement(dualComp);
      expect(acquiredEl).toBe(primaryEl);

      Object.defineProperty(primaryEl, 'paused', { value: false, configurable: true });
      await deck.playSide('A');
      pauseSpy.mockClear();

      // Challenger finishes first while primaryEl is acquired & playing
      challengerEl.dispatchEvent(new Event('canplay'));
      const warmStatus = await warmPromise;

      expect(warmStatus).toBe('ready');
      // Slot MUST still return the exact same primaryEl and MUST NOT have paused or cleared it
      expect(battleAudioPrewarmer.acquireAudioElement(dualComp)).toBe(primaryEl);
      expect(primaryEl.src).toBe('https://audio-ssl.itunes.apple.com/primary-120.m4a');
      expect(pauseSpy.mock.instances.includes(primaryEl)).toBe(false);

      deck.dispose();
    } finally {
      globalThis.Audio = OriginalAudio;
    }
  });

  it('keeps parent BattleMenuPortal open when clicking inside a nested child portal and closes topmost first on Escape', () => {
    const NestedPortalHarness: React.FC = () => {
      const parentTriggerRef = React.useRef<HTMLButtonElement | null>(null);
      const childTriggerRef = React.useRef<HTMLButtonElement | null>(null);
      const [parentOpen, setParentOpen] = React.useState(false);
      const [childOpen, setChildOpen] = React.useState(false);
      const [selected, setSelected] = React.useState<string[]>([]);

      return React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            ref: parentTriggerRef,
            type: 'button',
            onClick: () => setParentOpen((v) => !v),
          },
          'Open Filters',
        ),
        React.createElement(BattleMenuPortal, {
          open: parentOpen,
          triggerRef: parentTriggerRef,
          onClose: () => setParentOpen(false),
          children: React.createElement(
            'div',
            { role: 'dialog', 'aria-label': 'Arena filters and options' },
            React.createElement(
              'button',
              {
                ref: childTriggerRef,
                type: 'button',
                onClick: () => setChildOpen((v) => !v),
              },
              'Open Options',
            ),
            React.createElement(BattleMenuPortal, {
              open: childOpen,
              triggerRef: childTriggerRef,
              onClose: () => setChildOpen(false),
              children: React.createElement(
                'div',
                { role: 'dialog', 'aria-label': 'Arena Options' },
                React.createElement(
                  'button',
                  {
                    type: 'button',
                    onClick: () => setSelected((prev) => [...prev, '5s']),
                  },
                  '5s Blitz',
                ),
                React.createElement(
                  'button',
                  {
                    type: 'button',
                    onClick: () => setSelected((prev) => [...prev, 'blind']),
                  },
                  'Blind Audio',
                ),
              ),
            }),
          ),
        }),
        React.createElement('output', { 'data-testid': 'selected-opts' }, selected.join(',')),
      );
    };

    render(React.createElement(NestedPortalHarness));

    fireEvent.click(screen.getByRole('button', { name: 'Open Filters' }));
    expect(screen.getByRole('dialog', { name: 'Arena filters and options' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open Options' }));
    expect(screen.getByRole('dialog', { name: 'Arena Options' })).toBeTruthy();

    // Clicking inside child portal fires mousedown -> must NOT unmount parent or child portal
    const blitzBtn = screen.getByRole('button', { name: '5s Blitz' });
    fireEvent.mouseDown(blitzBtn);
    fireEvent.click(blitzBtn);
    expect(screen.getByRole('dialog', { name: 'Arena filters and options' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Arena Options' })).toBeTruthy();

    const blindBtn = screen.getByRole('button', { name: 'Blind Audio' });
    fireEvent.mouseDown(blindBtn);
    fireEvent.click(blindBtn);
    expect(screen.getByTestId('selected-opts').textContent).toBe('5s,blind');

    // First Escape closes only child portal (Arena Options)
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Arena Options' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Arena filters and options' })).toBeTruthy();

    // Second Escape closes parent portal (Arena filters and options)
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Arena filters and options' })).toBeNull();

    cleanup();
  });

  it('rebinds audioA, starts playback, and advances listenAMs when ensureMatchupLoaded runs after resetForNewSession', async () => {
    vi.useFakeTimers();
    try {
      const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
      vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

      const compA = makeCompetitor(130);
      const compB = makeCompetitor(131);
      const matchup = {
        matchId: 'ensure-rebind-1',
        roundNumber: 1,
        roundLabel: 'Quarterfinals',
        slotIndex: 0,
        competitorA: compA,
        competitorB: compB,
      };

      const deck = new DualBattleAudioDeck({
        durationTierSec: 5,
        blindMode: false,
      });

      deck.loadMatchup(matchup);
      // Simulate a reset wiping matchup/audioA/audioB while keeping the same matchup reference
      deck.resetForNewSession();

      // Calling ensureMatchupLoaded restores matchup + audioA/audioB before playSide
      deck.ensureMatchupLoaded(matchup);
      const elA = battleAudioPrewarmer.acquireAudioElement(compA);
      Object.defineProperty(elA, 'readyState', { value: 4, configurable: true });
      Object.defineProperty(elA, 'paused', { value: false, configurable: true });

      await deck.playSide('A');
      await vi.advanceTimersByTimeAsync(1100);

      const snap = deck.getSnapshot();
      expect(playSpy).toHaveBeenCalled();
      expect(elA.src).toBe(compA.previewUrl);
      expect(snap.isPlaying).toBe(true);
      expect(snap.activeSide).toBe('A');
      expect(snap.listenAMs).toBeGreaterThan(0);

      deck.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});

