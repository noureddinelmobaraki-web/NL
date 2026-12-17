/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback } from 'react';
import { useAppContext } from '../../../context/AppContext';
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
    returnToWelcome,
    navigateTo,
    isEarthOpen,
    openEarth,
    closeEarth,
    isRoomOpen,
    openRoom,
    closeRoom,
    openGames,
    closeGames,
    isGamesOpen,
    openMovies,
    closeMovies,
    isMoviesOpen,
    isSeriesOpen,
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
    openTv,
    closeTv,
    isTvOpen,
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
  } = useAppContext();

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
