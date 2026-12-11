import type {
  BattleCompetitorScope,
  BattleDurationTierSec,
  BattleFormat,
  BattleLeagueStatus,
  BattleRegion,
} from '../types/battleTypes';

export interface AdminBattleLeagueRow {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  country_code: string;
  region: BattleRegion;
  super_genre: string;
  sub_genre: string;
  line_code: string;
  competitor_scope: BattleCompetitorScope;
  default_format: BattleFormat;
  default_duration_sec: BattleDurationTierSec;
  status: BattleLeagueStatus;
  is_default: boolean;
  sort_order: number;
}

export interface AdminBattleCompetitorRow {
  id: string;
  league_id: string | null;
  provider: string;
  external_id: string;
  title: string;
  artist_name: string;
  country_code: string;
  cover_url?: string | null;
  preview_url?: string | null;
  elo_rating: number;
  wins: number;
  losses: number;
  is_active: boolean;
  is_pinned: boolean;
}

export interface CreateLeagueFormState {
  slug: string;
  title_ar: string;
  title_en: string;
  country_code: string;
  region: BattleRegion;
  super_genre: string;
  default_format: BattleFormat;
  default_duration_sec: BattleDurationTierSec;
}

export const INITIAL_CREATE_LEAGUE_FORM: CreateLeagueFormState = {
  slug: '',
  title_ar: '',
  title_en: '',
  country_code: 'ALL',
  region: 'ALL',
  super_genre: 'all',
  default_format: 'knockout',
  default_duration_sec: 10,
};

export const SLUG_REGEX = /^[a-z0-9-]{2,64}$/;
export const COUNTRY_ISO_REGEX = /^(ALL|[A-Z]{2})$/;
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const REGION_OPTIONS: readonly BattleRegion[] = [
  'ALL',
  'MENA',
  'EUROPE',
  'AMERICAS',
  'AFRICA',
  'ASIA_OCEANIA',
];

export const FORMAT_OPTIONS: readonly { value: BattleFormat; label: string }[] = [
  { value: 'knockout', label: 'Knockout' },
  { value: 'duel_elo', label: 'Duel Elo' },
  { value: 'season_league', label: 'Season League' },
  { value: 'year_cup', label: 'Year Cup' },
];

export const DURATION_OPTIONS: readonly BattleDurationTierSec[] = [5, 10, 15];
