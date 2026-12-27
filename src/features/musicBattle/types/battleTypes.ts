export type BattleRegion =
  | 'ALL'
  | 'MENA'
  | 'EUROPE'
  | 'AMERICAS'
  | 'AFRICA'
  | 'ASIA_OCEANIA';

export type BattleCompetitorScope = 'track' | 'artist' | 'album';

export type BattleFormat =
  | 'duel_elo'
  | 'knockout'
  | 'season_league'
  | 'year_cup';

export type BattleDurationTierSec = 5 | 10 | 15;

export type BattleBracketSize = 8 | 16 | 32 | 64 | 128;

export type BattleProvider =
  | 'atlas'
  | 'deezer'
  | 'itunes'
  | 'fv'
  | 'youtube'
  | 'openverse'
  | 'manual';

export type BattleFormResult = 'W' | 'L' | 'D';

export type BattleDivision = 1 | 2 | 3;

export type BattleLeagueStatus = 'live' | 'locked' | 'archived';

export type BattleRankTier =
  | 'Rookie'
  | 'Listener'
  | 'Selector'
  | 'Critic'
  | 'Tastemaker'
  | 'Oracle'
  | 'Hall of Fame';

export type BattleFameTier = 'S' | 'A' | 'B' | 'C';

export interface BattleBackupSource {
  provider: BattleProvider;
  externalId: string;
  title?: string;
  previewUrl?: string;
  itunesPreviewUrl?: string;
  deezerPreviewUrl?: string;
  coverUrl?: string;
  deezerId?: string;
  itunesId?: string;
}

export interface BattleCompetitor {
  id: string;
  leagueId?: string;
  provider: BattleProvider;
  externalId: string;
  backupSources: BattleBackupSource[];
  competitorType: BattleCompetitorScope;
  title: string;
  artistName: string;
  artistExternalId?: string;
  artistPortraitUrl?: string;
  albumTitle?: string;
  albumTrackCount?: number;
  recordType?: string;
  debutYear?: number;
  releaseYear?: number;
  countryCode: string;
  coverUrl?: string;
  storeUrl?: string;
  previewUrl?: string;
  itunesPreviewUrl?: string;
  deezerPreviewUrl?: string;
  eloRating: number;
  rd: number;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  votesFor: number;
  votesAgainst: number;
  division: BattleDivision;
  recentForm: BattleFormResult[];
  isActive: boolean;
  isPinned: boolean;
  signatureTracks?: BattleBackupSource[];
  auditionTracks?: BattleBackupSource[];
  playedTrackIds?: string[];
  atlasSource?: 'hf_shard' | 'worker_live' | 'itunes_live';
  isrc?: string;
  primaryGenre?: string;
  subgenre?: string;
  genreConfidence?: number;
  countryConfidence?: number;
  sceneAffiliations?: string[];
  lineCode?: string;
  lineColor?: string;
  chartRankApple?: number;
  chartRankDeezer?: number;
  popularityIndex?: number;
  fameTier?: BattleFameTier;
  seed?: number;
  isDarkHorse?: boolean;
  isExplicit?: boolean;
  isCollab?: boolean;
  eraLabel?: string;
}

export interface BattleLeague {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  countryCode: string;
  region: BattleRegion;
  superGenre: string;
  subGenre: string;
  lineCode: string;
  accentHex: string;
  secondaryHex: string;
  competitorScope: BattleCompetitorScope;
  defaultFormat: BattleFormat;
  defaultDurationSec: BattleDurationTierSec;
  allowedDurations: BattleDurationTierSec[];
  seasonNumber: number;
  status: BattleLeagueStatus;
  isDefault: boolean;
  sortOrder: number;
  rules: Record<string, unknown>;
}

export interface BattleCountryEntry {
  code: string;
  nameEn: string;
  nameAr: string;
  region: BattleRegion;
  appleStorefront: string;
  deezerHint: string;
  featuredGenres: string[];
  isPinned: boolean;
}

export interface BattleGenreDefinition {
  id: string;
  labelEn: string;
  labelAr: string;
  accentHex: string;
  secondaryHex: string;
  lucideIcon: string;
  subGenres: readonly string[];
}

export interface BattleYearFilter {
  from: number;
  to: number;
}

export interface BattleSessionConfig {
  leagueSlug: string;
  leagueTitleEn: string;
  leagueTitleAr: string;
  format: BattleFormat;
  scope: BattleCompetitorScope;
  durationTierSec: BattleDurationTierSec;
  bracketSize: BattleBracketSize;
  countryCode: string;
  genreId: string;
  blindMode: boolean;
  eraPreset?: 'all' | 'classic' | '1990s' | '2000s' | '2010s' | '2020s';
  yearFilter?: BattleYearFilter | null;
  duelTargetRounds?: number;
}

export interface BattleMatchup {
  matchId: string;
  roundNumber: number;
  roundLabel: string;
  slotIndex: number;
  competitorA: BattleCompetitor;
  competitorB: BattleCompetitor;
  isBye?: boolean;
}

export interface BattlePathMatchRecord {
  matchId: string;
  roundNumber: number;
  roundLabel: string;
  slotIndex: number;
  competitorAId: string;
  competitorAName: string;
  competitorATitle: string;
  competitorBId: string;
  competitorBName: string;
  competitorBTitle: string;
  winnerId: string;
  loserId: string;
  durationTierSec: BattleDurationTierSec;
  listenAMs: number;
  listenBMs: number;
  isUpset: boolean;
  eloDeltaWinner: number;
  eloDeltaLoser: number;
  decidedAt: string;
}

export interface BattlePathRound {
  roundNumber: number;
  label: string;
  matches: BattlePathMatchRecord[];
  totalSlots: number;
}

export interface BattleStandingRow {
  rank: number;
  competitor: BattleCompetitor;
  points: number;
  voteDiff: number;
  winRate: number;
  zone: 'promotion' | 'safe' | 'relegation';
}

export interface BattleSeasonRoundSchedule {
  roundNumber: number;
  label: string;
  matchups: BattleMatchup[];
}

export interface BattleChampionshipSession {
  sessionId: string;
  config: BattleSessionConfig;
  roster: BattleCompetitor[];
  activeRoundNumber: number;
  roundMatchups: BattleMatchup[];
  currentMatchIndex: number;
  rounds: BattlePathRound[];
  history: BattlePathMatchRecord[];
  recentPairKeys: string[];
  seasonSchedule?: BattleSeasonRoundSchedule[];
  champion: BattleCompetitor | null;
  isComplete: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BattleChampionshipRunSummary {
  id: string;
  leagueId?: string;
  leagueSlug: string;
  format: BattleFormat;
  durationTierSec: BattleDurationTierSec;
  championId: string;
  champion: BattleCompetitor;
  pathSummary: {
    rounds: BattlePathRound[];
    totalMatches: number;
    upsetCount: number;
  };
  totalMatches: number;
  upsetCount: number;
  createdAt: string;
}

export interface BattleUserStats {
  userId?: string;
  battleXp: number;
  rankTier: BattleRankTier;
  totalDuels: number;
  championshipsCompleted: number;
  scoutPredictions: number;
  scoutHits: number;
  upsetHits: number;
  currentStreak: number;
  bestStreak: number;
  favoriteCountry: string;
  favoriteGenre: string;
  crownedChampion: BattleCompetitor | null;
  dailyDuelsCount: number;
  lastActiveDate: string;
}

export interface BattleLeaderboardEntry {
  userId: string;
  displayName: string;
  usernameSlug: string;
  avatarUrl: string | null;
  battleXp: number;
  rankTier: BattleRankTier;
  totalDuels: number;
  championshipsCompleted: number;
  upsetHits: number;
  bestStreak: number;
}
