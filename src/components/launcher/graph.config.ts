// src/components/launcher/graph.config.ts
// Data-driven model for the radial branching launcher (glass mind-map).
// Every node renders as a WIDE GLASS PILL (icon chip + label) that hugs its
// text — never a window/box card. Children fan out from their parent on tap,
// connected by curved glass rays.
//
// Icon values:
//   - A full URL  -> rendered as <img> (frutiger-aero CDN glass icons).
//   - 'lucide:xxx' -> rendered as a lucide-react glyph fallback.

import {
  CRAFT_SUITE_APPS,
  type CraftSuiteOpenHandler,
} from "../../features/craftSuite/craftSuiteRegistry";
import { buildNlUrl } from "../../utils/nlRouter";

export type OpenHandler =
  | "openMusic"
  | "openMusicBattle"
  | "openRadio"
  | "openEarth"
  | "openRoom"
  | "openMovies"
  | "openTv"
  | "openAnime"
  | "openCartoon"
  | "openSharat"
  | "openNoir"
  | "openCommercials"
  | "openXp"
  | "openRetro"
  | "openGames"
  | "openAccounts"
  | "openLiquidBooks"
  | "openLiquidAudiobooks"
  | "openLiquidAlbums"
  | "openLiquidX"
  | "openArtPhotos"
  | "openArtDrawings"
  | "openArtAvatars"
  | "openMagazines"
  | "openManga"
  | "openPoetry"
  | "openQuran"
  | "openSub"
  | "openTxtToAudio"
  | "openBgRe"
  | "openAiImages"
  | "openPhotoLab"
  | "openChat"
  | CraftSuiteOpenHandler
  | "openConverter"
  | "openCall"
  | "openAiVideo"
  | "openVoiceCloning"
  | "openVocalRemover"
  | "openAiMusic"
  | "openAiStyleLab";

export type NodeAction =
  | { kind: "open"; handler: OpenHandler } // full-screen page (genie transition)
  | { kind: "home" } // enter main Home page (default midnight theme)
  | { kind: "branch" }; // expandable only (no direct navigation)

export function getUrlForOpenHandler(handler: OpenHandler): string {
  switch (handler) {
    case "openMusic":
      return buildNlUrl({ page: "music" });
    case "openMusicBattle":
      return buildNlUrl({ page: "musicBattle" });
    case "openRadio":
      return buildNlUrl({ page: "radio" });
    case "openEarth":
      return buildNlUrl({ page: "earth" });
    case "openRoom":
      return buildNlUrl({ page: "room" });
    case "openMovies":
      return buildNlUrl({ page: "cinema", cinemaTab: "movies" });
    case "openTv":
      return buildNlUrl({ page: "tv" });
    case "openAnime":
      return buildNlUrl({ page: "anime" });
    case "openCartoon":
      return buildNlUrl({ page: "cartoon" });
    case "openSharat":
      return buildNlUrl({ page: "sharat" });
    case "openNoir":
      return buildNlUrl({ page: "noir" });
    case "openCommercials":
      return buildNlUrl({ page: "commercials" });
    case "openXp":
      return buildNlUrl({ page: "xp" });
    case "openRetro":
      return buildNlUrl({ page: "retro" });
    case "openGames":
      return buildNlUrl({ page: "games" });
    case "openAccounts":
      return buildNlUrl({ page: "accounts" });
    case "openLiquidBooks":
      return buildNlUrl({ page: "liquidGlass", liquidGlassMode: "books" });
    case "openLiquidAudiobooks":
      return buildNlUrl({ page: "liquidGlass", liquidGlassMode: "audiobooks" });
    case "openLiquidAlbums":
      return buildNlUrl({ page: "liquidGlass", liquidGlassMode: "sun" });
    case "openLiquidX":
      return buildNlUrl({ page: "liquidGlass", liquidGlassMode: "video" });
    case "openArtPhotos":
      return buildNlUrl({ page: "art", artTab: "photos" });
    case "openArtDrawings":
      return buildNlUrl({ page: "art", artTab: "drawings" });
    case "openArtAvatars":
      return buildNlUrl({ page: "art", artTab: "avatars" });
    case "openMagazines":
      return buildNlUrl({ page: "magazines" });
    case "openManga":
      return buildNlUrl({ page: "manga" });
    case "openPoetry":
      return buildNlUrl({ page: "poetry" });
    case "openQuran":
      return buildNlUrl({ page: "quran" });
    case "openSub":
      return buildNlUrl({ page: "sub" });
    case "openTxtToAudio":
      return buildNlUrl({ page: "txtToAudio" });
    case "openBgRe":
      return buildNlUrl({ page: "bgRe" });
    case "openAiImages":
      return buildNlUrl({ page: "aiImages" });
    case "openPhotoLab":
      return buildNlUrl({ page: "photoLab" });
    case "openChat":
      return buildNlUrl({ page: "chat" });
    case "openVideoLab":
      return buildNlUrl({ page: "videoLab" });
    case "openAudioLab":
      return buildNlUrl({ page: "audioLab" });
    case "openDesignLab":
      return buildNlUrl({ page: "designLab" });
    case "openMotionLab":
      return buildNlUrl({ page: "motionLab" });
    case "openVectorLab":
      return buildNlUrl({ page: "vectorLab" });
    case "openPdfLab":
      return buildNlUrl({ page: "pdfLab" });
    case "openDeckLab":
      return buildNlUrl({ page: "deckLab" });
    case "openSheetLab":
      return buildNlUrl({ page: "sheetLab" });
    case "openWordLab":
      return buildNlUrl({ page: "wordLab" });
    case "openCadLab":
      return buildNlUrl({ page: "cadLab" });
    case "openThreeDLab":
      return buildNlUrl({ page: "threeDLab" });
    case "openConverter":
      return buildNlUrl({ page: "converter" });
    case "openCall":
      return buildNlUrl({ page: "call" });
    case "openAiVideo":
      return buildNlUrl({ page: "aiVideo" });
    case "openVoiceCloning":
      return buildNlUrl({ page: "voiceCloning" });
    case "openVocalRemover":
      return buildNlUrl({ page: "vocalRemover" });
    case "openAiMusic":
      return buildNlUrl({ page: "aiMusic" });
    case "openAiStyleLab":
      return buildNlUrl({ page: "aiStyleLab" });
  }
}

export function getUrlForNodeAction(action: NodeAction): string | null {
  if (action.kind === "open") return getUrlForOpenHandler(action.handler);
  if (action.kind === "home") {
    return buildNlUrl({ page: "home" });
  }
  return null;
}

export interface GraphNode {
  id: string;
  label: string;
  /** Full URL (desktop glass icon) OR 'lucide:<name>' fallback. */
  icon: string;
  /** Optional lightweight mobile WebP icon (64x64) used on viewports <= 767px. */
  iconMobile?: string;
  /** Optional lightweight muted MP4 video used as the capsule's ambient glass background. */
  bgVideo?: string;
  action: NodeAction;
  /** Only shown on root pills. */
  tagline?: string;
  /** Optional visual tint for the pill (e.g. the default 'midnight' skin). */
  tint?: "midnight";
  children?: GraphNode[];
}

const CDN = "https://noureddinelmobaraki-web.github.io/nl-audio-cdn";

export const ROOTS: GraphNode[] = [
  {
    id: "home",
    label: "Home",
    tagline: "Main Home",
    icon: "lucide:home",
    tint: "midnight",
    action: { kind: "home" },
  },
  {
    id: "ent",
    label: "Entertainment",
    tagline: "Watch, Listen, Read & Play",
    icon: `${CDN}/ico/Entertainment.png`,
    action: { kind: "branch" },
    children: [
      {
        id: "listen",
        label: "Listen",
        icon: `${CDN}/desktop/listen.webp`,
        iconMobile: `${CDN}/mobile/listen.webp`,
        bgVideo: `${CDN}/video/listen.mp4`,
        action: { kind: "branch" },
        children: [
          {
            id: "music",
            label: "NL Music",
            icon: `${CDN}/desktop/nl-music.webp`,
            iconMobile: `${CDN}/mobile/nl-music.webp`,
            bgVideo: `${CDN}/video/nl-music.mp4`,
            action: { kind: "open", handler: "openMusic" },
          },
          {
            id: "music-battle",
            label: "Music Battle",
            icon: "lucide:swords",
            action: { kind: "open", handler: "openMusicBattle" },
          },
          {
            id: "radio",
            label: "Live Radio",
            icon: "lucide:radio",
            action: { kind: "open", handler: "openRadio" },
          },
          {
            id: "og-albums",
            label: "OG ALBUMS",
            icon: `${CDN}/desktop/og-albums.webp`,
            iconMobile: `${CDN}/mobile/og-albums.webp`,
            bgVideo: `${CDN}/video/og-albums.mp4`,
            action: { kind: "open", handler: "openLiquidAlbums" },
          },
          {
            id: "audiobooks",
            label: "Audio Books",
            icon: `${CDN}/desktop/audiobooks.webp`,
            iconMobile: `${CDN}/mobile/audiobooks.webp`,
            bgVideo: `${CDN}/video/audiobooks.mp4`,
            action: { kind: "open", handler: "openLiquidAudiobooks" },
          },
        ],
      },
      {
        id: "read",
        label: "Read",
        icon: "lucide:book-open",
        action: { kind: "branch" },
        children: [
          {
            id: "books",
            label: "Books",
            icon: `${CDN}/desktop/books.webp`,
            iconMobile: `${CDN}/mobile/books.webp`,
            bgVideo: `${CDN}/video/books.mp4`,
            action: { kind: "open", handler: "openLiquidBooks" },
          },
          {
            id: "magazines",
            label: "Magazines",
            icon: `${CDN}/desktop/magazines.webp`,
            iconMobile: `${CDN}/mobile/magazines.webp`,
            bgVideo: `${CDN}/video/magazines.mp4`,
            action: { kind: "open", handler: "openMagazines" },
          },
          {
            id: "manga",
            label: "Manga",
            icon: "lucide:book-open",
            action: { kind: "open", handler: "openManga" },
          },
          {
            id: "poetry",
            label: "الشعر",
            icon: "lucide:feather",
            action: { kind: "open", handler: "openPoetry" },
          },
          {
            id: "quran",
            label: "القرآن الكريم",
            icon: "lucide:book-open",
            action: { kind: "open", handler: "openQuran" },
          },
          {
            id: "audiobooks",
            label: "Audio Books",
            icon: `${CDN}/desktop/audiobooks.webp`,
            iconMobile: `${CDN}/mobile/audiobooks.webp`,
            bgVideo: `${CDN}/video/audiobooks.mp4`,
            action: { kind: "open", handler: "openLiquidAudiobooks" },
          },
          {
            id: "art",
            label: "Photos & Museums",
            icon: `${CDN}/desktop/photos-museums.webp`,
            iconMobile: `${CDN}/mobile/photos-museums.webp`,
            bgVideo: `${CDN}/video/photos-museums.mp4`,
            action: { kind: "open", handler: "openArtPhotos" },
          },
        ],
      },
      {
        id: "watch",
        label: "Watch",
        icon: `${CDN}/desktop/watch.webp`,
        iconMobile: `${CDN}/mobile/watch.webp`,
        bgVideo: `${CDN}/video/watch.mp4`,
        action: { kind: "branch" },
        children: [
          {
            id: "movies",
            label: "Movies & Series",
            icon: `${CDN}/desktop/movies-series.webp`,
            iconMobile: `${CDN}/mobile/movies-series.webp`,
            bgVideo: `${CDN}/video/movies-series.mp4`,
            action: { kind: "open", handler: "openMovies" },
          },
          {
            id: "anime",
            label: "Anime",
            icon: `${CDN}/desktop/anime.webp`,
            iconMobile: `${CDN}/mobile/anime.webp`,
            bgVideo: `${CDN}/video/anime.mp4`,
            action: { kind: "open", handler: "openAnime" },
          },
          {
            id: "cartoon",
            label: "Cartoon",
            icon: `${CDN}/desktop/cartoon.webp`,
            iconMobile: `${CDN}/mobile/cartoon.webp`,
            bgVideo: `${CDN}/video/cartoon.mp4`,
            action: { kind: "open", handler: "openCartoon" },
          },
          {
            id: "sharat",
            label: "Sharat",
            icon: "lucide:disc-3",
            action: { kind: "open", handler: "openSharat" },
          },
          {
            id: "tv",
            label: "NL TV",
            icon: `${CDN}/ico/NL%20TV.ico`,
            action: { kind: "open", handler: "openTv" },
          },
          {
            id: "x-video",
            label: "X",
            icon: `${CDN}/X.webp`,
            action: { kind: "open", handler: "openLiquidX" },
          },
        ],
      },
      {
        id: "play",
        label: "Play",
        icon: "lucide:gamepad-2",
        action: { kind: "branch" },
        children: [
          {
            id: "games",
            label: "Games",
            icon: `${CDN}/ico/Games.png`,
            action: { kind: "open", handler: "openGames" },
          },
        ],
      },
      {
        id: "tools",
        label: "Tools",
        icon: "lucide:wrench",
        action: { kind: "branch" },
        children: [
          {
            id: "sub",
            label: "Sub",
            icon: "lucide:captions",
            action: { kind: "open", handler: "openSub" },
          },
          {
            id: "txt-to-audio",
            label: "Txt to Audio",
            icon: "lucide:audio-waveform",
            action: { kind: "open", handler: "openTxtToAudio" },
          },
          {
            id: "bg-re",
            label: "BG RE",
            icon: "lucide:scissors",
            action: { kind: "open", handler: "openBgRe" },
          },
          {
            id: "ai-images",
            label: "AI Images",
            icon: "lucide:image-plus",
            action: { kind: "open", handler: "openAiImages" },
          },
          {
            id: "photo-lab",
            label: "PhotoLab",
            icon: "lucide:layers",
            action: { kind: "open", handler: "openPhotoLab" },
          },
          {
            id: "chat",
            label: "Chat",
            icon: "lucide:message-square",
            action: { kind: "open", handler: "openChat" },
          },
          ...CRAFT_SUITE_APPS.map((app): GraphNode => ({
            id: app.slug,
            label: app.label,
            icon: `lucide:${app.icon}`,
            action: { kind: "open", handler: app.openHandler },
          })),
          {
            id: "converter",
            label: "Converter",
            icon: "lucide:arrow-left-right",
            action: { kind: "open", handler: "openConverter" },
          },
          {
            id: "call",
            label: "Call",
            icon: "lucide:phone",
            action: { kind: "open", handler: "openCall" },
          },
          {
            id: "ai-video",
            label: "AI Video",
            icon: "lucide:video",
            action: { kind: "open", handler: "openAiVideo" },
          },
          {
            id: "voice-cloning",
            label: "Voice Cloning",
            icon: "lucide:mic",
            action: { kind: "open", handler: "openVoiceCloning" },
          },
          {
            id: "vocal-remover",
            label: "Vocal Remover",
            icon: "lucide:sliders-horizontal",
            action: { kind: "open", handler: "openVocalRemover" },
          },
          {
            id: "ai-music",
            label: "AI Music",
            icon: "lucide:music",
            action: { kind: "open", handler: "openAiMusic" },
          },
          {
            id: "ai-style-lab",
            label: "AI Style Lab",
            icon: "lucide:sparkles",
            action: { kind: "open", handler: "openAiStyleLab" },
          },
        ],
      },
    ],
  },
  {
    id: "nos",
    label: "Nostalgia",
    tagline: "The old web, remembered",
    icon: `${CDN}/ico/Nostalgia.png`,
    action: { kind: "branch" },
    children: [
      {
        id: "xp",
        label: "Windows XP",
        icon: `${CDN}/ico/XP.ico`,
        action: { kind: "open", handler: "openXp" },
      },
      {
        id: "retro",
        label: "Retro",
        icon: `${CDN}/ico/Retro.png`,
        action: { kind: "open", handler: "openRetro" },
      },
      {
        id: "noir",
        label: "Classic Noir & B&W",
        icon: "lucide:film",
        action: { kind: "open", handler: "openNoir" },
      },
      {
        id: "commercials",
        label: "Vintage Ads & TV",
        icon: "lucide:tv",
        action: { kind: "open", handler: "openCommercials" },
      },
    ],
  },
];
