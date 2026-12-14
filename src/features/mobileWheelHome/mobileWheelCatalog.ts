import type { OpenHandler } from '../../components/launcher/graph.config';
import { CRAFT_SUITE_APPS } from '../craftSuite/craftSuiteRegistry';

export interface MobileWheelItem {
  id: string;
  label: string;
  sub: string;
  icon: string;
  handler: OpenHandler;
  route: string;
}

export type MobileWheelLayoutBlock =
  | { kind: 'single'; id: string; span2?: boolean }
  | { kind: 'group'; title: string; ids: readonly [string, string] };

export interface MobileWheelSlice {
  id: string;
  title: string;
  tagline: string;
  code: string;
  icon: string;
  items: readonly MobileWheelItem[];
  layout?: readonly MobileWheelLayoutBlock[];
}

export const MOBILE_WHEEL_SLICES: readonly MobileWheelSlice[] = [
  {
    id: 'watch',
    title: 'Watch',
    tagline: 'Cinema & Visuals',
    code: 'WORLD 01',
    icon: 'clapperboard',
    items: [
      { id: 'movies', label: 'Movies & Series', sub: 'Cinema & Shows', icon: 'popcorn', handler: 'openMovies', route: '/movies' },
      { id: 'anime', label: 'Anime', sub: 'Japanese Animation', icon: 'flame', handler: 'openAnime', route: '/anime' },
      { id: 'cartoon', label: 'Cartoon', sub: 'Classic Animation', icon: 'smile', handler: 'openCartoon', route: '/cartoon' },
      { id: 'sharat', label: 'Sharat', sub: 'Opening Themes', icon: 'disc-3', handler: 'openSharat', route: '/sharat' },
      { id: 'tv', label: 'NL TV', sub: 'Live Channels', icon: 'tv', handler: 'openTv', route: '/tv' },
      { id: 'noir', label: 'Noir B&W', sub: 'Monochrome Classics', icon: 'contrast', handler: 'openNoir', route: '/noir' },
      { id: 'commercials', label: 'Vintage Ads', sub: 'Retro Commercials', icon: 'radio', handler: 'openCommercials', route: '/commercials' },
    ],
    layout: [
      { kind: 'single', id: 'movies' },
      { kind: 'single', id: 'anime' },
      { kind: 'single', id: 'cartoon' },
      { kind: 'single', id: 'sharat' },
      { kind: 'single', id: 'tv' },
      { kind: 'group', title: 'Classics', ids: ['noir', 'commercials'] },
    ],
  },
  {
    id: 'listen',
    title: 'Listen',
    tagline: 'Audio & Radio',
    code: 'WORLD 02',
    icon: 'headphones',
    items: [
      { id: 'music', label: 'NL Music', sub: 'Tracks & Mixes', icon: 'music', handler: 'openMusic', route: '/music' },
      { id: 'radio', label: 'Live Radio', sub: 'Global Stations', icon: 'radio', handler: 'openRadio', route: '/radio' },
      { id: 'og-albums', label: 'OG Albums', sub: 'Original Records', icon: 'disc-3', handler: 'openLiquidAlbums', route: '/albums' },
      { id: 'audiobooks', label: 'Audiobooks', sub: 'Narrated Stories', icon: 'headphones', handler: 'openLiquidAudiobooks', route: '/audiobooks' },
      { id: 'quran', label: 'Al-Quran', sub: 'Recitations & Surahs', icon: 'book-open', handler: 'openQuran', route: '/quran' },
      { id: 'music-battle', label: 'Music Battle', sub: 'Audio Tournaments', icon: 'swords', handler: 'openMusicBattle', route: '/music-battle' },
    ],
    layout: [
      { kind: 'single', id: 'music' },
      { kind: 'single', id: 'radio' },
      { kind: 'single', id: 'og-albums' },
      { kind: 'single', id: 'audiobooks' },
      { kind: 'single', id: 'quran' },
      { kind: 'single', id: 'music-battle' },
    ],
  },
  {
    id: 'read',
    title: 'Read',
    tagline: 'Library & Press',
    code: 'WORLD 03',
    icon: 'book-open',
    items: [
      { id: 'books', label: 'Books', sub: 'Digital Library', icon: 'book-open', handler: 'openLiquidBooks', route: '/books' },
      { id: 'poetry', label: 'Poetry', sub: 'Verse Archive', icon: 'feather', handler: 'openPoetry', route: '/poetry' },
      { id: 'manga', label: 'Manga', sub: 'Illustrated Chapters', icon: 'book-open', handler: 'openManga', route: '/manga' },
      { id: 'magazines', label: 'Magazines', sub: 'Curated Issues', icon: 'newspaper', handler: 'openMagazines', route: '/magazines' },
    ],
  },
  {
    id: 'art',
    title: 'Art',
    tagline: 'Curated Galleries',
    code: 'WORLD 04',
    icon: 'palette',
    items: [
      { id: 'photos-museums', label: 'Photos & Museums', sub: 'Galleries & Fine Art', icon: 'palette', handler: 'openArtPhotos', route: '/art' },
    ],
  },
  {
    id: 'play',
    title: 'Play',
    tagline: 'Interactive Arcade',
    code: 'WORLD 05',
    icon: 'gamepad-2',
    items: [
      { id: 'games', label: 'Games', sub: 'Instant Browser Play', icon: 'joystick', handler: 'openGames', route: '/games' },
    ],
  },
  {
    id: 'ai-tools',
    title: 'AI Studio',
    tagline: 'Generative Suite',
    code: 'WORLD 06',
    icon: 'sparkles',
    items: [
      { id: 'ai-images', label: 'AI Images', sub: 'Visual Generation', icon: 'image', handler: 'openAiImages', route: '/ai-images' },
      { id: 'photo-lab', label: 'PhotoLab', sub: 'Pro Photo & AI', icon: 'layers', handler: 'openPhotoLab', route: '/photo-lab' },
      { id: 'ai-video', label: 'AI Video', sub: 'Motion Synthesis', icon: 'film', handler: 'openAiVideo', route: '/ai-video' },
      { id: 'ai-music', label: 'AI Music', sub: 'Generative Audio', icon: 'music', handler: 'openAiMusic', route: '/ai-music' },
      { id: 'ai-style-lab', label: 'AI Style Lab', sub: 'Aesthetic Kits', icon: 'sparkles', handler: 'openAiStyleLab', route: '/ai-style-lab' },
      { id: 'voice-cloning', label: 'Voice Clone', sub: 'Neural Voice', icon: 'audio-lines', handler: 'openVoiceCloning', route: '/voice-cloning' },
      { id: 'chat', label: 'Chat', sub: 'AI Assistant', icon: 'message-square-text', handler: 'openChat', route: '/chat' },
      { id: 'call', label: 'Call', sub: 'Live Voice AI', icon: 'phone-call', handler: 'openCall', route: '/call' },
      { id: 'txt-to-audio', label: 'Txt to Audio', sub: 'Speech Studio', icon: 'audio-lines', handler: 'openTxtToAudio', route: '/txt-to-audio' },
      { id: 'sub', label: 'Sub', sub: 'Smart Subtitles & Captions', icon: 'captions', handler: 'openSub', route: '/sub' },
    ],
    layout: [
      { kind: 'single', id: 'ai-images' },
      { kind: 'single', id: 'photo-lab' },
      { kind: 'single', id: 'ai-video' },
      { kind: 'single', id: 'ai-music' },
      { kind: 'single', id: 'ai-style-lab' },
      { kind: 'group', title: 'Live AI', ids: ['chat', 'call'] },
      { kind: 'group', title: 'Voice Lab', ids: ['voice-cloning', 'txt-to-audio'] },
      { kind: 'single', id: 'sub', span2: true },
    ],
  },
  {
    id: 'browser-tools',
    title: 'Tools',
    tagline: 'Craft WASM Suite & Utilities',
    code: 'WORLD 07',
    icon: 'wrench',
    items: [
      ...CRAFT_SUITE_APPS.map((app): MobileWheelItem => ({
        id: app.orbId,
        label: app.label,
        sub: app.subtitle,
        icon: app.icon,
        handler: app.openHandler,
        route: app.route,
      })),
      { id: 'bg-re', label: 'BG RE', sub: 'Instant Cutout', icon: 'scissors', handler: 'openBgRe', route: '/bg-re' },
      { id: 'converter', label: 'Converter', sub: 'Universal Format Engine', icon: 'arrow-left-right', handler: 'openConverter', route: '/converter' },
    ],
    layout: [
      { kind: 'single', id: 'video-lab' },
      { kind: 'single', id: 'audio-lab' },
      { kind: 'single', id: 'design-lab' },
      { kind: 'group', title: 'Motion & 3D', ids: ['motion-lab', '3d-lab'] },
      { kind: 'group', title: 'Vector & CAD', ids: ['vector-lab', 'cad-lab'] },
      { kind: 'group', title: 'Docs & PDF', ids: ['pdf-lab', 'word-lab'] },
      { kind: 'group', title: 'Decks & Sheets', ids: ['deck-lab', 'sheet-lab'] },
      { kind: 'group', title: 'Quick Tools', ids: ['bg-re', 'converter'] },
    ],
  },
  {
    id: 'nostalgia',
    title: 'Worlds',
    tagline: 'Spaces & Retro',
    code: 'WORLD 08',
    icon: 'tv-2',
    items: [
      { id: 'room', label: 'Room', sub: 'Interactive Wall', icon: 'flame', handler: 'openRoom', route: '/room' },
      { id: 'earth', label: "God's Eye", sub: 'Live Earth Explorer', icon: 'gods-eye', handler: 'openEarth', route: '/earth' },
      { id: 'xp', label: 'Windows XP', sub: 'Classic Desktop', icon: 'monitor', handler: 'openXp', route: '/xp' },
      { id: 'retro', label: 'Retro', sub: 'Nostalgia Vault', icon: 'cassette-tape', handler: 'openRetro', route: '/retro' },
    ],
  },
] as const;
