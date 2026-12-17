import React from "react";
import {
  Feather,
  Gamepad2,
  Film,
  Tv,
  Joystick,
  Monitor,
  AudioLines,
  Users,
  Home,
  Globe,
  BookOpen,
  Headphones,
  Disc,
  Sparkles,
  Palette,
  Newspaper,
  Captions,
  AudioWaveform,
  Scissors,
  ImagePlus,
  MessageSquare,
  SlidersHorizontal,
  ArrowLeftRight,
  Phone,
  Video,
  Mic,
  Music,
  Radio,
  Swords,
  Flame,
  PenTool,
  Compass,
  FileText,
  Presentation,
  Table2,
  FileType,
  Ruler,
  Box,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { SwitcherDest } from "./notch.types";
import { buildNlUrl } from "../../utils/nlRouter";
import { GodsEyeIcon } from "../../features/earth/components/GodsEyeIcon";
import {
  CRAFT_SUITE_APPS,
  type CraftSuitePageId,
} from "../../features/craftSuite/craftSuiteRegistry";

const CRAFT_ICON_BY_NAME: Record<string, LucideIcon> = {
  film: Film,
  "sliders-horizontal": SlidersHorizontal,
  "pen-tool": PenTool,
  sparkles: Sparkles,
  compass: Compass,
  "file-text": FileText,
  presentation: Presentation,
  "table-2": Table2,
  "file-type": FileType,
  ruler: Ruler,
  box: Box,
};

export type PageKey =
  | "home"
  | "earth"
  | "room"
  | "games"
  | "cinema"
  | "anime"
  | "cartoon"
  | "sharat"
  | "noir"
  | "commercials"
  | "art"
  | "tv"
  | "retro"
  | "xp"
  | "music"
  | "musicBattle"
  | "radio"
  | "accounts"
  | "liquidGlass"
  | "books"
  | "magazines"
  | "manga"
  | "poetry"
  | "quran"
  | "audiobooks"
  | "albums"
  | "x"
  | "sub"
  | "txtToAudio"
  | "bgRe"
  | "aiImages"
  | "chat"
  | CraftSuitePageId
  | "converter"
  | "call"
  | "aiVideo"
  | "voiceCloning"
  | "vocalRemover"
  | "aiMusic"
  | "aiStyleLab";

// لكل صفحة أيقونة + لون مميّز → يتغير شكل الأورب المنكمش في كل صفحة.
export const PAGE_META: Record<PageKey, { icon: LucideIcon; accent: string }> = {
  home: { icon: Home, accent: "#7fd0ff" },
  earth: { icon: Globe, accent: "#38bdf8" },
  room: { icon: Flame, accent: "#f59e0b" },
  games: { icon: Gamepad2, accent: "#8affc1" },
  cinema: { icon: Film, accent: "#ff9fc0" },
  anime: { icon: Sparkles, accent: "#f87171" },
  cartoon: { icon: Tv, accent: "#fbbf24" },
  sharat: { icon: Disc, accent: "#f59e0b" },
  noir: { icon: Film, accent: "#e2e8f0" },
  commercials: { icon: Tv, accent: "#fb923c" },
  art: { icon: Palette, accent: "#38bdf8" },
  tv: { icon: Tv, accent: "#9ec9ff" },
  retro: { icon: Joystick, accent: "#ffd27f" },
  xp: { icon: Monitor, accent: "#7fd0ff" },
  music: { icon: AudioLines, accent: "#c9a8ff" },
  musicBattle: { icon: Swords, accent: "#38bdf8" },
  radio: { icon: Radio, accent: "#38bdf8" },
  accounts: { icon: Users, accent: "#8fe3ff" },
  liquidGlass: { icon: Globe, accent: "#7fd0ff" },
  books: { icon: BookOpen, accent: "#34d399" },
  magazines: { icon: Newspaper, accent: "#38bdf8" },
  manga: { icon: BookOpen, accent: "#f59e0b" },
  poetry: { icon: Feather, accent: "#fbbf24" },
  quran: { icon: BookOpen, accent: "#d4af37" },
  audiobooks: { icon: Headphones, accent: "#c084fc" },
  albums: { icon: Disc, accent: "#fbbf24" },
  x: { icon: Sparkles, accent: "#60a5fa" },
  sub: { icon: Captions, accent: "#38bdf8" },
  txtToAudio: { icon: AudioWaveform, accent: "#a78bfa" },
  bgRe: { icon: Scissors, accent: "#e5e7eb" },
  aiImages: { icon: ImagePlus, accent: "#f5f5f5" },
  chat: { icon: MessageSquare, accent: "#ffffff" },
  ...(CRAFT_SUITE_APPS.reduce(
    (acc, app) => {
      acc[app.pageId] = {
        icon: CRAFT_ICON_BY_NAME[app.icon] ?? Sparkles,
        accent: app.accentHex,
      };
      return acc;
    },
    {} as Record<CraftSuitePageId, { icon: LucideIcon; accent: string }>,
  )),
  converter: { icon: ArrowLeftRight, accent: "#ffffff" },
  call: { icon: Phone, accent: "#111827" },
  aiVideo: { icon: Video, accent: "#818cf8" },
  voiceCloning: { icon: Mic, accent: "#e11d48" },
  vocalRemover: { icon: SlidersHorizontal, accent: "#008080" },
  aiMusic: { icon: Music, accent: "#10b981" },
  aiStyleLab: { icon: Sparkles, accent: "#f472b6" },
};

export interface BuildNotchDestinationsArgs {
  pageKey: PageKey;
  goHome: () => void;
  goto: (isActive: boolean, openFn: () => void, closeFn: () => void) => () => void;
  isEarthOpen?: boolean;
  openEarth?: () => void;
  closeEarth?: () => void;
  isRoomOpen?: boolean;
  openRoom?: () => void;
  closeRoom?: () => void;
  isGamesOpen: boolean;
  openGames: () => void;
  closeGames: () => void;
  isMoviesOpen: boolean;
  openMovies: () => void;
  closeMovies: () => void;
  isAnimeOpen?: boolean;
  openAnime?: () => void;
  closeAnime?: () => void;
  isCartoonOpen?: boolean;
  openCartoon?: () => void;
  closeCartoon?: () => void;
  isSharatOpen?: boolean;
  openSharat?: () => void;
  closeSharat?: () => void;
  isNoirOpen?: boolean;
  openNoir?: () => void;
  closeNoir?: () => void;
  isCommercialsOpen?: boolean;
  openCommercials?: () => void;
  closeCommercials?: () => void;
  isArtOpen?: boolean;
  openArt?: (tab?: "photos" | "drawings" | "avatars") => void;
  closeArt?: () => void;
  isMagazinesOpen?: boolean;
  openMagazines?: () => void;
  closeMagazines?: () => void;
  isMangaOpen?: boolean;
  openManga?: () => void;
  closeManga?: () => void;
  isPoetryOpen?: boolean;
  openPoetry?: () => void;
  closePoetry?: () => void;
  isQuranOpen?: boolean;
  openQuran?: () => void;
  closeQuran?: () => void;
  isTvOpen: boolean;
  openTv: () => void;
  closeTv: () => void;
  isRetroOpen: boolean;
  openRetro: () => void;
  closeRetro: () => void;
  isXpOpen: boolean;
  openXp: () => void;
  closeXp: () => void;
  isMusicOpen: boolean;
  openMusic: () => void;
  closeMusic: () => void;
  isMusicBattleOpen?: boolean;
  openMusicBattle?: () => void;
  closeMusicBattle?: () => void;
  isRadioOpen?: boolean;
  openRadio?: () => void;
  closeRadio?: () => void;
  isAccountsOpen: boolean;
  openAccounts: () => void;
  closeAccounts: () => void;
  isLiquidGlassOpen: boolean;
  liquidGlassMode: "orbs" | "video" | "sun" | "books" | "audiobooks";
  openLiquidGlass: (mode?: "orbs" | "video" | "sun" | "books" | "audiobooks") => void;
  closeLiquidGlass: () => void;
  isSubOpen?: boolean;
  openSub?: () => void;
  closeSub?: () => void;
  isTxtToAudioOpen?: boolean;
  openTxtToAudio?: () => void;
  closeTxtToAudio?: () => void;
  isBgReOpen?: boolean;
  openBgRe?: () => void;
  closeBgRe?: () => void;
  isAiImagesOpen?: boolean;
  openAiImages?: () => void;
  closeAiImages?: () => void;
  isChatOpen?: boolean;
  openChat?: () => void;
  closeChat?: () => void;
  isVideoLabOpen?: boolean;
  openVideoLab?: () => void;
  closeVideoLab?: () => void;
  isAudioLabOpen?: boolean;
  openAudioLab?: () => void;
  closeAudioLab?: () => void;
  isDesignLabOpen?: boolean;
  openDesignLab?: () => void;
  closeDesignLab?: () => void;
  isMotionLabOpen?: boolean;
  openMotionLab?: () => void;
  closeMotionLab?: () => void;
  isVectorLabOpen?: boolean;
  openVectorLab?: () => void;
  closeVectorLab?: () => void;
  isPdfLabOpen?: boolean;
  openPdfLab?: () => void;
  closePdfLab?: () => void;
  isDeckLabOpen?: boolean;
  openDeckLab?: () => void;
  closeDeckLab?: () => void;
  isSheetLabOpen?: boolean;
  openSheetLab?: () => void;
  closeSheetLab?: () => void;
  isWordLabOpen?: boolean;
  openWordLab?: () => void;
  closeWordLab?: () => void;
  isCadLabOpen?: boolean;
  openCadLab?: () => void;
  closeCadLab?: () => void;
  isThreeDLabOpen?: boolean;
  openThreeDLab?: () => void;
  closeThreeDLab?: () => void;
  isConverterOpen?: boolean;
  openConverter?: () => void;
  closeConverter?: () => void;
  isCallOpen?: boolean;
  openCall?: () => void;
  closeCall?: () => void;
  isAiVideoOpen?: boolean;
  openAiVideo?: () => void;
  closeAiVideo?: () => void;
  isVoiceCloningOpen?: boolean;
  openVoiceCloning?: () => void;
  closeVoiceCloning?: () => void;
  isVocalRemoverOpen?: boolean;
  openVocalRemover?: () => void;
  closeVocalRemover?: () => void;
  isAiMusicOpen?: boolean;
  openAiMusic?: () => void;
  closeAiMusic?: () => void;
  isAiStyleLabOpen?: boolean;
  openAiStyleLab?: () => void;
  closeAiStyleLab?: () => void;
}

export function buildNotchDestinations({
  pageKey,
  goHome,
  goto,
  isEarthOpen = false,
  openEarth = () => {},
  closeEarth = () => {},
  isRoomOpen = false,
  openRoom = () => {},
  closeRoom = () => {},
  isGamesOpen,
  openGames,
  closeGames,
  isMoviesOpen,
  openMovies,
  closeMovies,
  isAnimeOpen = false,
  openAnime = () => {},
  closeAnime = () => {},
  isCartoonOpen = false,
  openCartoon = () => {},
  closeCartoon = () => {},
  isSharatOpen = false,
  openSharat = () => {},
  closeSharat = () => {},
  isNoirOpen = false,
  openNoir = () => {},
  closeNoir = () => {},
  isCommercialsOpen = false,
  openCommercials = () => {},
  closeCommercials = () => {},
  isArtOpen = false,
  openArt = () => {},
  closeArt = () => {},
  isMagazinesOpen = false,
  openMagazines = () => {},
  closeMagazines = () => {},
  isMangaOpen = false,
  openManga = () => {},
  closeManga = () => {},
  isPoetryOpen = false,
  openPoetry = () => {},
  closePoetry = () => {},
  isQuranOpen = false,
  openQuran = () => {},
  closeQuran = () => {},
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
  isMusicBattleOpen = false,
  openMusicBattle = () => {},
  closeMusicBattle = () => {},
  isAccountsOpen,
  openAccounts,
  closeAccounts,
  isLiquidGlassOpen,
  liquidGlassMode,
  openLiquidGlass,
  closeLiquidGlass,
  isSubOpen = false,
  openSub = () => {},
  closeSub = () => {},
  isTxtToAudioOpen = false,
  openTxtToAudio = () => {},
  closeTxtToAudio = () => {},
  isBgReOpen = false,
  openBgRe = () => {},
  closeBgRe = () => {},
  isAiImagesOpen = false,
  openAiImages = () => {},
  closeAiImages = () => {},
  isChatOpen = false,
  openChat = () => {},
  closeChat = () => {},
  isVideoLabOpen = false,
  openVideoLab = () => {},
  closeVideoLab = () => {},
  isAudioLabOpen = false,
  openAudioLab = () => {},
  closeAudioLab = () => {},
  isDesignLabOpen = false,
  openDesignLab = () => {},
  closeDesignLab = () => {},
  isMotionLabOpen = false,
  openMotionLab = () => {},
  closeMotionLab = () => {},
  isVectorLabOpen = false,
  openVectorLab = () => {},
  closeVectorLab = () => {},
  isPdfLabOpen = false,
  openPdfLab = () => {},
  closePdfLab = () => {},
  isDeckLabOpen = false,
  openDeckLab = () => {},
  closeDeckLab = () => {},
  isSheetLabOpen = false,
  openSheetLab = () => {},
  closeSheetLab = () => {},
  isWordLabOpen = false,
  openWordLab = () => {},
  closeWordLab = () => {},
  isCadLabOpen = false,
  openCadLab = () => {},
  closeCadLab = () => {},
  isThreeDLabOpen = false,
  openThreeDLab = () => {},
  closeThreeDLab = () => {},
  isConverterOpen = false,
  openConverter = () => {},
  closeConverter = () => {},
  isCallOpen = false,
  openCall = () => {},
  closeCall = () => {},
  isAiVideoOpen = false,
  openAiVideo = () => {},
  closeAiVideo = () => {},
  isVoiceCloningOpen = false,
  openVoiceCloning = () => {},
  closeVoiceCloning = () => {},
  isVocalRemoverOpen = false,
  openVocalRemover = () => {},
  closeVocalRemover = () => {},
  isAiMusicOpen = false,
  openAiMusic = () => {},
  closeAiMusic = () => {},
  isAiStyleLabOpen = false,
  openAiStyleLab = () => {},
  closeAiStyleLab = () => {},
  isRadioOpen = false,
  openRadio = () => {},
  closeRadio = () => {},
}: BuildNotchDestinationsArgs): SwitcherDest[] {
  const openOrToggleLiquid = (
    targetMode: "orbs" | "video" | "sun" | "books" | "audiobooks",
  ) => {
    const active = isLiquidGlassOpen && liquidGlassMode === targetMode;
    return goto(
      active,
      () => openLiquidGlass(targetMode),
      closeLiquidGlass,
    )();
  };

  return [
    {
      id: "home",
      label: "Home",
      title: "Home",
      href: buildNlUrl({ page: "home" }),
      icon: React.createElement(Home, { size: 16 }),
      isActive: pageKey === "home",
      onClick: goHome,
    },
    {
      id: "earth",
      label: "عين الإله",
      title: "عين الإله — الكرة الأرضية ثلاثية الأبعاد والرادار الحي",
      href: buildNlUrl({ page: "earth" }),
      icon: React.createElement(GodsEyeIcon, { className: "h-4 w-4" }),
      isActive: isEarthOpen,
      onClick: goto(isEarthOpen, openEarth, closeEarth),
    },
    {
      id: "room",
      label: "Room",
      title: "Room — The Eternal Wall",
      href: buildNlUrl({ page: "room" }),
      icon: React.createElement(Flame, { size: 16 }),
      isActive: isRoomOpen,
      onClick: goto(isRoomOpen, openRoom, closeRoom),
    },
    {
      id: "games",
      label: "Games",
      title: "Games",
      href: buildNlUrl({ page: "games" }),
      icon: React.createElement(Gamepad2, { size: 16 }),
      isActive: isGamesOpen,
      onClick: goto(isGamesOpen, openGames, closeGames),
    },
    {
      id: "cinema",
      label: "Cinema",
      title: "Cinema & Movies",
      href: buildNlUrl({ page: "cinema", cinemaTab: "movies" }),
      icon: React.createElement(Film, { size: 16 }),
      isActive: isMoviesOpen,
      onClick: goto(isMoviesOpen, openMovies, closeMovies),
    },
    {
      id: "anime",
      label: "Anime",
      title: "Anime Sub & Dub",
      href: buildNlUrl({ page: "anime" }),
      icon: React.createElement(Sparkles, { size: 16 }),
      isActive: isAnimeOpen,
      onClick: goto(isAnimeOpen, openAnime, closeAnime),
    },
    {
      id: "cartoon",
      label: "Cartoon",
      title: "Spacetoon & Cartoon",
      href: buildNlUrl({ page: "cartoon" }),
      icon: React.createElement(Tv, { size: 16 }),
      isActive: isCartoonOpen,
      onClick: goto(isCartoonOpen, openCartoon, closeCartoon),
    },
    {
      id: "sharat",
      label: "Sharat",
      title: "Sharat (شارات)",
      href: buildNlUrl({ page: "sharat" }),
      icon: React.createElement(Disc, { size: 16 }),
      isActive: isSharatOpen,
      onClick: goto(isSharatOpen, openSharat, closeSharat),
    },
    {
      id: "noir",
      label: "Classic Noir",
      title: "Classic Noir & B&W Cinema",
      href: buildNlUrl({ page: "noir" }),
      icon: React.createElement(Film, { size: 16 }),
      isActive: isNoirOpen,
      onClick: goto(isNoirOpen, openNoir, closeNoir),
    },
    {
      id: "commercials",
      label: "Vintage Ads",
      title: "Vintage Ads & TV",
      href: buildNlUrl({ page: "commercials" }),
      icon: React.createElement(Tv, { size: 16 }),
      isActive: isCommercialsOpen,
      onClick: goto(isCommercialsOpen, openCommercials, closeCommercials),
    },
    {
      id: "tv",
      label: "TV",
      title: "TV & Live",
      href: buildNlUrl({ page: "tv" }),
      icon: React.createElement(Tv, { size: 16 }),
      isActive: isTvOpen,
      onClick: goto(isTvOpen, openTv, closeTv),
    },
    {
      id: "retro",
      label: "Retro",
      title: "Classic Games",
      href: buildNlUrl({ page: "retro" }),
      icon: React.createElement(Joystick, { size: 16 }),
      isActive: isRetroOpen,
      onClick: goto(isRetroOpen, openRetro, closeRetro),
    },
    {
      id: "xp",
      label: "Windows XP",
      title: "Windows Desktop",
      href: buildNlUrl({ page: "xp" }),
      icon: React.createElement(Monitor, { size: 16 }),
      isActive: isXpOpen,
      onClick: goto(isXpOpen, openXp, closeXp),
    },
    {
      id: "music",
      label: "Music",
      title: "Music Player",
      href: buildNlUrl({ page: "music" }),
      icon: React.createElement(AudioLines, { size: 16 }),
      isActive: isMusicOpen,
      onClick: goto(isMusicOpen, openMusic, closeMusic),
    },
    {
      id: "music-battle",
      label: "Music Battle",
      title: "NL Music Battle Arena — Audio Tournaments",
      href: buildNlUrl({ page: "musicBattle" }),
      icon: React.createElement(Swords, { size: 16 }),
      isActive: isMusicBattleOpen,
      onClick: goto(isMusicBattleOpen, openMusicBattle, closeMusicBattle),
    },
    {
      id: "radio",
      label: "Radio",
      title: "راديو العالم الحي — World Live Radio & Lo-Fi Hub",
      href: buildNlUrl({ page: "radio" }),
      icon: React.createElement(Radio, { size: 16 }),
      isActive: isRadioOpen,
      onClick: goto(isRadioOpen, openRadio, closeRadio),
    },
    {
      id: "accounts",
      label: "Accounts",
      title: "User Directory",
      href: buildNlUrl({ page: "accounts" }),
      icon: React.createElement(Users, { size: 16 }),
      isActive: isAccountsOpen,
      onClick: goto(isAccountsOpen, openAccounts, closeAccounts),
    },
    {
      id: "books",
      label: "Books",
      title: "Books Library",
      href: buildNlUrl({ page: "liquidGlass", liquidGlassMode: "books" }),
      icon: React.createElement(BookOpen, { size: 16 }),
      isActive: isLiquidGlassOpen && liquidGlassMode === "books",
      onClick: () => openOrToggleLiquid("books"),
    },
    {
      id: "magazines",
      label: "Magazines",
      title: "The Magazine Rack",
      href: buildNlUrl({ page: "magazines" }),
      icon: React.createElement(Newspaper, { size: 16 }),
      isActive: isMagazinesOpen,
      onClick: goto(isMagazinesOpen, openMagazines, closeMagazines),
    },
    {
      id: "manga",
      label: "Manga",
      title: "المانجا والويب-تون · Manga Library",
      href: buildNlUrl({ page: "manga" }),
      icon: React.createElement(BookOpen, { size: 16 }),
      isActive: isMangaOpen,
      onClick: goto(isMangaOpen, openManga, closeManga),
    },
    {
      id: "poetry",
      label: "الشعر",
      title: "الشعر · Arabic Poetry",
      href: buildNlUrl({ page: "poetry" }),
      icon: React.createElement(Feather, { size: 16 }),
      isActive: isPoetryOpen,
      onClick: goto(isPoetryOpen, openPoetry, closePoetry),
    },
    {
      id: "quran",
      label: "القرآن الكريم",
      title: "القرآن الكريم · المصحف الشريف",
      href: buildNlUrl({ page: "quran" }),
      icon: React.createElement(BookOpen, { size: 16 }),
      isActive: isQuranOpen,
      onClick: goto(isQuranOpen, openQuran, closeQuran),
    },
    {
      id: "art",
      label: "Art",
      title: "Art & Museums Hub",
      href: buildNlUrl({ page: "art", artTab: "photos" }),
      icon: React.createElement(Palette, { size: 16 }),
      isActive: isArtOpen,
      onClick: goto(isArtOpen, () => openArt("photos"), closeArt),
    },
    {
      id: "audiobooks",
      label: "Audio Books",
      title: "Audio Books",
      href: buildNlUrl({ page: "liquidGlass", liquidGlassMode: "audiobooks" }),
      icon: React.createElement(Headphones, { size: 16 }),
      isActive: isLiquidGlassOpen && liquidGlassMode === "audiobooks",
      onClick: () => openOrToggleLiquid("audiobooks"),
    },
    {
      id: "albums",
      label: "Albums",
      title: "Albums",
      href: buildNlUrl({ page: "liquidGlass", liquidGlassMode: "sun" }),
      icon: React.createElement(Disc, { size: 16 }),
      isActive: isLiquidGlassOpen && liquidGlassMode === "sun",
      onClick: () => openOrToggleLiquid("sun"),
    },
    {
      id: "x",
      label: "X",
      title: "X Stage",
      href: buildNlUrl({ page: "liquidGlass", liquidGlassMode: "video" }),
      icon: React.createElement(Sparkles, { size: 16 }),
      isActive: isLiquidGlassOpen && liquidGlassMode === "video",
      onClick: () => openOrToggleLiquid("video"),
    },
    {
      id: "sub",
      label: "Sub",
      title: "Sub — Subtitles & Forced Alignment",
      href: buildNlUrl({ page: "sub" }),
      icon: React.createElement(Captions, { size: 16 }),
      isActive: isSubOpen,
      onClick: goto(isSubOpen, openSub, closeSub),
    },
    {
      id: "txt-to-audio",
      label: "Txt to Audio",
      title: "Txt to Audio — Studio Voice Synthesis",
      href: buildNlUrl({ page: "txtToAudio" }),
      icon: React.createElement(AudioWaveform, { size: 16 }),
      isActive: isTxtToAudioOpen,
      onClick: goto(isTxtToAudioOpen, openTxtToAudio, closeTxtToAudio),
    },
    {
      id: "bg-re",
      label: "BG RE",
      title: "BG RE — AI Background Remover & Photo Studio",
      href: buildNlUrl({ page: "bgRe" }),
      icon: React.createElement(Scissors, { size: 16 }),
      isActive: isBgReOpen,
      onClick: goto(isBgReOpen, openBgRe, closeBgRe),
    },
    {
      id: "ai-images",
      label: "AI Images",
      title: "AI Images — Creative Image Generation & Editing Studio",
      href: buildNlUrl({ page: "aiImages" }),
      icon: React.createElement(ImagePlus, { size: 16 }),
      isActive: isAiImagesOpen,
      onClick: goto(isAiImagesOpen, openAiImages, closeAiImages),
    },
    {
      id: "chat",
      label: "Chat",
      title: "Chat — Multi-Model AI Studio",
      href: buildNlUrl({ page: "chat" }),
      icon: React.createElement(MessageSquare, { size: 16 }),
      isActive: isChatOpen,
      onClick: goto(isChatOpen, openChat, closeChat),
    },
    ...(() => {
      const craftStateById: Record<
        CraftSuitePageId,
        { isOpen: boolean; open: () => void; close: () => void }
      > = {
        videoLab: { isOpen: isVideoLabOpen, open: openVideoLab, close: closeVideoLab },
        audioLab: { isOpen: isAudioLabOpen, open: openAudioLab, close: closeAudioLab },
        designLab: { isOpen: isDesignLabOpen, open: openDesignLab, close: closeDesignLab },
        motionLab: { isOpen: isMotionLabOpen, open: openMotionLab, close: closeMotionLab },
        vectorLab: { isOpen: isVectorLabOpen, open: openVectorLab, close: closeVectorLab },
        pdfLab: { isOpen: isPdfLabOpen, open: openPdfLab, close: closePdfLab },
        deckLab: { isOpen: isDeckLabOpen, open: openDeckLab, close: closeDeckLab },
        sheetLab: { isOpen: isSheetLabOpen, open: openSheetLab, close: closeSheetLab },
        wordLab: { isOpen: isWordLabOpen, open: openWordLab, close: closeWordLab },
        cadLab: { isOpen: isCadLabOpen, open: openCadLab, close: closeCadLab },
        threeDLab: { isOpen: isThreeDLabOpen, open: openThreeDLab, close: closeThreeDLab },
      };
      return CRAFT_SUITE_APPS.map((app): SwitcherDest => {
        const state = craftStateById[app.pageId];
        const IconComp = CRAFT_ICON_BY_NAME[app.icon] ?? Sparkles;
        return {
          id: app.slug,
          label: app.label,
          title: `${app.label} — ${app.subtitle}`,
          href: buildNlUrl({ page: app.pageId }),
          icon: React.createElement(IconComp, { size: 16 }),
          isActive: state.isOpen,
          onClick: goto(state.isOpen, state.open, state.close),
        };
      });
    })(),
    {
      id: "converter",
      label: "Converter",
      title: "Converter — Universal File & Media Converter",
      href: buildNlUrl({ page: "converter" }),
      icon: React.createElement(ArrowLeftRight, { size: 16 }),
      isActive: isConverterOpen,
      onClick: goto(isConverterOpen, openConverter, closeConverter),
    },
    {
      id: "call",
      label: "Call",
      title: "Call — Real-Time Voice & Video",
      href: buildNlUrl({ page: "call" }),
      icon: React.createElement(Phone, { size: 16 }),
      isActive: isCallOpen,
      onClick: goto(isCallOpen, openCall, closeCall),
    },
    {
      id: "ai-video",
      label: "AI Video",
      title: "AI Video — Generative Video, Lip-Sync & Character Motion Studio",
      href: buildNlUrl({ page: "aiVideo" }),
      icon: React.createElement(Video, { size: 16 }),
      isActive: isAiVideoOpen,
      onClick: goto(isAiVideoOpen, openAiVideo, closeAiVideo),
    },
    {
      id: "voice-cloning",
      label: "Voice Cloning",
      title: "Voice Cloning — Zero-Shot Neural Voice Cloning & Character Profiles",
      href: buildNlUrl({ page: "voiceCloning" }),
      icon: React.createElement(Mic, { size: 16 }),
      isActive: isVoiceCloningOpen,
      onClick: goto(isVoiceCloningOpen, openVoiceCloning, closeVoiceCloning),
    },
    {
      id: "vocal-remover",
      label: "Vocal Remover",
      title: "Vocal Remover — Retro Win95 AI Vocal Separator, Stems & Audio Enhancer",
      href: buildNlUrl({ page: "vocalRemover" }),
      icon: React.createElement(SlidersHorizontal, { size: 16 }),
      isActive: isVocalRemoverOpen,
      onClick: goto(isVocalRemoverOpen, openVocalRemover, closeVocalRemover),
    },
    {
      id: "ai-music",
      label: "AI Music",
      title: "AI Music — Generative Songwriting, Singing & Stem Studio",
      href: buildNlUrl({ page: "aiMusic" }),
      icon: React.createElement(Music, { size: 16 }),
      isActive: isAiMusicOpen,
      onClick: goto(isAiMusicOpen, openAiMusic, closeAiMusic),
    },
    {
      id: "ai-style-lab",
      label: "AI Style Lab",
      title: "AI Style, Face & Fashion Lab — Face Swap, Virtual Try-On, Hair & Character Sheets",
      href: buildNlUrl({ page: "aiStyleLab" }),
      icon: React.createElement(Sparkles, { size: 16 }),
      isActive: isAiStyleLabOpen,
      onClick: goto(isAiStyleLabOpen, openAiStyleLab, closeAiStyleLab),
    },
  ];
}

export type NotchCategoryId = 'all' | 'watch' | 'listen' | 'studio';

export const NOTCH_CATEGORIES: readonly { id: NotchCategoryId; label: string }[] = [
  { id: 'all', label: 'All (48)' },
  { id: 'watch', label: 'Watch' },
  { id: 'listen', label: 'Listen' },
  { id: 'studio', label: 'AI Studio' },
] as const;

export interface NotchVisualMeta {
  /** Exact icon key matching src/components/launcher/icons/AnimatedIcon.tsx */
  animatedIcon: string;
  accent: string;
  g1: string;
  g2: string;
  cat: Exclude<NotchCategoryId, 'all'>;
}

export const NOTCH_VISUAL_META: Record<PageKey, NotchVisualMeta> = {
  home:        { animatedIcon: 'home',                accent: '#64d2ff', g1: '#2563eb', g2: '#64d2ff', cat: 'watch'  },
  earth:       { animatedIcon: 'gods-eye',            accent: '#38bdf8', g1: '#0284c7', g2: '#22d3ee', cat: 'watch'  },
  room:        { animatedIcon: 'flame',               accent: '#f59e0b', g1: '#f59e0b', g2: '#fde68a', cat: 'listen' },
  games:       { animatedIcon: 'joystick',            accent: '#30d158', g1: '#22c55e', g2: '#a3e635', cat: 'watch'  },
  cinema:      { animatedIcon: 'popcorn',             accent: '#ff375f', g1: '#ff2d55', g2: '#ff7a2f', cat: 'watch'  },
  anime:       { animatedIcon: 'flame',               accent: '#ff453a', g1: '#ff3b30', g2: '#ff9f0a', cat: 'watch'  },
  cartoon:     { animatedIcon: 'smile',               accent: '#ffd60a', g1: '#c8ff2e', g2: '#7c3aed', cat: 'watch'  },
  sharat:      { animatedIcon: 'disc-3',              accent: '#ff9f0a', g1: '#f97316', g2: '#ec4899', cat: 'listen' },
  noir:        { animatedIcon: 'contrast',            accent: '#e5e5ea', g1: '#64748b', g2: '#cbd5e1', cat: 'watch'  },
  commercials: { animatedIcon: 'radio',               accent: '#ff9f0a', g1: '#fb923c', g2: '#facc15', cat: 'watch'  },
  tv:          { animatedIcon: 'tv',                  accent: '#0a84ff', g1: '#1d4ed8', g2: '#38bdf8', cat: 'watch'  },
  retro:       { animatedIcon: 'cassette-tape',       accent: '#ffd60a', g1: '#eab308', g2: '#f43f5e', cat: 'watch'  },
  xp:          { animatedIcon: 'monitor',             accent: '#64d2ff', g1: '#0ea5e9', g2: '#22c55e', cat: 'watch'  },
  music:       { animatedIcon: 'music',               accent: '#bf5af2', g1: '#ec4899', g2: '#8b5cf6', cat: 'listen' },
  musicBattle: { animatedIcon: 'swords',              accent: '#38bdf8', g1: '#0284c7', g2: '#7c4dff', cat: 'listen' },
  radio:       { animatedIcon: 'radio',               accent: '#38bdf8', g1: '#0284c7', g2: '#38bdf8', cat: 'listen' },
  accounts:    { animatedIcon: 'users',               accent: '#5ac8fa', g1: '#06b6d4', g2: '#3b82f6', cat: 'studio' },
  liquidGlass: { animatedIcon: 'sparkles',            accent: '#64d2ff', g1: '#2563eb', g2: '#a855f7', cat: 'watch'  },
  books:       { animatedIcon: 'book-open',           accent: '#30d158', g1: '#10b981', g2: '#34d399', cat: 'listen' },
  magazines:   { animatedIcon: 'newspaper',           accent: '#38bdf8', g1: '#0284c7', g2: '#818cf8', cat: 'listen' },
  manga:       { animatedIcon: 'book-open',           accent: '#f59e0b', g1: '#f59e0b', g2: '#ec4899', cat: 'listen' },
  poetry:      { animatedIcon: 'feather',             accent: '#ffd60a', g1: '#d97706', g2: '#fde047', cat: 'listen' },
  quran:       { animatedIcon: 'book-open',           accent: '#d4af37', g1: '#0f4733', g2: '#d4af37', cat: 'listen' },
  art:         { animatedIcon: 'palette',             accent: '#64d2ff', g1: '#38bdf8', g2: '#f472b6', cat: 'listen' },
  audiobooks:  { animatedIcon: 'headphones',          accent: '#bf5af2', g1: '#9333ea', g2: '#f472b6', cat: 'listen' },
  albums:      { animatedIcon: 'disc-3',              accent: '#ff9f0a', g1: '#ea580c', g2: '#fbbf24', cat: 'listen' },
  x:           { animatedIcon: 'sparkles',            accent: '#0a84ff', g1: '#2563eb', g2: '#a855f7', cat: 'watch'  },
  sub:         { animatedIcon: 'captions',            accent: '#64d2ff', g1: '#06b6d4', g2: '#6366f1', cat: 'studio' },
  txtToAudio:  { animatedIcon: 'audio-lines',         accent: '#bf5af2', g1: '#a855f7', g2: '#38bdf8', cat: 'studio' },
  bgRe:        { animatedIcon: 'scissors',            accent: '#e5e5ea', g1: '#475569', g2: '#94a3b8', cat: 'studio' },
  aiImages:    { animatedIcon: 'image',               accent: '#f472b6', g1: '#ec4899', g2: '#38bdf8', cat: 'studio' },
  chat:        { animatedIcon: 'message-square-text', accent: '#64d2ff', g1: '#3b82f6', g2: '#2dd4bf', cat: 'studio' },
  ...(CRAFT_SUITE_APPS.reduce(
    (acc, app) => {
      acc[app.pageId] = {
        animatedIcon: app.icon,
        accent: app.accentHex,
        g1: app.accentHex,
        g2: '#38bdf8',
        cat: 'studio',
      };
      return acc;
    },
    {} as Record<CraftSuitePageId, NotchVisualMeta>,
  )),
  converter:   { animatedIcon: 'arrow-left-right',    accent: '#38bdf8', g1: '#0ea5e9', g2: '#a855f7', cat: 'studio' },
  call:         { animatedIcon: 'phone-call',          accent: '#30d158', g1: '#16a34a', g2: '#4ade80', cat: 'studio' },
  aiVideo:      { animatedIcon: 'film',                accent: '#818cf8', g1: '#6366f1', g2: '#22d3ee', cat: 'studio' },
  voiceCloning: { animatedIcon: 'audio-lines',         accent: '#e11d48', g1: '#e11d48', g2: '#9f1239', cat: 'studio' },
  vocalRemover: { animatedIcon: 'audio-lines',         accent: '#008080', g1: '#000080', g2: '#1084d0', cat: 'studio' },
  aiMusic:      { animatedIcon: 'music',               accent: '#10b981', g1: '#10b981', g2: '#f59e0b', cat: 'studio' },
  aiStyleLab:   { animatedIcon: 'sparkles',            accent: '#f472b6', g1: '#f472b6', g2: '#f59e0b', cat: 'studio' },
};

const DEST_ID_TO_PAGE_KEY: Record<string, PageKey> = {
  'txt-to-audio': 'txtToAudio',
  'bg-re': 'bgRe',
  'ai-images': 'aiImages',
  ...(CRAFT_SUITE_APPS.reduce(
    (acc, app) => {
      acc[app.slug] = app.pageId;
      return acc;
    },
    {} as Record<string, PageKey>,
  )),
  'ai-video': 'aiVideo',
  'voice-cloning': 'voiceCloning',
  'vocal-remover': 'vocalRemover',
  'ai-music': 'aiMusic',
  'ai-style-lab': 'aiStyleLab',
  'music-battle': 'musicBattle',
};

export function getNotchVisualMeta(destIdOrPageKey: string): NotchVisualMeta {
  const key = (DEST_ID_TO_PAGE_KEY[destIdOrPageKey] ?? destIdOrPageKey) as PageKey;
  return NOTCH_VISUAL_META[key] ?? NOTCH_VISUAL_META.home;
}

