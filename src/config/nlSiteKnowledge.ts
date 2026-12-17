/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Tier 2 — Map-Indexed Website Knowledge Base (10 focused shards).
 * - Used in /NL/call via local NON_BLOCKING tool `get_nl_site_info(section)` (< 1 ms in RAM)
 * - Mirrored in cloudflare/worker.js via < 0.5 ms `routeSiteKnowledgeByQuery` middleware
 */

export type SiteSectionId =
  | 'overview_and_tips'
  | 'me_portfolio_and_songs'
  | 'nl_music_streaming'
  | 'movies_series_cinema'
  | 'anime_cartoon_sharat'
  | 'nl_tv_and_games'
  | 'ai_studio_chat_call_images'
  | 'creative_tools_media_design'
  | 'nostalgia_xp_retro_noir'
  | 'culture_poetry_art_accounts'
  | 'manga'
  | 'radio'
  | 'earth'
  | 'elohim_tastes_and_refs'
  | 'nl_story_and_contact';

export interface SiteMapIndexEntry {
  id: SiteSectionId;
  title: string;
  routes: readonly string[];
  summary: string;
  keywords: readonly string[];
}

export const NL_SITE_ORIGIN = 'https://noureddinelmobaraki.pages.dev';

export const NL_SITE_SECTIONS: Record<SiteSectionId, string> = {
  overview_and_tips: [
    `NL Website Overview (${NL_SITE_ORIGIN}/):`,
    '- Official domain: https://noureddinelmobaraki.pages.dev/ — an all-in-one personal universe built by Noureddin ("الكل للكل والكل للواحد").',
    '- Main Launcher (`/`): interactive Solar System / Deep Space launcher organizing every hub (Me/Portfolio, Listen, Watch, Play, Read, Art, Nostalgia, AI Tools, Browser Tools) plus Dynamic Island quick switcher and global search.',
    '- Best Experience Tips: Always recommend **Brave Browser** (clean, ad-free streaming & browsing) and a **Desktop / PC instead of Mobile** (Noureddin does not have time to maintain a more stable mobile version, so desktop is the preferred experience).',
    '- Paid work / commissions: Noureddin is not interested in paid freelance or commissions; he builds purely out of passion.',
  ].join('\n'),

  me_portfolio_and_songs: [
    'Me / Personal Portfolio & Original Songs (`/about`):',
    '- Personal showcase of Noureddin: Hero intro, original music releases ("My Songs") with synced `.lrc`/`.sbv`/`.srt` lyrics & floating video tether, personal drawings/animations pendulum showcase, Lens photography gallery, MeBit pixel-art portraits, interactive Portrait room, YouTube hub, and Contact section.',
    '- Visitors can play Noureddin’s original tracks with synchronized lyrics directly on the portfolio or explore his visual artwork and photography.',
  ].join('\n'),

  nl_music_streaming: [
    'NL Music Streaming & Liquid-Glass Albums (`/music`, `/liquid-glass`):',
    '- `/music`: Full music player with curated catalog, playlists, cloud sync, 10-band equalizer, real-time 2D visualizer, synced lyrics panel, shuffle deck, artist HD `ClearLogo` headers (Fanart.tv), and offline/portable tools.',
    '- `/liquid-glass`: Liquid-Glass Portal featuring the Sun Albums 3D fisheye mesh album explorer, synced album lyrics stage, plus unified portals into Books (`/books`) and Audiobooks (`/audiobooks`).',
  ].join('\n'),

  movies_series_cinema: [
    'Movies & Series Cinema (`/movies`, `/series`):',
    '- `/movies` and `/series`: Full streaming cinema hubs with curated TMDB shelves, official transparent HD `ClearLogo` titles (Fanart.tv) in hero banners and detail modals, hero trailers, multi-server failover, synced multi-language subtitles (Arabic/English/French), watchlist, continue-watching cloud progress, community half-star reviews, and optional peer-assisted download manager.',
    '- Tip: Recommend **Brave Browser** and **Desktop / PC** for the smoothest ad-free cinema playback.',
  ].join('\n'),

  anime_cartoon_sharat: [
    'Anime, Nostalgia Cartoons & Spacetoon Sharat (`/anime`, `/cartoon`, `/sharat`):',
    '- `/anime`: Dedicated anime catalog with seasonal/genre shelves, episode grids, multi-source streams, and styled `.ass`/`.vtt` subtitles.',
    '- `/cartoon`: Classic Arabic & global cartoons organized by interactive Spacetoon Celestial Planet orbs (Action, Adventure, Sports, Zumurroda, Bonbon, Comedy, Movies, Science, History, etc.) plus MBC3, Jeem, Space Power, and classic archives.',
    '- `/sharat`: Dedicated Spacetoon & classic Arabic cartoon theme songs (شارات سبيستون) audio stage with poster visuals and curated planet catalogs.',
  ].join('\n'),

  nl_tv_and_games: [
    'NL Live TV, Radio & Retro/Browser Games (`/tv`, `/games`):',
    '- `/tv`: Live international & Arabic IPTV television channels by country, instant channel zapping, live EPG program ribbon, stream health probing, TV recorder, plus Global Live Radio stage.',
    '- `/games`: Playable in-browser arcade supporting Flash/Ruffle games, DOSBox classics, Retro Console emulators, PC WebAssembly titles, HTML5 browser games, save states, physical gamepad support, custom PC game bundles, PLUS the **Radar & Free Deals (`رادار المجانيات والتخفيضات`)** tab tracking live 100% free giveaways (GamerPower), Steam/Epic/GOG discounts (CheapShark), and forever free Browser/PC games (FreeToGame).',
  ].join('\n'),

  ai_studio_chat_call_images: [
    'NL AI Studio — Chat, Live Call, AI Images, AI Video, Voice Cloning, Vocal Remover, AI Music & AI Style Lab (`/chat`, `/call`, `/ai-images`, `/ai-video`, `/voice-cloning`, `/vocal-remover`, `/ai-music`, `/ai-style-lab`):',
    '- `/chat`: Multi-provider racing AI Chat Studio with deduplicated unified models (Auto Smart Router, Nemotron 3 Ultra 550B, DeepSeek V4.1 Flash, Gemini 3.8 Flash, Gemma 4 31B, GLM-4.7/5.3 Flash, Kimi K2/K3.1, GPT-OSS 120B, Qwen 3.8, Llama 4 Scout, Llama 3.3 70B, Mistral Large, Nemotron 3.5 Super VL Vision/OCR), parallel multi-thought streaming, automatic same-model & cross-model failover, custom Skills (`@skill`), Persistent Memory, Vision/OCR, TTS read-aloud, and in-chat image generation/editing.',
    '- `/call`: Minimalist real-time bidirectional Voice & Video Call studio with an audio-reactive 3D Liquid-Glass Orb, camera/screen-share vision, 10 voices, optional live captions & web search, and instant NL site knowledge lookup.',
    '- `/ai-images`: Multi-model AI image generation & editing studio with 4x super-resolution & face restoration, Explore gallery, personal vault, aspect/tier controls, 4-engine 3D `.glb` orbit viewer, and Creative Labs (`sketch`, `outpaint`, `relight`, `SVG`, `depth`).',
    '- `/ai-video`: Multi-engine AI Video & Lip-Sync Studio supporting Text-to-Video, Image-to-Video, First-to-Last Frame interpolation, talking avatar lip-sync, 4K/120fps video upscaling, matting/inpainting, and spherical relight/foley.',
    '- `/voice-cloning`: Crimson Zero-Shot Neural Voice Cloning Studio with native Arabic & multilingual voice cloning from a 3–10s audio sample, emotion/exaggeration controls, and persistent saved Voice Character Profiles.',
    '- `/vocal-remover`: Retro Windows 95 AI Vocal Remover, Stem Separator & Audio Enhancer studio (distinct from the `/audio-lab` SoundCraft WASM DAW). Supports MVSEP (BS-RoFormer, Mel-Band RoFormer, HTDemucs 4/6-stem, Karaoke Lead vs Backing, DeReverb, DeNoise, Apollo MP3 restoration), Cleanvoice v2 (podcast filler/stutter/silence/noise cleanup), Auphonic (broadcast leveling, AutoEQ, LUFS mastering & deverb), HF ZeroGPU fallbacks, and a 100% free in-browser local speech denoiser, plus a synchronized multi-track stem mixer with A/B compare and 1-click handoff to `/sub`, `/voice-cloning`, and `/audio-lab`.',
    '- `/ai-music`: Emerald-Gold AI Music & Singing Studio featuring 25 engines for full-song vocal & instrumental generation, live hum-to-song capture, zero-shot singing voice conversion, audio-to-MIDI/chords analysis, stem separation, and 48kHz super-resolution mastering.',
    '- `/ai-style-lab`: Rose-Amber AI Style, Face & Fashion Lab with 23 specialized engines across 5 windows: Face Swap & Portrait Fusion, Virtual Try-On & Fashion, Hair/Age/Makeup (with 3D hair `.glb` export), Facial Expressions & Pose, and Consistent Character Sheets.',
  ].join('\n'),

  creative_tools_media_design: [
    'Creative Media, PhotoLab & NL Craft Suite (11 Full-Screen WASM Labs) (`/photo-lab`, `/video-lab`, `/audio-lab`, `/design-lab`, `/motion-lab`, `/vector-lab`, `/pdf-lab`, `/deck-lab`, `/sheet-lab`, `/word-lab`, `/cad-lab`, `/3d-lab`, `/sub`, `/bg-re`, `/txt-to-audio`, `/converter`):',
    '- `/photo-lab`: Layered photo editor powered by PhotoCraft WASM/WebGPU plus 7 free AI tools (BG remove, subject mask, inpaint, outpaint, upscale, text-to-image, Openverse/Iconify search).',
    '- **NL Craft Suite (11 Full-Screen WebAssembly / WebGPU Labs — 100% private in-browser):**',
    '  - `/video-lab` (FilmCraft): Full-screen WASM/WebGPU multi-track video editor.',
    '  - `/audio-lab` (SoundCraft): Full-screen WASM audio DAW & mastering studio.',
    '  - `/design-lab` (FigCraft): Full-screen UI & layout design studio (open-source Figma alternative).',
    '  - `/motion-lab` (EffectCraft): Full-screen motion graphics, keyframes & VFX compositing lab.',
    '  - `/vector-lab` (VectorCraft): Full-screen vector illustration & SVG logo studio.',
    '  - `/pdf-lab` (PdfCraft): Full-screen PDF editor, annotator & page organizer.',
    '  - `/deck-lab` (DeckCraft): Full-screen slide deck & presentation studio.',
    '  - `/sheet-lab` (GridCraft): Full-screen spreadsheet & formula engine.',
    '  - `/word-lab` (WordCraft): Full-screen document processor & report editor.',
    '  - `/cad-lab` (CadCraft): Full-screen precision 2D/3D CAD drafting studio.',
    '  - `/3d-lab` (TextureCraft): Full-screen procedural 3D PBR material & texture studio.',
    '- `/sub`: Subtitle alignment & timing studio PLUS the native React **18-mode Editorial Lyrics Studio** (WebGL shaders, optical frames, typography & beat-reactive video export, `.srt`/`.ass`/`.vtt`/`.lrc` export).',
    '- `/bg-re`: AI background remover & compositor with before/after stage and bulk batch processing.',
    '- `/txt-to-audio`: Studio Text-to-Speech synthesizer with single-speaker and multi-speaker dialogue editor, voice library, and **Speechify HD voices**.',
    '- `/converter`: All-in-one in-browser FFmpeg & media converter for audio, video, images, and subtitle/data formats, PLUS the **Live Currency Converter (`محوّل العملات الحي`)** supporting MAD, USD, EUR, SAR, AED, GBP and 150+ currencies.',
  ].join('\n'),

  nostalgia_xp_retro_noir: [
    'Nostalgia Worlds — Windows XP, Retro 90s/2000s, Film Noir & Commercials (`/xp`, `/retro`, `/noir`, `/commercials`):',
    '- `/xp`: Interactive nostalgic Windows XP desktop simulation inside the browser.',
    '- `/retro`: Retro personal world experience with floating personal photos and nostalgic web atmosphere.',
    '- `/noir`: Classic black-and-white Film Noir cinema archive and curated shelves.',
    '- `/commercials`: Nostalgic classic TV commercials archive.',
  ].join('\n'),

  culture_poetry_art_accounts: [
    'Culture, Literature, Art & Community Accounts (`/quran`, `/poetry`, `/art`, `/magazines`, `/books`, `/audiobooks`, `/accounts`, `/profile`):',
    '- `/quran`: Full 604-page Uthmani/Tajweed Madani Mushaf reader with authentic parchment spread, 5 classical Tafsirs (Ibn Kathir, Muyassar, Sa\'di, Jalalayn, Tabari), verse-by-verse reciters, 90+ language translations, Surah/Juz/Hizb navigation, Khatmah completion tracking, AND **Prayer Times, Hijri Calendar & Qibla Compass (`مواقيت الصلاة والقبلة`)**.',
    '- `/poetry`: Classical & modern Arabic poetry archive with poet medallions, full poem reader modal, and narrated poem audio player.',
    '- `/art`: Art Hub featuring world museum collections, photography galleries, a dedicated **Stock & B-Roll HD Media Hub (Unsplash / Pexels / Pixabay)** for royalty-free photos & videos with 1-click handoff to `/design-lab` and `/bg-re`, personal drawings/pixel art, color harmony extraction, and an Avatar Creator studio.',
    '- `/magazines`: Curated digital magazines reader with bookmarks.',
    '- `/books` & `/audiobooks`: Open-library books, manga reader, classical Arabic manuscripts/Turath spread viewer, TTS reader, and multi-chapter audiobooks with listening progress.',
    '- `/accounts` & `/profile`: Community directory of NL accounts, public profiles, personal showcase, favorite songs/movies, profile theme song, inbox notifications, and Letterboxd integration.',
  ].join('\n'),

  manga: [
    'Manga & Manhwa Library (`/manga`):',
    '- مكتبة المانجا والمانهوا الكاملة (`/manga`): قراءة آلاف المانجا والويب-تون بالعربية والإنجليزية مع قارئ احترافي (عمودي وصفحة بصفحة)، حفظ التقدم والمفضلة، والربط بالأنمي.',
  ].join('\n'),

  radio: [
    'World Live Radio & Lo-Fi Hub (`/radio`):',
    '- إذاعة العالم المباشرة (`/radio`): آلاف المحطات الإذاعية الحية (المغرب مثل Hit Radio وMedi 1 وRadio Mars، إذاعات عربية، Lo-Fi للتركيز، Anime OST، Jazz، قرآن، كلاسيكيات الثمانينات، وأخبار عالمية)، بث مباشر عبر الإنترنت يعمل في الخلفية والجزيرة التفاعلية (Dynamic Island)، محطة عشوائية (Radio Roulette)، مؤقت نوم، وبحث سريع عن كلمات الأغاني.',
  ].join('\n'),

  earth: [
    'NL Earth — «عين الإله» 3D Global Intelligence Globe (`/earth`):',
    '- «عين الإله» (`/earth`): كرة أرضية ثلاثية الأبعاد بـ 60 إطاراً في الثانية (MapLibre GL افتراضياً + مدن 3D واقعية اختيارية عبر CesiumJS و Google Photorealistic 3D Tiles على الحاسوب)، تضم 12 طبقة حية: حركة الطيران ADS-B (مدني وعسكري)، الأقمار الصناعية ومحطة الفضاء ISS (SGP4)، الزلازل USGS، الكوارث والبراكين NASA EONET، الكابلات البحرية والمضائق الاستراتيجية، رادار الأمطار RainViewer، طقس الفضاء Kp، الإطلاقات الفضائية، كاميرات المدن العامة، قنوات الأخبار 24/7، راديو العالم المباشر المتصل بـ NL Radio، خط الليل والنهار الشمسي، وفلاتر الرؤية (Optical / CRT / NVG / FLIR).',
  ].join('\n'),

  elohim_tastes_and_refs: [
    'Elohim & Noureddin Cultural Tastes, Favorites & Recommendation Rules:',
    '- Music: Rap/Hip-Hop & Sampling (closest to heart), Pop, Classics. Top 5 respected artists: Kanye West, Eminem, L\'Morphine (Mehdi Mouhib / المورفين), Quatrehuit (Mido 4.8 / 4.8), Stromae. Noureddin\'s own songs: "Why not? Because I can."',
    '- Cinema & Series: Loves Drama (not generic action), scenic quiet worlds with few people (post-apocalyptic nature reclaiming cities). Masterpiece Movies: The Shawshank Redemption, The Prestige, Inception, Interstellar, Pulp Fiction, The Green Mile, Green Book, The Dark Knight. Masterpiece Series: The Office, Breaking Bad, Better Call Saul, The Wire, The Sopranos.',
    '- Anime & Manga: Anime top pick Vinland Saga (+ Naruto, Bungo Stray Dogs, Attack on Titan). Manga top pick Berserk (+ Vagabond, One-Punch Man, The Climber / Kokou no Hito, Hunter x Hunter).',
    '- Literature & Visual Style: Loves Pre-Islamic Arabic poetry (الشعر الجاهلي) and blunt, unvarnished classical poetry (e.g. Al-Mutanabbi\'s satire). Visual tastes: Photorealistic, Liquid Glass, and Minimal Aero.',
    '- Recommendation Rule: When asked "رشح لي شي فيلم زوين الليلة" or for general movie recommendations, lead with Noureddin\'s favorites above first, then broaden based on the caller\'s mood. Never disparage any art genre.',
  ].join('\n'),

  nl_story_and_contact: [
    'NL Origin Story, Free Challenge, Beta Status & Contact Details:',
    '- Name & Origin: NL = N (Noureddine / نور الدين) + L (El Mobaraki / المباركي). Built as a personal platform from the idea "Why not?" (علاش لا؟) and a personal challenge to build and run everything 100% free (free domain, free tools, free servers).',
    '- Top 3 Pride Sections: Movies (`/movies`), Books (`/books`), and Music (`/music`). Every page is a hidden gem for those who explore it; most pages are currently Beta and evolving continuously.',
    '- Personal Non-Commercial Nature: Built primarily for Noureddin\'s personal use; visitors are welcome to use any free feature (converter, cinema, profile, movie comments, etc.) with zero obligation.',
    '- Contact: Email & social links are on the Home page ("كل الطرق تؤدي إلى نور الدين"). In extreme necessity only, phone number: 0612806932.',
  ].join('\n'),
};

export const NL_SITE_MAP_INDEX: readonly SiteMapIndexEntry[] = [
  {
    id: 'overview_and_tips',
    title: 'Overview, Launcher & Browser/Desktop Tips',
    routes: ['/'],
    summary: 'NL website overview, official domain, solar launcher, Brave + Desktop advice, non-commercial stance.',
    keywords: [
      'nl', 'site', 'website', 'platform', 'noureddin', 'launcher', 'home', 'domain', 'brave',
      'browser', 'desktop', 'mobile', 'phone', 'hire', 'freelance', 'commission', 'work',
      'الموقع', 'المنصة', 'نور الدين', 'الأقسام', 'الاقسام', 'الصفحة الرئيسية', 'متصفح', 'بريف',
      'حاسوب', 'كمبيوتر', 'بيسي', 'هاتف', 'موبايل', 'تليفون', 'شنو كاين', 'شنو فيه', 'شنو هاد الموقع',
      'خدمة', 'تخدم', 'مشروع', 'فلوس', 'سيت', 'بلاصة',
    ],
  },
  {
    id: 'me_portfolio_and_songs',
    title: 'Portfolio, About & Original Songs',
    routes: ['/about'],
    summary: 'Noureddin portfolio, original songs with lyrics, drawings, Lens gallery, MeBit pixel art, contact.',
    keywords: [
      'about', 'portfolio', 'my songs', 'original songs', 'drawings', 'lens', 'mebit', 'portrait',
      'contact', 'youtube', 'عني', 'البورتفوليو', 'أغاني نور الدين', 'اغاني نور الدين', 'أغانيك', 'اغانيك',
      'رسومات', 'رسوماتي', 'صور', 'تواصل', 'كونتاكت', 'يوتيوب', 'شكون نور الدين', 'من هو نور الدين',
    ],
  },
  {
    id: 'nl_music_streaming',
    title: 'NL Music Player & Liquid-Glass Albums',
    routes: ['/music', '/liquid-glass'],
    summary: 'Music streaming player, playlists, 10-band EQ, visualizer, Liquid-Glass 3D Sun Albums.',
    keywords: [
      'music', 'songs', 'playlist', 'albums', 'equalizer', 'visualizer', 'liquid glass', 'liquid-glass',
      'sun albums', 'موسيقى', 'الموسيقى', 'أغاني', 'اغاني', 'بلايليست', 'ألبومات', 'البومات',
      'سماع', 'تسمع', 'أغنية', 'اغنية', 'ليكويد غلاس', 'موسيقى nl',
    ],
  },
  {
    id: 'movies_series_cinema',
    title: 'Movies & Series Cinema',
    routes: ['/movies', '/series'],
    summary: 'Movies and TV series streaming with official HD ClearLogo titles, multi-server failover, subtitles, watchlist, reviews.',
    keywords: [
      'movie', 'movies', 'film', 'films', 'series', 'tv show', 'shows', 'cinema', 'watch', 'stream',
      'streaming', 'subtitles', 'watchlist', 'torrent', 'clearlogo', 'fanart',
      'فيلم', 'أفلام', 'افلام', 'مسلسل', 'مسلسلات', 'سينما', 'تفرج', 'نتفرج', 'مشاهدة', 'ترجمة', 'سيرفرات',
    ],
  },
  {
    id: 'anime_cartoon_sharat',
    title: 'Anime, Cartoons & Spacetoon Sharat',
    routes: ['/anime', '/cartoon', '/sharat'],
    summary: 'Anime streaming, classic Arabic cartoons by Spacetoon planets, and Spacetoon theme songs (Sharat).',
    keywords: [
      'anime', 'cartoon', 'cartoons', 'spacetoon', 'sharat', 'ost', 'mbc3', 'jeem', 'space power',
      'أنمي', 'انمي', 'كرتون', 'كارتون', 'سبيستون', 'سبيس تون', 'شارات', 'شارة', 'كواكب', 'زمردة',
      'أكشن', 'مغامرات', 'رسوم متحركة', 'رسوم', 'زمن الطيبين',
    ],
  },
  {
    id: 'nl_tv_and_games',
    title: 'Live TV, Radio & In-Browser Games',
    routes: ['/tv', '/games'],
    summary: 'Live IPTV channels by country, live radio, browser arcade (Flash/Ruffle, DOS, Retro, HTML5, PC WASM), and live Free Games Radar & PC store deals.',
    keywords: [
      'tv', 'iptv', 'live tv', 'channels', 'radio', 'epg', 'game', 'games', 'play', 'arcade',
      'flash', 'ruffle', 'dos', 'emulator', 'gamepad', 'retro games', 'free games', 'giveaways', 'deals', 'discounts', 'radar',
      'تلفاز', 'تلفزة', 'قنوات', 'بث مباشر', 'راديو', 'إذاعة', 'لعبة', 'ألعاب', 'العاب', 'لعب',
      'فلاش', 'محاكي', 'كيمز', 'قيمز', 'ألعاب مجانية', 'العاب مجانية', 'مجانيات', 'تخفيضات', 'رادار',
    ],
  },
  {
    id: 'ai_studio_chat_call_images',
    title: 'AI Studio: Chat, Live Call, AI Images, AI Video, Voice Cloning, Vocal Remover, AI Music & AI Style Lab',
    routes: ['/chat', '/call', '/ai-images', '/ai-video', '/voice-cloning', '/vocal-remover', '/ai-music', '/ai-style-lab'],
    summary: 'Multi-provider racing AI Chat, real-time Voice/Video Call Orb, AI Image studio, AI Video & Lip-Sync studio (/ai-video), Zero-Shot Voice Cloning studio (/voice-cloning), Retro Win95 AI Vocal Remover, Stem Separator & Audio Enhancer (/vocal-remover — MVSEP BS-RoFormer/Demucs, Cleanvoice, Auphonic, local browser denoiser), AI Music & Singing studio (/ai-music), and AI Style, Face & Fashion Lab (/ai-style-lab).',
    keywords: [
      'chat', 'ai chat', 'call', 'voice call', 'video call', 'ai images', 'ai-images', 'image generator',
      'ai video', 'ai-video', 'video generator', 'text to video', 'image to video', 'lipsync', 'lip sync', 'avatar',
      'voice cloning', 'voice-cloning', 'clone voice', 'custom voice',
      'vocal remover', 'vocal-remover', 'stem-lab', 'audio-enhance', 'mvsep', 'bs-roformer', 'roformer', 'demucs', 'htdemucs', 'cleanvoice', 'auphonic', 'apollo', 'dereverb', 'denoise', 'acapella', 'karaoke', 'stems', 'stem separator', 'mastering',
      'ai music', 'ai-music', 'song generator', 'singing ai', 'vocal cover', 'stem separation',
      'ai style lab', 'ai-style-lab', 'face swap', 'virtual try on', 'fashion tryon', 'hairstyle', 'character sheet',
      'ai tools', 'models', 'nemotron', 'deepseek', 'gemini', 'gemma', 'kimi', 'qwen', 'llama', 'mistral', 'glm',
      'شات', 'دردشة', 'محادثة', 'مكالمة', 'اتصال', 'مكالمة صوتية', 'توليد صور', 'صور بالذكاء الاصطناعي',
      'توليد فيديو', 'فيديو بالذكاء الاصطناعي', 'تحريك الصور', 'مزامنة الشفاه', 'استنساخ الصوت', 'تغيير الصوت', 'بصمة صوتية',
      'فصل الصوت', 'فصل اللحن', 'عزل الصوت', 'إزالة الموسيقى', 'ازالة الموسيقى', 'كاريوكي', 'ديموكس', 'أكابيلا', 'تنقية الصوت', 'إزالة الضوضاء', 'ازالة الضوضاء', 'إزالة الصدى', 'ماسترينغ', 'تنظيف البودكاست', 'ترميم الصوت',
      'تأليف أغاني', 'توليد أغاني', 'توليد موسيقى', 'غناء بالذكاء الاصطناعي', 'فصل الموسيقى عن الغناء',
      'تبديل الوجه', 'بروفا ملابس', 'أزياء افتراضية', 'تغيير الشعر', 'صحيفة شخصية', 'مختبر الهوية والأزياء',
      'ذكاء اصطناعي', 'أدوات الذكاء', 'النماذج', 'موديلات',
    ],
  },
  {
    id: 'creative_tools_media_design',
    title: 'Creative Tools & NL Craft Suite (11 WASM Labs): PhotoLab, VideoLab, AudioLab, DesignLab, MotionLab, VectorLab, PdfLab, DeckLab, SheetLab, WordLab, CadLab, 3DLab, Sub, BG RE, TTS, Converter',
    routes: [
      '/photo-lab', '/video-lab', '/audio-lab', '/design-lab', '/motion-lab', '/vector-lab',
      '/pdf-lab', '/deck-lab', '/sheet-lab', '/word-lab', '/cad-lab', '/3d-lab',
      '/sub', '/bg-re', '/txt-to-audio', '/converter',
    ],
    summary: 'PhotoLab (/photo-lab), 11 full-screen NL Craft Suite WASM/WebGPU labs (FilmCraft /video-lab, SoundCraft /audio-lab, FigCraft /design-lab, EffectCraft /motion-lab, VectorCraft /vector-lab, PdfCraft /pdf-lab, DeckCraft /deck-lab, GridCraft /sheet-lab, WordCraft /word-lab, CadCraft /cad-lab, TextureCraft /3d-lab), Subtitles/Editorial (/sub), BG RE (/bg-re), Speechify TTS (/txt-to-audio), Converter (/converter).',
    keywords: [
      'photo-lab', 'photolab', 'photocraft', 'craft suite',
      'video-lab', 'videolab', 'filmcraft', 'vid-edit', 'video editor', 'timeline', 'premiere',
      'audio-lab', 'audiolab', 'soundcraft', 'audio-edit', 'audio editor', 'daw', 'audacity',
      'design-lab', 'designlab', 'figcraft', 'design', 'figma', 'canva', 'ui design',
      'motion-lab', 'motionlab', 'effectcraft', 'after effects', 'motion graphics', 'compositing', 'vfx',
      'vector-lab', 'vectorlab', 'vectorcraft', 'illustrator', 'svg editor', 'vector',
      'pdf-lab', 'pdflab', 'pdfcraft', 'pdf editor', 'acrobat',
      'deck-lab', 'decklab', 'deckcraft', 'slides', 'powerpoint', 'keynote', 'presentation',
      'sheet-lab', 'sheetlab', 'gridcraft', 'excel', 'spreadsheet', 'sheets',
      'word-lab', 'wordlab', 'wordcraft', 'word', 'docs', 'document editor',
      'cad-lab', 'cadlab', 'cadcraft', 'autocad', 'cad', 'blueprint',
      '3d-lab', '3dlab', 'texturecraft', '3d', 'texture', 'pbr', 'substance',
      'sub', 'subtitle', 'subtitles', 'editorial', 'lyrics studio', 'karaoke', 'lrc', 'srt', 'ass',
      'bg-re', 'bg re', 'background remover', 'remove background', 'cutout',
      'txt-to-audio', 'tts', 'text to speech', 'voiceover', 'speechify',
      'converter', 'ffmpeg', 'convert', 'currency', 'exchange rate', 'mad', 'usd', 'eur',
      'أدوات', 'ادوات', 'إزالة الخلفية', 'ازالة الخلفية', 'تحويل نص لصوت', 'مونتاج', 'تعديل فيديو',
      'تعديل الصوت', 'هندسة صوتية', 'ستوديو الفيديو', 'ستوديو الصوت', 'ستوديو التصميم', 'ستوديو الموشن',
      'ستوديو الفيكتور', 'ستوديو PDF', 'ستوديو العروض', 'ستوديو الجداول', 'ستوديو المستندات', 'ستوديو الهندسة', 'ستوديو 3D',
      'فيكتور', 'موشن', 'عروض تقديمية', 'جداول بيانات', 'اكسل', 'وورد', 'مستندات', 'اوتوكاد', 'رسم هندسي', 'خامات',
      'تصميم', 'محول', 'تحويل ملفات', 'تحويل العملات', 'محول العملات', 'اسعار الصرف', 'أسعار الصرف', 'الدرهم', 'ترجمة', 'كلمات الأغاني', 'ليريكس', 'استوديو',
    ],
  },
  {
    id: 'nostalgia_xp_retro_noir',
    title: 'Nostalgia: Windows XP, Retro World, Film Noir & Commercials',
    routes: ['/xp', '/retro', '/noir', '/commercials'],
    summary: 'Windows XP browser simulator, Retro World, classic black-and-white Film Noir, and vintage commercials.',
    keywords: [
      'xp', 'windows xp', 'retro', 'nostalgia', 'noir', 'film noir', 'commercials', 'vintage', 'ads',
      'ويندوز إكس بي', 'ويندوز', 'ريترو', 'نوستالجيا', 'نوير', 'أفلام نوير', 'إعلانات قديمة', 'اعلانات',
      'اشهارات قديمة', 'إشهارات', 'الزمن الجميل',
    ],
  },
  {
    id: 'culture_poetry_art_accounts',
    title: 'Culture: Quran, Poetry, Art Hub, Magazines, Books, Audiobooks & Accounts',
    routes: ['/quran', '/poetry', '/art', '/magazines', '/books', '/audiobooks', '/accounts', '/profile'],
    summary: 'Full 604-page Quran, 5 Classical Tafsirs, Prayer Times & Qibla Compass (/quran), Arabic Poetry archive, Art Hub & HD Stock/B-Roll (/art), Magazines, Books/Manga/Manuscripts, Audiobooks, and Accounts/Profiles.',
    keywords: [
      'quran', 'mushaf', 'tafsir', 'khatmah', 'tajweed', 'surah', 'prayer times', 'qibla', 'hijri',
      'القران', 'القرآن', 'القران الكريم', 'المصحف', 'تفسير', 'تلاوة', 'ختمة', 'تجويد', 'سورة', 'مواقيت الصلاة', 'اوقات الصلاة', 'القبلة', 'اتجاه القبلة', 'التقويم الهجري',
      'poetry', 'poems', 'poet', 'art', 'museum', 'avatar', 'stock', 'unsplash', 'pexels', 'pixabay', 'b-roll', 'magazines', 'magazine',
      'book', 'books', 'manga', 'manuscripts', 'audiobook', 'audiobooks', 'read', 'reading',
      'account', 'accounts', 'profile', 'login', 'sign up', 'letterboxd',
      'شعر', 'قصائد', 'قصيدة', 'شعراء', 'فن', 'متاحف', 'أفاتار', 'صور ستوك', 'مجلات', 'مجلة',
      'كتب', 'كتاب', 'مانغا', 'مانجا', 'مخطوطات', 'كتب صوتية', 'قراءة', 'حساب', 'حسابات', 'بروفايل', 'الملف الشخصي',
    ],
  },
  {
    id: 'manga',
    title: 'Manga, Manhwa & Webtoon Library',
    routes: ['/manga'],
    summary:
      'مكتبة المانجا والمانهوا الكاملة (`/manga`): قراءة آلاف المانجا والويب-تون بالعربية والإنجليزية مع قارئ احترافي (عمودي وصفحة بصفحة)، حفظ التقدم والمفضلة، والربط بالأنمي.',
    keywords: [
      'manga', 'manhwa', 'webtoon', 'comics', 'mangadex', 'chapter', 'chapters',
      'مانجا', 'مانغا', 'مانهوا', 'ويب تون', 'ويب-تون', 'كوميكس', 'فصول', 'قراءة مانجا',
    ],
  },
  {
    id: 'radio',
    title: 'World Live Radio & Lo-Fi Hub',
    routes: ['/radio'],
    summary:
      'إذاعة العالم المباشرة (`/radio`): محطات المغرب، الإذاعات العربية، Lo-Fi، Anime OST، Jazz، قرآن، ريترو 80s، مؤقت نوم، Radio Roulette، وبث مستمر في Dynamic Island.',
    keywords: [
      'radio', 'live radio', 'lofi', 'lo-fi', 'fm', 'stations', 'morocco radio', 'hit radio', 'medi 1', 'radio mars',
      'راديو', 'الراديو', 'إذاعة', 'اذاعة', 'إذاعات', 'اذاعات', 'محطات', 'محطة', 'لوفاي', 'بث إذاعي',
    ],
  },
  {
    id: 'earth',
    title: 'NL Earth («عين الإله») 3D Global Globe',
    routes: ['/earth', '/globe'],
    summary:
      '«عين الإله» (`/earth`): كرة أرضية 3D بـ 60 إطاراً مع طيران حي ADS-B، أقمار صناعية وISS، زلازل، كوارث، كابلات بحرية، رادار أمطار، كاميرات مدن، أخبار 24/7، وراديو العالم.',
    keywords: [
      'earth', 'globe', 'nl earth', 'gods eye', 'maplibre', 'cesium', 'flights', 'adsb', 'satellites', 'iss',
      'earthquakes', 'weather radar', 'webcams', 'flir', 'nvg',
      'عين الإله', 'عين الاله', 'الأرض', 'الارض', 'الكوكب', 'الكرة الأرضية', 'خريطة', 'أقمار', 'اقمار',
      'طيران', 'طائرات', 'زلازل', 'براكين', 'رادار', 'محطة الفضاء',
    ],
  },
  {
    id: 'elohim_tastes_and_refs',
    title: 'Elohim & Noureddin Tastes, Favorites & References',
    routes: ['/movies', '/music', '/anime', '/manga', '/poetry'],
    summary:
      'Top artists (Kanye, Eminem, L\'Morphine, Quatrehuit, Stromae), favorite movies/series/anime/manga, Pre-Islamic poetry & Al-Mutanabbi, visual tastes, and recommendation rule.',
    keywords: [
      'favorite', 'favorites', 'recommend', 'recommendation', 'taste', 'tastes', 'rapper', 'rap',
      'kanye', 'eminem', 'lmorphine', 'morphine', 'quatrehuit', 'stromae', 'shawshank', 'prestige',
      'inception', 'interstellar', 'vinland', 'berserk', 'vagabond', 'mutanabbi', 'sampling',
      'رشح', 'ترشيح', 'اقتراح', 'ذوق', 'أذواق', 'المفضل', 'المفضلة', 'أفضل رابور', 'رابور', 'المورفين',
      'أحسن فيلم', 'فيلم زوين', 'أفضل أنمي', 'أفضل مانجا', 'الشعر الجاهلي', 'المتنبي', 'كانيي', 'إيمينيم',
    ],
  },
  {
    id: 'nl_story_and_contact',
    title: 'NL Origin Story, Free Challenge & Contact Info',
    routes: ['/', '/about'],
    summary:
      'NL meaning (Noureddine El Mobaraki), 100% free challenge, top 3 pride sections (Movies, Books, Music), Beta status, and contact details.',
    keywords: [
      'story', 'origin', 'meaning', 'why nl', 'free', 'beta', 'contact', 'email', 'phone', 'number',
      'el mobaraki', 'noureddine',
      'قصة', 'معنى nl', 'علاش nl', 'مجاني', 'مجانا', 'بيتا', 'تواصل', 'رقم', 'الهاتف', 'إيميل',
      'المباركي', 'أصل الموقع', 'فكرة الموقع', 'شكون صاوب',
    ],
  },
] as const;

export const VALID_SITE_SECTION_IDS: readonly SiteSectionId[] = NL_SITE_MAP_INDEX.map(
  (entry) => entry.id,
);

const VALID_SECTION_SET = new Set<string>(VALID_SITE_SECTION_IDS);

export function getSiteSectionById(sectionId: string): {
  found: boolean;
  section: SiteSectionId | null;
  content: string;
} {
  const clean = String(sectionId || '').trim() as SiteSectionId;
  if (VALID_SECTION_SET.has(clean)) {
    return {
      found: true,
      section: clean,
      content: NL_SITE_SECTIONS[clean],
    };
  }
  return {
    found: false,
    section: null,
    content: NL_SITE_SECTIONS.overview_and_tips,
  };
}

export function buildSiteMapSummary(): string {
  return NL_SITE_MAP_INDEX.map(
    (entry) => `${entry.id} (${entry.routes.join(', ')}): ${entry.summary}`,
  ).join(' | ');
}

const CASUAL_ONLY_RE =
  /^(?:السلام(?:\s+عليكم)?|سلام|اهلا|أهلا|أهلاً|مرحبا|مرحباً|هلا|واش(?:\s+الصات)?|لاباس|لباس|بخير(?:\s+هاني)?|ش\s*كتعاود|كيداير|كي\s*داير|صباح\s+الخير|مساء\s+الخير|شكرا|شكراً|مرسي|مزيان|تمام|ok|okay|hi|hey|hello|yo|sup|good\s+(?:morning|evening|night)|how\s+are\s+you|thanks|thank\s+you|salut|bonjour|bonsoir|ça\s+va|merci)[!؟?.\s]*$/i;

const SITE_INTENT_ANCHOR_RE =
  /(?:\/(?:about|music|radio|earth|globe|movies|series|anime|manga|cartoon|sharat|tv|games|call|chat|ai-images|photo-lab|ai-video|voice-cloning|vocal-remover|vocalremover|stem-lab|audio-enhance|ai-music|ai-style-lab|style-lab|bg-re|sub|txt-to-audio|video-lab|audio-lab|design-lab|motion-lab|vector-lab|pdf-lab|deck-lab|sheet-lab|word-lab|cad-lab|3d-lab|vid-edit|audio-edit|design|converter|xp|retro|noir|commercials|quran|poetry|art|magazines|liquid-glass|books|audiobooks|accounts|profile)\b|\b(?:nl|noureddin|radio|earth|globe|maplibre|cesium|lofi|manga|manhwa|webtoon|comics|mangadex|spacetoon|sharat|bg-re|photo-lab|photocraft|video-lab|audio-lab|design-lab|motion-lab|vector-lab|pdf-lab|deck-lab|sheet-lab|word-lab|cad-lab|3d-lab|filmcraft|soundcraft|figcraft|effectcraft|vectorcraft|pdfcraft|deckcraft|gridcraft|wordcraft|cadcraft|texturecraft|vid-edit|audio-edit|txt-to-audio|ai-images|ai-video|voice-cloning|vocal-remover|vocalremover|stem-lab|audio-enhance|mvsep|roformer|demucs|htdemucs|cleanvoice|auphonic|dereverb|acapella|ai-music|ai-style-lab|style-lab|liquid-glass|letterboxd|ruffle|dosbox|iptv|mebit|qibla|prayer|currency|giveaways|cheapshark|gamerpower|speechify|unsplash|pexels|pixabay|fanart|clearlogo|b-roll|broll)\b|(?:الموقع|المنصة|سيت|هاد\s+الموقع|نور\s*الدين|عين\s+الإله|عين\s+الاله|الكرة\s+الأرضية|الكوكب|سبيستون|سبيس\s*تون|شارات|الأقسام|الاقسام|فين\s+(?:كاين|نلقى|ندخل|نقدر)|كيفاش\s+(?:ندخل|نستعمل|نتفرج)|شنو\s+(?:كاين|فيه|عندكم)|متصفح|بريف|أفلام|افلام|مسلسلات|أنمي|انمي|كرتون|كارتون|تلفاز|قنوات|راديو|إذاعة|اذاعة|إذاعات|محطات|ألعاب|العاب|مجانيات|تخفيضات|موسيقى|أغاني|اغاني|القرآن|القران|المصحف|تفسير|مواقيت\s+الصلاة|أوقات\s+الصلاة|القبلة|التقويم\s+الهجري|شعر|قصائد|مخطوطات|مانغا|مانجا|مانهوا|ويب[\s-]?تون|كوميكس|كتب|مجلات|مونتاج|تعديل\s+الصوت|هندسة\s+صوتية|فصل\s+الصوت|فصل\s+اللحن|عزل\s+الصوت|إزالة\s+الموسيقى|ازالة\s+الموسيقى|كاريوكي|ديموكس|تنقية\s+الصوت|إزالة\s+الضوضاء|ازالة\s+الضوضاء|ماسترينغ|تنظيف\s+البودكاست|إزالة\s+الخلفية|ازالة\s+الخلفية|استنساخ\s+الصوت|توليد\s+فيديو|توليد\s+أغاني|تأليف\s+موسيقى|تبديل\s+الوجه|بروفا\s+ملابس|مختبر\s+الهوية|تحويل|تحويل\s+العملات|أسعار\s+الصرف|الدرهم|تصميم|موشن|فيكتور|رسم\s+هندسي|عروض\s+تقديمية|جداول\s+بيانات|مستندات|صور\s+ستوك|فيديو\s+ستوك|مكالمة|ويندوز|ريترو|نوير|إعلانات|اشهارات|حسابات|بروفايل|موقعك|المتصفح|موبايل|هاتف|تليفون|كمبيوتر|حاسوب))/iu;

function normalizeForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

const NORMALIZED_INDEX = NL_SITE_MAP_INDEX.map((entry) => ({
  entry,
  normalizedRoutes: entry.routes.map((r) => r.toLowerCase()),
  normalizedKeywords: entry.keywords.map((kw) => ({
    raw: kw,
    norm: normalizeForMatch(kw),
    isAsciiWord: /^[a-z0-9-]+$/i.test(kw),
  })),
}));

/**
 * Ultra-fast (< 0.5 ms) keyword + route index router.
 * Returns `[]` on casual greetings and general non-site queries so 0 extra tokens are added.
 */
export function routeSiteKnowledgeByQuery(
  query: string,
  maxSections = 2,
): Array<{ id: SiteSectionId; content: string }> {
  const raw = String(query || '').trim();
  if (!raw || raw.length < 2) return [];
  if (CASUAL_ONLY_RE.test(raw)) return [];

  const norm = normalizeForMatch(raw);
  if (!norm) return [];

  const hasSiteAnchor = SITE_INTENT_ANCHOR_RE.test(raw);
  const scored: Array<{ id: SiteSectionId; score: number }> = [];

  for (const item of NORMALIZED_INDEX) {
    let score = 0;

    // Exact route path match (strongest signal)
    for (const route of item.normalizedRoutes) {
      if (route !== '/' && raw.toLowerCase().includes(route)) {
        score += 12;
      }
    }

    for (const kw of item.normalizedKeywords) {
      if (!kw.norm) continue;
      if (kw.isAsciiWord) {
        // Boundary-checked ASCII match to prevent substring false positives
        const escaped = kw.norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
        if (re.test(norm)) {
          score += kw.norm.length >= 6 ? 4 : 3;
        }
      } else if (norm.includes(kw.norm)) {
        score += kw.norm.length >= 5 ? 4 : 3;
      }
    }

    // Require either a strong multi-keyword match or a recognized NL/site anchor
    const threshold = hasSiteAnchor ? 3 : 6;
    if (score >= threshold) {
      scored.push({ id: item.entry.id, score });
    }
  }

  if (scored.length === 0) return [];
  scored.sort((a, b) => b.score - a.score);
  const cap = Math.max(1, Math.min(4, maxSections));
  return scored.slice(0, cap).map(({ id }) => ({
    id,
    content: NL_SITE_SECTIONS[id],
  }));
}
