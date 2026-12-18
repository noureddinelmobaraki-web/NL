/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback } from 'react';
import { useAppActions, useAppNavigation } from '../../../context/AppContext';
import { useSiteControlRuntime } from '../../../features/adminCommandCenter/hooks/useSiteControlRuntime';
import { isPageBlockedByHiddenOrbs } from '../../../features/adminCommandCenter/utils/hiddenOrbRouteMap';
import {
  PAGE_META,
  buildNotchDestinations,
  type PageKey,
} from '../notch.constants';

export function useNotchNavigationActions({
  close,
  isTouch,
}: {
  close: () => void;
  isTouch: boolean;
}) {
  const {
    isEarthOpen,
    isRoomOpen,
    isGamesOpen,
    isMoviesOpen,
    isSeriesOpen,
    isAnimeOpen,
    isCartoonOpen,
    isSharatOpen,
    isNoirOpen,
    isCommercialsOpen,
    isArtOpen,
    isMagazinesOpen,
    isMangaOpen,
    isPoetryOpen,
    isQuranOpen,
    isTvOpen,
    isRetroOpen,
    isXpOpen,
    isMusicOpen,
    isMusicBattleOpen,
    isRadioOpen,
    isAccountsOpen,
    isLiquidGlassOpen,
    liquidGlassMode,
    isSubOpen,
    isTxtToAudioOpen,
    isBgReOpen,
    isAiImagesOpen,
    isChatOpen,
    isVideoLabOpen,
    isAudioLabOpen,
    isDesignLabOpen,
    isMotionLabOpen,
    isVectorLabOpen,
    isPdfLabOpen,
    isDeckLabOpen,
    isSheetLabOpen,
    isWordLabOpen,
    isCadLabOpen,
    isThreeDLabOpen,
    isConverterOpen,
    isCallOpen,
    isAiVideoOpen,
    isVoiceCloningOpen,
    isVocalRemoverOpen,
    isAiMusicOpen,
    isAiStyleLabOpen,
  } = useAppNavigation();
  const {
    returnToWelcome,
    navigateTo,
    openEarth,
    closeEarth,
    openRoom,
    closeRoom,
    openGames,
    closeGames,
    openMovies,
    closeMovies,
    openAnime,
    closeAnime,
    openCartoon,
    closeCartoon,
    openSharat,
    closeSharat,
    openNoir,
    closeNoir,
    openCommercials,
    closeCommercials,
    openArt,
    closeArt,
    openMagazines,
    closeMagazines,
    openManga,
    closeManga,
    openPoetry,
    closePoetry,
    openQuran,
    closeQuran,
    openTv,
    closeTv,
    openRetro,
    closeRetro,
    openXp,
    closeXp,
    openMusic,
    closeMusic,
    openMusicBattle,
    closeMusicBattle,
    openRadio,
    closeRadio,
    openAccounts,
    closeAccounts,
    openLiquidGlass,
    closeLiquidGlass,
    openSub,
    closeSub,
    openTxtToAudio,
    closeTxtToAudio,
    openBgRe,
    closeBgRe,
    openAiImages,
    closeAiImages,
    openChat,
    closeChat,
    openVideoLab,
    closeVideoLab,
    openAudioLab,
    closeAudioLab,
    openDesignLab,
    closeDesignLab,
    openMotionLab,
    closeMotionLab,
    openVectorLab,
    closeVectorLab,
    openPdfLab,
    closePdfLab,
    openDeckLab,
    closeDeckLab,
    openSheetLab,
    closeSheetLab,
    openWordLab,
    closeWordLab,
    openCadLab,
    closeCadLab,
    openThreeDLab,
    closeThreeDLab,
    openConverter,
    closeConverter,
    openCall,
    closeCall,
    openAiVideo,
    closeAiVideo,
    openVoiceCloning,
    closeVoiceCloning,
    openVocalRemover,
    closeVocalRemover,
    openAiMusic,
    closeAiMusic,
    openAiStyleLab,
    closeAiStyleLab,
  } = useAppActions();

  const vibrate = useCallback(() => {
    if (isTouch && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        /* ignore */
      }
    }
  }, [isTouch]);

  const { hiddenSolarOrbs } = useSiteControlRuntime();

  const openEarthSafe = useCallback(() => {
    if (isPageBlockedByHiddenOrbs('earth', hiddenSolarOrbs)) return;
    openEarth();
  }, [hiddenSolarOrbs, openEarth]);

  const openRoomSafe = useCallback(() => {
    if (isPageBlockedByHiddenOrbs('room', hiddenSolarOrbs)) return;
    openRoom();
  }, [hiddenSolarOrbs, openRoom]);

  const pageKey: PageKey = isEarthOpen
    ? 'earth'
    : isRoomOpen
      ? 'room'
      : isGamesOpen
        ? 'games'
    : isMoviesOpen || isSeriesOpen
      ? 'cinema'
      : isAnimeOpen
        ? 'anime'
        : isCartoonOpen
          ? 'cartoon'
          : isSharatOpen
            ? 'sharat'
            : isNoirOpen
              ? 'noir'
              : isCommercialsOpen
                ? 'commercials'
                : isArtOpen
              ? 'art'
              : isMagazinesOpen
                ? 'magazines'
                : isMangaOpen
                  ? 'manga'
                  : isPoetryOpen
                  ? 'poetry'
                  : isQuranOpen
                    ? 'quran'
                    : isTvOpen
                  ? 'tv'
                  : isRetroOpen
                    ? 'retro'
                    : isXpOpen
                      ? 'xp'
                      : isMusicOpen
                        ? 'music'
                        : isMusicBattleOpen
                          ? 'musicBattle'
                          : isRadioOpen
                            ? 'radio'
                          : isAccountsOpen
                          ? 'accounts'
                          : isLiquidGlassOpen
                            ? liquidGlassMode === 'books'
                              ? 'books'
                              : liquidGlassMode === 'audiobooks'
                                ? 'audiobooks'
                                : liquidGlassMode === 'sun'
                                  ? 'albums'
                                  : liquidGlassMode === 'video'
                                    ? 'x'
                                    : "liquidGlass"
                            : isSubOpen
                              ? "sub"
                              : isTxtToAudioOpen
                                ? "txtToAudio"
                                : isBgReOpen
                                  ? "bgRe"
                                  : isAiImagesOpen
                                    ? "aiImages"
                                    : isChatOpen
                                      ? "chat"
                                      : isVideoLabOpen
                                        ? "videoLab"
                                        : isAudioLabOpen
                                          ? "audioLab"
                                          : isDesignLabOpen
                                            ? "designLab"
                                            : isMotionLabOpen
                                              ? "motionLab"
                                              : isVectorLabOpen
                                                ? "vectorLab"
                                                : isPdfLabOpen
                                                  ? "pdfLab"
                                                  : isDeckLabOpen
                                                    ? "deckLab"
                                                    : isSheetLabOpen
                                                      ? "sheetLab"
                                                      : isWordLabOpen
                                                        ? "wordLab"
                                                        : isCadLabOpen
                                                          ? "cadLab"
                                                          : isThreeDLabOpen
                                                            ? "threeDLab"
                                          : isConverterOpen
                                            ? "converter"
                                            : isCallOpen
                                              ? "call"
                                              : isAiVideoOpen
                                                ? "aiVideo"
                                                : isVoiceCloningOpen
                                                  ? "voiceCloning"
                                                  : isVocalRemoverOpen
                                                    ? "vocalRemover"
                                                    : isAiMusicOpen
                                                      ? "aiMusic"
                                                      : isAiStyleLabOpen
                                                        ? "aiStyleLab"
                                                        : "home";

  const pageMeta = PAGE_META[pageKey];

  const goto =
    (isActive: boolean, openFn: () => void, closeFn: () => void) => () => {
      if (isActive) closeFn();
      else openFn();
      close();
      vibrate();
    };

  const goHome = () => {
    navigateTo('home');
    close();
    vibrate();
  };

  const destinations = buildNotchDestinations({
    pageKey,
    goHome,
    goto,
    isEarthOpen,
    openEarth: openEarthSafe,
    closeEarth,
    isRoomOpen,
    openRoom: openRoomSafe,
    closeRoom,
    isGamesOpen,
    openGames,
    closeGames,
    isMoviesOpen,
    openMovies,
    closeMovies,
    isAnimeOpen,
    openAnime,
    closeAnime,
    isCartoonOpen,
    openCartoon,
    closeCartoon,
    isSharatOpen,
    openSharat,
    closeSharat,
    isNoirOpen,
    openNoir,
    closeNoir,
    isCommercialsOpen,
    openCommercials,
    closeCommercials,
    isArtOpen,
    openArt,
    closeArt,
    isMagazinesOpen,
    openMagazines,
    closeMagazines,
    isMangaOpen,
    openManga,
    closeManga,
    isPoetryOpen,
    openPoetry,
    closePoetry,
    isQuranOpen,
    openQuran,
    closeQuran,
    isTvOpen,
    openTv,
    closeTv,
    isRetroOpen,
    openRetro,
    closeRetro,
    isXpOpen,
    openXp,
    closeXp,
    isMusicOpen,
    openMusic,
    closeMusic,
    isMusicBattleOpen,
    openMusicBattle,
    closeMusicBattle,
    isRadioOpen,
    openRadio,
    closeRadio,
    isAccountsOpen,
    openAccounts,
    closeAccounts,
    isLiquidGlassOpen,
    liquidGlassMode,
    openLiquidGlass,
    closeLiquidGlass,
    isSubOpen,
    openSub,
    closeSub,
    isTxtToAudioOpen,
    openTxtToAudio,
    closeTxtToAudio,
    isBgReOpen,
    openBgRe,
    closeBgRe,
    isAiImagesOpen,
    openAiImages,
    closeAiImages,
    isChatOpen,
    openChat,
    closeChat,
    isVideoLabOpen,
    openVideoLab,
    closeVideoLab,
    isAudioLabOpen,
    openAudioLab,
    closeAudioLab,
    isDesignLabOpen,
    openDesignLab,
    closeDesignLab,
    isMotionLabOpen,
    openMotionLab,
    closeMotionLab,
    isVectorLabOpen,
    openVectorLab,
    closeVectorLab,
    isPdfLabOpen,
    openPdfLab,
    closePdfLab,
    isDeckLabOpen,
    openDeckLab,
    closeDeckLab,
    isSheetLabOpen,
    openSheetLab,
    closeSheetLab,
    isWordLabOpen,
    openWordLab,
    closeWordLab,
    isCadLabOpen,
    openCadLab,
    closeCadLab,
    isThreeDLabOpen,
    openThreeDLab,
    closeThreeDLab,
    isConverterOpen,
    openConverter,
    closeConverter,
    isCallOpen,
    openCall,
    closeCall,
    isAiVideoOpen,
    openAiVideo,
    closeAiVideo,
    isVoiceCloningOpen,
    openVoiceCloning,
    closeVoiceCloning,
    isVocalRemoverOpen,
    openVocalRemover,
    closeVocalRemover,
    isAiMusicOpen,
    openAiMusic,
    closeAiMusic,
    isAiStyleLabOpen,
    openAiStyleLab,
    closeAiStyleLab,
  });

  return {
    returnToWelcome,
    pageKey,
    pageMeta,
    destinations,
    vibrate,
  };
}
