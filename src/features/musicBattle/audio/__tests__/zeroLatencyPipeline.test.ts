// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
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
import type {
  BattleCompetitor,
  BattleSessionConfig,
} from '../../types/battleTypes';
import { DualBattleAudioDeck } from '../DualBattleAudioDeck';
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

  it('normalizes iTunes catalog results, upgrades 600x600 artwork, builds artist backupSources, and caches repeat queries', async () => {
    const rows = [
      ...makeItunesRows(4, true),
      ...makeItunesRows(2, false),
      {
        wrapperType: 'track',
        kind: 'song',
        trackId: 9999,
        artistName: 'No Preview Artist',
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
      return new Response(JSON.stringify({ resultCount: rows.length, results: rows }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const artistRoster = await itunesGlobalCatalogProvider.fetchCatalog({
      countryCode: 'MA',
      genreId: 'hiphop_rap',
      scope: 'artist',
      limit: 16,
    });

    expect(artistRoster.length).toBe(3);
    const sharedArtist = artistRoster.find((c) => c.artistName === 'Shared Artist');
    expect(sharedArtist).toBeDefined();
    expect(sharedArtist?.coverUrl).toContain('/600x600bb.jpg');
    expect(sharedArtist?.backupSources.length).toBeGreaterThanOrEqual(4);
    expect(artistRoster.some((c) => c.title === 'No Preview Track')).toBe(false);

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

  it('deduplicates concurrent orchestrator fetches, blends global fallback under 8 tracks, and resolves backupSources', async () => {
    let callIdx = 0;
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      callIdx += 1;
      const url = String(input);
      if (url.includes('country=us')) {
        return new Response(JSON.stringify({ resultCount: 10, results: makeItunesRows(10, false) }), {
          status: 200,
        });
      }
      const countryRows = makeItunesRows(2, false).map((r, i) => ({
        ...r,
        trackId: 8000 + i + callIdx,
        artistName: `Local Artist ${i}`,
        trackName: `Local Song ${i}`,
      }));
      return new Response(JSON.stringify({ resultCount: 2, results: countryRows }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const query = {
      countryCode: 'MA',
      genreId: 'pop',
      scope: 'track' as const,
      limit: 16,
    };

    const [res1, res2] = await Promise.all([fetchBattleRoster(query), fetchBattleRoster(query)]);
    expect(res1.competitors.length).toBeGreaterThanOrEqual(8);
    expect(res2.competitors.length).toBe(res1.competitors.length);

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
});
