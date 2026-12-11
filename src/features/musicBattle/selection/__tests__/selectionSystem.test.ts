import { describe, expect, it } from 'vitest';
import type { BattleCompetitor } from '../../types/battleTypes';
import {
  assignInitialNewcomerElo,
  computeSeedScore,
  drawWithPots,
  filterEligibleCompetitors,
  makeCanonicalTrackKey,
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
});
