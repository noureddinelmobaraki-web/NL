import { describe, expect, it, vi } from 'vitest';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
} from '../../types/battleTypes';
import {
  buildBattleLibraryItem,
  buildBattleLibraryItemId,
} from '../battleProfileSync';
import {
  buildBattleGoldCardBadge,
  buildBattleGoldCardDraft,
  pinBattleGoldCardToRoom,
} from '../battleRoomPinning';

const createRoomItemMock = vi.hoisted(() =>
  vi.fn(async (draft: unknown, files: File[], _userId?: string | null) => ({
    id: 'room-card-1',
    type: 'card' as const,
    mediaUrls: [],
    posterUrl: (draft as { posterUrl?: string }).posterUrl,
    hfPaths: [],
    orderIndex: 0,
    createdAt: '2026-12-10T00:00:00Z',
    _filesCount: files.length,
  })),
);

vi.mock('../../../room/services/roomService', () => ({
  createRoomItem: createRoomItemMock,
}));

const EMOJI_RE = /\p{Extended_Pictographic}/u;

const SAMPLE_COMPETITOR: BattleCompetitor = {
  id: 'itunes:99001',
  provider: 'itunes',
  externalId: '99001',
  backupSources: [],
  competitorType: 'track',
  title: 'Didi',
  artistName: 'Cheb Khaled',
  countryCode: 'MA',
  releaseYear: 1992,
  previewUrl: 'https://audio-ssl.itunes.apple.com/sample.m4a',
  coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/600x600bb.jpg',
  storeUrl: 'https://music.apple.com/track/99001',
  eloRating: 1642.4,
  rd: 150,
  matchesPlayed: 3,
  wins: 3,
  draws: 0,
  losses: 0,
  votesFor: 3,
  votesAgainst: 0,
  division: 1,
  recentForm: ['W', 'W', 'W'],
  isActive: true,
  isPinned: false,
};

const SAMPLE_SESSION: BattleChampionshipSession = {
  sessionId: 'session-1',
  config: {
    leagueSlug: 'global-music-cup',
    leagueTitleEn: 'Global Music Cup',
    leagueTitleAr: 'كأس الموسيقى العالمي',
    format: 'knockout',
    scope: 'track',
    durationTierSec: 10,
    bracketSize: 8,
    countryCode: 'MA',
    genreId: 'arabic_rai',
    blindMode: false,
    yearFilter: null,
  },
  roster: [SAMPLE_COMPETITOR],
  activeRoundNumber: 3,
  roundMatchups: [],
  currentMatchIndex: 0,
  rounds: [],
  history: [],
  recentPairKeys: [],
  champion: SAMPLE_COMPETITOR,
  isComplete: true,
  createdAt: '2026-12-10T00:00:00Z',
  updatedAt: '2026-12-10T00:05:00Z',
};

describe('battleRoomPinning', () => {
  it('builds uppercase zero-emoji badges capped at 36 chars', () => {
    const badge = buildBattleGoldCardBadge('champion', 'ALL', 'Hip-Hop / Rap');
    expect(badge).toBe('GLOBAL · HIP-HOP / RAP · CHAMPION');
    expect(badge.length).toBeLessThanOrEqual(36);
    expect(EMOJI_RE.test(badge)).toBe(false);

    const longBadge = buildBattleGoldCardBadge(
      'champion',
      'US',
      'Contemporary Alternative Electronic Fusion Deluxe',
    );
    expect(longBadge.length).toBeLessThanOrEqual(36);
    expect(EMOJI_RE.test(longBadge)).toBe(false);
  });

  it('builds collector card draft with optional signature omitted when blank or whitespace', () => {
    const omitted = buildBattleGoldCardDraft(SAMPLE_COMPETITOR, SAMPLE_SESSION, {
      genreLabel: 'Rai & Maghreb',
    });
    expect(omitted.type).toBe('card');
    expect(omitted.title).toBe('Cheb Khaled');
    expect(omitted.subtitle).toBe('Didi · Global Music Cup');
    expect(omitted.posterUrl).toBe(SAMPLE_COMPETITOR.coverUrl);
    expect(omitted.badge).toBe('MA · RAI & MAGHREB · CHAMPION');
    expect(omitted.body).toContain('knockout');
    expect(omitted.body).toContain('10s Gate');
    expect(omitted.body).toContain('3W-0L');
    expect(omitted.body).toContain('1642 ELO');
    expect(omitted.signature).toBeUndefined();
    expect(EMOJI_RE.test(JSON.stringify(omitted))).toBe(false);

    const blankSig = buildBattleGoldCardDraft(SAMPLE_COMPETITOR, SAMPLE_SESSION, {
      genreLabel: 'Rai & Maghreb',
      signature: '    ',
    });
    expect(blankSig.signature).toBeUndefined();
  });

  it('trims, strips pictographs, and caps optional signature at 40 chars', () => {
    const longInput = '   Noureddin Champion Collector Edition 2026 Extra   ';
    const withSig = buildBattleGoldCardDraft(SAMPLE_COMPETITOR, SAMPLE_SESSION, {
      genreLabel: 'Rai',
      signature: longInput,
    });
    expect(withSig.signature).toBeDefined();
    expect(withSig.signature!.length).toBeLessThanOrEqual(40);
    expect(withSig.signature).toBe('Noureddin Champion Collector Edition 202');
    expect(EMOJI_RE.test(withSig.signature!)).toBe(false);
  });

  it('calls createRoomItem with empty files array (zero uploads)', async () => {
    createRoomItemMock.mockClear();
    await pinBattleGoldCardToRoom(
      SAMPLE_COMPETITOR,
      SAMPLE_SESSION,
      { genreLabel: 'Rai', mode: 'champion', signature: '  NL Gold  ' },
      'user-123',
    );

    expect(createRoomItemMock).toHaveBeenCalledTimes(1);
    const [draft, files, userId] = createRoomItemMock.mock.calls[0] as unknown as [
      { type: string; posterUrl?: string; signature?: string },
      File[],
      string | null,
    ];
    expect(files).toEqual([]);
    expect(userId).toBe('user-123');
    expect(draft.type).toBe('card');
    expect(draft.posterUrl).toBe(SAMPLE_COMPETITOR.coverUrl);
    expect(draft.signature).toBe('NL Gold');
  });
});

describe('battleProfileSync', () => {
  it('maps champion into a music_battle library item with zero emojis', () => {
    const itemId = buildBattleLibraryItemId(SAMPLE_COMPETITOR);
    expect(itemId).toBe('itunes:99001');

    const libItem = buildBattleLibraryItem(
      SAMPLE_COMPETITOR,
      SAMPLE_SESSION,
      'Rai & Maghreb',
    );
    expect(libItem.category).toBe('music_battle');
    expect(libItem.item_id).toBe('itunes:99001');
    expect(libItem.title).toBe('Cheb Khaled');
    expect(libItem.cover_url).toBe(SAMPLE_COMPETITOR.coverUrl);
    expect(libItem.route_url).toContain('music-battle');
    expect(libItem.is_featured_on_profile).toBe(true);
    expect(EMOJI_RE.test(JSON.stringify(libItem))).toBe(false);
  });
});
