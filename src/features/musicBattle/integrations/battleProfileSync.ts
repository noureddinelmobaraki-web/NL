import { useCallback } from 'react';
import { useAuthActionsOptional } from '../../../context/AuthContext';
import { buildNlUrl } from '../../../utils/nlRouter';
import { useUserLibrary, type UserLibraryItem } from '../../account/useUserLibrary';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
} from '../types/battleTypes';

export function buildBattleLibraryItemId(
  competitor: Pick<BattleCompetitor, 'id' | 'provider' | 'externalId'>,
): string {
  const externalId = competitor.externalId?.trim();
  return externalId ? `${competitor.provider}:${externalId}` : competitor.id;
}

export function buildBattleLibraryItem(
  competitor: BattleCompetitor,
  session: BattleChampionshipSession,
  genreLabel: string,
): UserLibraryItem {
  const itemId = buildBattleLibraryItemId(competitor);
  const cleanTitle = competitor.artistName.trim() || competitor.title.trim() || 'Battle Champion';
  const subtitleParts = [
    competitor.title.trim(),
    `${Math.round(competitor.eloRating)} ELO`,
  ].filter(Boolean);

  return {
    category: 'music_battle',
    item_id: itemId,
    title: cleanTitle,
    subtitle: subtitleParts.join(' · '),
    cover_url: competitor.coverUrl?.trim() || undefined,
    route_url: buildNlUrl({ page: 'musicBattle' }),
    is_featured_on_profile: true,
    metadata: {
      trackTitle: competitor.title,
      artistName: competitor.artistName,
      countryCode: session.config.countryCode,
      genreId: session.config.genreId,
      genreLabel,
      eloRating: Math.round(competitor.eloRating),
      wins: competitor.wins,
      losses: competitor.losses,
      leagueSlug: session.config.leagueSlug,
      leagueTitle: session.config.leagueTitleEn,
      provider: competitor.provider,
    },
  };
}

export interface ToggleBattleProfileResult {
  saved: boolean;
  requiresAuth: boolean;
}

export function useBattleProfileLibrary() {
  const auth = useAuthActionsOptional();
  const library = useUserLibrary();

  const isSavedToProfile = useCallback(
    (competitor: BattleCompetitor | null | undefined): boolean => {
      if (!competitor) return false;
      return library.has('music_battle', buildBattleLibraryItemId(competitor));
    },
    [library],
  );

  const toggleSaveToProfile = useCallback(
    async (
      competitor: BattleCompetitor,
      session: BattleChampionshipSession,
      genreLabel: string,
    ): Promise<ToggleBattleProfileResult> => {
      if (!library.isAuthenticated) {
        auth?.openAuthModal();
        return { saved: false, requiresAuth: true };
      }

      const item = buildBattleLibraryItem(competitor, session, genreLabel);
      const saved = await library.toggle(item);
      return { saved, requiresAuth: false };
    },
    [auth, library],
  );

  return {
    isAuthenticated: library.isAuthenticated,
    isSavedToProfile,
    toggleSaveToProfile,
  };
}
