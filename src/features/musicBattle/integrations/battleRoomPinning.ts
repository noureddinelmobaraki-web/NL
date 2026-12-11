import type { RoomDraftPayload } from '../../room/components/RoomDirectEditor';
import { createRoomItem } from '../../room/services/roomService';
import type { RoomItem } from '../../room/types/roomTypes';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
} from '../types/battleTypes';

export type BattleGoldCardMode = 'champion' | 'favorite';

export interface BattleGoldCardOptions {
  genreLabel: string;
  mode?: BattleGoldCardMode;
  signature?: string;
}

const EMOJI_PATTERN = /\p{Extended_Pictographic}/gu;

function stripPictographs(raw: string): string {
  return raw.replace(EMOJI_PATTERN, '').replace(/\s+/g, ' ').trim();
}

function formatCountryCode(countryCode: string): string {
  const clean = stripPictographs(countryCode).toUpperCase();
  if (!clean || clean === 'ALL') return 'GLOBAL';
  return clean.slice(0, 6);
}

export function buildBattleGoldCardBadge(
  mode: BattleGoldCardMode | string,
  countryCode: string,
  genreLabel: string,
): string {
  const country = formatCountryCode(countryCode);
  const genre = stripPictographs(genreLabel).toUpperCase() || 'MUSIC';
  const roleTag = mode === 'favorite' ? 'FAV' : 'CHAMPION';

  const full = `${country} · ${genre} · ${roleTag}`;
  if (full.length <= 36) return full;

  const compact = `${country} · ${genre}`;
  if (compact.length <= 36) return compact;

  return compact.slice(0, 36).replace(/[·\s]+$/g, '').trim() || 'NL · BATTLE';
}

export function normalizeOptionalSignature(signature?: string): string | undefined {
  if (typeof signature !== 'string') return undefined;
  const cleaned = stripPictographs(signature).slice(0, 40).trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

export function buildBattleGoldCardDraft(
  competitor: BattleCompetitor,
  session: BattleChampionshipSession,
  options: BattleGoldCardOptions,
): RoomDraftPayload {
  const mode: BattleGoldCardMode = options.mode ?? 'champion';
  const artist = stripPictographs(competitor.artistName);
  const trackTitle = stripPictographs(competitor.title);
  const title = artist || trackTitle || 'Battle Champion';
  const leagueName = stripPictographs(session.config.leagueTitleEn) || 'NL Music Battle';
  const subtitle = trackTitle
    ? `${trackTitle} · ${leagueName}`
    : leagueName;
  const badge = buildBattleGoldCardBadge(
    mode,
    session.config.countryCode,
    options.genreLabel,
  );

  const body = `Format: ${session.config.format} · ${session.config.durationTierSec}s Gate · ${competitor.wins}W-${competitor.losses}L · ${Math.round(competitor.eloRating)} ELO`;

  const posterUrl = competitor.coverUrl?.trim() || undefined;
  const signature = normalizeOptionalSignature(options.signature);

  return {
    type: 'card',
    title,
    subtitle,
    badge,
    body,
    artist: artist || undefined,
    posterUrl,
    signature,
  };
}

export async function pinBattleGoldCardToRoom(
  competitor: BattleCompetitor,
  session: BattleChampionshipSession,
  options: BattleGoldCardOptions,
  userId?: string | null,
): Promise<RoomItem> {
  const draft = buildBattleGoldCardDraft(competitor, session, options);
  return createRoomItem(draft, [], userId ?? null);
}
