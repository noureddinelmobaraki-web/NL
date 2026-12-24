/**
 * Layer L1 canonical page chunk loaders with single-flight deduplication.
 * Maps every PageId and launcher OpenHandler to its lazy dynamic import.
 */

import type { OpenHandler } from '../components/launcher/graph.config';
export type { OpenHandler };
import type { PageId } from '../context/navigationController';

export type ChunkLoader = () => Promise<unknown>;

const inFlightLoads = new Map<string, Promise<unknown>>();

function cachedImport(cacheKey: string, loader: ChunkLoader): Promise<unknown> {
  const existing = inFlightLoads.get(cacheKey);
  if (existing) {
    return existing;
  }
  const promise = loader().catch((err: unknown) => {
    inFlightLoads.delete(cacheKey);
    throw err;
  });
  inFlightLoads.set(cacheKey, promise);
  return promise;
}

const loadCraftLabPages: ChunkLoader = () =>
  cachedImport('craftLabPages', () => import('../features/craftSuite/craftLabPages'));

const loadArtHubPage: ChunkLoader = () =>
  cachedImport('artHubPage', () => import('../features/art/ArtHubPage'));

const loadLiquidGlassPortal: ChunkLoader = () =>
  cachedImport('liquidGlassPortal', () => import('../features/liquid-glass/LiquidGlassPortalPage'));

export const PAGE_ID_LOADERS: Record<Exclude<PageId, 'home'>, ChunkLoader> = {
  games: () => cachedImport('games', () => import('../components/Games/GamesPage')),
  tv: () => cachedImport('tv', () => import('../components/NlTv/NlTvPage')),
  cinema: () => cachedImport('cinema', () => import('../components/Movies/MoviesPage')),
  anime: () => cachedImport('anime', () => import('../features/anime/AnimePage')),
  cartoon: () => cachedImport('cartoon', () => import('../features/cartoon/CartoonPage')),
  sharat: () => cachedImport('sharat', () => import('../features/sharat/SharatPage')),
  noir: () => cachedImport('noir', () => import('../features/noir/NoirCinemaPage')),
  commercials: () =>
    cachedImport('commercials', () => import('../features/commercials/NostalgiaCommercialsPage')),
  art: loadArtHubPage,
  magazines: () => cachedImport('magazines', () => import('../features/magazines/MagazinesPage')),
  manga: () => cachedImport('manga', () => import('../features/manga/MangaPage')),
  poetry: () => cachedImport('poetry', () => import('../features/poetry/PoetryPage')),
  quran: () => cachedImport('quran', () => import('../features/quran/QuranPage')),
  retro: () => cachedImport('retro', () => import('../components/RetroWorld/RetroWorldPage')),
  xp: () => cachedImport('xp', () => import('../components/WindowsXp/WindowsXpPage')),
  music: () => cachedImport('music', () => import('../features/music/MusicPage')),
  musicBattle: () =>
    cachedImport('musicBattle', () => import('../features/musicBattle/MusicBattlePage')),
  radio: () => cachedImport('radio', () => import('../features/radio/RadioPage')),
  earth: () => cachedImport('earth', () => import('../features/earth/EarthPage')),
  room: () => cachedImport('room', () => import('../features/room/RoomPage')),
  accounts: () => cachedImport('accounts', () => import('../features/accounts/AccountsPage')),
  portrait: () => cachedImport('portrait', () => import('../features/portrait/PortraitPage')),
  liquidGlass: loadLiquidGlassPortal,
  sub: () => cachedImport('sub', () => import('../features/sub/SubPage')),
  txtToAudio: () => cachedImport('txtToAudio', () => import('../features/txtToAudio/TxtToAudioPage')),
  bgRe: () => cachedImport('bgRe', () => import('../features/bgRe/BgRePage')),
  aiImages: () => cachedImport('aiImages', () => import('../features/aiImages/AiImagesPage')),
  photoLab: () => cachedImport('photoLab', () => import('../features/photoLab/PhotoLabPage')),
  chat: () => cachedImport('chat', () => import('../features/chat/ChatPage')),
  videoLab: loadCraftLabPages,
  audioLab: loadCraftLabPages,
  designLab: loadCraftLabPages,
  motionLab: loadCraftLabPages,
  vectorLab: loadCraftLabPages,
  pdfLab: loadCraftLabPages,
  deckLab: loadCraftLabPages,
  sheetLab: loadCraftLabPages,
  wordLab: loadCraftLabPages,
  cadLab: loadCraftLabPages,
  threeDLab: loadCraftLabPages,
  converter: () => cachedImport('converter', () => import('../features/converter/ConverterPage')),
  call: () => cachedImport('call', () => import('../features/call/CallPage')),
  aiVideo: () => cachedImport('aiVideo', () => import('../features/aiVideo/AiVideoPage')),
  voiceCloning: () =>
    cachedImport('voiceCloning', () => import('../features/voiceCloning/VoiceCloningPage')),
  vocalRemover: () =>
    cachedImport('vocalRemover', () => import('../features/vocalRemover/VocalRemoverPage')),
  aiMusic: () => cachedImport('aiMusic', () => import('../features/aiMusic/AiMusicPage')),
  aiStyleLab: () => cachedImport('aiStyleLab', () => import('../features/aiStyleLab/AiStyleLabPage')),
  admin: () =>
    cachedImport('admin', () => import('../features/adminCommandCenter/AdminCommandCenterPage')),
};

export const PAGE_CHUNK_LOADERS: Record<OpenHandler, ChunkLoader> = {
  openMusic: PAGE_ID_LOADERS.music,
  openMusicBattle: PAGE_ID_LOADERS.musicBattle,
  openRadio: PAGE_ID_LOADERS.radio,
  openEarth: PAGE_ID_LOADERS.earth,
  openRoom: PAGE_ID_LOADERS.room,
  openMovies: PAGE_ID_LOADERS.cinema,
  openTv: PAGE_ID_LOADERS.tv,
  openAnime: PAGE_ID_LOADERS.anime,
  openCartoon: PAGE_ID_LOADERS.cartoon,
  openSharat: PAGE_ID_LOADERS.sharat,
  openNoir: PAGE_ID_LOADERS.noir,
  openCommercials: PAGE_ID_LOADERS.commercials,
  openXp: PAGE_ID_LOADERS.xp,
  openRetro: PAGE_ID_LOADERS.retro,
  openGames: PAGE_ID_LOADERS.games,
  openAccounts: PAGE_ID_LOADERS.accounts,
  openLiquidBooks: PAGE_ID_LOADERS.liquidGlass,
  openLiquidAudiobooks: PAGE_ID_LOADERS.liquidGlass,
  openLiquidAlbums: PAGE_ID_LOADERS.liquidGlass,
  openLiquidX: PAGE_ID_LOADERS.liquidGlass,
  openArtPhotos: PAGE_ID_LOADERS.art,
  openArtDrawings: PAGE_ID_LOADERS.art,
  openArtAvatars: PAGE_ID_LOADERS.art,
  openMagazines: PAGE_ID_LOADERS.magazines,
  openManga: PAGE_ID_LOADERS.manga,
  openPoetry: PAGE_ID_LOADERS.poetry,
  openQuran: PAGE_ID_LOADERS.quran,
  openSub: PAGE_ID_LOADERS.sub,
  openTxtToAudio: PAGE_ID_LOADERS.txtToAudio,
  openBgRe: PAGE_ID_LOADERS.bgRe,
  openAiImages: PAGE_ID_LOADERS.aiImages,
  openPhotoLab: PAGE_ID_LOADERS.photoLab,
  openChat: PAGE_ID_LOADERS.chat,
  openVideoLab: PAGE_ID_LOADERS.videoLab,
  openAudioLab: PAGE_ID_LOADERS.audioLab,
  openDesignLab: PAGE_ID_LOADERS.designLab,
  openMotionLab: PAGE_ID_LOADERS.motionLab,
  openVectorLab: PAGE_ID_LOADERS.vectorLab,
  openPdfLab: PAGE_ID_LOADERS.pdfLab,
  openDeckLab: PAGE_ID_LOADERS.deckLab,
  openSheetLab: PAGE_ID_LOADERS.sheetLab,
  openWordLab: PAGE_ID_LOADERS.wordLab,
  openCadLab: PAGE_ID_LOADERS.cadLab,
  openThreeDLab: PAGE_ID_LOADERS.threeDLab,
  openConverter: PAGE_ID_LOADERS.converter,
  openCall: PAGE_ID_LOADERS.call,
  openAiVideo: PAGE_ID_LOADERS.aiVideo,
  openVoiceCloning: PAGE_ID_LOADERS.voiceCloning,
  openVocalRemover: PAGE_ID_LOADERS.vocalRemover,
  openAiMusic: PAGE_ID_LOADERS.aiMusic,
  openAiStyleLab: PAGE_ID_LOADERS.aiStyleLab,
};

export function preloadPageId(pageId: PageId): Promise<unknown> {
  if (pageId === 'home') {
    return Promise.resolve();
  }
  const loader = PAGE_ID_LOADERS[pageId];
  return loader ? loader() : Promise.resolve();
}

export function preloadOpenHandler(handler: OpenHandler): Promise<unknown> {
  const loader = PAGE_CHUNK_LOADERS[handler];
  return loader ? loader() : Promise.resolve();
}
