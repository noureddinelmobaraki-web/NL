import { useCallback, useMemo } from 'react';
import type { OpenHandler } from '../../components/launcher/graph.config';
import { isAdmin } from '../../config/admin';
import { useAppActions } from '../../context/AppContext';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useSiteControlRuntime } from '../adminCommandCenter/hooks/useSiteControlRuntime';
import {
  MOBILE_WHEEL_SLICES,
  type MobileWheelLayoutBlock,
  type MobileWheelSlice,
} from './mobileWheelCatalog';

export interface MobileWheelNavigation {
  slices: readonly MobileWheelSlice[];
  isAdminUser: boolean;
  hiddenSolarOrbs: readonly string[];
  openDestination: (handler: OpenHandler) => void;
  openAccounts: () => void;
}

function filterSliceLayout(
  layout: readonly MobileWheelLayoutBlock[] | undefined,
  visibleIds: ReadonlySet<string>,
): readonly MobileWheelLayoutBlock[] | undefined {
  if (!layout) return undefined;

  const filtered: MobileWheelLayoutBlock[] = [];
  for (const block of layout) {
    if (block.kind === 'single') {
      if (visibleIds.has(block.id)) {
        filtered.push(block);
      }
      continue;
    }

    const [firstId, secondId] = block.ids;
    const hasFirst = visibleIds.has(firstId);
    const hasSecond = visibleIds.has(secondId);

    if (hasFirst && hasSecond) {
      filtered.push(block);
    } else if (hasFirst) {
      filtered.push({ kind: 'single', id: firstId });
    } else if (hasSecond) {
      filtered.push({ kind: 'single', id: secondId });
    }
  }

  return filtered;
}

export function useMobileWheelNavigation(): MobileWheelNavigation {
  const app = useAppActions();
  const auth = useAuthSessionOptional();
  const { hiddenSolarOrbs } = useSiteControlRuntime();
  const isAdminUser = isAdmin(auth?.user?.email);

  const slices = useMemo<readonly MobileWheelSlice[]>(() => {
    if (isAdminUser || hiddenSolarOrbs.length === 0) {
      return MOBILE_WHEEL_SLICES;
    }

    const hiddenSet = new Set(hiddenSolarOrbs);
    const nextSlices: MobileWheelSlice[] = [];

    for (const slice of MOBILE_WHEEL_SLICES) {
      const visibleItems = slice.items.filter((item) => !hiddenSet.has(item.id));
      if (visibleItems.length === 0) continue;

      const visibleIds = new Set(visibleItems.map((item) => item.id));
      nextSlices.push({
        ...slice,
        items: visibleItems,
        layout: filterSliceLayout(slice.layout, visibleIds),
      });
    }

    return nextSlices;
  }, [hiddenSolarOrbs, isAdminUser]);

  const openDestination = useCallback(
    (handler: OpenHandler) => {
      switch (handler) {
        case 'openMovies':
          app.openMovies();
          break;
        case 'openAnime':
          app.openAnime();
          break;
        case 'openCartoon':
          app.openCartoon();
          break;
        case 'openSharat':
          app.openSharat();
          break;
        case 'openTv':
          app.openTv();
          break;
        case 'openNoir':
          app.openNoir();
          break;
        case 'openCommercials':
          app.openCommercials();
          break;
        case 'openMusic':
          app.openMusic();
          break;
        case 'openMusicBattle':
          app.openMusicBattle();
          break;
        case 'openRadio':
          app.openRadio();
          break;
        case 'openLiquidAlbums':
          app.openLiquidGlass('sun');
          break;
        case 'openLiquidAudiobooks':
          app.openLiquidGlass('audiobooks');
          break;
        case 'openQuran':
          app.openQuran();
          break;
        case 'openLiquidBooks':
          app.openLiquidGlass('books');
          break;
        case 'openLiquidX':
          app.openLiquidGlass('video');
          break;
        case 'openPoetry':
          app.openPoetry();
          break;
        case 'openManga':
          app.openManga();
          break;
        case 'openMagazines':
          app.openMagazines();
          break;
        case 'openArtPhotos':
          app.openArt('photos');
          break;
        case 'openArtDrawings':
          app.openArt('drawings');
          break;
        case 'openArtAvatars':
          app.openArt('avatars');
          break;
        case 'openGames':
          app.openGames();
          break;
        case 'openAiImages':
          app.openAiImages();
          break;
        case 'openPhotoLab':
          app.openPhotoLab();
          break;
        case 'openAiVideo':
          app.openAiVideo();
          break;
        case 'openAiMusic':
          app.openAiMusic();
          break;
        case 'openAiStyleLab':
          app.openAiStyleLab();
          break;
        case 'openVoiceCloning':
          app.openVoiceCloning();
          break;
        case 'openVocalRemover':
          app.openVocalRemover();
          break;
        case 'openChat':
          app.openChat();
          break;
        case 'openCall':
          app.openCall();
          break;
        case 'openTxtToAudio':
          app.openTxtToAudio();
          break;
        case 'openSub':
          app.openSub();
          break;
        case 'openVideoLab':
          app.openVideoLab();
          break;
        case 'openAudioLab':
          app.openAudioLab();
          break;
        case 'openDesignLab':
          app.openDesignLab();
          break;
        case 'openMotionLab':
          app.openMotionLab();
          break;
        case 'openVectorLab':
          app.openVectorLab();
          break;
        case 'openPdfLab':
          app.openPdfLab();
          break;
        case 'openDeckLab':
          app.openDeckLab();
          break;
        case 'openSheetLab':
          app.openSheetLab();
          break;
        case 'openWordLab':
          app.openWordLab();
          break;
        case 'openCadLab':
          app.openCadLab();
          break;
        case 'openThreeDLab':
          app.openThreeDLab();
          break;
        case 'openBgRe':
          app.openBgRe();
          break;
        case 'openConverter':
          app.openConverter();
          break;
        case 'openRoom':
          app.openRoom();
          break;
        case 'openEarth':
          app.openEarth();
          break;
        case 'openXp':
          app.openXp();
          break;
        case 'openRetro':
          app.openRetro();
          break;
        case 'openAccounts':
          app.openAccounts();
          break;
      }

      app.setTheme('midnight');
      app.setLoaded(true);
    },
    [app],
  );

  const openAccounts = useCallback(() => {
    app.openAccounts();
    app.setTheme('midnight');
    app.setLoaded(true);
  }, [app]);

  return {
    slices,
    isAdminUser,
    hiddenSolarOrbs,
    openDestination,
    openAccounts,
  };
}
