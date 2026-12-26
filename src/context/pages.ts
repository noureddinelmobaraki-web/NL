import React from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import type { PageId } from './navigationController';

export type LoaderType = 'games' | 'tv' | 'cinema' | 'retro';

export interface PageDescriptor {
  id: Exclude<PageId, 'home'>;
  key: string;
  sectionName: string;
  loaderType: LoaderType;
  wrapperClassName: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: React.LazyExoticComponent<React.ComponentType<any>>;
}

export const GamesPage = lazyWithRetry(
  () => import('../components/Games/GamesPage').then((m) => ({ default: m.GamesPage })),
  'GamesPage',
);
export const MoviesPage = lazyWithRetry(
  () => import('../components/Movies/MoviesPage').then((m) => ({ default: m.MoviesPage })),
  'MoviesPage',
);
export const NlTvPage = lazyWithRetry(
  () => import('../components/NlTv/NlTvPage').then((m) => ({ default: m.default })),
  'NlTvPage',
);
export const RetroWorldPage = lazyWithRetry(
  () =>
    import('../components/RetroWorld/RetroWorldPage').then((m) => ({
      default: m.RetroWorldPage,
    })),
  'RetroWorldPage',
);
export const WindowsXpPage = lazyWithRetry(
  () =>
    import('../components/WindowsXp/WindowsXpPage').then((m) => ({
      default: m.WindowsXpPage,
    })),
  'WindowsXpPage',
);
export const MusicPage = lazyWithRetry(
  () => import('../features/music/MusicPage').then((m) => ({ default: m.default })),
  'MusicPage',
);
export const LazyMusicBattlePage = lazyWithRetry(
  () =>
    import('../features/musicBattle/MusicBattlePage').then((m) => ({
      default: m.MusicBattlePage || m.default,
    })),
  'MusicBattlePage',
);
export const RadioPage = lazyWithRetry(
  () => import('../features/radio/RadioPage').then((m) => ({ default: m.RadioPage || m.default })),
  'RadioPage',
);
export const EarthPage = lazyWithRetry(
  () => import('../features/earth/EarthPage').then((m) => ({ default: m.EarthPage || m.default })),
  'EarthPage',
);
export const RoomPage = lazyWithRetry(
  () => import('../features/room/RoomPage').then((m) => ({ default: m.default })),
  'RoomPage',
);
export const AccountsPage = lazyWithRetry(
  () => import('../features/accounts/AccountsPage').then((m) => ({ default: m.default })),
  'AccountsPage',
);
export const PortraitPage = lazyWithRetry(
  () => import('../features/portrait/PortraitPage'),
  'portrait',
);
export const LiquidGlassPortalPage = lazyWithRetry(
  () => import('../features/liquid-glass/LiquidGlassPortalPage'),
  'LiquidGlassPortalPage',
);
export const AnimePage = lazyWithRetry(
  () => import('../features/anime/AnimePage').then((m) => ({ default: m.AnimePage })),
  'AnimePage',
);
export const CartoonPage = lazyWithRetry(
  () => import('../features/cartoon/CartoonPage').then((m) => ({ default: m.CartoonPage })),
  'CartoonPage',
);
export const SharatPage = lazyWithRetry(
  () => import('../features/sharat/SharatPage').then((m) => ({ default: m.SharatPage || m.default })),
  'SharatPage',
);
export const NoirCinemaPage = lazyWithRetry(
  () => import('../features/noir/NoirCinemaPage').then((m) => ({ default: m.NoirCinemaPage })),
  'NoirCinemaPage',
);
export const NostalgiaCommercialsPage = lazyWithRetry(
  () =>
    import('../features/commercials/NostalgiaCommercialsPage').then((m) => ({
      default: m.NostalgiaCommercialsPage || m.default,
    })),
  'NostalgiaCommercialsPage',
);
export const ArtHubPage = lazyWithRetry(
  () => import('../features/art/ArtHubPage').then((m) => ({ default: m.ArtHubPage })),
  'ArtHubPage',
);
export const MagazinesPage = lazyWithRetry(
  () => import('../features/magazines/MagazinesPage').then((m) => ({ default: m.MagazinesPage })),
  'MagazinesPage',
);
export const MangaPage = lazyWithRetry(
  () => import('../features/manga/MangaPage').then((m) => ({ default: m.MangaPage || m.default })),
  'MangaPage',
);
export const PoetryPage = lazyWithRetry(
  () => import('../features/poetry/PoetryPage').then((m) => ({ default: m.PoetryPage || m.default })),
  'PoetryPage',
);
export const QuranPage = lazyWithRetry(
  () => import('../features/quran/QuranPage').then((m) => ({ default: m.QuranPage || m.default })),
  'QuranPage',
);
export const SubPage = lazyWithRetry(
  () => import('../features/sub/SubPage').then((m) => ({ default: m.SubPage || m.default })),
  'SubPage',
);
export const TxtToAudioPage = lazyWithRetry(
  () =>
    import('../features/txtToAudio/TxtToAudioPage').then((m) => ({
      default: m.TxtToAudioPage || m.default,
    })),
  'TxtToAudioPage',
);
export const BgRePage = lazyWithRetry(
  () =>
    import('../features/bgRe/BgRePage').then((m) => ({
      default: m.BgRePage || m.default,
    })),
  'BgRePage',
);
export const AiImagesPage = lazyWithRetry(
  () =>
    import('../features/aiImages/AiImagesPage').then((m) => ({
      default: m.AiImagesPage || m.default,
    })),
  'AiImagesPage',
);
export const PhotoLabPage = lazyWithRetry(
  () =>
    import('../features/photoLab/PhotoLabPage').then((m) => ({
      default: m.PhotoLabPage || m.default,
    })),
  'PhotoLabPage',
);
export const ChatPage = lazyWithRetry(
  () =>
    import('../features/chat/ChatPage').then((m) => ({
      default: m.ChatPage || m.default,
    })),
  'ChatPage',
);
export const VideoLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.VideoLabPage,
    })),
  'VideoLabPage',
);
export const AudioLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.AudioLabPage,
    })),
  'AudioLabPage',
);
export const DesignLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.DesignLabPage,
    })),
  'DesignLabPage',
);
export const MotionLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.MotionLabPage,
    })),
  'MotionLabPage',
);
export const VectorLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.VectorLabPage,
    })),
  'VectorLabPage',
);
export const PdfLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.PdfLabPage,
    })),
  'PdfLabPage',
);
export const DeckLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.DeckLabPage,
    })),
  'DeckLabPage',
);
export const SheetLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.SheetLabPage,
    })),
  'SheetLabPage',
);
export const WordLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.WordLabPage,
    })),
  'WordLabPage',
);
export const CadLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.CadLabPage,
    })),
  'CadLabPage',
);
export const ThreeDLabPage = lazyWithRetry(
  () =>
    import('../features/craftSuite/craftLabPages').then((m) => ({
      default: m.ThreeDLabPage,
    })),
  'ThreeDLabPage',
);
export const ConverterPage = lazyWithRetry(
  () =>
    import('../features/converter/ConverterPage').then((m) => ({
      default: m.ConverterPage || m.default,
    })),
  'ConverterPage',
);
export const CallPage = lazyWithRetry(
  () =>
    import('../features/call/CallPage').then((m) => ({
      default: m.CallPage || m.default,
    })),
  'CallPage',
);
export const AiVideoPage = lazyWithRetry(
  () =>
    import('../features/aiVideo/AiVideoPage').then((m) => ({
      default: m.AiVideoPage || m.default,
    })),
  'AiVideoPage',
);
export const VoiceCloningPage = lazyWithRetry(
  () =>
    import('../features/voiceCloning/VoiceCloningPage').then((m) => ({
      default: m.VoiceCloningPage || m.default,
    })),
  'VoiceCloningPage',
);
export const VocalRemoverPage = lazyWithRetry(
  () =>
    import('../features/vocalRemover/VocalRemoverPage').then((m) => ({
      default: m.VocalRemoverPage || m.default,
    })),
  'VocalRemoverPage',
);
export const AiMusicPage = lazyWithRetry(
  () =>
    import('../features/aiMusic/AiMusicPage').then((m) => ({
      default: m.AiMusicPage || m.default,
    })),
  'AiMusicPage',
);
export const AiStyleLabPage = lazyWithRetry(
  () =>
    import('../features/aiStyleLab/AiStyleLabPage').then((m) => ({
      default: m.AiStyleLabPage,
    })),
  'AiStyleLabPage',
);
export const AdminCommandCenterPage = lazyWithRetry(
  () =>
    import('../features/adminCommandCenter/AdminCommandCenterPage').then((m) => ({
      default: m.AdminCommandCenterPage || m.default,
    })),
  'AdminCommandCenterPage',
);

export const PAGES: Record<Exclude<PageId, 'home'>, PageDescriptor> = {
  games: {
    id: 'games',
    key: 'games-screen',
    sectionName: 'games',
    loaderType: 'games',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500] pointer-events-none',
    component: GamesPage,
  },
  tv: {
    id: 'tv',
    key: 'tv-screen',
    sectionName: 'tv',
    loaderType: 'tv',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: NlTvPage,
  },
  cinema: {
    id: 'cinema',
    key: 'cinema-screen',
    sectionName: 'cinema',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500] pointer-events-none',
    component: MoviesPage,
  },
  anime: {
    id: 'anime',
    key: 'anime-screen',
    sectionName: 'anime',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: AnimePage,
  },
  cartoon: {
    id: 'cartoon',
    key: 'cartoon-screen',
    sectionName: 'cartoon',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: CartoonPage,
  },
  sharat: {
    id: 'sharat',
    key: 'sharat-screen',
    sectionName: 'sharat',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: SharatPage,
  },
  noir: {
    id: 'noir',
    key: 'noir-screen',
    sectionName: 'noir',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: NoirCinemaPage,
  },
  commercials: {
    id: 'commercials',
    key: 'commercials-screen',
    sectionName: 'commercials',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: NostalgiaCommercialsPage,
  },
  art: {
    id: 'art',
    key: 'art-screen',
    sectionName: 'art',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: ArtHubPage,
  },
  magazines: {
    id: 'magazines',
    key: 'magazines-screen',
    sectionName: 'magazines',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: MagazinesPage,
  },
  manga: {
    id: 'manga',
    key: 'manga-screen',
    sectionName: 'manga',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: MangaPage,
  },
  poetry: {
    id: 'poetry',
    key: 'poetry-screen',
    sectionName: 'poetry',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: PoetryPage,
  },
  quran: {
    id: 'quran',
    key: 'quran-screen',
    sectionName: 'quran',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: QuranPage,
  },
  retro: {
    id: 'retro',
    key: 'retro-screen',
    sectionName: 'retro',
    loaderType: 'retro',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: RetroWorldPage,
  },
  xp: {
    id: 'xp',
    key: 'xp-screen',
    sectionName: 'xp',
    loaderType: 'retro',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: WindowsXpPage,
  },
  music: {
    id: 'music',
    key: 'music-screen',
    sectionName: 'music',
    loaderType: 'retro',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: MusicPage,
  },
  musicBattle: {
    id: 'musicBattle',
    key: 'music-battle-screen',
    sectionName: 'musicBattle',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: LazyMusicBattlePage,
  },
  radio: {
    id: 'radio',
    key: 'radio-screen',
    sectionName: 'radio',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: RadioPage,
  },
  earth: {
    id: 'earth',
    key: 'earth-screen',
    sectionName: 'earth',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: EarthPage,
  },
  room: {
    id: 'room',
    key: 'room-screen',
    sectionName: 'room',
    loaderType: 'cinema',
    wrapperClassName: 'relative w-full min-h-screen min-h-[100dvh] z-[8500]',
    component: RoomPage,
  },
  accounts: {
    id: 'accounts',
    key: 'accounts-screen',
    sectionName: 'accounts',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: AccountsPage,
  },
  portrait: {
    id: 'portrait',
    key: 'portrait',
    sectionName: 'portrait',
    loaderType: 'retro',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: PortraitPage,
  },
  liquidGlass: {
    id: 'liquidGlass',
    key: 'liquid-glass-screen',
    sectionName: 'liquidGlass',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: LiquidGlassPortalPage,
  },
  sub: {
    id: 'sub',
    key: 'sub-screen',
    sectionName: 'sub',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: SubPage,
  },
  txtToAudio: {
    id: 'txtToAudio',
    key: 'txt-to-audio-screen',
    sectionName: 'txtToAudio',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: TxtToAudioPage,
  },
  bgRe: {
    id: 'bgRe',
    key: 'bg-re-screen',
    sectionName: 'bgRe',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: BgRePage,
  },
  aiImages: {
    id: 'aiImages',
    key: 'ai-images-screen',
    sectionName: 'aiImages',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: AiImagesPage,
  },
  photoLab: {
    id: 'photoLab',
    key: 'photo-lab-screen',
    sectionName: 'photoLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: PhotoLabPage,
  },
  chat: {
    id: 'chat',
    key: 'chat-screen',
    sectionName: 'chat',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: ChatPage,
  },
  videoLab: {
    id: 'videoLab',
    key: 'video-lab-screen',
    sectionName: 'videoLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: VideoLabPage,
  },
  audioLab: {
    id: 'audioLab',
    key: 'audio-lab-screen',
    sectionName: 'audioLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: AudioLabPage,
  },
  designLab: {
    id: 'designLab',
    key: 'design-lab-screen',
    sectionName: 'designLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: DesignLabPage,
  },
  motionLab: {
    id: 'motionLab',
    key: 'motion-lab-screen',
    sectionName: 'motionLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: MotionLabPage,
  },
  vectorLab: {
    id: 'vectorLab',
    key: 'vector-lab-screen',
    sectionName: 'vectorLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: VectorLabPage,
  },
  pdfLab: {
    id: 'pdfLab',
    key: 'pdf-lab-screen',
    sectionName: 'pdfLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: PdfLabPage,
  },
  deckLab: {
    id: 'deckLab',
    key: 'deck-lab-screen',
    sectionName: 'deckLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: DeckLabPage,
  },
  sheetLab: {
    id: 'sheetLab',
    key: 'sheet-lab-screen',
    sectionName: 'sheetLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: SheetLabPage,
  },
  wordLab: {
    id: 'wordLab',
    key: 'word-lab-screen',
    sectionName: 'wordLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: WordLabPage,
  },
  cadLab: {
    id: 'cadLab',
    key: 'cad-lab-screen',
    sectionName: 'cadLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: CadLabPage,
  },
  threeDLab: {
    id: 'threeDLab',
    key: '3d-lab-screen',
    sectionName: 'threeDLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: ThreeDLabPage,
  },
  converter: {
    id: 'converter',
    key: 'converter-screen',
    sectionName: 'converter',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: ConverterPage,
  },
  call: {
    id: 'call',
    key: 'call-screen',
    sectionName: 'call',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500] bg-[#2c281b]',
    component: CallPage,
  },
  aiVideo: {
    id: 'aiVideo',
    key: 'ai-video-screen',
    sectionName: 'aiVideo',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: AiVideoPage,
  },
  voiceCloning: {
    id: 'voiceCloning',
    key: 'voice-cloning-screen',
    sectionName: 'voiceCloning',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: VoiceCloningPage,
  },
  vocalRemover: {
    id: 'vocalRemover',
    key: 'vocal-remover-screen',
    sectionName: 'vocalRemover',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: VocalRemoverPage,
  },
  aiMusic: {
    id: 'aiMusic',
    key: 'ai-music-screen',
    sectionName: 'aiMusic',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: AiMusicPage,
  },
  aiStyleLab: {
    id: 'aiStyleLab',
    key: 'ai-style-lab-screen',
    sectionName: 'aiStyleLab',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: AiStyleLabPage,
  },
  admin: {
    id: 'admin',
    key: 'admin-command-center-screen',
    sectionName: 'admin',
    loaderType: 'cinema',
    wrapperClassName: 'fixed inset-0 w-full h-full z-[8500]',
    component: AdminCommandCenterPage,
  },
};
