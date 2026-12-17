/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Centralized runtime SEO metadata catalog for Home and all 29 public NL routes.
 * Syncs document title, meta description, canonical link, and Open Graph / Twitter tags
 * whenever the user navigates between sections or tools inside the SPA.
 */

import {
  CRAFT_APP_BY_PAGE_ID,
  CRAFT_SUITE_APPS,
  isCraftSuitePageId,
  type CraftSuiteSlug,
} from '../features/craftSuite/craftSuiteRegistry';

export const SITE_ORIGIN = 'https://noureddinelmobaraki.pages.dev';
export const SITE_BASE = '';
export const SITE_DOMAIN = SITE_ORIGIN;
export const DEFAULT_OG_IMAGE = `${SITE_DOMAIN}/og-image.jpg`;

export interface RouteSeoMeta {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly canonical: string;
  readonly ogType?: 'website' | 'profile';
}

export const PUBLIC_ROUTE_SLUGS = [
  'bg-re',
  'ai-images',
  'photo-lab',
  'txt-to-audio',
  'video-lab',
  'audio-lab',
  'design-lab',
  'motion-lab',
  'vector-lab',
  'pdf-lab',
  'deck-lab',
  'sheet-lab',
  'word-lab',
  'cad-lab',
  '3d-lab',
  'converter',
  'sub',
  'chat',
  'call',
  'ai-video',
  'voice-cloning',
  'vocal-remover',
  'ai-music',
  'ai-style-lab',
  'music',
  'music-battle',
  'radio',
  'earth',
  'room',
  'albums',
  'movies',
  'series',
  'anime',
  'cartoon',
  'sharat',
  'noir',
  'commercials',
  'tv',
  'poetry',
  'quran',
  'books',
  'audiobooks',
  'magazines',
  'manga',
  'art',
  'games',
  'retro',
  'xp',
  'videos',
  'about',
] as const;

export type PublicRouteSlug = (typeof PUBLIC_ROUTE_SLUGS)[number];
export type RouteSeoKey = 'home' | PublicRouteSlug;

function routeEntry(
  slug: PublicRouteSlug,
  title: string,
  description: string,
  ogType: 'website' | 'profile' = 'website',
): RouteSeoMeta {
  return {
    slug,
    title,
    description,
    canonical: `${SITE_DOMAIN}/${slug}/`,
    ogType,
  };
}

const CRAFT_SUITE_SEO_ENTRIES = Object.fromEntries(
  CRAFT_SUITE_APPS.map((app) => [
    app.slug,
    routeEntry(app.slug, app.seoTitle, app.seoDescription),
  ]),
) as Record<CraftSuiteSlug, RouteSeoMeta>;

export const ROUTE_SEO_META: Record<RouteSeoKey, RouteSeoMeta> = {
  home: {
    slug: '',
    title: 'Noureddin El Mobaraki (Nordine GB / NL) — All in One, One in All',
    description:
      'Noureddin El Mobaraki (Nordine GB / NL) — All in One, One in All. نور الدين المباركي: منصة تجمع الأعمال الإبداعية، المكتبات الثقافية، وأدوات الذكاء الاصطناعي المجانية في المتصفح.',
    canonical: `${SITE_DOMAIN}/`,
    ogType: 'website',
  },
  'bg-re': routeEntry(
    'bg-re',
    'إزالة خلفية الصور مجاناً بالذكاء الاصطناعي | Free AI Background Remover — BG RE | NL',
    'أداة إزالة خلفية الصور والقص الذكي مجاناً في المتصفح 100% بدون رفع للخادم أو تسجيل. Remove image backgrounds locally in your browser with AI precision and instant PNG export.',
  ),
  'ai-images': routeEntry(
    'ai-images',
    'توليد وتعديل الصور بالذكاء الاصطناعي مجاناً | Free AI Image Studio — AI Images | NL',
    'استوديو توليد وتعديل الصور والمجسمات بالذكاء الاصطناعي مباشرة من المتصفح مجاناً. Create, upscale, and transform images with AI models inside NL Studio.',
  ),
  'photo-lab': routeEntry(
    'photo-lab',
    'مختبر الصور الاحترافي ومحرر PhotoCraft بالذكاء الاصطناعي مجاناً | PhotoLab — NL',
    'محرر صور احترافي في المتصفح بمحرك PhotoCraft WebAssembly/WebGPU مع 7 أدوات ذكاء اصطناعي مجانية: إزالة الخلفية، قناع العنصر، التعديل والتوسيع والتكبير وتوليد الصور والبحث المرخص Openverse وIconify.',
  ),
  'txt-to-audio': routeEntry(
    'txt-to-audio',
    'تحويل النص إلى صوت بالذكاء الاصطناعي مجاناً | Free Text to Speech (TTS) — NL',
    'حوّل النصوص العربية والإنجليزية إلى صوت طبيعي احترافي مجاناً في المتصفح مع تنزيل فوري. Free browser-based AI Text-to-Speech studio with Arabic and English voices.',
  ),
  ...CRAFT_SUITE_SEO_ENTRIES,
  converter: routeEntry(
    'converter',
    'محوّل الملفات والوسائط الشامل مجاناً | Free File & Media Converter — Converter | NL',
    'حوّل الصور، الصوت، الفيديو، والمستندات محلياً في المتصفح بأمان وسرعة وبدون حدود. Free private browser-based converter for audio, video, image, and document formats.',
  ),
  sub: routeEntry(
    'sub',
    'استوديو الترجمة ومحاذاة الكلمات (SRT / LRC) مجاناً | Subtitle & Lyrics Sync — Sub | NL',
    'أداة احترافية لإنشاء ومحاذاة ملفات الترجمة SRT و VTT وكلمات الأغاني LRC بدقة عالية في المتصفح. Free browser subtitle editor and timed lyrics alignment studio.',
  ),
  chat: routeEntry(
    'chat',
    'المحادثة الذكية بالذكاء الاصطناعي مجاناً | Multi-Model AI Chat Studio — Chat | NL',
    'تحدث مع نماذج الذكاء الاصطناعي بالعربية والإنجليزية مجاناً داخل استوديو NL الذكي. Fast, clean AI chat workspace supporting Arabic, English, and French.',
  ),
  call: routeEntry(
    'call',
    'مكالمات صوتية وفيديو فورية في المتصفح مجاناً | Instant Browser Voice & Video Call — NL',
    'أجرِ مكالمات صوتية ومرئية فورية مجاناً من المتصفح بدون تثبيت تطبيقات. Free instant peer-to-peer browser voice and video calling inside NL.',
  ),
  'ai-video': routeEntry(
    'ai-video',
    'استوديو توليد الفيديو وتحريك الشخصيات بالذكاء الاصطناعي مجاناً | Free AI Video & Lip-Sync Studio — NL',
    'ولّد مقاطع فيديو سينمائية من النص أو الصور، وحرّك الصور الشخصية بالمزامنة الشفوية والصوت مجاناً في المتصفح. Free browser-based AI Video, image-to-video, first-to-last frame, and lip-sync avatar studio.',
  ),
  'voice-cloning': routeEntry(
    'voice-cloning',
    'استوديو استنساخ الصوت وإنشاء الشخصيات الصوتية مجاناً | Free AI Voice Cloning Studio — NL',
    'استنسخ أي صوت من عينة قصيرة (3 إلى 10 ثوانٍ) مع دعم اللغة العربية الأصلي وحفظ الشخصيات الصوتية في متصفحك مجاناً. Free zero-shot neural voice cloning studio with native Arabic support and saved voice profiles.',
  ),
  'vocal-remover': routeEntry(
    'vocal-remover',
    'فصل الصوت عن الموسيقى وتنقية البودكاست والماسترينغ مجاناً | Free AI Vocal Remover & Stem Separator — NL',
    'استوديو فصل الصوت عن اللحن (BS-RoFormer وDemucs 4/6 مسارات وكاريوكي) وتنظيف البودكاست (Cleanvoice) والماسترينغ الإذاعي (Auphonic) مع تنقية صوت محلية مجانية بواجهة ويندوز 95 الكلاسيكية. Free AI vocal remover, stem separator, podcast cleaner, and audio mastering studio.',
  ),
  'ai-music': routeEntry(
    'ai-music',
    'استوديو التأليف الموسيقي والغناء بالذكاء الاصطناعي مجاناً | Free AI Music & Singing Studio — NL',
    'ألّف أغانٍ كاملة بالكلمات والألحان، حوّل صوت المغني، واعزل مسارات الغناء والموسيقى بدقة 48kHz مجاناً في المتصفح. Free AI song generator, singing voice conversion, and stem mastering studio.',
  ),
  'ai-style-lab': routeEntry(
    'ai-style-lab',
    'مختبر الهوية والأزياء والتجميل بالذكاء الاصطناعي مجاناً | Free AI Style, Face & Fashion Lab — NL',
    'تبديل الوجوه بدقة فوتوغرافية، البروفا الافتراضية للملابس، نقل تسريحات الشعر 2D/3D، تحويل العمر، المكياج الرقمي، وصحائف الشخصيات المتماسكة مجاناً في المتصفح.',
  ),
  music: routeEntry(
    'music',
    'NL Music — Noureddin El Mobaraki (Nordine GB / NL) | All in One, One in All',
    'NL Music — All in One, One in All. استمع لأعمال NL (Noureddin El Mobaraki) ومكتبة الموسيقى.',
  ),
  'music-battle': routeEntry(
    'music-battle',
    'NL Music Battle Arena — Audio Tournaments & Bracket Battles | NL',
    'Compete in interactive music bracket tournaments, head-to-head song battles, and live audio showdowns inside NL Music Battle Arena.',
  ),
  radio: routeEntry(
    'radio',
    'راديو العالم الحي و Lo-Fi — NL Radio | World Live Radio Stations',
    'استمع مباشرة إلى آلاف محطات الراديو العالمية والعربية والمغربية ومحطات Lo-Fi والأنمي والقرآن عبر HTTPS مع مؤقت النوم والجزيرة الديناميكية في NL Radio.',
  ),
  earth: routeEntry(
    'earth',
    'عين الإله — NL Earth | خريطة الأرض 3D الحية والفضاء والطيران',
    'استكشف الكرة الأرضية ثلاثية الأبعاد بـ 60 إطاراً في الثانية مع بث مباشر لحركة الطيران والأقمار الصناعية ISS والزلازل ورادار الأمطار وكاميرات المدن وقنوات الأخبار 24/7 في NL Earth.',
  ),
  room: routeEntry(
    'room',
    'Room — The Eternal Wall | NL',
    'An endless lit plaster memory wall in NL where notes, photos, voice recordings, songs, and videos live together forever.',
  ),
  albums: routeEntry(
    'albums',
    'ألبومات NL — Noureddin El Mobaraki (Nordine GB) | NL Albums',
    'استكشف ألبومات ومشاريع NL (Noureddin El Mobaraki / Nordine GB) الكاملة في تجربة بصرية تفاعلية. Full discography and curated albums archive on NL.',
  ),
  movies: routeEntry(
    'movies',
    'NL Cinema — مكتبة الأفلام العالمية والعربية | Movies Hub — NL',
    'تصفح واكتشف أحدث وأفضل الأفلام العالمية والعربية في قسم NL Cinema مع تفاصيل كاملة وتقييمات. Curated cinema discovery hub inside NL.',
  ),
  series: routeEntry(
    'series',
    'NL Series — مكتبة المسلسلات العالمية والعربية | TV Series Hub — NL',
    'تصفح أشهر المسلسلات والمواسم والحلقات في قسم NL Series بواجهة سينمائية سريعة. Discover trending and classic TV series on NL.',
  ),
  anime: routeEntry(
    'anime',
    'NL Anime — عالم الأنمي والمانجا | Anime Catalog & Discovery — NL',
    'اكتشف أفضل مسلسلات وأفلام الأنمي مع الحلقات والتصنيفات في قسم NL Anime. Browse top seasonal and classic anime inside NL.',
  ),
  cartoon: routeEntry(
    'cartoon',
    'NL Cartoon — كرتون الزمن الجميل وسبيستون | Classic Cartoons — NL',
    'استعد ذكريات الطفولة مع أرشيف مسلسلات الكرتون الكلاسيكية وسبيستون المدبلجة في NL Cartoon. Nostalgic classic cartoons archive.',
  ),
  sharat: routeEntry(
    'sharat',
    'NL Sharat — شارات الكرتون والأنمي الكلاسيكية | Classic Opening Songs — NL',
    'استمع إلى أجمل شارات الكرتون والأنمي العربية الكلاسيكية بجودة عالية داخل NL Sharat. Curated archive of classic Arabic cartoon openings.',
  ),
  noir: routeEntry(
    'noir',
    'NL Noir — السينما الكلاسيكية والأفلام بالأبيض والأسود | Classic Noir Cinema — NL',
    'مكتبة مختارة من روائع السينما الكلاسيكية وأفلام النوار بالأبيض والأسود في NL Noir. Curated vintage cinema and classic film noir collection.',
  ),
  commercials: routeEntry(
    'commercials',
    'إعلانات الزمن الجميل — أرشيف الإعلانات الكلاسيكية | Vintage TV Commercials — NL',
    'أرشيف فريد لإعلانات التلفزيون الكلاسيكية وذكريات الزمن الجميل في NL Commercials. Nostalgic archive of vintage television commercials.',
  ),
  tv: routeEntry(
    'tv',
    'NL TV — قنوات البث التلفزيوني المباشر | Live TV Streaming — NL',
    'شاهد قنوات البث التلفزيوني المباشر والمتنوعة من المتصفح بواجهة سريعة في NL TV. Browser-based live TV channel directory and player.',
  ),
  poetry: routeEntry(
    'poetry',
    'ديوان الشعر العربي والمعلقات — NL Poetry | Arabic Poetry Archive',
    'اقرأ واستكشف روائع الشعر العربي الفصيح، المعلقات، ودواوين أبرز الشعراء عبر العصور في NL Poetry. Classical Arabic poetry & poets archive.',
  ),
  quran: routeEntry(
    'quran',
    'القرآن الكريم — المصحف الشريف الكامل مع التفاسير والتلاوة | NL Quran',
    'المصحف الشريف الكامل 604 صفحة بالرسم العثماني والتجويد مع 5 تفاسير معتمدة وتلاوات بصوت القراء و90+ ترجمة ومتابعة الختمة.',
  ),
  books: routeEntry(
    'books',
    'مكتبة الكتب الإلكترونية المجانية — NL Books | Free Digital Library',
    'تصفح واقرأ آلاف الكتب الرقمية المجانية والعالمية في مكتبة NL Books التفاعلية. Open digital books library powered by open archives.',
  ),
  audiobooks: routeEntry(
    'audiobooks',
    'الكتب الصوتية المجانية — NL Audiobooks | Free Audiobooks Library',
    'استمع إلى مجموعة واسعة من الكتب الصوتية المجانية مباشرة من المتصفح في NL Audiobooks. Free browser audiobooks streaming library.',
  ),
  magazines: routeEntry(
    'magazines',
    'المجلات الرقمية والأرشيف الصحفي — NL Magazines | Digital Magazines',
    'تصفح أرشيف المجلات الرقمية والثقافية والفنية في قسم NL Magazines. Digital magazines and editorial archives inside NL.',
  ),
  manga: routeEntry(
    'manga',
    'مكتبة المانجا والمانهوا — NL Manga | Free Arabic & Global Manga Reader',
    'اقرأ آلاف المانجا والمانهوا والويب-تون بالعربية والإنجليزية والفرنسية مع قارئ احترافي (عمودي وصفحة بصفحة) وحفظ التقدم والربط بالأنمي في NL Manga.',
  ),
  art: routeEntry(
    'art',
    'معرض الفنون والصور والرسومات — NL Art Hub | Fine Art & Drawings',
    'استكشف معرض NL للفنون التشكيلية، المتاحف العالمية، الصور، ورسومات نور الدين المباركي. Curated fine art, photography, and original drawings hub.',
  ),
  games: routeEntry(
    'games',
    'ألعاب ريترو كلاسيكية أونلاين مجاناً — NL Retro Games | Play in Browser',
    'العب ألعاب الريترو والأركيد الكلاسيكية مباشرة في المتصفح مجاناً بدون تحميل في NL Games. Free classic retro browser games collection.',
  ),
  retro: routeEntry(
    'retro',
    'عالم إنترنت التسعينات التفاعلي — NL Retro World | 90s Web Experience',
    'عِش تجربة الإنترنت كما كانت في التسعينات مع فنون GeoCities والموسيقى في عالم NL Retro. Interactive 90s retro web art experience by Noureddin El Mobaraki.',
  ),
  xp: routeEntry(
    'xp',
    'محاكي ويندوز XP في المتصفح مجاناً | Windows XP Browser Simulator — NL XP',
    'جرّب سطح مكتب ويندوز XP الكلاسيكي وتطبيقاته وألعابه مباشرة داخل المتصفح مجاناً في NL XP. Interactive nostalgic Windows XP desktop simulator in your browser.',
  ),
  videos: routeEntry(
    'videos',
    'فيديوهات الرسم والفن البصري — NL Videos & Drawings | Noureddin El Mobaraki',
    'شاهد مجموعة فيديوهات الرسم القصيرة والأعمال البصرية للفنان نور الدين المباركي (Nordine GB / NL). Original drawing timelapses and visual clips on NL.',
  ),
  about: routeEntry(
    'about',
    'Noureddin El Mobaraki (Nordine GB / NL) — About | من هو',
    'نور الدين المباركي (Noureddin El Mobaraki) — Nordine GB على منصات التواصل وNL على سبوتيفاي. مبتكر مستقل متعدد التخصصات، في مكان ما في إفريقيا. All in One, One in All.',
    'profile',
  ),
};

export function resolveActiveSeoKey(params: {
  activeOverlayId: string | null;
  isSeriesOpen: boolean;
  liquidGlassMode: 'orbs' | 'video' | 'sun' | 'books' | 'audiobooks';
  pathname: string;
}): RouteSeoKey {
  const { activeOverlayId, isSeriesOpen, liquidGlassMode, pathname } = params;
  if (!activeOverlayId) return 'home';

  if (isCraftSuitePageId(activeOverlayId)) {
    return CRAFT_APP_BY_PAGE_ID[activeOverlayId].slug;
  }

  switch (activeOverlayId) {
    case 'bgRe':
      return 'bg-re';
    case 'aiImages':
      return 'ai-images';
    case 'photoLab':
      return 'photo-lab';
    case 'txtToAudio':
      return 'txt-to-audio';
    case 'converter':
      return 'converter';
    case 'sub':
      return 'sub';
    case 'chat':
      return 'chat';
    case 'call':
      return 'call';
    case 'aiVideo':
      return 'ai-video';
    case 'voiceCloning':
      return 'voice-cloning';
    case 'vocalRemover':
      return 'vocal-remover';
    case 'aiMusic':
      return 'ai-music';
    case 'aiStyleLab':
      return 'ai-style-lab';
    case 'music':
      return 'music';
    case 'musicBattle':
      return 'music-battle';
    case 'radio':
      return 'radio';
    case 'earth':
      return 'earth';
    case 'room':
      return 'room';
    case 'cinema':
      return isSeriesOpen ? 'series' : 'movies';
    case 'anime':
      return 'anime';
    case 'cartoon':
      return 'cartoon';
    case 'sharat':
      return 'sharat';
    case 'noir':
      return 'noir';
    case 'commercials':
      return 'commercials';
    case 'tv':
      return 'tv';
    case 'poetry':
      return 'poetry';
    case 'quran':
      return 'quran';
    case 'magazines':
      return 'magazines';
    case 'manga':
      return 'manga';
    case 'art':
      return 'art';
    case 'games':
      return 'games';
    case 'retro':
      return 'retro';
    case 'xp':
      return 'xp';
    case 'portrait':
      return /\/about(?:\/|$)/i.test(pathname) ? 'about' : 'about';
    case 'liquidGlass':
      if (liquidGlassMode === 'sun') return 'albums';
      if (liquidGlassMode === 'books') return 'books';
      if (liquidGlassMode === 'audiobooks') return 'audiobooks';
      if (liquidGlassMode === 'video') return 'videos';
      return 'home';
    default:
      return 'home';
  }
}
