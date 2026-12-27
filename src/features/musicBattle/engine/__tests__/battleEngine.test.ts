import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { BATTLE_GENRES, getBattleGenreById } from '../../data/battleGenres';
import {
  FALLBACK_BATTLE_COUNTRIES,
  filterBattleCountries,
  loadBattleCountries,
  normalizeArabicSearch,
  resetBattleCountriesCache,
} from '../../data/countryRegistry';
import type {
  BattleChampionshipRunSummary,
  BattleCompetitor,
  BattleCountryEntry,
  BattleSessionConfig,
} from '../../types/battleTypes';
import {
  buildRoundFromSlots,
  initializeCompetitorTrackDeck,
  rotateCompetitorTrackForNextRound,
} from '../bracketHelpers';
import {
  buildChampionshipRunSummary,
  computeStandings,
  createChampionshipSession,
  getCurrentMatchup,
  getKnockoutRoundLabel,
  getUpcomingMatchups,
  recordMatchWinner,
} from '../championshipEngine';
import {
  appendLocalBattleRun,
  clearActiveBattleSession,
  loadActiveBattleSession,
  loadLocalBattleRuns,
  loadLocalBattleStats,
  loadRecentPairCooldowns,
  recordPairCooldown,
  saveActiveBattleSession,
  saveLocalBattleStats,
} from '../localBattleStorage';
import {
  buildTrackVsArtistRoster,
  makeUnorderedPairKey,
  selectNextDuelPair,
} from '../matchmakingEngine';
import {
  appendRecentForm,
  calculateDuelRatingUpdate,
  computeBattleRankTier,
  computeDynamicK,
  expectedScore,
  validateListenGate,
} from '../ratingEngine';

function makeCompetitor(overrides: Partial<BattleCompetitor> & { id: string }): BattleCompetitor {
  return {
    provider: 'deezer',
    externalId: overrides.id,
    backupSources: [],
    competitorType: 'track',
    title: `Track ${overrides.id}`,
    artistName: `Artist ${overrides.id}`,
    releaseYear: 2022,
    countryCode: 'MA',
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
    ...overrides,
  };
}

function makeConfig(overrides: Partial<BattleSessionConfig> = {}): BattleSessionConfig {
  return {
    leagueSlug: 'test-league',
    leagueTitleEn: 'Test League',
    leagueTitleAr: 'دوري تجريبي',
    format: 'knockout',
    scope: 'track',
    durationTierSec: 5,
    bracketSize: 8,
    countryCode: 'MA',
    genreId: 'hiphop_rap',
    blindMode: false,
    ...overrides,
  };
}

describe('ratingEngine', () => {
  it('computes symmetric expected scores and dynamic-K decay', () => {
    const expAB = expectedScore(1600, 1400);
    const expBA = expectedScore(1400, 1600);
    expect(expAB + expBA).toBeCloseTo(1, 6);
    expect(expAB).toBeGreaterThan(0.75);

    const kNew = computeDynamicK(0, 350, 1);
    const kMid = computeDynamicK(15, 220, 1);
    const kVet = computeDynamicK(40, 120, 1);
    expect(kNew).toBeGreaterThan(kMid);
    expect(kMid).toBeGreaterThan(kVet);
  });

  it('updates Elo, decays RD >= 60, and detects upsets (>= 100 Elo gap)', () => {
    const underdog = makeCompetitor({ id: 'u', eloRating: 1400, rd: 65, matchesPlayed: 5 });
    const favorite = makeCompetitor({ id: 'f', eloRating: 1520, rd: 200, matchesPlayed: 20 });

    const upsetUpdate = calculateDuelRatingUpdate(underdog, favorite);
    expect(upsetUpdate.winnerNewElo).toBeGreaterThan(underdog.eloRating);
    expect(upsetUpdate.loserNewElo).toBeLessThan(favorite.eloRating);
    expect(upsetUpdate.winnerNewRd).toBeGreaterThanOrEqual(60);
    expect(upsetUpdate.loserNewRd).toBeGreaterThanOrEqual(60);
    expect(upsetUpdate.isUpset).toBe(true);

    const nonUpset = calculateDuelRatingUpdate(favorite, underdog);
    expect(nonUpset.isUpset).toBe(false);
    expect(appendRecentForm(['W', 'L', 'D', 'W', 'L'], 'W')).toEqual(['L', 'D', 'W', 'L', 'W']);
  });

  it('matches all 7 battle rank tier thresholds', () => {
    expect(computeBattleRankTier(0)).toBe('Rookie');
    expect(computeBattleRankTier(149)).toBe('Rookie');
    expect(computeBattleRankTier(150)).toBe('Listener');
    expect(computeBattleRankTier(499)).toBe('Listener');
    expect(computeBattleRankTier(500)).toBe('Selector');
    expect(computeBattleRankTier(1199)).toBe('Selector');
    expect(computeBattleRankTier(1200)).toBe('Critic');
    expect(computeBattleRankTier(2499)).toBe('Critic');
    expect(computeBattleRankTier(2500)).toBe('Tastemaker');
    expect(computeBattleRankTier(4999)).toBe('Tastemaker');
    expect(computeBattleRankTier(5000)).toBe('Oracle');
    expect(computeBattleRankTier(9999)).toBe('Oracle');
    expect(computeBattleRankTier(10000)).toBe('Hall of Fame');
  });

  it('validates listen gate for 5s, 10s, and 15s with 500ms tolerance', () => {
    expect(validateListenGate(4499, 5000, 5).valid).toBe(false);
    expect(validateListenGate(4500, 4500, 5).valid).toBe(true);
    expect(validateListenGate(9499, 9500, 10).valid).toBe(false);
    expect(validateListenGate(9500, 9500, 10).valid).toBe(true);
    expect(validateListenGate(14499, 14500, 15).valid).toBe(false);
    expect(validateListenGate(14500, 14500, 15).valid).toBe(true);
  });
});

describe('matchmakingEngine', () => {
  it('builds order-invariant pair keys and merges artist signature tracks', () => {
    expect(makeUnorderedPairKey('a1', 'b2')).toBe(makeUnorderedPairKey('b2', 'a1'));

    const raw = [
      makeCompetitor({ id: 't1', artistName: 'ElGrandeToto', title: 'Track 1', eloRating: 1620 }),
      makeCompetitor({ id: 't2', artistName: 'ElGrandeToto', title: 'Track 2', eloRating: 1580 }),
      makeCompetitor({ id: 't3', artistName: 'ElGrandeToto', title: 'Track 3', eloRating: 1540 }),
      makeCompetitor({ id: 't4', artistName: 'Draganov', title: 'Track 4', eloRating: 1600 }),
    ];

    const trackRoster = buildTrackVsArtistRoster(raw, 'track');
    expect(trackRoster).toHaveLength(4);

    const artistRoster = buildTrackVsArtistRoster(raw, 'artist');
    expect(artistRoster).toHaveLength(2);
    const toto = artistRoster.find((c) => c.artistName === 'ElGrandeToto');
    expect(toto?.competitorType).toBe('artist');
    expect(toto?.backupSources).toHaveLength(2);
    expect(toto?.signatureTracks).toHaveLength(2);
  });

  it('never self-pairs, respects cooldowns, and relaxes gracefully when saturated', () => {
    const roster = [
      makeCompetitor({ id: 'c1', eloRating: 1500, matchesPlayed: 0 }),
      makeCompetitor({ id: 'c2', eloRating: 1510, matchesPlayed: 0 }),
      makeCompetitor({ id: 'c3', eloRating: 1520, matchesPlayed: 1 }),
    ];

    const cooldown = new Set([makeUnorderedPairKey('c1', 'c2')]);
    const pair = selectNextDuelPair(roster, cooldown);
    expect(pair).not.toBeNull();
    expect(pair![0].id).not.toBe(pair![1].id);
    expect(makeUnorderedPairKey(pair![0].id, pair![1].id)).not.toBe(makeUnorderedPairKey('c1', 'c2'));

    const saturated = new Set([
      makeUnorderedPairKey('c1', 'c2'),
      makeUnorderedPairKey('c1', 'c3'),
      makeUnorderedPairKey('c2', 'c3'),
    ]);
    const relaxed = selectNextDuelPair(roster, saturated);
    expect(relaxed).not.toBeNull();
    expect(relaxed![0].id).not.toBe(relaxed![1].id);
  });
});

describe('championshipEngine', () => {
  it('runs a full 8-competitor knockout tournament to champion and tracks path', () => {
    const roster = Array.from({ length: 8 }, (_, idx) =>
      makeCompetitor({ id: `k${idx + 1}`, eloRating: 1600 - idx * 20 }),
    );
    let session = createChampionshipSession(makeConfig({ format: 'knockout', bracketSize: 8 }), roster);

    expect(getKnockoutRoundLabel(64)).toBe('Round of 64');
    expect(getKnockoutRoundLabel(8)).toBe('Quarterfinals');
    expect(getKnockoutRoundLabel(4)).toBe('Semifinals');
    expect(getKnockoutRoundLabel(2)).toBe('Final');

    const first = getCurrentMatchup(session);
    expect(first).not.toBeNull();
    expect(getUpcomingMatchups(session, 2)).toHaveLength(2);

    expect(() =>
      recordMatchWinner(session, first!.competitorA.id, { listenAMs: 2000, listenBMs: 2000 }),
    ).toThrow(/Listen gate/);

    let guard = 0;
    while (!session.isComplete && guard < 20) {
      const m = getCurrentMatchup(session);
      expect(m).not.toBeNull();
      const res = recordMatchWinner(session, m!.competitorA.id, {
        listenAMs: 5000,
        listenBMs: 5000,
      });
      session = res.session;
      guard += 1;
    }

    expect(session.isComplete).toBe(true);
    expect(session.history).toHaveLength(7);
    expect(session.rounds).toHaveLength(3);
    expect(session.champion).not.toBeNull();

    const summary = buildChampionshipRunSummary(session);
    expect(summary.totalMatches).toBe(7);
    expect(summary.championId).toBe(session.champion!.id);
  });

  it('runs season_league round-robin and computes standings with promotion/relegation zones', () => {
    const roster = Array.from({ length: 4 }, (_, idx) =>
      makeCompetitor({ id: `s${idx + 1}`, eloRating: 1500 + idx * 10 }),
    );
    let session = createChampionshipSession(makeConfig({ format: 'season_league' }), roster);

    while (!session.isComplete) {
      const m = getCurrentMatchup(session)!;
      session = recordMatchWinner(session, m.competitorA.id, {
        listenAMs: 5000,
        listenBMs: 5000,
      }).session;
    }

    expect(session.history).toHaveLength(6);
    const standings = computeStandings(session.roster);
    expect(standings[0].zone).toBe('promotion');
    expect(standings[standings.length - 1].zone).toBe('relegation');
    expect(session.champion?.id).toBe(standings[0].competitor.id);
  });

  it('filters year_cup by year range and completes duel_elo target rounds', () => {
    const roster = [
      ...Array.from({ length: 4 }, (_, idx) =>
        makeCompetitor({ id: `y20_${idx}`, releaseYear: 2020 + idx, eloRating: 1550 - idx * 10 }),
      ),
      ...Array.from({ length: 4 }, (_, idx) =>
        makeCompetitor({ id: `y95_${idx}`, releaseYear: 1995 + idx, eloRating: 1600 }),
      ),
    ];

    const yearCup = createChampionshipSession(
      makeConfig({ format: 'year_cup', yearFilter: { from: 2020, to: 2024 } }),
      roster,
    );
    expect(yearCup.roster.every((c) => (c.releaseYear ?? 0) >= 2020)).toBe(true);

    let duel = createChampionshipSession(
      makeConfig({ format: 'duel_elo', duelTargetRounds: 3 }),
      roster,
      { seed: 7 },
    );
    expect(getUpcomingMatchups(duel, 2)).toHaveLength(2);
    while (!duel.isComplete) {
      const m = getCurrentMatchup(duel)!;
      duel = recordMatchWinner(duel, m.competitorA.id, {
        listenAMs: 5000,
        listenBMs: 5000,
      }).session;
    }
    expect(duel.history).toHaveLength(3);
    expect(duel.champion).not.toBeNull();
  });

  it('supports 64 and 128 brackets with Round of 64 / Round of 128 labels and rotates advancing artists to a new signature track', () => {
    expect(getKnockoutRoundLabel(64)).toBe('Round of 64');
    expect(getKnockoutRoundLabel(128)).toBe('Round of 128');

    const roster64 = Array.from({ length: 64 }, (_, idx) =>
      makeCompetitor({ id: `b64-${idx + 1}`, eloRating: 1650 - idx }),
    );
    const round64 = buildRoundFromSlots(roster64, 1, 'sess64');
    expect(round64.matchups).toHaveLength(32);
    expect(round64.matchups[0].roundLabel).toBe('Round of 64');

    const roster128 = Array.from({ length: 128 }, (_, idx) =>
      makeCompetitor({ id: `b128-${idx + 1}`, eloRating: 1750 - idx }),
    );
    const round128 = buildRoundFromSlots(roster128, 1, 'sess128');
    expect(round128.matchups).toHaveLength(64);
    expect(round128.matchups[0].roundLabel).toBe('Round of 128');

    const artistRoster = Array.from({ length: 4 }, (_, idx) =>
      makeCompetitor({
        id: `art-${idx + 1}`,
        competitorType: 'artist',
        artistName: `Headliner ${idx + 1}`,
        title: `Track A ${idx + 1}`,
        externalId: `trk-a-${idx + 1}`,
        previewUrl: `https://cdn.example.com/a-${idx + 1}.mp3`,
        artistPortraitUrl: `https://cdn.example.com/portrait-${idx + 1}.jpg`,
        signatureTracks: [
          {
            provider: 'deezer',
            externalId: `trk-a-${idx + 1}`,
            title: `Track A ${idx + 1}`,
            previewUrl: `https://cdn.example.com/a-${idx + 1}.mp3`,
            coverUrl: `https://cdn.example.com/cov-a-${idx + 1}.jpg`,
          },
          {
            provider: 'deezer',
            externalId: `trk-b-${idx + 1}`,
            title: `Track B ${idx + 1}`,
            previewUrl: `https://cdn.example.com/b-${idx + 1}.mp3`,
            coverUrl: `https://cdn.example.com/cov-b-${idx + 1}.jpg`,
          },
        ],
      }),
    );

    let session = createChampionshipSession(
      makeConfig({ format: 'knockout', scope: 'artist', bracketSize: 8 }),
      artistRoster,
      { seed: 1234 },
    );

    const r1Match0 = getCurrentMatchup(session)!;
    const winner0InitialTrackId = r1Match0.competitorA.externalId;
    const winner0InitialPreview = r1Match0.competitorA.previewUrl;
    const winner0Portrait = r1Match0.competitorA.artistPortraitUrl;
    session = recordMatchWinner(session, r1Match0.competitorA.id, {
      listenAMs: 5000,
      listenBMs: 5000,
    }).session;

    const r1Match1 = getCurrentMatchup(session)!;
    session = recordMatchWinner(session, r1Match1.competitorA.id, {
      listenAMs: 5000,
      listenBMs: 5000,
    }).session;

    const r2Match = getCurrentMatchup(session)!;
    expect(r2Match.roundNumber).toBe(2);
    expect(r2Match.competitorA.id).toBe(r1Match0.competitorA.id);
    expect(r2Match.competitorA.externalId).not.toBe(winner0InitialTrackId);
    expect(r2Match.competitorA.previewUrl).not.toBe(winner0InitialPreview);
    expect(r2Match.competitorA.backupSources[0]?.externalId).toBe(r2Match.competitorA.externalId);
    expect(r2Match.competitorA.playedTrackIds).toContain(winner0InitialTrackId);
    expect(r2Match.competitorA.artistPortraitUrl).toBe(winner0Portrait);
  });

  it('plays 6 distinct tracks with zero repeats across a 64-bracket path, syncs auditionTracks[0], varies by seed, and preserves track-scope identity', () => {
    const buildDeckArtist = (idx: number): BattleCompetitor => {
      const tracks = Array.from({ length: 7 }, (_, tIdx) => ({
        provider: 'deezer' as const,
        externalId: `deck-${idx}-t${tIdx + 1}`,
        title: `Deck Song ${idx}-${tIdx + 1}`,
        previewUrl: `https://cdn.example.com/deck-${idx}-${tIdx + 1}.mp3`,
        coverUrl: `https://cdn.example.com/cov-${idx}-${tIdx + 1}.jpg`,
      }));
      return makeCompetitor({
        id: `deck-art-${idx}`,
        competitorType: 'artist',
        artistName: `Deck Artist ${idx}`,
        title: `Deck Artist ${idx}`,
        externalId: tracks[0].externalId,
        previewUrl: tracks[0].previewUrl,
        artistPortraitUrl: `https://cdn.example.com/portrait-${idx}.jpg`,
        backupSources: tracks,
        signatureTracks: tracks,
        auditionTracks: tracks.slice(0, 3),
        eloRating: 1650 - idx,
      });
    };

    const roster64 = Array.from({ length: 64 }, (_, idx) => buildDeckArtist(idx));
    const heroId = 'deck-art-0';

    let session = createChampionshipSession(
      makeConfig({ format: 'knockout', scope: 'artist', bracketSize: 64 }),
      roster64,
      { seed: 7777 },
    );

    const heroPlayedTrackIds: string[] = [];
    let safety = 0;
    while (!session.isComplete && safety < 100) {
      const m = getCurrentMatchup(session)!;
      const heroInMatch =
        m.competitorA.id === heroId
          ? m.competitorA
          : m.competitorB.id === heroId
            ? m.competitorB
            : null;
      if (heroInMatch) {
        heroPlayedTrackIds.push(heroInMatch.externalId);
        expect(heroInMatch.auditionTracks?.[0]?.externalId).toBe(heroInMatch.externalId);
      }
      const winnerId = heroInMatch ? heroId : m.competitorA.id;
      session = recordMatchWinner(session, winnerId, {
        listenAMs: 5000,
        listenBMs: 5000,
      }).session;
      safety += 1;
    }

    expect(session.isComplete).toBe(true);
    expect(session.champion?.id).toBe(heroId);
    expect(heroPlayedTrackIds).toHaveLength(6);
    expect(new Set(heroPlayedTrackIds).size).toBe(6);

    // Deterministic for identical seed, varied across different seeds
    const heroTemplate = roster64[0];
    const deckSameA = initializeCompetitorTrackDeck(heroTemplate, 9001);
    const deckSameB = initializeCompetitorTrackDeck(heroTemplate, 9001);
    expect(deckSameA.externalId).toBe(deckSameB.externalId);
    expect(deckSameA.signatureTracks?.map((t) => t.externalId)).toEqual(
      deckSameB.signatureTracks?.map((t) => t.externalId),
    );
    const openingTrackIdsAcrossSeeds = new Set(
      [101, 202, 303, 404, 505, 606].map(
        (s) => initializeCompetitorTrackDeck(heroTemplate, s).externalId,
      ),
    );
    expect(openingTrackIdsAcrossSeeds.size).toBeGreaterThan(1);

    // Tracks mode ("Best Song") never mutates a winning song's externalId across rounds
    const trackRoster = Array.from({ length: 8 }, (_, idx) =>
      makeCompetitor({
        id: `song-${idx + 1}`,
        competitorType: 'track',
        title: `Best Song ${idx + 1}`,
        artistName: `Singer ${idx + 1}`,
        externalId: `exact-song-${idx + 1}`,
        signatureTracks: [
          { provider: 'deezer', externalId: `exact-song-${idx + 1}`, title: `Best Song ${idx + 1}` },
          { provider: 'deezer', externalId: `other-song-${idx + 1}`, title: `Other Song ${idx + 1}` },
        ],
      }),
    );
    expect(rotateCompetitorTrackForNextRound(trackRoster[0], 555).externalId).toBe('exact-song-1');

    let trackSession = createChampionshipSession(
      makeConfig({ format: 'knockout', scope: 'track', bracketSize: 8 }),
      trackRoster,
      { seed: 3333 },
    );
    const trackedSongId = getCurrentMatchup(trackSession)!.competitorA.id;
    const trackedSongExternalId = getCurrentMatchup(trackSession)!.competitorA.externalId;
    while (!trackSession.isComplete) {
      const m = getCurrentMatchup(trackSession)!;
      const candidate =
        m.competitorA.id === trackedSongId
          ? m.competitorA
          : m.competitorB.id === trackedSongId
            ? m.competitorB
            : null;
      if (candidate) {
        expect(candidate.externalId).toBe(trackedSongExternalId);
      }
      const winnerId = candidate ? trackedSongId : m.competitorA.id;
      trackSession = recordMatchWinner(trackSession, winnerId, {
        listenAMs: 5000,
        listenBMs: 5000,
      }).session;
    }
    expect(trackSession.champion?.externalId).toBe(trackedSongExternalId);
  });
});

describe('countryRegistry & zero-emoji contract', () => {
  beforeEach(() => {
    resetBattleCountriesCache();
  });

  it('ships >= 50 countries with valid codes/regions and zero emojis in JSON and genres', async () => {
    const jsonPath = path.resolve(process.cwd(), 'public/data/battle-countries.json');
    const rawJson = fs.readFileSync(jsonPath, 'utf8');
    expect(/\p{Extended_Pictographic}/u.test(rawJson)).toBe(false);

    const parsed = JSON.parse(rawJson) as BattleCountryEntry[];
    expect(parsed.length).toBeGreaterThanOrEqual(50);
    for (const entry of parsed) {
      expect(entry.code.length).toBeGreaterThanOrEqual(2);
      expect(['ALL', 'MENA', 'EUROPE', 'AMERICAS', 'AFRICA', 'ASIA_OCEANIA']).toContain(entry.region);
    }

    for (const genre of BATTLE_GENRES) {
      expect(/\p{Extended_Pictographic}/u.test(`${genre.labelEn}${genre.labelAr}${genre.lucideIcon}`)).toBe(false);
    }
    expect(getBattleGenreById('hiphop_rap').id).toBe('hiphop_rap');

    const loaded = await loadBattleCountries(async () => new Response(rawJson, { status: 200 }));
    expect(loaded.length).toBe(parsed.length);

    expect(normalizeArabicSearch('المَغْرِبُ')).toBe('المغرب');
    expect(filterBattleCountries(loaded, 'Morocco')[0]?.code).toBe('MA');
    expect(filterBattleCountries(loaded, 'المغرب')[0]?.code).toBe('MA');
    expect(filterBattleCountries(loaded, 'مصر')[0]?.code).toBe('EG');
    expect(filterBattleCountries(loaded, 'MA')[0]?.code).toBe('MA');

    resetBattleCountriesCache();
    const fallback = await loadBattleCountries(async () => {
      throw new Error('offline');
    });
    expect(fallback).toHaveLength(FALLBACK_BATTLE_COUNTRIES.length);
  });
});

describe('localBattleStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('caps stored runs at 20 and prunes 24-hour pair cooldowns', () => {
    const stats = loadLocalBattleStats();
    saveLocalBattleStats({ ...stats, battleXp: 350, rankTier: 'Listener' });
    expect(loadLocalBattleStats().battleXp).toBe(350);

    for (let i = 0; i < 25; i += 1) {
      const sample: BattleChampionshipRunSummary = {
        id: `run-${i}`,
        leagueSlug: 'test',
        format: 'knockout',
        durationTierSec: 5,
        championId: `c-${i}`,
        champion: makeCompetitor({ id: `c-${i}` }),
        pathSummary: { rounds: [], totalMatches: 7, upsetCount: 1 },
        totalMatches: 7,
        upsetCount: 1,
        createdAt: new Date().toISOString(),
      };
      appendLocalBattleRun(sample);
    }
    expect(loadLocalBattleRuns()).toHaveLength(20);

    const t0 = 1_700_000_000_000;
    recordPairCooldown('a::b', t0);
    recordPairCooldown('c::d', t0 + 23 * 60 * 60 * 1000);
    const activeAfter24h = loadRecentPairCooldowns(t0 + 24 * 60 * 60 * 1000 + 1);
    expect(activeAfter24h).toEqual(['c::d']);

    const session = createChampionshipSession(
      makeConfig({ format: 'duel_elo' }),
      [makeCompetitor({ id: 'x1' }), makeCompetitor({ id: 'x2' })],
    );
    saveActiveBattleSession(session);
    expect(loadActiveBattleSession()?.sessionId).toBe(session.sessionId);
    clearActiveBattleSession();
    expect(loadActiveBattleSession()).toBeNull();
  });
});
