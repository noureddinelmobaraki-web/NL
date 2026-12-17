import type React from 'react';
import { buildNlUrl } from '../../utils/nlRouter';
import type { SolarDestinationAction } from './solarCatalog';

export function getSolarActionHref(action: SolarDestinationAction): string {
  if (action.kind === 'home') {
    return buildNlUrl({ page: 'home' });
  }
  switch (action.handler) {
    case 'openMovies':
      return buildNlUrl({ page: 'cinema', cinemaTab: 'movies' });
    case 'openAnime':
      return buildNlUrl({ page: 'anime' });
    case 'openCartoon':
      return buildNlUrl({ page: 'cartoon' });
    case 'openSharat':
      return buildNlUrl({ page: 'sharat' });
    case 'openTv':
      return buildNlUrl({ page: 'tv' });
    case 'openNoir':
      return buildNlUrl({ page: 'noir' });
    case 'openCommercials':
      return buildNlUrl({ page: 'commercials' });
    case 'openMusic':
      return buildNlUrl({ page: 'music' });
    case 'openMusicBattle':
      return buildNlUrl({ page: 'musicBattle' });
    case 'openRadio':
      return buildNlUrl({ page: 'radio' });
    case 'openEarth':
      return buildNlUrl({ page: 'earth' });
    case 'openRoom':
      return buildNlUrl({ page: 'room' });
    case 'openLiquidAlbums':
      return buildNlUrl({ page: 'liquidGlass', liquidGlassMode: 'sun' });
    case 'openLiquidAudiobooks':
      return buildNlUrl({ page: 'liquidGlass', liquidGlassMode: 'audiobooks' });
    case 'openLiquidBooks':
      return buildNlUrl({ page: 'liquidGlass', liquidGlassMode: 'books' });
    case 'openLiquidX':
      return buildNlUrl({ page: 'liquidGlass', liquidGlassMode: 'video' });
    case 'openPoetry':
      return buildNlUrl({ page: 'poetry' });
    case 'openQuran':
      return buildNlUrl({ page: 'quran' });
    case 'openMagazines':
      return buildNlUrl({ page: 'magazines' });
    case 'openManga':
      return buildNlUrl({ page: 'manga' });
    case 'openArtPhotos':
      return buildNlUrl({ page: 'art', artTab: 'photos' });
    case 'openArtDrawings':
      return buildNlUrl({ page: 'art', artTab: 'drawings' });
    case 'openArtAvatars':
      return buildNlUrl({ page: 'art', artTab: 'avatars' });
    case 'openGames':
      return buildNlUrl({ page: 'games' });
    case 'openSub':
      return buildNlUrl({ page: 'sub' });
    case 'openTxtToAudio':
      return buildNlUrl({ page: 'txtToAudio' });
    case 'openAiImages':
      return buildNlUrl({ page: 'aiImages' });
    case 'openPhotoLab':
      return buildNlUrl({ page: 'photoLab' });
    case 'openChat':
      return buildNlUrl({ page: 'chat' });
    case 'openCall':
      return buildNlUrl({ page: 'call' });
    case 'openAiVideo':
      return buildNlUrl({ page: 'aiVideo' });
    case 'openVoiceCloning':
      return buildNlUrl({ page: 'voiceCloning' });
    case 'openVocalRemover':
      return buildNlUrl({ page: 'vocalRemover' });
    case 'openAiMusic':
      return buildNlUrl({ page: 'aiMusic' });
    case 'openAiStyleLab':
      return buildNlUrl({ page: 'aiStyleLab' });
    case 'openConverter':
      return buildNlUrl({ page: 'converter' });
    case 'openBgRe':
      return buildNlUrl({ page: 'bgRe' });
    case 'openVideoLab':
      return buildNlUrl({ page: 'videoLab' });
    case 'openAudioLab':
      return buildNlUrl({ page: 'audioLab' });
    case 'openDesignLab':
      return buildNlUrl({ page: 'designLab' });
    case 'openMotionLab':
      return buildNlUrl({ page: 'motionLab' });
    case 'openVectorLab':
      return buildNlUrl({ page: 'vectorLab' });
    case 'openPdfLab':
      return buildNlUrl({ page: 'pdfLab' });
    case 'openDeckLab':
      return buildNlUrl({ page: 'deckLab' });
    case 'openSheetLab':
      return buildNlUrl({ page: 'sheetLab' });
    case 'openWordLab':
      return buildNlUrl({ page: 'wordLab' });
    case 'openCadLab':
      return buildNlUrl({ page: 'cadLab' });
    case 'openThreeDLab':
      return buildNlUrl({ page: 'threeDLab' });
    case 'openXp':
      return buildNlUrl({ page: 'xp' });
    case 'openRetro':
      return buildNlUrl({ page: 'retro' });
    case 'openAccounts':
      return buildNlUrl({ page: 'accounts' });
    default:
      return buildNlUrl({ page: 'home' });
  }
}

/** True when the user held Ctrl/Cmd/Shift/Alt or clicked Middle/Right mouse button (let browser open new tab/window natively!). */
export function isModifiedOrAuxClick(
  ev: React.MouseEvent | React.PointerEvent,
): boolean {
  return (
    ev.button !== 0 ||
    ev.metaKey ||
    ev.ctrlKey ||
    ev.shiftKey ||
    ev.altKey
  );
}
