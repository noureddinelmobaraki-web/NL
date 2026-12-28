import { afterEach, describe, expect, it } from 'vitest';
import { getCountryFlagSvgUrl } from '../../components/common/CountryFlagBadge';
import { filterStrictZeroLeakageCountry } from '../../services/battleCatalogOrchestrator';
import {
  buildHydratePairKey,
  expandAtlasImageToken,
  expandShardToCompetitors,
  type AtlasShardPayload,
} from '../../services/musicAtlasClient';
import { createChampionshipSession } from '../../engine/championshipEngine';
import type { BattleCompetitor, BattleSessionConfig } from '../../types/battleTypes';
import { drawWithPots } from '../drawWithPots';
import {
  clearSeenHistory,
  getRecentOpeningDuelIds,
  getSeenRecency,
  makeSeenDeckKey,
  recordDrawnTournament,
  recordOpeningDuelIds,
} from '../seenHistoryDeck';

function makeCompetitor(overrides: Partial<BattleCompetitor> = {}): BattleCompetitor {
  const id = overrides.id ?? 'c-1';
  return {
    id,
    provider: 'atlas',
    externalId: id,
    backupSources: [],
    competitorType: 'track',
    title: 'Sample Track',
    artistName: 'Sample Artist',
    countryCode: 'LY',
    countryConfidence: 0.9,
    primaryGenre: 'arab_oriental',
    releaseYear: 2020,
    popularityIndex: 72,
    previewUrl: 'https://audio-ssl.itunes.apple.com/preview.m4a',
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

const SAMPLE_SHARD: AtlasShardPayload = {
  v: 20261213,
  scope: 'country',
  key: 'LY',
  generatedAt: '2026-12-13T04:00:00Z',
  artists: {
    a_1: {
      n: 'Ahmed Fakroun',
      cc: 'LY',
      cf: 1.0,
      dz: '668074',
      it: '295271122',
      img: 'd:50a3bda97c286c2eaca9fe489affbb71',
      g: ['arab_oriental', 'pop'],
      y0: 1977,
      pop: 78,
      sig: ['t_1', 't_2', 't_3'],
    },
    a_2: {
      n: 'Hamid El Shaeri',
      cc: 'LY',
      cf: 1.0,
      dz: '45120',
      it: '100200',
      img: 'w:Hamid_El_Shaeri.jpg',
      g: ['arab_oriental', 'pop'],
      y0: 1983,
      pop: 82,
      sig: ['t_4'],
    },
    a_placeholder: {
      n: 'Placeholder Artist',
      cc: 'LY',
      cf: 0.85,
      img: 'd:d41d8cd98f00b204e9800998ecf8427e',
      g: ['pop'],
      pop: 55,
      sig: ['t_5'],
    },
  },
  albums: {
    al_1: {
      t: 'Love Words',
      a: 'a_1',
      y: 2019,
      tc: 10,
      g: 'arab_oriental',
      dz: '83491202',
      img: 'd:c4c1493b08be3fa899823302af3f1122',
      pop: 76,
      lead: 't_1',
      aud: ['t_1', 't_2', 't_3'],
    },
  },
  tracks: {
    t_1: {
      t: 'Nisyan',
      a: 'a_1',
      al: 'al_1',
      y: 2019,
      g: 'arab_oriental',
      dz: '616266682',
      it: '1449918231',
      img: 'd:c4c1493b08be3fa899823302af3f1122',
      pop: 76,
    },
    t_2: {
      t: 'Soleil Soleil',
      a: 'a_1',
      al: 'al_1',
      y: 1979,
      g: 'arab_oriental',
      dz: '616266683',
      it: '1449918232',
      img: 'd:c4c1493b08be3fa899823302af3f1122',
      pop: 74,
    },
    t_3: {
      t: 'Awedny',
      a: 'a_1',
      al: 'al_1',
      y: 1984,
      g: 'arab_oriental',
      dz: '616266684',
      it: '1449918233',
      img: 'd:c4c1493b08be3fa899823302af3f1122',
      pop: 71,
    },
    t_4: {
      t: 'Ayonha',
      a: 'a_2',
      y: 1988,
      g: 'arab_oriental',
      dz: '912001',
      it: '812001',
      pop: 80,
    },
    t_5: {
      t: 'Desert Wind',
      a: 'a_placeholder',
      y: 2021,
      g: 'pop',
      it: '992001',
      pop: 50,
    },
  },
};

afterEach(() => {
  clearSeenHistory();
});

describe('Music Atlas shard expansion & image token decoding', () => {
  it('expands d:, w:, and i: image tokens and rejects Deezer blank placeholder hash', () => {
    expect(expandAtlasImageToken('d:50a3bda97c286c2eaca9fe489affbb71', 'artist')).toBe(
      'https://cdn-images.dzcdn.net/images/artist/50a3bda97c286c2eaca9fe489affbb71/500x500-000000-80-0-0.jpg',
    );
    expect(expandAtlasImageToken('d:c4c1493b08be3fa899823302af3f1122', 'cover')).toBe(
      'https://cdn-images.dzcdn.net/images/cover/c4c1493b08be3fa899823302af3f1122/500x500-000000-80-0-0.jpg',
    );
    expect(expandAtlasImageToken('w:Hamid_El_Shaeri.jpg', 'artist')).toBe(
      'https://upload.wikimedia.org/wiki/Special:FilePath/Hamid_El_Shaeri.jpg?width=640',
    );
    expect(expandAtlasImageToken('i:Music125/v4/ab/cd/ef/cover.jpg', 'cover')).toBe(
      'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/ab/cd/ef/cover.jpg/600x600bb.jpg',
    );
    expect(expandAtlasImageToken('d:d41d8cd98f00b204e9800998ecf8427e', 'artist')).toBeUndefined();
  });

  it('expands tracks, artists, and albums with portraits, metadata, and audition tracks', () => {
    const tracks = expandShardToCompetitors(SAMPLE_SHARD, {
      scope: 'track',
      genreId: 'all',
      countryCode: 'LY',
    });
    expect(tracks.length).toBe(5);
    const nisyan = tracks.find((t) => t.title === 'Nisyan');
    expect(nisyan?.artistPortraitUrl).toContain('50a3bda97c286c2eaca9fe489affbb71');
    expect(nisyan?.countryConfidence).toBe(1.0);
    expect(nisyan?.countryCode).toBe('LY');

    const placeholderTrack = tracks.find((t) => t.artistName === 'Placeholder Artist');
    expect(placeholderTrack?.artistPortraitUrl).toBeUndefined();

    const artists = expandShardToCompetitors(SAMPLE_SHARD, {
      scope: 'artist',
      genreId: 'all',
      countryCode: 'LY',
    });
    expect(artists.length).toBe(3);
    const ahmed = artists.find((a) => a.artistName === 'Ahmed Fakroun');
    expect(ahmed?.competitorType).toBe('artist');
    expect(ahmed?.debutYear).toBe(1977);
    expect(ahmed?.auditionTracks?.length).toBe(3);
    expect(ahmed?.artistPortraitUrl).toContain('/images/artist/50a3bda97c286c2eaca9fe489affbb71/');

    const albums = expandShardToCompetitors(SAMPLE_SHARD, {
      scope: 'album',
      genreId: 'all',
      countryCode: 'LY',
    });
    expect(albums.length).toBe(1);
    expect(albums[0].competitorType).toBe('album');
    expect(albums[0].title).toBe('Love Words');
    expect(albums[0].albumTrackCount).toBe(10);
    expect(albums[0].auditionTracks?.length).toBe(3);
    expect(albums[0].artistPortraitUrl).toContain('50a3bda97c286c2eaca9fe489affbb71');
  });

  it('handles numeric dz and it IDs from live v2 Atlas shards across track, artist, and album scopes', () => {
    const numericIdShard: AtlasShardPayload = {
      v: 2,
      scope: 'country',
      key: 'MA',
      artists: {
        a_num: {
          n: 'ElGrandeToto',
          cc: 'MA',
          dz: 92778,
          g: ['hiphop_rap'],
          pop: 88,
          sig: ['t_num'],
        },
      },
      albums: {
        al_num: {
          t: 'Caméléon',
          a: 'a_num',
          y: 2021,
          tc: 10,
          rt: 'album',
          g: 'hiphop_rap',
          dz: 5123456,
          pop: 86,
          lead: 't_num',
        },
      },
      tracks: {
        t_num: {
          t: 'Mghayer',
          a: 'a_num',
          al: 'al_num',
          y: 2021,
          g: 'hiphop_rap',
          dz: 3914270211,
          pop: 89,
        },
      },
    };

    expect(buildHydratePairKey(undefined, 3914270211)).toBe('dz:3914270211');

    const tracks = expandShardToCompetitors(numericIdShard, {
      scope: 'track',
      countryCode: 'MA',
      genreId: 'hiphop_rap',
    });
    expect(tracks).toHaveLength(1);
    expect(typeof tracks[0].externalId).toBe('string');
    expect(tracks[0].externalId).toBe('3914270211');
    expect(typeof tracks[0].artistExternalId).toBe('string');

    const artists = expandShardToCompetitors(numericIdShard, {
      scope: 'artist',
      countryCode: 'MA',
      genreId: 'hiphop_rap',
    });
    expect(artists).toHaveLength(1);
    expect(typeof artists[0].externalId).toBe('string');
    expect(typeof artists[0].backupSources[0].deezerId).toBe('string');

    const albums = expandShardToCompetitors(numericIdShard, {
      scope: 'album',
      countryCode: 'MA',
      genreId: 'hiphop_rap',
    });
    expect(albums).toHaveLength(1);
    expect(typeof albums[0].externalId).toBe('string');
  });
});

describe('Zero-Leakage Country Gate', () => {
  it('strictly blocks foreign storefront tracks and low-confidence records for LY', () => {
    const mixed: BattleCompetitor[] = [
      makeCompetitor({
        id: 'ly-verified',
        artistName: 'Ahmed Fakroun',
        countryCode: 'LY',
        countryConfidence: 1.0,
      }),
      makeCompetitor({
        id: 'ly-seed',
        artistName: 'Hamid El Shaeri',
        countryCode: 'LY',
        countryConfidence: 0.75,
      }),
      makeCompetitor({
        id: 'us-leak-stamped-ly',
        artistName: 'Lil Baby',
        countryCode: 'LY',
        countryConfidence: 0.1,
      }),
      makeCompetitor({
        id: 'us-foreign',
        artistName: 'Social House',
        countryCode: 'US',
        countryConfidence: 0.95,
      }),
    ];

    const strict = filterStrictZeroLeakageCountry(mixed, 'LY');
    expect(strict.map((c) => c.id)).toEqual(['ly-verified', 'ly-seed']);
  });
});

describe('Anti-Repeat Seen History Deck & Dealt Shoe Mode', () => {
  it('deals unseen contenders first across back-to-back tournaments without repeating', () => {
    expect(makeSeenDeckKey('track', 'LY', 'all')).toBe('track:LY:all');
    const roster: BattleCompetitor[] = Array.from({ length: 16 }, (_, idx) =>
      makeCompetitor({
        id: `ly-track-${idx + 1}`,
        title: `Track ${idx + 1}`,
        artistName: `Libyan Artist ${idx + 1}`,
        popularityIndex: 60 + (idx % 10),
      }),
    );

    const firstDraw = drawWithPots(roster, {
      bracketSize: 8,
      drawSeed: 1001,
      scope: 'track',
    });
    const firstIds = firstDraw.seededRoster.map((c) => c.id);
    expect(firstIds.length).toBe(8);

    recordDrawnTournament('track', 'LY', 'all', firstDraw.seededRoster);
    const seenRecency = getSeenRecency('track', 'LY', 'all');
    expect(seenRecency.itemRecency.size).toBe(8);

    const secondDraw = drawWithPots(roster, {
      bracketSize: 8,
      drawSeed: 2002,
      scope: 'track',
      seenRecency,
    });
    const secondIds = new Set(secondDraw.seededRoster.map((c) => c.id));
    expect(secondIds.size).toBe(8);

    const overlapCount = firstIds.filter((id) => secondIds.has(id)).length;
    expect(overlapCount).toBe(0);
  });

  it('repairs Round-1 same-artist clashes when multiple tracks per artist exist', () => {
    const roster: BattleCompetitor[] = [];
    for (let i = 0; i < 8; i += 1) {
      roster.push(
        makeCompetitor({
          id: `a${i}-1`,
          artistName: `Artist ${i}`,
          title: `Song ${i}A`,
          popularityIndex: 70 + i,
        }),
        makeCompetitor({
          id: `a${i}-2`,
          artistName: `Artist ${i}`,
          title: `Song ${i}B`,
          popularityIndex: 65 + i,
        }),
      );
    }

    const drawn = drawWithPots(roster, {
      bracketSize: 16,
      drawSeed: 9090,
      scope: 'track',
    });
    expect(drawn.seededRoster.length).toBe(16);

    for (let i = 0; i < drawn.seededRoster.length; i += 2) {
      expect(drawn.seededRoster[i].artistName).not.toBe(
        drawn.seededRoster[i + 1].artistName,
      );
    }
  });

  it('avoids repeating the previous tournament opening duel when creating a new session', () => {
    const roster: BattleCompetitor[] = Array.from({ length: 8 }, (_, idx) =>
      makeCompetitor({
        id: `open-${idx + 1}`,
        title: `Opening Track ${idx + 1}`,
        artistName: `Opening Artist ${idx + 1}`,
        eloRating: 1600 - idx * 10,
      }),
    );

    const config: BattleSessionConfig = {
      leagueSlug: 'ly-all',
      leagueTitleEn: 'Libya Arena',
      leagueTitleAr: 'ليبيا',
      format: 'knockout',
      scope: 'track',
      durationTierSec: 5,
      bracketSize: 8,
      countryCode: 'LY',
      genreId: 'all',
      blindMode: false,
    };

    const firstSession = createChampionshipSession(config, roster, { seed: 555 });
    const firstDuel = firstSession.roundMatchups[0];
    expect(firstDuel).toBeDefined();

    recordOpeningDuelIds('track', 'LY', 'all', [
      firstDuel.competitorA.id,
      firstDuel.competitorB.id,
    ]);
    const recentOpening = getRecentOpeningDuelIds('track', 'LY', 'all');
    expect(recentOpening).toContain(firstDuel.competitorA.id);
    expect(recentOpening).toContain(firstDuel.competitorB.id);

    const secondSession = createChampionshipSession(config, roster, {
      seed: 555,
      recentOpeningDuelIds: recentOpening,
    });
    const secondDuel = secondSession.roundMatchups[0];
    expect(recentOpening).not.toContain(secondDuel.competitorA.id);
    expect(recentOpening).not.toContain(secondDuel.competitorB.id);
  });
});

describe('CountryFlagBadge URL resolution', () => {
  it('returns whitelisted jsDelivr SVG flag URLs for ISO-2 codes and null for Global ALL', () => {
    expect(getCountryFlagSvgUrl('MA')).toBe(
      'https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.2.3/flags/4x3/ma.svg',
    );
    expect(getCountryFlagSvgUrl('ly')).toBe(
      'https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.2.3/flags/4x3/ly.svg',
    );
    expect(getCountryFlagSvgUrl('ALL')).toBeNull();
    expect(getCountryFlagSvgUrl('INVALID')).toBeNull();
  });
});
