// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { battleAudioPrewarmer } from '../../preload/BattleAudioPrewarmer';
import {
  clearImagePipelineCache,
  isImageDecoded,
} from '../../preload/InstantImagePipeline';
import {
  resetLookaheadPipeline,
  syncSessionLookahead,
} from '../../preload/RoundLookaheadPipeline';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
} from '../../types/battleTypes';
import {
  BATTLE_WORKER_BASE,
  clearBattleArtistProfileCache,
  fetchBattleArtistProfile,
  getCachedBattleArtistProfile,
} from '../battleApiClient';

const originalFetch = globalThis.fetch;
const originalImage = globalThis.Image;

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

function makeFinalist(index: number, artistName: string): BattleCompetitor {
  return {
    id: `deezer:${900 + index}`,
    provider: 'deezer',
    externalId: String(900 + index),
    backupSources: [],
    competitorType: 'track',
    title: `Final Anthem ${index}`,
    artistName,
    countryCode: 'MA',
    coverUrl: `https://e-cdns-images.dzcdn.net/images/cover/${index}-500x500.jpg`,
    previewUrl: `https://cdns-preview-d.dzcdn.net/stream/c-${index}.mp3`,
    eloRating: 1620,
    rd: 200,
    matchesPlayed: 2,
    wins: 2,
    draws: 0,
    losses: 0,
    votesFor: 2,
    votesAgainst: 0,
    division: 1,
    recentForm: ['W', 'W'],
    isActive: true,
    isPinned: false,
  };
}

describe('Music Battle Stage 10 — Artist Profile Enrichment & Final-Round Prefetch', () => {
  beforeEach(() => {
    clearBattleArtistProfileCache();
    clearImagePipelineCache();
    resetLookaheadPipeline();
    battleAudioPrewarmer.disposeAll();
    vi.restoreAllMocks();
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    globalThis.Image = originalImage;
    resetLookaheadPipeline();
    battleAudioPrewarmer.disposeAll();
  });

  it('fetches, normalizes, and caches /battle/artist-profile synchronously via getCachedBattleArtistProfile', async () => {
    const mockPayload = {
      ok: true,
      artist: 'ElGrandeToto',
      mbid: 'a1b2c3d4-e5f6-7890-1234-567890abcdef',
      bio: 'Moroccan rapper from Casablanca known for blending Darija, French, and English trap.',
      country: 'MA',
      originArea: 'Casablanca',
      activeYears: '2016–Present',
      tags: ['hip hop', 'moroccan rap', 'trap'],
      backdropUrl: 'https://assets.fanart.tv/fanart/music/toto-bg.jpg',
      clearLogoUrl: 'https://assets.fanart.tv/fanart/music/toto-logo.png',
      thumbUrl: 'https://upload.wikimedia.org/wikipedia/commons/toto-thumb.jpg',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/ElGrandeToto',
    };

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url.startsWith(`${BATTLE_WORKER_BASE}/battle/artist-profile`)).toBe(true);
      return new Response(JSON.stringify(mockPayload), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const [p1, p2] = await Promise.all([
      fetchBattleArtistProfile('ElGrandeToto', 'en'),
      fetchBattleArtistProfile('ElGrandeToto', 'en'),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(p1).toEqual(p2);
    expect(p1?.originArea).toBe('Casablanca');
    expect(p1?.activeYears).toBe('2016–Present');
    expect(p1?.tags).toEqual(['hip hop', 'moroccan rap', 'trap']);
    expect(p1?.backdropUrl).toBe('https://assets.fanart.tv/fanart/music/toto-bg.jpg');

    const syncRead = getCachedBattleArtistProfile('ElGrandeToto');
    expect(syncRead?.artist).toBe('ElGrandeToto');
    expect(syncRead?.wikipediaUrl).toBe('https://en.wikipedia.org/wiki/ElGrandeToto');

    const repeat = await fetchBattleArtistProfile('ElGrandeToto', 'en');
    expect(repeat?.mbid).toBe(mockPayload.mbid);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns null silently on HTTP 404 or network error without throwing', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response('Not Found', { status: 404 })) as unknown as typeof fetch;

    const res404 = await fetchBattleArtistProfile('Unknown Contender');
    expect(res404).toBeNull();

    globalThis.fetch = vi
      .fn()
      .mockRejectedValue(new Error('Network offline')) as unknown as typeof fetch;

    const resErr = await fetchBattleArtistProfile('Offline Contender');
    expect(resErr).toBeNull();
  });

  it('prefetches both finalists artist profiles and pre-decodes backdrop/thumb images during the Final round', async () => {
    globalThis.Image = createMockImageConstructor() as unknown as typeof Image;
    vi.spyOn(battleAudioPrewarmer, 'prewarmCompetitor').mockResolvedValue('ready');

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const parsed = new URL(String(input));
      const artist = parsed.searchParams.get('artist') ?? 'Artist';
      return new Response(
        JSON.stringify({
          ok: true,
          artist,
          bio: `${artist} biography summary.`,
          originArea: 'Casablanca',
          activeYears: '2018–Present',
          tags: ['rap'],
          backdropUrl: `https://assets.fanart.tv/fanart/music/${encodeURIComponent(artist)}-bg.jpg`,
          thumbUrl: `https://assets.fanart.tv/fanart/music/${encodeURIComponent(artist)}-thumb.jpg`,
        }),
        { status: 200 },
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const compA = makeFinalist(1, 'Finalist Alpha');
    const compB = makeFinalist(2, 'Finalist Beta');
    const finalMatchup = {
      matchId: 'm-final',
      roundNumber: 3,
      roundLabel: 'Final',
      slotIndex: 0,
      competitorA: compA,
      competitorB: compB,
    };

    const finalSession: BattleChampionshipSession = {
      sessionId: 'mb-final-test',
      config: {
        leagueSlug: 'global-cup',
        leagueTitleEn: 'Global Cup',
        leagueTitleAr: 'الكأس العالمي',
        format: 'knockout',
        scope: 'track',
        durationTierSec: 10,
        bracketSize: 8,
        countryCode: 'MA',
        genreId: 'hiphop_rap',
        blindMode: false,
      },
      roster: [compA, compB],
      activeRoundNumber: 3,
      roundMatchups: [finalMatchup],
      currentMatchIndex: 0,
      rounds: [
        {
          roundNumber: 3,
          label: 'Final',
          matches: [],
          totalSlots: 1,
        },
      ],
      history: [],
      recentPairKeys: [],
      champion: null,
      isComplete: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    syncSessionLookahead(finalSession);
    await new Promise((resolve) => setTimeout(resolve, 140));

    expect(getCachedBattleArtistProfile('Finalist Alpha')?.bio).toBe(
      'Finalist Alpha biography summary.',
    );
    expect(getCachedBattleArtistProfile('Finalist Beta')?.bio).toBe(
      'Finalist Beta biography summary.',
    );
    expect(
      isImageDecoded('https://assets.fanart.tv/fanart/music/Finalist%20Alpha-bg.jpg'),
    ).toBe(true);
  });

  it('contains zero emojis in all Stage 10 TypeScript and TSX files', () => {
    const filesToScan = [
      'src/features/musicBattle/services/battleArtistProfileService.ts',
      'src/features/musicBattle/services/battleApiClient.ts',
      'src/features/musicBattle/preload/RoundLookaheadPipeline.ts',
      'src/features/musicBattle/hooks/useMusicBattleArena.ts',
      'src/features/musicBattle/components/champion/ChampionArtistShowcaseCard.tsx',
      'src/features/musicBattle/components/stage/BattleArenaStage.tsx',
      'src/features/musicBattle/MusicBattlePage.tsx',
      'src/features/musicBattle/services/__tests__/artistProfilePrefetch.test.ts',
    ];
    const emojiRegex = /\p{Extended_Pictographic}/u;
    for (const relPath of filesToScan) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(emojiRegex.test(content), `Found emoji in ${relPath}`).toBe(false);
    }
  });
});
