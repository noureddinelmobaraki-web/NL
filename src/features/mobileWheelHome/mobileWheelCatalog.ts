import type { OpenHandler } from '../../components/launcher/graph.config';
import { CRAFT_SUITE_APPS, type CraftSuiteSlug } from '../craftSuite/craftSuiteRegistry';

export interface MobileWheelItem {
  id: string;
  label: string;
  sub: string;
  icon: string;
  handler: OpenHandler;
  route: string;
  keywords?: readonly string[];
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

function pickCraftSuiteItems(slugs: readonly CraftSuiteSlug[]): MobileWheelItem[] {
  const bySlug = new Map(CRAFT_SUITE_APPS.map((app) => [app.slug, app]));
  const result: MobileWheelItem[] = [];
  for (const slug of slugs) {
    const app = bySlug.get(slug);
    if (!app) continue;
    result.push({
      id: app.orbId,
      label: app.label,
      sub: app.subtitle,
      icon: app.icon,
      handler: app.openHandler,
      route: app.route,
    });
  }
  return result;
}

const CREATIVE_LAB_SLUGS: readonly CraftSuiteSlug[] = [
  'video-lab',
  'audio-lab',
  'design-lab',
  'motion-lab',
  'vector-lab',
  '3d-lab',
];

const OFFICE_UTILITY_SLUGS: readonly CraftSuiteSlug[] = [
  'pdf-lab',
  'deck-lab',
  'sheet-lab',
  'word-lab',
  'cad-lab',
];

export const MOBILE_WHEEL_SLICES: readonly MobileWheelSlice[] = [
  {
    id: 'watch',
    title: 'Watch',
    tagline: 'Cinema, Anime & Live TV',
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
  },
  {
    id: 'listen',
    title: 'Music & Audio',
    tagline: 'Music, Radio & Recitations',
    code: 'WORLD 02',
    icon: 'headphones',
    items: [
      { id: 'music', label: 'NL Music', sub: 'Tracks & Mixes', icon: 'music', handler: 'openMusic', route: '/music' },
      { id: 'music-battle', label: 'Music Battle', sub: 'Audio Tournaments', icon: 'swords', handler: 'openMusicBattle', route: '/music-battle' },
      { id: 'radio', label: 'Live Radio', sub: 'Global Stations', icon: 'radio', handler: 'openRadio', route: '/radio' },
      { id: 'og-albums', label: 'OG Albums', sub: 'Original Records', icon: 'disc-3', handler: 'openLiquidAlbums', route: '/albums' },
      { id: 'audiobooks', label: 'Audiobooks', sub: 'Narrated Stories', icon: 'headphones', handler: 'openLiquidAudiobooks', route: '/audiobooks' },
      { id: 'quran', label: 'Al-Quran', sub: 'Recitations & Surahs', icon: 'book-open', handler: 'openQuran', route: '/quran' },
      { id: 'ai-music', label: 'AI Music', sub: 'Generative Audio', icon: 'music', handler: 'openAiMusic', route: '/ai-music' },
    ],
  },
  {
    id: 'read',
    title: 'Read & Art',
    tagline: 'Library, Press & Museums',
    code: 'WORLD 03',
    icon: 'book-open',
    items: [
      { id: 'books', label: 'Books', sub: 'Digital Library', icon: 'book-open', handler: 'openLiquidBooks', route: '/books' },
      { id: 'poetry', label: 'Poetry', sub: 'Verse Archive', icon: 'feather', handler: 'openPoetry', route: '/poetry' },
      { id: 'manga', label: 'Manga', sub: 'Illustrated Chapters', icon: 'book-open', handler: 'openManga', route: '/manga' },
      { id: 'magazines', label: 'Magazines', sub: 'Curated Issues', icon: 'newspaper', handler: 'openMagazines', route: '/magazines' },
      { id: 'photos-museums', label: 'Photos & Museums', sub: 'Galleries & Fine Art', icon: 'palette', handler: 'openArtPhotos', route: '/art' },
    ],
  },
  {
    id: 'labs',
    title: 'Creative Labs',
    tagline: 'Photo, Video, Audio & 3D',
    code: 'WORLD 04',
    icon: 'layers',
    items: [
      { id: 'photo-lab', label: 'PhotoLab', sub: 'Pro Photo & AI', icon: 'layers', handler: 'openPhotoLab', route: '/photo-lab' },
      ...pickCraftSuiteItems(CREATIVE_LAB_SLUGS),
    ],
  },
  {
    id: 'utilities',
    title: 'Office & Utilities',
    tagline: 'Docs, CAD & Quick Tools',
    code: 'WORLD 05',
    icon: 'wrench',
    items: [
      ...pickCraftSuiteItems(OFFICE_UTILITY_SLUGS),
      { id: 'bg-re', label: 'BG RE', sub: 'Instant Cutout', icon: 'scissors', handler: 'openBgRe', route: '/bg-re' },
      { id: 'converter', label: 'Converter', sub: 'Universal Format Engine', icon: 'arrow-left-right', handler: 'openConverter', route: '/converter' },
      { id: 'sub', label: 'Sub', sub: 'Smart Subtitles', icon: 'captions', handler: 'openSub', route: '/sub' },
    ],
  },
  {
    id: 'ai',
    title: 'AI Studio',
    tagline: 'Visual, Voice & Live AI',
    code: 'WORLD 06',
    icon: 'sparkles',
    items: [
      { id: 'ai-images', label: 'AI Images', sub: 'Visual Generation', icon: 'image', handler: 'openAiImages', route: '/ai-images' },
      { id: 'ai-video', label: 'AI Video', sub: 'Motion Synthesis', icon: 'film', handler: 'openAiVideo', route: '/ai-video' },
      { id: 'ai-style-lab', label: 'AI Style Lab', sub: 'Aesthetic Kits', icon: 'sparkles', handler: 'openAiStyleLab', route: '/ai-style-lab' },
      { id: 'voice-cloning', label: 'Voice Clone', sub: 'Neural Voice', icon: 'audio-lines', handler: 'openVoiceCloning', route: '/voice-cloning' },
      {
        id: 'vocal-remover',
        label: 'Vocal Remover',
        sub: 'Stems & Enhance',
        icon: 'sliders-horizontal',
        handler: 'openVocalRemover',
        route: '/vocal-remover',
        keywords: [
          'فصل الصوت',
          'عزل الصوت',
          'فصل اللحن',
          'فصل الموسيقى',
          'ديموكس',
          'كاريوكي',
          'إزالة الضوضاء',
          'إزالة الصدى',
          'ماسترينغ',
          'تنقية البودكاست',
          'Demucs',
          'RoFormer',
          'BS-RoFormer',
          'MVSEP',
          'Cleanvoice',
          'Auphonic',
          'Apollo',
          'Stem Separator',
          'Vocal Remover',
        ],
      },
      { id: 'txt-to-audio', label: 'Txt to Audio', sub: 'Speech Studio', icon: 'audio-lines', handler: 'openTxtToAudio', route: '/txt-to-audio' },
      { id: 'chat', label: 'Chat', sub: 'AI Assistant', icon: 'message-square-text', handler: 'openChat', route: '/chat' },
      { id: 'call', label: 'Call', sub: 'Live Voice AI', icon: 'phone-call', handler: 'openCall', route: '/call' },
    ],
  },
  {
    id: 'worlds',
    title: 'Play & Worlds',
    tagline: 'Arcade, Earth & Retro',
    code: 'WORLD 07',
    icon: 'gamepad-2',
    items: [
      { id: 'games', label: 'Games', sub: 'Instant Browser Play', icon: 'joystick', handler: 'openGames', route: '/games' },
      { id: 'room', label: 'Room', sub: 'Interactive Wall', icon: 'flame', handler: 'openRoom', route: '/room' },
      { id: 'earth', label: "God's Eye", sub: 'Live Earth Explorer', icon: 'gods-eye', handler: 'openEarth', route: '/earth' },
      { id: 'xp', label: 'Windows XP', sub: 'Classic Desktop', icon: 'monitor', handler: 'openXp', route: '/xp' },
      { id: 'retro', label: 'Retro', sub: 'Nostalgia Vault', icon: 'cassette-tape', handler: 'openRetro', route: '/retro' },
    ],
  },
] as const;
