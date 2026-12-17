import type { NodeAction } from './graph.config';

/**
 * Intent-only warming. Nothing is imported at launcher startup. A target chunk
 * is requested only after hover/pointer intent on a leaf, reducing perceived
 * navigation latency without increasing the reception critical path.
 */
export function warmLauncherAction(action: NodeAction): void {
  if (action.kind !== 'open') return;

  switch (action.handler) {
    case 'openMusic':
      void import('../../features/music/MusicPage').catch(() => undefined);
      break;
    case 'openMusicBattle':
      void import('../../features/musicBattle/MusicBattlePage').catch(() => undefined);
      break;
    case 'openRadio':
      void import('../../features/radio/RadioPage').catch(() => undefined);
      break;
    case 'openEarth':
      void import('../../features/earth/EarthPage').catch(() => undefined);
      break;
    case 'openRoom':
      void import('../../features/room/RoomPage').catch(() => undefined);
      break;
    case 'openMovies':
      void import('../Movies/MoviesPage').catch(() => undefined);
      break;
    case 'openAnime':
      void import('../../features/anime/AnimePage').catch(() => undefined);
      break;
    case 'openCartoon':
      void import('../../features/cartoon/CartoonPage').catch(() => undefined);
      break;
    case 'openSharat':
      void import('../../features/sharat/SharatPage').catch(() => undefined);
      break;
    case 'openNoir':
      void import('../../features/noir/NoirCinemaPage').catch(() => undefined);
      break;
    case 'openCommercials':
      void import('../../features/commercials/NostalgiaCommercialsPage').catch(() => undefined);
      break;
    case 'openTv':
      void import('../NlTv/NlTvPage').catch(() => undefined);
      break;
    case 'openXp':
      void import('../WindowsXp/WindowsXpPage').catch(() => undefined);
      break;
    case 'openRetro':
      void import('../RetroWorld/RetroWorldPage').catch(() => undefined);
      break;
    case 'openGames':
      void import('../Games/GamesPage').catch(() => undefined);
      break;
    case 'openAccounts':
      void import('../../features/accounts/AccountsPage').catch(() => undefined);
      break;
    case 'openLiquidBooks':
    case 'openLiquidAudiobooks':
    case 'openLiquidAlbums':
    case 'openLiquidX':
      void import('../../features/liquid-glass/LiquidGlassPortalPage').catch(() => undefined);
      break;
    case 'openArtPhotos':
    case 'openArtDrawings':
    case 'openArtAvatars':
      void import('../../features/art/ArtHubPage').catch(() => undefined);
      break;
    case 'openMagazines':
      void import('../../features/magazines/MagazinesPage').catch(() => undefined);
      break;
    case 'openManga':
      void import('../../features/manga/MangaPage').catch(() => undefined);
      break;
    case 'openPoetry':
      void import('../../features/poetry/PoetryPage').catch(() => undefined);
      break;
    case 'openQuran':
      void import('../../features/quran/QuranPage').catch(() => undefined);
      break;
    case 'openSub':
      void import('../../features/sub/SubPage').catch(() => undefined);
      break;
    case 'openTxtToAudio':
      void import('../../features/txtToAudio/TxtToAudioPage').catch(() => undefined);
      break;
    case 'openBgRe':
      void import('../../features/bgRe/BgRePage').catch(() => undefined);
      break;
    case 'openAiImages':
      void import('../../features/aiImages/AiImagesPage').catch(() => undefined);
      break;
    case 'openPhotoLab':
      void import('../../features/photoLab/PhotoLabPage').catch(() => undefined);
      break;
    case 'openChat':
      void import('../../features/chat/ChatPage').catch(() => undefined);
      break;
    case 'openVideoLab':
    case 'openAudioLab':
    case 'openDesignLab':
    case 'openMotionLab':
    case 'openVectorLab':
    case 'openPdfLab':
    case 'openDeckLab':
    case 'openSheetLab':
    case 'openWordLab':
    case 'openCadLab':
    case 'openThreeDLab':
      void import('../../features/craftSuite/craftLabPages').catch(() => undefined);
      break;
    case 'openConverter':
      void import('../../features/converter/ConverterPage').catch(() => undefined);
      break;
    case 'openCall':
      void import('../../features/call/CallPage').catch(() => undefined);
      break;
    case 'openAiVideo':
      void import('../../features/aiVideo/AiVideoPage').catch(() => undefined);
      break;
    case 'openVoiceCloning':
      void import('../../features/voiceCloning/VoiceCloningPage').catch(() => undefined);
      break;
    case 'openVocalRemover':
      void import('../../features/vocalRemover/VocalRemoverPage').catch(() => undefined);
      break;
    case 'openAiMusic':
      void import('../../features/aiMusic/AiMusicPage').catch(() => undefined);
      break;
    case 'openAiStyleLab':
      void import('../../features/aiStyleLab/AiStyleLabPage').catch(() => undefined);
      break;
  }
}
