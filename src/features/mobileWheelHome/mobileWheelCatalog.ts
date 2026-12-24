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

const RAW_MOBILE_WHEEL_SLICES: readonly MobileWheelSlice[] = [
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

const ARABIC_WHEEL_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  // World 01: Watch (7)
  movies: ['أفلام', 'سينما', 'مسلسلات', 'مشاهدة', 'فيلم', 'مسلسل'],
  anime: ['أنمي', 'انمي', 'ياباني', 'رسوم متحركة', 'حلقات'],
  cartoon: ['كرتون', 'أطفال', 'رسوم', 'كلاسيكي', 'سبيستون'],
  sharat: ['شارات', 'مقدمات', 'أغاني البداية', 'سبيستون', 'ذكريات'],
  tv: ['تلفزيون', 'تلفاز', 'قنوات', 'بث مباشر', 'لايف'],
  noir: ['نوار', 'أبيض وأسود', 'كلاسيكي', 'سينما قديمة'],
  commercials: ['إعلانات', 'اعلانات', 'زمان', 'دعايات', 'ريترو'],
  // World 02: Music & Audio (7)
  music: ['موسيقى', 'أغاني', 'اغاني', 'صوت', 'تراكات', 'مكس'],
  'music-battle': ['تحدي الموسيقى', 'معركة الأغاني', 'بطولة', 'مسابقة'],
  radio: ['راديو', 'إذاعة', 'اذاعة', 'محطات', 'مباشر'],
  'og-albums': ['ألبومات', 'البومات', 'تسجيلات أصلية', 'موسيقى'],
  audiobooks: ['كتب صوتية', 'مسموعات', 'قصص صوتية', 'روايات مسموعة'],
  quran: ['القرآن', 'قران', 'قرآن كريم', 'مصحف', 'تلاوة', 'تفسير', 'سور'],
  'ai-music': ['موسيقى الذكاء', 'تأليف أغاني', 'توليد موسيقى', 'ألحان'],
  // World 03: Read & Art (5)
  books: ['كتب', 'مكتبة', 'قراءة', 'روايات', 'كتب رقمية'],
  poetry: ['شعر', 'قصائد', 'شعراء', 'ديوان', 'أبيات'],
  manga: ['مانجا', 'مانغا', 'مانهوا', 'كوميكس', 'قصص مصورة'],
  magazines: ['مجلات', 'صحافة', 'أعداد', 'قراءة'],
  'photos-museums': ['فن', 'متاحف', 'صور', 'لوحات', 'معارض', 'رسومات'],
  // World 04: Creative Labs (7)
  'photo-lab': ['مختبر الصور', 'محرر الصور', 'تعديل صور', 'فوتوشوب', 'فلاتر'],
  'video-lab': ['مختبر الفيديو', 'مونتاج', 'تحرير فيديو', 'قص فيديو'],
  'audio-lab': ['مختبر الصوت', 'تحرير صوت', 'ميكس', 'تسجيل', 'هندسة صوتية'],
  'design-lab': ['مختبر التصميم', 'تصميم', 'جرافيك', 'ملصقات', 'بوستر'],
  'motion-lab': ['مختبر الحركة', 'موشن', 'أنيميشن', 'تحريك'],
  'vector-lab': ['فيكتور', 'رسم متجهي', 'شعارات', 'أيقونات', 'SVG'],
  '3d-lab': ['ثلاثي الأبعاد', 'مجسمات', 'تصميم 3D', 'نمذجة'],
  // World 05: Office & Utilities (8)
  'pdf-lab': ['بي دي إف', 'مستندات PDF', 'دمج', 'تقسيم', 'تعديل PDF'],
  'deck-lab': ['عروض تقديمية', 'شرائح', 'باوربوينت', 'برزنتيشن'],
  'sheet-lab': ['جداول بيانات', 'إكسل', 'حسابات', 'جداول'],
  'word-lab': ['محرر نصوص', 'مستندات', 'وورد', 'كتابة'],
  'cad-lab': ['كاد', 'مخططات', 'هندسة', 'رسم هندسي'],
  'bg-re': ['إزالة الخلفية', 'ازالة الخلفية', 'قص خلفية', 'عزل'],
  converter: ['محول الملفات', 'تحويل صيغ', 'ضغط ملفات', 'تحويل'],
  sub: ['ترجمة', 'نصوص ترجمة', 'كلمات', 'SRT', 'مزامنة'],
  // World 06: AI Studio (8)
  'ai-images': ['صور الذكاء', 'توليد صور', 'إنشاء صورة', 'رسم بالذكاء'],
  'ai-video': ['فيديو الذكاء', 'توليد فيديو', 'تحريك صور', 'إنشاء فيديو'],
  'ai-style-lab': ['مختبر الأنماط', 'تحويل النمط', 'أزياء', 'تبديل وجه'],
  'voice-cloning': ['استنساخ الصوت', 'بصمة صوت', 'نسخ الصوت', 'أصوات'],
  'vocal-remover': ['فصل الصوت', 'عزل الصوت', 'فصل اللحن', 'تنقية'],
  'txt-to-audio': ['نص إلى صوت', 'قراءة نص', 'نطق', 'تعليق صوتي'],
  chat: ['محادثة', 'دردشة', 'شات', 'مساعد ذكي', 'إيلوهيم'],
  call: ['مكالمة', 'اتصال', 'محادثة صوتية', 'صوت مباشر'],
  // World 07: Play & Worlds (5)
  games: ['ألعاب', 'العاب', 'لعب', 'محاكي', 'أركيد'],
  room: ['الغرفة', 'غرفة', 'جدار الذكريات', 'حائط'],
  earth: ['الأرض', 'الارض', 'خريطة العالم', 'كوكب', 'عين الإله'],
  xp: ['ويندوز إكس بي', 'ويندوز XP', 'سطح مكتب كلاسيكي'],
  retro: ['ريترو', 'ذكريات', 'تقنية قديمة', 'كلاسيك', 'أرشيف'],
};

function attachArabicKeywords(
  slices: readonly MobileWheelSlice[],
): readonly MobileWheelSlice[] {
  return slices.map((slice) => ({
    ...slice,
    items: slice.items.map((item) => {
      const extra = ARABIC_WHEEL_KEYWORDS[item.id];
      if (!extra || extra.length === 0) return item;
      const merged = Array.from(new Set([...(item.keywords ?? []), ...extra]));
      return { ...item, keywords: merged };
    }),
  }));
}

export const MOBILE_WHEEL_SLICES: readonly MobileWheelSlice[] =
  attachArabicKeywords(RAW_MOBILE_WHEEL_SLICES);
