/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Canonical NL Page & Tab Allowlist Registry.
 * Strictly excludes unsafe/admin/mutation routes and theme-switching (`midnight` theme is locked).
 */

import type { PageId } from '../../context/navigationController';
import { CRAFT_SUITE_APPS } from '../craftSuite/craftSuiteRegistry';

export interface CanonicalPageEntry {
  canonicalId: string;
  page: PageId | 'welcome' | 'profile';
  cinemaTab?: 'movies' | 'series';
  liquidGlassMode?: 'orbs' | 'books' | 'audiobooks' | 'sun' | 'video';
  artTab?: 'photos' | 'drawings' | 'avatars';
  allowedTabs?: readonly string[];
  aliases: readonly string[];
}

export const FORBIDDEN_TARGET_KEYWORDS = [
  'admin',
  'ban',
  'delete',
  'purge',
  'token',
  'api_key',
  'secret_key',
  'access_key',
  'set_theme',
  'change_theme',
  'logout',
  'signout',
  'login',
  'signup',
  'auth',
  'password',
] as const;

export const ALLOWED_PAGE_ENTRIES: readonly CanonicalPageEntry[] = [
  {
    canonicalId: 'home',
    page: 'home',
    aliases: ['home', 'main', 'الرئيسية', 'المركز'],
  },
  {
    canonicalId: 'welcome',
    page: 'welcome',
    aliases: ['welcome', 'intro', 'launcher', 'solar', 'المدار', 'شاشة_الاستقبال', 'البداية', 'الترحيب'],
  },
  {
    canonicalId: 'movies',
    page: 'cinema',
    cinemaTab: 'movies',
    allowedTabs: ['movies', 'series'],
    aliases: ['movies', 'movie', 'cinema', 'film', 'films', 'الأفلام', 'أفلام', 'السينما'],
  },
  {
    canonicalId: 'series',
    page: 'cinema',
    cinemaTab: 'series',
    allowedTabs: ['movies', 'series'],
    aliases: ['series', 'shows', 'tvshows', 'المسلسلات', 'مسلسلات'],
  },
  {
    canonicalId: 'anime',
    page: 'anime',
    aliases: ['anime', 'الأنمي', 'أنمي', 'انمي'],
  },
  {
    canonicalId: 'manga',
    page: 'manga',
    aliases: ['manga', 'manhwa', 'webtoon', 'comics', 'مانجا', 'مانغا', 'مانهوا', 'ويب_تون', 'ويب تون'],
  },
  {
    canonicalId: 'cartoon',
    page: 'cartoon',
    aliases: ['cartoon', 'cartoons', 'الكرتون', 'كرتون'],
  },
  {
    canonicalId: 'sharat',
    page: 'sharat',
    aliases: ['sharat', 'openings', 'spacetoon', 'الشارات', 'شارات'],
  },
  {
    canonicalId: 'noir',
    page: 'noir',
    aliases: ['noir', 'classic', 'نوار'],
  },
  {
    canonicalId: 'commercials',
    page: 'commercials',
    aliases: ['commercials', 'ads', 'الإعلانات', 'إعلانات'],
  },
  {
    canonicalId: 'tv',
    page: 'tv',
    aliases: ['tv', 'nl_tv', 'live-tv', 'livetv', 'channels', 'التلفاز', 'التلفزيون', 'القنوات'],
  },
  {
    canonicalId: 'games',
    page: 'games',
    aliases: ['games', 'arcade', 'الألعاب', 'ألعاب'],
  },
  {
    canonicalId: 'music',
    page: 'music',
    aliases: ['music', 'songs', 'audio', 'الموسيقى', 'الأغاني', 'أغاني'],
  },
  {
    canonicalId: 'radio',
    page: 'radio',
    aliases: ['radio', 'live_radio', 'lofi_radio', 'راديو', 'إذاعة', 'اذاعة', 'الراديو', 'محطات'],
  },
  {
    canonicalId: 'earth',
    page: 'earth',
    aliases: ['earth', 'globe', 'gods_eye', 'gods-eye', 'nl_earth', 'عين_الإله', 'عين_الاله', 'الأرض', 'الارض', 'الكوكب', 'الكرة_الأرضية'],
  },
  {
    canonicalId: 'liquid_glass',
    page: 'liquidGlass',
    liquidGlassMode: 'orbs',
    allowedTabs: ['orbs', 'books', 'audiobooks', 'sun', 'video'],
    aliases: ['liquid_glass', 'liquidglass', 'orbs', 'portal', 'الزجاج', 'الكرات'],
  },
  {
    canonicalId: 'books',
    page: 'liquidGlass',
    liquidGlassMode: 'books',
    allowedTabs: ['orbs', 'books', 'audiobooks', 'sun', 'video'],
    aliases: ['books', 'library', 'read', 'الكتب', 'المكتبة', 'كتب'],
  },
  {
    canonicalId: 'audiobooks',
    page: 'liquidGlass',
    liquidGlassMode: 'audiobooks',
    allowedTabs: ['orbs', 'books', 'audiobooks', 'sun', 'video'],
    aliases: ['audiobooks', 'audio_books', 'الكتب_الصوتية', 'كتب صوتية'],
  },
  {
    canonicalId: 'albums',
    page: 'liquidGlass',
    liquidGlassMode: 'sun',
    allowedTabs: ['orbs', 'books', 'audiobooks', 'sun', 'video'],
    aliases: ['albums', 'sun', 'photos_universe', 'الألبومات', 'ألبومات'],
  },
  {
    canonicalId: 'videos',
    page: 'liquidGlass',
    liquidGlassMode: 'video',
    allowedTabs: ['orbs', 'books', 'audiobooks', 'sun', 'video'],
    aliases: ['videos', 'video', 'reels', 'الفيديوهات'],
  },
  {
    canonicalId: 'art',
    page: 'art',
    artTab: 'photos',
    allowedTabs: ['photos', 'drawings', 'avatars'],
    aliases: ['art', 'museum', 'gallery', 'المتحف', 'الفن', 'لوحات'],
  },
  {
    canonicalId: 'magazines',
    page: 'magazines',
    aliases: ['magazines', 'magazine', 'المجلات', 'مجلات'],
  },
  {
    canonicalId: 'poetry',
    page: 'poetry',
    allowedTabs: ['poets', 'poems', 'quotes', 'saved'],
    aliases: ['poetry', 'poems', 'poets', 'الشعر', 'قصائد', 'شعر'],
  },
  {
    canonicalId: 'quran',
    page: 'quran',
    allowedTabs: ['shelf', 'mushaf', 'tafsir_book'],
    aliases: ['quran', 'mushaf', 'tafsir', 'القرآن', 'القران', 'القرآن_الكريم', 'المصحف', 'التفسير', 'تفسير'],
  },
  {
    canonicalId: 'retro',
    page: 'retro',
    aliases: ['retro', 'retro_world', 'win98', '98', 'الريترو', 'ريترو'],
  },
  {
    canonicalId: 'xp',
    page: 'xp',
    aliases: ['xp', 'winxp', 'ويندوز', 'إكس بي'],
  },
  {
    canonicalId: 'portrait',
    page: 'portrait',
    aliases: ['portrait', 'about', 'noureddin', 'who', 'من_أنا', 'عني', 'نورالدين'],
  },
  {
    canonicalId: 'room',
    page: 'room',
    aliases: [
      'room',
      'eternal_wall',
      'eternal-wall',
      'memory_wall',
      'wall',
      'الغرفة',
      'غرفة',
      'الجدار',
      'جدار_الذكريات',
      'الحائط',
    ],
  },
  {
    canonicalId: 'music_battle',
    page: 'musicBattle',
    allowedTabs: ['arena', 'path', 'standings', 'dashboard'],
    aliases: [
      'music_battle',
      'musicbattle',
      'music-battle',
      'battle',
      'arena',
      'معركة_الموسيقى',
      'بطولة_الموسيقى',
      'ساحة_الموسيقى',
      'تحدي_الأغاني',
    ],
  },
  {
    canonicalId: 'accounts',
    page: 'accounts',
    aliases: ['accounts', 'users', 'members', 'الحسابات', 'المستخدمين'],
  },
  {
    canonicalId: 'profile',
    page: 'profile',
    aliases: ['profile', 'account', 'user', 'حسابي', 'الملف_الشخصي'],
  },
  {
    canonicalId: 'ai_images',
    page: 'aiImages',
    allowedTabs: ['create', 'edit', 'vision', 'model3d', 'creative_labs', 'vault', 'explore'],
    aliases: ['ai_images', 'aiimages', 'images', 'image_gen', 'توليد_الصور', 'صور_الذكاء'],
  },
  {
    canonicalId: 'txt_to_audio',
    page: 'txtToAudio',
    allowedTabs: ['single', 'multi'],
    aliases: ['txt_to_audio', 'txttoaudio', 'tts', 'voice_studio', 'تحويل_النص_لصوت', 'النطق'],
  },
  {
    canonicalId: 'bg_re',
    page: 'bgRe',
    allowedTabs: ['single', 'bulk', 'background', 'text', 'effects', 'brush', 'adjust', 'export'],
    aliases: ['bg_re', 'bgre', 'background_remover', 'عزل_الخلفية', 'الخلفية'],
  },
  {
    canonicalId: 'sub',
    page: 'sub',
    aliases: ['sub', 'subtitles', 'lyrics_studio', 'الترجمة', 'الترجمة_والكلمات'],
  },
  {
    canonicalId: 'converter',
    page: 'converter',
    aliases: ['converter', 'convert', 'files', 'محول_الملفات', 'المحول'],
  },
  {
    canonicalId: 'photo_lab',
    page: 'photoLab',
    aliases: [
      'photo_lab',
      'photo-lab',
      'photolab',
      'photocraft',
      'مختبر_الصور',
      'محرر_الصور',
      'فوتو_لاب',
    ],
  },
  {
    canonicalId: 'chat',
    page: 'chat',
    aliases: ['chat', 'assistant', 'text_chat', 'المحادثة', 'الدردشة', 'شات'],
  },
  {
    canonicalId: 'call',
    page: 'call',
    aliases: ['call', 'voice', 'المكالمة', 'مكالمة'],
  },
  {
    canonicalId: 'ai_video',
    page: 'aiVideo',
    allowedTabs: [
      'generate',
      'upscale_vfi',
      'matting_erase',
      'relight_foley',
      'avatar_dub_swap',
      't2v',
      'i2v',
      'first_last',
      'lipsync',
      'upscale',
    ],
    aliases: [
      'ai_video',
      'aivideo',
      'ai-video',
      'video_gen',
      'video_studio',
      'فيديو',
      'توليد_الفيديو',
      'فيديو_الذكاء',
      'تحريك_الصور',
    ],
  },
  {
    canonicalId: 'voice_cloning',
    page: 'voiceCloning',
    aliases: ['voice_cloning', 'voicecloning', 'voice-cloning', 'clone_voice', 'استنساخ_الصوت', 'بصمة_الصوت', 'استوديو_الصوت_الذكي'],
  },
  {
    canonicalId: 'vocal_remover',
    page: 'vocalRemover',
    allowedTabs: ['separate', 'speech', 'master'],
    aliases: [
      'vocal_remover',
      'vocalremover',
      'vocal-remover',
      'stem_lab',
      'stem-lab',
      'audio_enhance',
      'audio-enhance',
      'stems',
      'demucs',
      'roformer',
      'mvsep',
      'auphonic',
      'cleanvoice',
      'karaoke',
      'فصل_الصوت',
      'فصل_اللحن',
      'عزل_الصوت',
      'ازالة_الموسيقى',
      'إزالة_الموسيقى',
      'كاريوكي',
      'ديموكس',
      'تنقية_الصوت',
      'ازالة_الضوضاء',
      'إزالة_الضوضاء',
      'ماسترينغ',
      'تحسين_الصوت',
      'اكابيلا',
      'أكابيلا',
    ],
  },
  {
    canonicalId: 'ai_music',
    page: 'aiMusic',
    allowedTabs: ['song_gen', 'hum_live', 'singing_vc', 'midi_analysis', 'sfx_clean_stems', 'instrumental', 'stems_mastering'],
    aliases: [
      'ai_music',
      'aimusic',
      'ai-music',
      'music_ai',
      'music-ai',
      'song_studio',
      'singing_studio',
      'استوديو_الأغاني',
      'تأليف_الموسيقى',
      'موسيقى_ذكاء_اصطناعي',
      'توليد_الأغاني',
      'استوديو_الغناء',
    ],
  },
  {
    canonicalId: 'ai_style_lab',
    page: 'aiStyleLab',
    allowedTabs: ['face_swap', 'fashion_tryon', 'hair_age_makeup', 'expressions', 'character_sheets'],
    aliases: [
      'ai_style_lab',
      'aistylelab',
      'ai-style-lab',
      'style_lab',
      'style-lab',
      'face_swap',
      'virtual_tryon',
      'الأزياء',
      'الملابس',
      'مختبر_الهوية',
      'مختبر_الأزياء',
      'تبديل_الوجه',
      'بروفا_ملابس',
    ],
  },
  ...CRAFT_SUITE_APPS.map((app): CanonicalPageEntry => ({
    canonicalId: app.slug.replace(/-/g, '_'),
    page: app.pageId,
    aliases: Array.from(
      new Set([
        ...app.aliases,
        app.slug,
        app.slug.replace(/-/g, '_'),
        app.craftSlug,
        app.label,
        app.labelAr,
      ]),
    ),
  })),
];

const TAB_ALIASES: Record<string, Record<string, string>> = {
  cinema: {
    movies: 'movies',
    movie: 'movies',
    films: 'movies',
    'أفلام': 'movies',
    'الأفلام': 'movies',
    series: 'series',
    shows: 'series',
    tvshows: 'series',
    'مسلسلات': 'series',
    'المسلسلات': 'series',
  },
  liquidGlass: {
    orbs: 'orbs',
    portal: 'orbs',
    books: 'books',
    'الكتب': 'books',
    audiobooks: 'audiobooks',
    'الكتب الصوتية': 'audiobooks',
    sun: 'sun',
    albums: 'sun',
    'الألبومات': 'sun',
    video: 'video',
    videos: 'video',
    'الفيديوهات': 'video',
  },
  art: {
    photos: 'photos',
    'صور': 'photos',
    drawings: 'drawings',
    paintings: 'drawings',
    'لوحات': 'drawings',
    avatars: 'avatars',
    'أفاتار': 'avatars',
  },
  poetry: {
    poets: 'poets',
    'الشعراء': 'poets',
    poems: 'poems',
    'القصائد': 'poems',
    quotes: 'quotes',
    'اقتباسات': 'quotes',
    saved: 'saved',
    'محفوظاتي': 'saved',
  },
  aiImages: {
    create: 'create',
    generate: 'create',
    'إنشاء': 'create',
    edit: 'edit',
    'تعديل': 'edit',
    vision: 'vision',
    analyze: 'vision',
    'تحليل': 'vision',
    model3d: 'model3d',
    '3d': 'model3d',
    creative_labs: 'creative_labs',
    creativelabs: 'creative_labs',
    'مختبرات_الإبداع': 'creative_labs',
    vault: 'vault',
    'صوري': 'vault',
    explore: 'explore',
    gallery: 'explore',
    'المعرض': 'explore',
  },
  txtToAudio: {
    single: 'single',
    'متحدث واحد': 'single',
    multi: 'multi',
    dialogue: 'multi',
    'حوار': 'multi',
  },
  bgRe: {
    single: 'single',
    bulk: 'bulk',
    background: 'background',
    text: 'text',
    effects: 'effects',
    brush: 'brush',
    adjust: 'adjust',
    export: 'export',
  },
  aiVideo: {
    generate: 'generate',
    upscale_vfi: 'upscale_vfi',
    matting_erase: 'matting_erase',
    relight_foley: 'relight_foley',
    avatar_dub_swap: 'avatar_dub_swap',
    t2v: 't2v',
    'نص إلى فيديو': 't2v',
    i2v: 'i2v',
    'صورة إلى فيديو': 'i2v',
    first_last: 'first_last',
    'إطار البداية والنهاية': 'first_last',
    lipsync: 'lipsync',
    'تحريك الوجوه': 'lipsync',
    upscale: 'upscale',
    'تحسين الفيديو': 'upscale',
  },
  aiMusic: {
    song_gen: 'song_gen',
    'تأليف وغناء كامل': 'song_gen',
    hum_live: 'hum_live',
    'الهمهمة لأغنية': 'hum_live',
    singing_vc: 'singing_vc',
    'تحويل صوت المغني': 'singing_vc',
    midi_analysis: 'midi_analysis',
    'تحليل MIDI': 'midi_analysis',
    sfx_clean_stems: 'sfx_clean_stems',
    'فصل المسارات والمؤثرات': 'sfx_clean_stems',
    instrumental: 'instrumental',
    'موسيقى وآلات': 'instrumental',
    stems_mastering: 'stems_mastering',
    'فصل مسارات وماسترينغ': 'stems_mastering',
  },
  aiStyleLab: {
    face_swap: 'face_swap',
    'تبديل الوجه': 'face_swap',
    fashion_tryon: 'fashion_tryon',
    'البروفا الافتراضية': 'fashion_tryon',
    hair_age_makeup: 'hair_age_makeup',
    'الشعر والعمر والمكياج': 'hair_age_makeup',
    expressions: 'expressions',
    'التعابير': 'expressions',
    character_sheets: 'character_sheets',
    'صحائف الشخصيات': 'character_sheets',
  },
  quran: {
    shelf: 'shelf',
    'الرف': 'shelf',
    'المكتبة': 'shelf',
    mushaf: 'mushaf',
    'المصحف': 'mushaf',
    tafsir_book: 'tafsir_book',
    'التفسير': 'tafsir_book',
  },
  vocalRemover: {
    separate: 'separate',
    stems: 'separate',
    vocals: 'separate',
    karaoke: 'separate',
    'فصل': 'separate',
    'فصل الصوت': 'separate',
    'فصل المسارات': 'separate',
    speech: 'speech',
    podcast: 'speech',
    cleanvoice: 'speech',
    denoise: 'speech',
    'تنظيف الكلام': 'speech',
    'تنظيف البودكاست': 'speech',
    'تنقية الكلام': 'speech',
    master: 'master',
    mastering: 'master',
    auphonic: 'master',
    apollo: 'master',
    'ماسترينغ': 'master',
    'الماسترينغ': 'master',
    'تحسين وترميم': 'master',
  },
  musicBattle: {
    arena: 'arena',
    'الساحة': 'arena',
    path: 'path',
    bracket: 'path',
    'المسار': 'path',
    standings: 'standings',
    'الترتيب': 'standings',
    dashboard: 'dashboard',
    'لوحتي': 'dashboard',
  },
  profile: {
    overview: 'overview',
    'نظرة عامة': 'overview',
    diary: 'diary',
    'يومياتي': 'diary',
    lists: 'lists',
    'قوائمي': 'lists',
    cinema: 'cinema',
    animation: 'animation',
    art: 'art',
    poetry: 'poetry',
    reading: 'reading',
    manga: 'manga',
    audio: 'audio',
    radio: 'radio',
    arcade: 'arcade',
    reviews: 'reviews',
  },
};

function normalizeToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/^nl\//i, '')
    .replace(/[\s-]+/g, '_');
}

export function isForbiddenTarget(raw: string | undefined): boolean {
  if (!raw) return false;
  const camelSplit = raw.replace(/([a-z\d])([A-Z])/g, '$1_$2');
  const normalized = normalizeToken(camelSplit);
  if (!normalized) return false;
  const segments = new Set(normalized.split(/[._:/]+/).filter(Boolean));
  return FORBIDDEN_TARGET_KEYWORDS.some((kw) => {
    if (normalized === kw || segments.has(kw)) return true;
    if (kw.includes('_')) {
      const boundaryRe = new RegExp(`(?:^|[._:/])${kw}(?:$|[._:/])`);
      return boundaryRe.test(normalized);
    }
    return false;
  });
}

export function resolveCanonicalPageTarget(raw: string | undefined): CanonicalPageEntry | null {
  if (!raw) return null;
  if (isForbiddenTarget(raw)) return null;

  const normalized = normalizeToken(raw);
  if (!normalized) return null;

  for (const entry of ALLOWED_PAGE_ENTRIES) {
    if (normalizeToken(entry.canonicalId) === normalized || normalizeToken(String(entry.page)) === normalized) {
      return entry;
    }
    if (entry.aliases.some((alias) => normalizeToken(alias) === normalized)) {
      return entry;
    }
  }
  return null;
}

export function resolveTabForPage(page: PageId, rawTab: string | undefined): string | null {
  if (!rawTab) return null;
  if (isForbiddenTarget(rawTab)) return null;
  const normalized = normalizeToken(rawTab);
  const pageMap = TAB_ALIASES[page];
  if (!pageMap) return null;
  if (pageMap[normalized]) return pageMap[normalized];
  if (pageMap[rawTab.trim().toLowerCase()]) return pageMap[rawTab.trim().toLowerCase()];
  return null;
}

export const CLICK_CONTROL_ALLOWLIST = new Set<string>([
  'ai-images.generate',
  'tts.generate',
  'bgre.remove',
  'cinema.toggle-search',
  'cinema.play-primary',
  'cinema.watch-trailer',
  'cinema.back',
  'anime.play-primary',
  'music.play-first',
  'poetry.play-recitation',
  'sub.start-cloud-render',
  'sub.start-trial-render',
  'converter.start',
  'videdit.open-export',
  'call.toggle-camera',
  'call.toggle-mute',
  'call.end',
  'call.minimize',
  'xp.exit',
  'ai-video.generate',
  'voice-cloning.generate',
  'vocal-remover.start',
  'vocal-remover.cancel',
  'ai-music.generate',
  'ai-style-lab.generate',
  'quran.open-mushaf',
  'quran.play-recitation',
]);

export function isAllowedClickControlId(id: string | undefined): boolean {
  if (!id) return false;
  if (isForbiddenTarget(id)) return false;
  return CLICK_CONTROL_ALLOWLIST.has(id.trim());
}
