import { describe, expect, it } from 'vitest';
import {
  extractLeadArtistName,
  isArtistVerifiedForCountry,
  isLeadArtistSeededForGenre,
} from '../../data/countryArtistSeeds';
import type { BattleCompetitor } from '../../types/battleTypes';
import {
  assignInitialNewcomerElo,
  computeSeedScore,
  drawWithPots,
  filterEligibleCompetitors,
  isValidAlbumOrEp,
  makeCanonicalTrackKey,
  matchesStrictBattleGenre,
  normalizeArtistName,
  repairSameArtistProximity,
  resolveCountry,
  resolveGenre,
  selectSignatureTracks,
} from '../index';

function makeCompetitor(overrides: Partial<BattleCompetitor> & { id: string }): BattleCompetitor {
  return {
    provider: 'deezer',
    externalId: overrides.id,
    backupSources: [
      {
        provider: 'deezer',
        externalId: overrides.id,
        title: overrides.title ?? `Track ${overrides.id}`,
        previewUrl: overrides.previewUrl ?? `https://cdn.example.com/${overrides.id}.mp3`,
      },
    ],
    competitorType: 'track',
    title: `Track ${overrides.id}`,
    artistName: `Artist ${overrides.id}`,
    releaseYear: 2024,
    countryCode: 'MA',
    previewUrl: `https://cdn.example.com/${overrides.id}.mp3`,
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

describe('Music Battle Selection Engine', () => {
  it('normalizes Arabic hamza/tashkeel/tatweel, Latin accents, and strips feat. credits', () => {
    expect(normalizeArtistName('إلغرانديـــ طُوطُو feat. Draganov')).toBe(
      normalizeArtistName('الغراندى طوطو'),
    );
    expect(normalizeArtistName('Stromae (Official) ft. Pomme')).toBe('stromae');
    expect(normalizeArtistName('Rosalía x Rauw Alejandro')).toBe('rosalia');
    expect(makeCanonicalTrackKey('ElGrandeToto', '7elmetAdo', 'USRC17607839')).toBe(
      'isrc:USRC17607839',
    );
  });

  it('resolves genres via weighted voting, ignores Apple generic World, and maps MENA Pop to arab_oriental/pop_arabic', () => {
    const weighted = resolveGenre(
      [
        { source: 'chart', rawLabel: 'Moroccan Rap' },
        { source: 'apple', rawLabel: 'World' },
        { source: 'deezer', rawLabel: 'Hip-Hop' },
      ],
      'MA',
    );
    expect(weighted.superGenre).toBe('hiphop_rap');
    expect(weighted.subgenre).toBe('moroccan_rap');
    expect(weighted.confidence).toBe(1);
    expect(weighted.needsReview).toBe(false);

    const worldOnly = resolveGenre([{ source: 'apple', rawLabel: 'World' }], 'US');
    expect(worldOnly.needsReview).toBe(true);
    expect(worldOnly.confidence).toBe(0.25);

    const menaPop = resolveGenre([{ source: 'apple', rawLabel: 'Pop' }], 'EG');
    expect(menaPop.superGenre).toBe('arab_oriental');
    expect(menaPop.subgenre).toBe('pop_arabic');
  });

  it('normalizes UK to GB, computes diaspora sceneAffiliations (>= 25%), and assigns Moroccan city LINE badge', () => {
    const uk = resolveCountry([{ source: 'musicbrainz', countryCode: 'UK', cityHint: 'London' }]);
    expect(uk.primaryCountry).toBe('GB');
    expect(uk.lineCode).toBe('LDN');

    const diaspora = resolveCountry([
      { source: 'musicbrainz', countryCode: 'MA', cityHint: 'Casablanca' },
      { source: 'wikidata', countryCode: 'FR' },
      { source: 'chart', countryCode: 'MA' },
    ]);
    expect(diaspora.primaryCountry).toBe('MA');
    expect(diaspora.sceneAffiliations).toContain('MA');
    expect(diaspora.sceneAffiliations).toContain('FR');
    expect(diaspora.lineCode).toBe('CAS');
    expect(diaspora.lineColor).toBe('#D62F25');
  });

  it('filters version noise titles and deduplicates by ISRC and canonical artist+title keeping best chart rank', () => {
    const items = [
      makeCompetitor({ id: 'n1', title: 'Hit Song (Sped Up)' }),
      makeCompetitor({ id: 'n2', title: 'Hit Song (Remix)' }),
      makeCompetitor({ id: 'n3', title: 'Hit Song (Live)' }),
      makeCompetitor({
        id: 'd1',
        artistName: 'ElGrandeToto',
        title: 'Blue Love',
        isrc: 'FRZ112400101',
        chartRankDeezer: 18,
      }),
      makeCompetitor({
        id: 'd2',
        provider: 'itunes',
        artistName: 'ElGrandeToto',
        title: 'Blue Love',
        isrc: 'FRZ112400101',
        chartRankApple: 3,
      }),
      makeCompetitor({
        id: 'c1',
        artistName: 'Wegz',
        title: 'El Bakht',
        chartRankDeezer: 12,
      }),
      makeCompetitor({
        id: 'c2',
        provider: 'itunes',
        artistName: 'Wegz feat. Guest',
        title: 'El Bakht (Official Audio)',
        chartRankApple: 2,
      }),
    ];

    const eligible = filterEligibleCompetitors(items);
    expect(eligible).toHaveLength(2);

    const blueLove = eligible.find((c) => c.isrc === 'FRZ112400101');
    expect(blueLove?.id).toBe('d2');
    expect(blueLove?.chartRankApple).toBe(3);
    expect(blueLove?.chartRankDeezer).toBe(18);
    expect(blueLove?.backupSources).toHaveLength(2);

    const elBakht = eligible.find((c) => normalizeArtistName(c.artistName) === 'wegz');
    expect(elBakht?.id).toBe('c2');
    expect(elBakht?.chartRankApple).toBe(2);
  });

  it('assigns calibrated newcomer Elo for top-10 chart ranks and computes blended seed score', () => {
    const rank1 = assignInitialNewcomerElo(makeCompetitor({ id: 'r1', chartRankApple: 1 }));
    const rank10 = assignInitialNewcomerElo(makeCompetitor({ id: 'r10', chartRankDeezer: 10 }));
    const unranked = assignInitialNewcomerElo(makeCompetitor({ id: 'r99' }));

    expect(rank1.eloRating).toBe(1580);
    expect(rank10.eloRating).toBe(1520);
    expect(unranked.eloRating).toBe(1500);
    expect(computeSeedScore(rank1)).toBeGreaterThan(computeSeedScore(rank10));
    expect(computeSeedScore(rank10)).toBeGreaterThan(computeSeedScore(unranked));
  });

  it('produces deterministic 4-pot draws, enforces max-per-artist cap, and avoids Round-1 same-artist clashes', () => {
    const roster: BattleCompetitor[] = [
      // 4 tracks by same artist -> should be capped at 2 for bracketSize 16
      ...Array.from({ length: 4 }, (_, i) =>
        makeCompetitor({
          id: `dup-${i}`,
          artistName: 'Dominant Artist',
          title: `Dominant Track ${i + 1}`,
          chartRankApple: i + 1,
        }),
      ),
      ...Array.from({ length: 18 }, (_, i) =>
        makeCompetitor({
          id: `uniq-${i}`,
          artistName: `Solo Artist ${i + 1}`,
          title: `Anthem ${i + 1}`,
          chartRankApple: i + 5,
        }),
      ),
    ];

    const drawA = drawWithPots(roster, { bracketSize: 16, drawSeed: 424242 });
    const drawB = drawWithPots(roster, { bracketSize: 16, drawSeed: 424242 });

    expect(drawA.seededRoster.map((c) => c.id)).toEqual(drawB.seededRoster.map((c) => c.id));
    expect(drawA.seededRoster).toHaveLength(16);

    const dominantCount = drawA.seededRoster.filter(
      (c) => normalizeArtistName(c.artistName) === 'dominantartist',
    ).length;
    expect(dominantCount).toBeLessThanOrEqual(2);

    const clashInput = [
      makeCompetitor({ id: 'a1', artistName: 'Same Artist', title: 'One' }),
      makeCompetitor({ id: 'a2', artistName: 'Same Artist', title: 'Two' }),
      makeCompetitor({ id: 'b1', artistName: 'Other Artist', title: 'Three' }),
      makeCompetitor({ id: 'c1', artistName: 'Third Artist', title: 'Four' }),
    ];
    const repaired = repairSameArtistProximity(clashInput, 4);
    expect(normalizeArtistName(repaired[0].artistName)).not.toBe(
      normalizeArtistName(repaired[1].artistName),
    );
    expect(normalizeArtistName(repaired[2].artistName)).not.toBe(
      normalizeArtistName(repaired[3].artistName),
    );
  });

  it('selects up to 3 playable, year-diverse signature tracks', () => {
    const tracks = [
      makeCompetitor({ id: 's1', releaseYear: 2024, chartRankApple: 1 }),
      makeCompetitor({ id: 's2', releaseYear: 2024, chartRankApple: 2 }),
      makeCompetitor({ id: 's3', releaseYear: 2022, chartRankApple: 5 }),
      makeCompetitor({ id: 's4', releaseYear: 2020, chartRankApple: 8 }),
      makeCompetitor({ id: 's5', releaseYear: 2019, previewUrl: undefined }),
    ];

    const selected = selectSignatureTracks(tracks, 3);
    expect(selected).toHaveLength(3);
    expect(selected.map((s) => s.externalId)).toEqual(['s1', 's3', 's4']);
  });

  it('extracts lead artist name across featuring and collaborator separators', () => {
    expect(extractLeadArtistName('DYSTINCT feat. 3robi, Inkonnu & YAM')).toBe('DYSTINCT');
    expect(extractLeadArtistName('DYSTINCT (feat. 3robi, Inkonnu & YAM)')).toBe('DYSTINCT');
    expect(extractLeadArtistName('ElGrandeToto ft. SmallX')).toBe('ElGrandeToto');
    expect(extractLeadArtistName('Saad Lamjarred & Zouhair Bahaoui')).toBe('Saad Lamjarred');
    expect(extractLeadArtistName('Rosalia x Rauw Alejandro')).toBe('Rosalia');
    expect(extractLeadArtistName('Artist A × Artist B')).toBe('Artist A');
    expect(extractLeadArtistName('Artist A / Artist B; Artist C')).toBe('Artist A');
    expect(extractLeadArtistName('SmallX')).toBe('SmallX');
  });

  it('prevents cross-genre seed contamination and featured guest leaks for country+genre verification', () => {
    expect(isArtistVerifiedForCountry('DYSTINCT feat. Inkonnu', 'MA', 'hiphop_rap')).toBe(false);
    expect(isArtistVerifiedForCountry('DYSTINCT, 3robi, Inkonnu & YAM', 'MA', 'hiphop_rap')).toBe(false);
    expect(isArtistVerifiedForCountry('Saad Lamjarred', 'MA', 'hiphop_rap')).toBe(false);
    expect(isArtistVerifiedForCountry('ElGrandeToto feat. Draganov', 'MA', 'hiphop_rap')).toBe(true);
    expect(isArtistVerifiedForCountry('DYSTINCT', 'MA', 'pop')).toBe(true);
    expect(isLeadArtistSeededForGenre('ElGrandeToto', 'MA', 'hiphop_rap')).toBe(true);
    expect(isLeadArtistSeededForGenre('DYSTINCT feat. Inkonnu', 'MA', 'hiphop_rap')).toBe(false);
  });

  it('enforces strict mutual-exclusion genre gating for hiphop_rap and curated MA lead artists', () => {
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Pop', artistName: 'DYSTINCT', countryCode: 'MA' },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Afro-Pop', artistName: 'DYSTINCT', countryCode: 'MA' },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Rock', artistName: 'Arctic Monkeys', countryCode: 'GB' },
        'hiphop_rap',
        'GB',
      ),
    ).toBe(false);
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Electronic', artistName: 'Amine K', countryCode: 'MA' },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Music', artistName: 'DYSTINCT feat. Inkonnu', countryCode: 'MA' },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'World', artistName: 'Random Artist', countryCode: 'MA' },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);

    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Hip-Hop/Rap', artistName: 'ElGrandeToto', countryCode: 'MA' },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(true);
    expect(
      matchesStrictBattleGenre(
        {
          primaryGenre: undefined,
          genreConfidence: 0.25,
          artistName: 'Dizzy DROS',
          countryCode: 'MA',
        },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(true);
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Alternative', artistName: 'Radiohead', countryCode: 'GB' },
        'rock_alt',
        'GB',
      ),
    ).toBe(true);
  });

  it('strips out Pop and Rai tracks in filterEligibleCompetitors when strict genreId is hiphop_rap', () => {
    const candidates = [
      makeCompetitor({
        id: 'rap-1',
        artistName: 'ElGrandeToto',
        title: 'Diplomatico',
        countryCode: 'MA',
        primaryGenre: 'hiphop_rap',
        genreConfidence: 1,
      }),
      makeCompetitor({
        id: 'rap-2',
        artistName: 'Dizzy DROS',
        title: 'M3a L3echrane',
        countryCode: 'MA',
        primaryGenre: undefined,
        genreConfidence: 0.25,
      }),
      makeCompetitor({
        id: 'pop-leak',
        artistName: 'DYSTINCT feat. 3robi, Inkonnu & YAM',
        title: 'Pikala',
        countryCode: 'MA',
        primaryGenre: 'Pop',
        genreConfidence: 1,
      }),
      makeCompetitor({
        id: 'rai-leak',
        artistName: 'Cheb Hasni',
        title: 'Mazal Souvenir Andi',
        countryCode: 'MA',
        primaryGenre: 'arab_oriental',
        subgenre: 'rai_chaabi',
        genreConfidence: 1,
      }),
      makeCompetitor({
        id: 'generic-leak',
        artistName: 'Saad Lamjarred',
        title: 'Lm3allem',
        countryCode: 'MA',
        primaryGenre: 'Music',
      }),
    ];

    const filtered = filterEligibleCompetitors(candidates, {
      genreId: 'hiphop_rap',
      countryCode: 'MA',
    });

    expect(filtered.map((c) => c.id)).toEqual(['rap-1', 'rap-2']);
  });

  it('rejects singles from Albums/EPs mode and excludes Chaabi, Pop, and Rai metadata from hiphop_rap', () => {
    expect(isValidAlbumOrEp('Hit Track - Single', 6, 'album')).toBe(false);
    expect(isValidAlbumOrEp('Hit Track (Single)', 8, 'album')).toBe(false);
    expect(isValidAlbumOrEp('Solo Cut', 5, 'single')).toBe(false);
    expect(isValidAlbumOrEp('Short Release', 3, 'album')).toBe(false);
    expect(isValidAlbumOrEp('Valid Four-Track EP', 4, 'ep')).toBe(true);
    expect(isValidAlbumOrEp('Full Studio Album', 12, 'album')).toBe(true);

    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Chaabi', artistName: 'ElGrandeToto', countryCode: 'MA' },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Rai', artistName: 'Cheb Khaled', countryCode: 'DZ' },
        'hiphop_rap',
        'DZ',
      ),
    ).toBe(false);
    expect(
      matchesStrictBattleGenre(
        { primaryGenre: 'Arabic Pop', artistName: 'Saad Lamjarred', countryCode: 'MA' },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);
    expect(
      matchesStrictBattleGenre(
        {
          primaryGenre: 'Pop',
          genres: ['Pop', 'Hip-Hop/Rap'],
          artistName: 'Crossover Star',
          countryCode: 'MA',
        },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);
  });

  it('rejects oud, world, amazigh, jazz, and classical contenders from hiphop_rap even if co-tagged', () => {
    expect(
      matchesStrictBattleGenre(
        {
          primaryGenre: 'hiphop_rap',
          genres: ['hiphop_rap', 'oud', 'world'],
          artistName: 'Driss El Maloumi',
          countryCode: 'MA',
        },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);

    expect(
      matchesStrictBattleGenre(
        {
          primaryGenre: 'hiphop_rap',
          subgenre: 'Amazigh',
          genres: ['hiphop_rap', 'amazigh'],
          artistName: 'Oud Master',
          countryCode: 'MA',
        },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);

    expect(
      matchesStrictBattleGenre(
        {
          primaryGenre: 'Jazz',
          genres: ['Jazz', 'Hip-Hop/Rap'],
          artistName: 'Atlas Quartet',
          countryCode: 'MA',
        },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);

    expect(
      matchesStrictBattleGenre(
        {
          primaryGenre: 'Classical',
          genres: ['Classical', 'Acoustic'],
          artistName: 'Andalusian Ensemble',
          countryCode: 'MA',
        },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(false);

    expect(
      matchesStrictBattleGenre(
        {
          primaryGenre: 'hiphop_rap',
          genres: ['hiphop_rap'],
          artistName: 'ElGrandeToto',
          countryCode: 'MA',
        },
        'hiphop_rap',
        'MA',
      ),
    ).toBe(true);

    const mixedPool = [
      makeCompetitor({
        id: 'toto-ok',
        artistName: 'ElGrandeToto',
        title: 'Mghayer',
        countryCode: 'MA',
        primaryGenre: 'hiphop_rap',
        genreConfidence: 1,
      }),
      makeCompetitor({
        id: 'oud-blocked',
        artistName: 'Driss El Maloumi',
        title: 'Oud Improvisation',
        countryCode: 'MA',
        primaryGenre: 'World',
        subgenre: 'Oud',
        genreConfidence: 1,
      }),
      makeCompetitor({
        id: 'amazigh-blocked',
        artistName: 'Amazigh Collective',
        title: 'Atlas Song',
        countryCode: 'MA',
        primaryGenre: 'hiphop_rap',
        subgenre: 'Amazigh',
        genreConfidence: 1,
      }),
    ];

    const strictFiltered = filterEligibleCompetitors(mixedPool, {
      genreId: 'hiphop_rap',
      countryCode: 'MA',
    });
    expect(strictFiltered.map((c) => c.id)).toEqual(['toto-ok']);
  });

  it('preserves explicit Atlas popularityIndex and ranks fameTier S above B while keeping chart-rank and unranked Elo intact', () => {
    const atlasS = assignInitialNewcomerElo(
      makeCompetitor({ id: 'atlas-s', popularityIndex: 99, fameTier: 'S' }),
    );
    const atlasB = assignInitialNewcomerElo(
      makeCompetitor({ id: 'atlas-b', popularityIndex: 62, fameTier: 'B' }),
    );
    const appleRank1 = assignInitialNewcomerElo(
      makeCompetitor({ id: 'apple-r1', chartRankApple: 1 }),
    );
    const unranked = assignInitialNewcomerElo(makeCompetitor({ id: 'unranked-plain' }));

    expect(atlasS.popularityIndex).toBe(99);
    expect(atlasB.popularityIndex).toBe(62);
    expect(atlasS.eloRating).toBeGreaterThan(atlasB.eloRating);
    expect(computeSeedScore(atlasS)).toBeGreaterThan(computeSeedScore(atlasB));
    expect(appleRank1.eloRating).toBe(1580);
    expect(unranked.eloRating).toBe(1500);
  });

  it('gates 16-brackets strictly to S+A tiers when sufficient contenders exist and unlocks B/C for 64/128 brackets', () => {
    const tieredRoster: BattleCompetitor[] = [
      ...Array.from({ length: 12 }, (_, i) =>
        assignInitialNewcomerElo(
          makeCompetitor({
            id: `tier-s-${i}`,
            artistName: `S Icon ${i + 1}`,
            title: `S Hit ${i + 1}`,
            fameTier: 'S',
            popularityIndex: 95 - (i % 5),
          }),
        ),
      ),
      ...Array.from({ length: 12 }, (_, i) =>
        assignInitialNewcomerElo(
          makeCompetitor({
            id: `tier-a-${i}`,
            artistName: `A Star ${i + 1}`,
            title: `A Hit ${i + 1}`,
            fameTier: 'A',
            popularityIndex: 84 - (i % 5),
          }),
        ),
      ),
      ...Array.from({ length: 44 }, (_, i) =>
        assignInitialNewcomerElo(
          makeCompetitor({
            id: `tier-b-${i}`,
            artistName: `B Contender ${i + 1}`,
            title: `B Track ${i + 1}`,
            fameTier: 'B',
            popularityIndex: 70 - (i % 6),
          }),
        ),
      ),
      ...Array.from({ length: 60 }, (_, i) =>
        assignInitialNewcomerElo(
          makeCompetitor({
            id: `tier-c-${i}`,
            artistName: `C DeepCut ${i + 1}`,
            title: `C Track ${i + 1}`,
            fameTier: 'C',
            popularityIndex: 55 - (i % 6),
          }),
        ),
      ),
    ];

    const draw16 = drawWithPots(tieredRoster, { bracketSize: 16, drawSeed: 101 });
    expect(draw16.seededRoster).toHaveLength(16);
    expect(draw16.seededRoster.every((c) => c.fameTier === 'S' || c.fameTier === 'A')).toBe(true);

    const draw64 = drawWithPots(tieredRoster, { bracketSize: 64, drawSeed: 202 });
    expect(draw64.seededRoster).toHaveLength(64);
    expect(draw64.seededRoster.some((c) => c.fameTier === 'B')).toBe(true);
    expect(draw64.seededRoster.every((c) => c.fameTier !== 'C')).toBe(true);

    const draw128 = drawWithPots(tieredRoster, { bracketSize: 128, drawSeed: 303 });
    expect(draw128.seededRoster).toHaveLength(128);
    expect(draw128.seededRoster.some((c) => c.fameTier === 'B')).toBe(true);
    expect(draw128.seededRoster.some((c) => c.fameTier === 'C')).toBe(true);
  });
});
