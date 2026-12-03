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
  Clapperboard,
  SlidersHorizontal,
  LayoutTemplate,
  ArrowLeftRight,
  Phone,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { SwitcherDest } from "./notch.types";
import { buildNlUrl } from "../../utils/nlRouter";

export type PageKey =
  | "home"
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
  | "accounts"
  | "liquidGlass"
  | "books"
  | "magazines"
  | "poetry"
  | "audiobooks"
  | "albums"
  | "x"
  | "sub"
  | "txtToAudio"
  | "bgRe"
  | "aiImages"
  | "chat"
  | "vidEdit"
  | "audioEdit"
  | "design"
  | "converter"
  | "call";

// لكل صفحة أيقونة + لون مميّز → يتغير شكل الأورب المنكمش في كل صفحة.
export const PAGE_META: Record<PageKey, { icon: LucideIcon; accent: string }> = {
  home: { icon: Home, accent: "#7fd0ff" },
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
  accounts: { icon: Users, accent: "#8fe3ff" },
  liquidGlass: { icon: Globe, accent: "#7fd0ff" },
  books: { icon: BookOpen, accent: "#34d399" },
  magazines: { icon: Newspaper, accent: "#38bdf8" },
  poetry: { icon: Feather, accent: "#fbbf24" },
  audiobooks: { icon: Headphones, accent: "#c084fc" },
  albums: { icon: Disc, accent: "#fbbf24" },
  x: { icon: Sparkles, accent: "#60a5fa" },
  sub: { icon: Captions, accent: "#38bdf8" },
  txtToAudio: { icon: AudioWaveform, accent: "#a78bfa" },
  bgRe: { icon: Scissors, accent: "#e5e7eb" },
  aiImages: { icon: ImagePlus, accent: "#f5f5f5" },
  chat: { icon: MessageSquare, accent: "#ffffff" },
  vidEdit: { icon: Clapperboard, accent: "#ffffff" },
  audioEdit: { icon: SlidersHorizontal, accent: "#a3e635" },
  design: { icon: LayoutTemplate, accent: "#ffffff" },
  converter: { icon: ArrowLeftRight, accent: "#ffffff" },
  call: { icon: Phone, accent: "#111827" },
};

export interface BuildNotchDestinationsArgs {
  pageKey: PageKey;
  goHome: () => void;
  goto: (isActive: boolean, openFn: () => void, closeFn: () => void) => () => void;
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
  isPoetryOpen?: boolean;
  openPoetry?: () => void;
  closePoetry?: () => void;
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
  isVidEditOpen?: boolean;
  openVidEdit?: () => void;
  closeVidEdit?: () => void;
  isAudioEditOpen?: boolean;
  openAudioEdit?: () => void;
  closeAudioEdit?: () => void;
  isDesignOpen?: boolean;
  openDesign?: () => void;
  closeDesign?: () => void;
  isConverterOpen?: boolean;
  openConverter?: () => void;
  closeConverter?: () => void;
  isCallOpen?: boolean;
  openCall?: () => void;
  closeCall?: () => void;
}

export function buildNotchDestinations({
  pageKey,
  goHome,
  goto,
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
  isPoetryOpen = false,
  openPoetry = () => {},
  closePoetry = () => {},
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
  isVidEditOpen = false,
  openVidEdit = () => {},
  closeVidEdit = () => {},
  isAudioEditOpen = false,
  openAudioEdit = () => {},
  closeAudioEdit = () => {},
  isDesignOpen = false,
  openDesign = () => {},
  closeDesign = () => {},
  isConverterOpen = false,
  openConverter = () => {},
  closeConverter = () => {},
  isCallOpen = false,
  openCall = () => {},
  closeCall = () => {},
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
      id: "poetry",
      label: "الشعر",
      title: "الشعر · Arabic Poetry",
      href: buildNlUrl({ page: "poetry" }),
      icon: React.createElement(Feather, { size: 16 }),
      isActive: isPoetryOpen,
      onClick: goto(isPoetryOpen, openPoetry, closePoetry),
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
    {
      id: "vid-edit",
      label: "Vid Edit",
      title: "Vid Edit — Pro Web Video Editor",
      href: buildNlUrl({ page: "vidEdit" }),
      icon: React.createElement(Clapperboard, { size: 16 }),
      isActive: isVidEditOpen,
      onClick: goto(isVidEditOpen, openVidEdit, closeVidEdit),
    },
    {
      id: "audio-edit",
      label: "Audio Edit",
      title: "Audio Edit — Pro Audio Engineering & Effects Studio",
      href: buildNlUrl({ page: "audioEdit" }),
      icon: React.createElement(SlidersHorizontal, { size: 16 }),
      isActive: isAudioEditOpen,
      onClick: goto(isAudioEditOpen, openAudioEdit, closeAudioEdit),
    },
    {
      id: "design",
      label: "Design",
      title: "Design — Graphic Design, Presentations, CV & Stickers",
      href: buildNlUrl({ page: "design" }),
      icon: React.createElement(LayoutTemplate, { size: 16 }),
      isActive: isDesignOpen,
      onClick: goto(isDesignOpen, openDesign, closeDesign),
    },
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
  ];
}
