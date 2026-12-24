/**
 * Layer L1 canonical route capability graph for cross-tool discovery and media handoff.
 * Covers all 55 non-virtual entries (44 core + 11 Craft Suite) plus 4 virtual capabilities.
 * Strictly excludes admin routes and contains zero Unicode emojis.
 */

import type { CinemaTab, PageId } from '../context/navigationController';
import {
  CRAFT_SUITE_APPS,
  type CraftSuitePageId,
} from '../features/craftSuite/craftSuiteRegistry';

export type MediaKind =
  | 'image'
  | 'video'
  | 'audio'
  | 'text'
  | 'pdf'
  | 'document'
  | 'sheet'
  | 'deck'
  | 'vector'
  | 'cad'
  | 'model3d'
  | 'archive'
  | 'subtitle';

export type CapabilitySlice =
  | 'core'
  | 'cinema'
  | 'music'
  | 'reading'
  | 'ai'
  | 'craft'
  | 'worlds'
  | 'system';

export type CapabilityPageRef = Exclude<PageId, 'admin'> | 'virtual';

export interface RouteCapabilityNode {
  readonly id: string;
  readonly page: CapabilityPageRef;
  readonly route: string;
  readonly orbId?: string;
  readonly isVirtual?: boolean;
  readonly isCraftSuite?: boolean;
  readonly slice: CapabilitySlice;
  readonly cinemaTab?: CinemaTab;
  readonly liquidGlassMode?: 'books' | 'audiobooks' | 'albums' | 'videos';
  readonly titleEn: string;
  readonly titleAr: string;
  readonly hintEn: string;
  readonly hintAr: string;
  readonly aliases: readonly string[];
  readonly accepts: readonly MediaKind[];
  readonly produces: readonly MediaKind[];
  readonly relatedPages: readonly string[];
}

type CoreTuple = readonly [
  id: string,
  page: Exclude<PageId, 'admin'>,
  route: string,
  orbId: string | undefined,
  slice: CapabilitySlice,
  titleEn: string,
  titleAr: string,
  hintEn: string,
  hintAr: string,
  aliases: readonly string[],
  accepts: readonly MediaKind[],
  produces: readonly MediaKind[],
  relatedPages: readonly string[],
  cinemaTab?: CinemaTab,
  liquidGlassMode?: 'books' | 'audiobooks' | 'albums' | 'videos',
];

const CORE_TUPLES: readonly CoreTuple[] = [
  ['home', 'home', '/home', undefined, 'core', 'Home', 'الرئيسية', 'Solar launcher hub', 'بوابة الإطلاق الرئيسية', ['launcher', 'station'], [], [], ['movies', 'music', 'ai_images', 'chat']],
  ['welcome', 'home', '/', undefined, 'core', 'Welcome', 'الترحيب', 'Platform entry view', 'واجهة الدخول للمنصة', ['landing', 'start'], [], [], ['home', 'movies', 'music', 'chat']],
  ['movies', 'cinema', '/movies', 'movies', 'cinema', 'Movies', 'أفلام', 'Feature films library', 'مكتبة الأفلام السينمائية', ['cinema', 'films'], ['video', 'subtitle'], ['video'], ['series', 'noir', 'sub', 'videoLab'], 'movies'],
  ['series', 'cinema', '/series', 'movies', 'cinema', 'Series', 'مسلسلات', 'Episodic television catalog', 'مكتبة المسلسلات التلفزيونية', ['shows', 'tv-series'], ['video', 'subtitle'], ['video'], ['movies', 'anime', 'sub', 'tv'], 'series'],
  ['anime', 'anime', '/anime', 'anime', 'cinema', 'Anime', 'أنمي', 'Japanese animation archive', 'أرشيف الأنمي الياباني', ['animation'], ['video', 'subtitle'], ['video'], ['manga', 'cartoon', 'sharat', 'sub']],
  ['manga', 'manga', '/manga', 'manga', 'reading', 'Manga', 'مانجا', 'Comic chapters reader', 'قارئ فصول المانجا', ['comics'], ['image', 'pdf'], ['image'], ['anime', 'books', 'magazines', 'art']],
  ['cartoon', 'cartoon', '/cartoon', 'cartoon', 'cinema', 'Cartoon', 'كرتون', 'Classic animated series', 'مسلسلات الكرتون الكلاسيكية', ['toons', 'kids'], ['video'], ['video'], ['anime', 'sharat', 'tv', 'retro']],
  ['sharat', 'sharat', '/sharat', 'sharat', 'cinema', 'Sharat', 'شارات', 'Nostalgic opening themes', 'شارات البداية الكلاسيكية', ['openings', 'themes'], ['video', 'audio'], ['audio', 'video'], ['cartoon', 'anime', 'commercials', 'music']],
  ['noir', 'noir', '/noir', 'noir', 'cinema', 'Noir Cinema', 'سينما نوار', 'Classic monochrome films', 'الأفلام الكلاسيكية بالأبيض والأسود', ['classic-cinema', 'black-and-white'], ['video', 'subtitle'], ['video'], ['movies', 'commercials', 'retro', 'sub']],
  ['commercials', 'commercials', '/commercials', 'commercials', 'cinema', 'Commercials', 'إعلانات زمان', 'Vintage broadcast spots', 'أرشيف الإعلانات الكلاسيكية', ['ads', 'vintage-ads'], ['video'], ['video'], ['sharat', 'tv', 'retro', 'noir']],
  ['tv', 'tv', '/tv', 'tv', 'cinema', 'NL TV', 'تلفزيون NL', 'Live channels and streams', 'قنوات البث المباشر', ['live-tv', 'channels'], ['video'], ['video'], ['movies', 'series', 'radio', 'commercials']],
  ['games', 'games', '/games', 'games', 'worlds', 'Games', 'ألعاب', 'Browser arcade and emulators', 'الألعاب الكلاسيكية والمحاكيات', ['arcade', 'gaming'], ['archive'], [], ['retro', 'xp', 'room', 'music_battle']],
  ['music', 'music', '/music', 'music', 'music', 'Music', 'موسيقى', 'Tracks, playlists, and library', 'المقاطع والقوائم الموسيقية', ['songs', 'audio-library'], ['audio'], ['audio'], ['radio', 'music_battle', 'albums', 'ai_music']],
  ['radio', 'radio', '/radio', 'radio', 'music', 'Radio', 'راديو', 'Global stations and streams', 'محطات الإذاعة العالمية', ['fm', 'stations'], ['audio'], ['audio'], ['music', 'earth', 'tv', 'audiobooks']],
  ['earth', 'earth', '/earth', 'earth', 'worlds', 'Earth', 'الأرض', 'Interactive globe explorer', 'مستكشف الكرة الأرضية التفاعلي', ['globe', 'world-map'], [], [], ['radio', 'room', 'art', 'tv']],
  ['liquid_glass', 'liquidGlass', '/liquid-glass', 'og-albums', 'reading', 'Liquid Glass', 'الزجاج السائل', 'Curated media portal', 'بوابة الوسائط المنسقة', ['portal', 'vault'], ['audio', 'video', 'pdf'], ['audio', 'video', 'pdf'], ['books', 'audiobooks', 'albums', 'videos']],
  ['books', 'liquidGlass', '/books', 'books', 'reading', 'Books', 'كتب', 'Digital reading shelves', 'مكتبة الكتب الرقمية', ['ebook', 'library'], ['pdf', 'document', 'text'], ['text', 'pdf'], ['audiobooks', 'magazines', 'poetry', 'pdfLab'], undefined, 'books'],
  ['audiobooks', 'liquidGlass', '/audiobooks', 'audiobooks', 'reading', 'Audiobooks', 'كتب صوتية', 'Narrated books collection', 'مكتبة الكتب الصوتية', ['spoken-books'], ['audio', 'text'], ['audio'], ['books', 'txt_to_audio', 'radio', 'quran'], undefined, 'audiobooks'],
  ['albums', 'liquidGlass', '/albums', 'og-albums', 'music', 'OG Albums', 'ألبومات أصلية', 'Curated album showcase', 'معرض الألبومات المختارة', ['og-albums', 'records'], ['audio'], ['audio'], ['music', 'music_battle', 'videos', 'audioLab'], undefined, 'albums'],
  ['videos', 'liquidGlass', '/videos', 'og-albums', 'cinema', 'Videos', 'فيديوهات', 'Curated video gallery', 'معرض الفيديوهات المختارة', ['clips', 'liquid-x'], ['video'], ['video'], ['movies', 'albums', 'ai_video', 'videoLab'], undefined, 'videos'],
  ['art', 'art', '/art', 'photos-museums', 'reading', 'Art & Museums', 'فن ومتاحف', 'Photos, drawings, and avatars', 'الصور والرسومات والمتاحف', ['photos', 'drawings', 'avatars', 'museums'], ['image'], ['image'], ['photo_lab', 'ai_images', 'ai_style_lab', 'designLab']],
  ['magazines', 'magazines', '/magazines', 'magazines', 'reading', 'Magazines', 'مجلات', 'Editorial print archive', 'أرشيف المجلات المصورة', ['press', 'issues'], ['pdf', 'image'], ['pdf', 'image'], ['books', 'manga', 'art', 'pdfLab']],
  ['poetry', 'poetry', '/poetry', 'poetry', 'reading', 'Poetry', 'شعر', 'Classical and modern verse', 'ديوان الشعر العربي والعالمي', ['diwan', 'verse'], ['text'], ['text'], ['books', 'quran', 'txt_to_audio', 'wordLab']],
  ['quran', 'quran', '/quran', 'quran', 'reading', 'Quran', 'القرآن الكريم', 'Recitations and mushaf reader', 'قراءة وتلاوة القرآن الكريم', ['mushaf', 'recitation'], ['text', 'audio'], ['audio', 'text'], ['poetry', 'audiobooks', 'books', 'radio']],
  ['retro', 'retro', '/retro', 'retro', 'worlds', 'Retro World', 'عالم ريترو', 'Nostalgic digital artifacts', 'أرشيف التكنولوجيا الكلاسيكية', ['nostalgia', 'vintage'], [], [], ['xp', 'games', 'commercials', 'sharat']],
  ['xp', 'xp', '/xp', 'xp', 'worlds', 'Windows XP', 'ويندوز XP', 'Interactive desktop simulation', 'محاكاة سطح مكتب كلاسيكي', ['windows-xp', 'desktop'], [], [], ['retro', 'games', 'room', 'wordLab']],
  ['portrait', 'portrait', '/portrait', undefined, 'core', 'Portrait', 'بورتريه', 'Creator showcase profile', 'صفحة عرض الأعمال الشخصية', ['showcase', 'bio'], ['image'], ['image'], ['art', 'accounts', 'profile', 'photo_lab']],
  ['room', 'room', '/room', 'room', 'worlds', '3D Room', 'غرفة ثلاثية الأبعاد', 'Interactive spatial lounge', 'مساحة تفاعلية ثلاثية الأبعاد', ['lounge', 'space'], ['model3d'], [], ['earth', 'threeDLab', 'games', 'music']],
  ['music_battle', 'musicBattle', '/music-battle', 'music-battle', 'music', 'Music Battle', 'تحدي الموسيقى', 'Head-to-head track leagues', 'منافسات وبطولات الموسيقى', ['leagues', 'versus'], ['audio'], ['audio'], ['music', 'albums', 'ai_music', 'audioLab']],
  ['accounts', 'accounts', '/accounts', undefined, 'system', 'Accounts', 'الحسابات', 'Identity and saved preferences', 'إدارة الحساب والتفضيلات', ['settings', 'auth'], [], [], ['profile', 'home', 'portrait', 'chat']],
  ['profile', 'accounts', '/profile', undefined, 'system', 'Profile', 'الملف الشخصي', 'Public member overview', 'الملف الشخصي للعضو', ['member', 'me'], ['image'], [], ['accounts', 'portrait', 'art', 'music']],
  ['ai_images', 'aiImages', '/ai-images', 'ai-images', 'ai', 'AI Images', 'صور الذكاء الاصطناعي', 'Generate artwork from prompts', 'توليد الصور بالذكاء الاصطناعي', ['image-gen', 'text-to-image'], ['text', 'image'], ['image'], ['photo_lab', 'bg_re', 'ai_style_lab', 'designLab']],
  ['txt_to_audio', 'txtToAudio', '/txt-to-audio', 'txt-to-audio', 'ai', 'Text to Audio', 'نص إلى صوت', 'Neural speech synthesis', 'تحويل النص إلى كلام طبيعي', ['tts', 'speech'], ['text'], ['audio'], ['voice_cloning', 'audiobooks', 'sub', 'audioLab']],
  ['bg_re', 'bgRe', '/bg-re', 'bg-re', 'ai', 'Background Remover', 'إزالة الخلفية', 'Instant subject isolation', 'فصل العناصر وإزالة الخلفية', ['remove-bg', 'cutout'], ['image'], ['image'], ['photo_lab', 'ai_images', 'designLab', 'vectorLab']],
  ['sub', 'sub', '/sub', 'sub', 'ai', 'Subtitles Studio', 'استوديو الترجمة', 'Transcribe and sync captions', 'إنشاء ومزامنة ملفات الترجمة', ['captions', 'srt'], ['video', 'audio', 'subtitle'], ['subtitle', 'text'], ['movies', 'anime', 'videoLab', 'txt_to_audio']],
  ['converter', 'converter', '/converter', 'converter', 'ai', 'File Converter', 'محول الملفات', 'Universal format conversion', 'تحويل صيغ الوسائط والملفات', ['convert', 'transcode'], ['image', 'video', 'audio', 'pdf', 'document', 'archive'], ['image', 'video', 'audio', 'pdf', 'document', 'archive'], ['videoLab', 'audioLab', 'pdfLab', 'photo_lab']],
  ['photo_lab', 'photoLab', '/photo-lab', 'photo-lab', 'ai', 'Photo Lab', 'مختبر الصور', 'Retouching and optical filters', 'تحرير وتنقيح الصور الاحترافي', ['photo-editor', 'filters'], ['image'], ['image'], ['ai_images', 'bg_re', 'ai_style_lab', 'designLab']],
  ['chat', 'chat', '/chat', 'chat', 'ai', 'Elohim Chat', 'محادثة إيلوهيم', 'Conversational reasoning workspace', 'مساحة المحادثة الذكية', ['assistant', 'elohim'], ['text', 'image', 'pdf', 'document'], ['text'], ['call', 'ai_images', 'wordLab', 'sub']],
  ['call', 'call', '/call', 'call', 'ai', 'Call AI', 'مكالمة الذكاء الاصطناعي', 'Real-time voice conversation', 'محادثة صوتية فورية بالذكاء الاصطناعي', ['voice-call', 'live-ai'], ['audio'], ['audio'], ['chat', 'voice_cloning', 'txt_to_audio', 'audioLab']],
  ['ai_video', 'aiVideo', '/ai-video', 'ai-video', 'ai', 'AI Video', 'فيديو الذكاء الاصطناعي', 'Generate motion clips from prompts', 'توليد مقاطع الفيديو بالذكاء الاصطناعي', ['video-gen', 'text-to-video'], ['text', 'image', 'video'], ['video'], ['videoLab', 'motionLab', 'ai_images', 'sub']],
  ['voice_cloning', 'voiceCloning', '/voice-cloning', 'voice-cloning', 'ai', 'Voice Cloning', 'استنساخ الصوت', 'Custom vocal timbre synthesis', 'توليد الأصوات المخصصة', ['voice-lab', 'clone'], ['audio', 'text'], ['audio'], ['txt_to_audio', 'vocal_remover', 'call', 'audioLab']],
  ['vocal_remover', 'vocalRemover', '/vocal-remover', 'vocal-remover', 'ai', 'Vocal Remover', 'فصل الصوت والموسيقى', 'Isolate stems and instrumentals', 'فصل الغناء عن الإيقاع والموسيقى', ['stems', 'karaoke'], ['audio', 'video'], ['audio'], ['audioLab', 'ai_music', 'voice_cloning', 'music']],
  ['ai_music', 'aiMusic', '/ai-music', 'ai-music', 'ai', 'AI Music', 'موسيقى الذكاء الاصطناعي', 'Compose original tracks with AI', 'تأليف مقاطع موسيقية بالذكاء الاصطناعي', ['music-gen', 'compose'], ['text', 'audio'], ['audio'], ['music', 'vocal_remover', 'audioLab', 'music_battle']],
  ['ai_style_lab', 'aiStyleLab', '/ai-style-lab', 'ai-style-lab', 'ai', 'AI Style Lab', 'مختبر الأنماط الذكي', 'Artistic look transfer studio', 'تحويل الأنماط الفنية للصور', ['style-transfer', 'restyle'], ['image'], ['image'], ['photo_lab', 'ai_images', 'art', 'designLab']],
];

const CRAFT_MEDIA_MAP: Record<
  CraftSuitePageId,
  {
    readonly accepts: readonly MediaKind[];
    readonly produces: readonly MediaKind[];
    readonly related: readonly string[];
  }
> = {
  videoLab: { accepts: ['video', 'audio', 'image', 'subtitle'], produces: ['video'], related: ['motionLab', 'audioLab', 'ai_video', 'sub'] },
  audioLab: { accepts: ['audio', 'video'], produces: ['audio'], related: ['vocal_remover', 'ai_music', 'videoLab', 'txt_to_audio'] },
  designLab: { accepts: ['image', 'vector'], produces: ['image', 'pdf'], related: ['photo_lab', 'vectorLab', 'bg_re', 'ai_images'] },
  motionLab: { accepts: ['image', 'vector', 'video'], produces: ['video', 'image'], related: ['videoLab', 'designLab', 'vectorLab', 'ai_video'] },
  vectorLab: { accepts: ['vector', 'image'], produces: ['vector', 'image', 'pdf'], related: ['designLab', 'motionLab', 'cadLab', 'bg_re'] },
  pdfLab: { accepts: ['pdf', 'document', 'image'], produces: ['pdf', 'image'], related: ['wordLab', 'converter', 'books', 'magazines'] },
  deckLab: { accepts: ['deck', 'image', 'text'], produces: ['deck', 'pdf'], related: ['wordLab', 'sheetLab', 'designLab', 'pdfLab'] },
  sheetLab: { accepts: ['sheet', 'document'], produces: ['sheet', 'pdf'], related: ['wordLab', 'deckLab', 'converter', 'pdfLab'] },
  wordLab: { accepts: ['document', 'text'], produces: ['document', 'pdf'], related: ['pdfLab', 'deckLab', 'sheetLab', 'chat'] },
  cadLab: { accepts: ['cad', 'vector'], produces: ['cad', 'model3d', 'pdf'], related: ['threeDLab', 'vectorLab', 'designLab', 'converter'] },
  threeDLab: { accepts: ['model3d', 'cad', 'image'], produces: ['model3d', 'image', 'video'], related: ['cadLab', 'room', 'motionLab', 'designLab'] },
};

const VIRTUAL_NODES: readonly RouteCapabilityNode[] = [
  {
    id: 'craft_suite',
    page: 'virtual',
    route: '/craft',
    isVirtual: true,
    slice: 'craft',
    titleEn: 'Craft Suite',
    titleAr: 'مجموعة التصميم',
    hintEn: 'Creative production studio collection',
    hintAr: 'مجموعة تطبيقات الإنتاج الإبداعي',
    aliases: ['craft', 'suite', 'labs'],
    accepts: ['image', 'video', 'audio', 'pdf', 'document', 'sheet', 'deck', 'vector', 'cad', 'model3d'],
    produces: ['image', 'video', 'audio', 'pdf', 'document', 'sheet', 'deck', 'vector', 'cad', 'model3d'],
    relatedPages: ['videoLab', 'audioLab', 'designLab', 'pdfLab'],
  },
  {
    id: 'global_audio',
    page: 'virtual',
    route: '/music',
    isVirtual: true,
    slice: 'music',
    titleEn: 'Global Audio Player',
    titleAr: 'مشغل الصوت العام',
    hintEn: 'Persistent cross-page playback bar',
    hintAr: 'شريط التشغيل الصوتي المستمر',
    aliases: ['now-playing', 'player'],
    accepts: ['audio'],
    produces: ['audio'],
    relatedPages: ['music', 'radio', 'audiobooks', 'albums'],
  },
  {
    id: 'my_songs',
    page: 'virtual',
    route: '/songs',
    isVirtual: true,
    slice: 'music',
    titleEn: 'My Songs',
    titleAr: 'أغنياتي',
    hintEn: 'Personal saved songs drawer',
    hintAr: 'مكتبة الأغاني الشخصية المحفوظة',
    aliases: ['saved-songs', 'favorites-audio'],
    accepts: ['audio'],
    produces: ['audio'],
    relatedPages: ['music', 'ai_music', 'albums', 'audioLab'],
  },
  {
    id: 'drawings_feed',
    page: 'virtual',
    route: '/drawings',
    isVirtual: true,
    slice: 'reading',
    titleEn: 'Drawings Feed',
    titleAr: 'معرض الرسومات',
    hintEn: 'Curated illustrations stream',
    hintAr: 'تدفق الرسومات والأعمال الفنية',
    aliases: ['illustrations', 'sketches'],
    accepts: ['image'],
    produces: ['image'],
    relatedPages: ['art', 'ai_images', 'ai_style_lab', 'designLab'],
  },
];

const CORE_NODES: readonly RouteCapabilityNode[] = CORE_TUPLES.map((t) => ({
  id: t[0],
  page: t[1],
  route: t[2],
  orbId: t[3],
  slice: t[4],
  titleEn: t[5],
  titleAr: t[6],
  hintEn: t[7],
  hintAr: t[8],
  aliases: t[9],
  accepts: t[10],
  produces: t[11],
  relatedPages: t[12],
  cinemaTab: t[13],
  liquidGlassMode: t[14],
}));

const CRAFT_NODES: readonly RouteCapabilityNode[] = CRAFT_SUITE_APPS.map((app) => {
  const media = CRAFT_MEDIA_MAP[app.pageId];
  return {
    id: app.pageId,
    page: app.pageId,
    route: app.route,
    orbId: app.orbId,
    isCraftSuite: true,
    slice: 'craft' as const,
    titleEn: app.label,
    titleAr: app.labelAr,
    hintEn: app.subtitle,
    hintAr: app.subtitleAr,
    aliases: [app.slug, app.orbId, app.craftSlug, ...app.aliases],
    accepts: media.accepts,
    produces: media.produces,
    relatedPages: media.related,
  };
});

export const ROUTE_CAPABILITY_NODES: readonly RouteCapabilityNode[] = Object.freeze([
  ...CORE_NODES,
  ...CRAFT_NODES,
  ...VIRTUAL_NODES,
]);

const nodeById = new Map<string, RouteCapabilityNode>();
const nodeByKey = new Map<string, RouteCapabilityNode>();

for (const node of ROUTE_CAPABILITY_NODES) {
  nodeById.set(node.id, node);
  const keys = [node.id, node.route, node.route.replace(/^\//, ''), ...node.aliases];
  if (node.orbId) {
    keys.push(node.orbId);
  }
  for (const rawKey of keys) {
    const normalized = rawKey.trim().toLowerCase();
    if (normalized && !nodeByKey.has(normalized)) {
      nodeByKey.set(normalized, node);
    }
  }
}

export const ROUTE_CAPABILITY_GRAPH: Readonly<Record<string, RouteCapabilityNode>> = Object.freeze(
  Object.fromEntries(ROUTE_CAPABILITY_NODES.map((node) => [node.id, node])),
);

export interface ResolveNodeOptions {
  readonly cinemaTab?: CinemaTab;
  readonly liquidGlassMode?: 'books' | 'audiobooks' | 'albums' | 'videos';
}

export function getNodeForPage(
  pageIdOrAlias: string,
  opts?: ResolveNodeOptions,
): RouteCapabilityNode | null {
  const raw = pageIdOrAlias.trim();
  if (!raw) {
    return null;
  }
  const lower = raw.toLowerCase();
  if (lower === 'admin' || lower === '/admin') {
    return null;
  }

  if (lower === 'cinema') {
    return nodeById.get(opts?.cinemaTab === 'series' ? 'series' : 'movies') ?? null;
  }
  if (lower === 'liquidglass' || lower === 'liquid-glass' || lower === '/liquid-glass') {
    if (opts?.liquidGlassMode) {
      return nodeById.get(opts.liquidGlassMode) ?? nodeById.get('liquid_glass') ?? null;
    }
    return nodeById.get('liquid_glass') ?? null;
  }

  const direct = nodeById.get(raw) ?? nodeByKey.get(lower);
  if (direct) {
    return direct;
  }

  const byPage = ROUTE_CAPABILITY_NODES.find(
    (node) => !node.isVirtual && node.page.toLowerCase() === lower,
  );
  return byPage ?? null;
}

export function getRelatedTools(
  pageIdOrCanonicalId: string,
  hiddenOrbs?: ReadonlySet<string> | readonly string[],
): RouteCapabilityNode[] {
  const origin = getNodeForPage(pageIdOrCanonicalId);
  if (!origin) {
    return [];
  }
  const hiddenSet =
    hiddenOrbs instanceof Set ? hiddenOrbs : hiddenOrbs ? new Set(hiddenOrbs) : null;

  const results: RouteCapabilityNode[] = [];
  for (const relatedId of origin.relatedPages) {
    const candidate = nodeById.get(relatedId);
    if (!candidate || candidate.isVirtual || candidate.id === origin.id) {
      continue;
    }
    if (hiddenSet && candidate.orbId && hiddenSet.has(candidate.orbId)) {
      continue;
    }
    results.push(candidate);
  }
  return results;
}

export function getTargetsForPayload(
  kind: MediaKind,
  excludeId?: string,
  hiddenOrbs?: ReadonlySet<string> | readonly string[],
): RouteCapabilityNode[] {
  const hiddenSet =
    hiddenOrbs instanceof Set ? hiddenOrbs : hiddenOrbs ? new Set(hiddenOrbs) : null;

  return ROUTE_CAPABILITY_NODES.filter((node) => {
    if (node.isVirtual) {
      return false;
    }
    if (excludeId && (node.id === excludeId || node.page === excludeId)) {
      return false;
    }
    if (hiddenSet && node.orbId && hiddenSet.has(node.orbId)) {
      return false;
    }
    return node.accepts.includes(kind);
  });
}
