/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Studio voices, Extended Voice Library types & favorites persistence,
 * general-purpose style presets, multilingual interactive test scripts,
 * inline acoustic tags, and lightweight browser-only text draft persistence (NEVER stores audio).
 * STRICT RULE: Zero provider/model brand names exposed in UI labels or descriptions.
 */

export type TtsModel = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts' | 'deepgram-flux-v2';
export type TtsMode = 'single' | 'multi';
export type TtsVoiceTone = 'all' | 'deep' | 'warm' | 'bright' | 'calm' | 'dramatic';
export type TtsVoiceGender = 'male' | 'female' | 'neutral';
export type TtsVoicePitch = 'low' | 'medium' | 'high';

export interface TtsVoiceOption {
  name: string;
  displayLabel?: string;
  tone: Exclude<TtsVoiceTone, 'all'>;
  gender: TtsVoiceGender;
  pitch: TtsVoicePitch;
  languageCode: string;
  accent: string;
  character: string;
  arNote: string;
  contexts: string[];
}

export interface ExtendedVoiceCatalogEntry {
  id: string;
  name: string;
  languageCode: string;
  accent: string;
  gender: TtsVoiceGender;
  pitch: TtsVoicePitch;
  description: string;
  contexts: string[];
  provider?: string;
  badge?: string;
}

export function isSpeechifyVoiceId(voiceId: string): boolean {
  return typeof voiceId === 'string' && voiceId.trim().toLowerCase().startsWith('speechify_');
}

export const DEEPGRAM_VOICE_PREFIX = 'deepgram_';
export const DEFAULT_DEEPGRAM_FLUX_VOICE = 'deepgram_flux-hannah-en';

export function isDeepgramVoiceId(voiceId: string): boolean {
  return typeof voiceId === 'string' && voiceId.trim().toLowerCase().startsWith(DEEPGRAM_VOICE_PREFIX);
}

export function getDeepgramVoiceLangCode(voiceId: string): string | null {
  if (typeof voiceId !== 'string') return null;
  const match = /^deepgram_flux-[a-z0-9-]+-([a-z]{2,3})$/i.exec(voiceId.trim());
  return match ? match[1].toLowerCase() : null;
}

export type DeepgramExpressivity = -2 | -1 | 0 | 1 | 2;

export interface DeepgramFluxSettings {
  speed: number;
  expressivity: DeepgramExpressivity;
  normalizeVolume: boolean;
}

export const DEFAULT_FLUX_SETTINGS: DeepgramFluxSettings = {
  speed: 1.0,
  expressivity: 0,
  normalizeVolume: true,
};

export const FLUX_EXPRESSIVITY_OPTIONS: readonly {
  value: DeepgramExpressivity;
  label: string;
  hint: string;
}[] = [
  { value: -2, label: 'هادئ جداً (-2)', hint: 'نبرة رصينة ومنضبطة للنشرات والبيانات' },
  { value: -1, label: 'متزن (-1)', hint: 'تعبير خفيف وأداء إخباري مستقر' },
  { value: 0, label: 'طبيعي (0)', hint: 'الإعداد الافتراضي المتوازن لمعظم النصوص' },
  { value: 1, label: 'معبّر (+1)', hint: 'حيوية ملحوظة للبودكاست والسرد الحديث' },
  { value: 2, label: 'درامي (+2)', hint: 'أعلى درجة تعبير وتلوين صوتي للقصص' },
];

export const FLUX_PAUSE_TAGS: readonly TtsAcousticTag[] = [
  { tag: '{pause:500ms}', label: 'وقفة 0.5 ث' },
  { tag: '{pause:1000ms}', label: 'وقفة 1 ث' },
  { tag: '{pause:1500ms}', label: 'وقفة 1.5 ث' },
  { tag: '{pause:2000ms}', label: 'وقفة 2 ث' },
  { tag: '{pause:3000ms}', label: 'وقفة 3 ث' },
];

export interface TtsStylePreset {
  id: string;
  label: string;
  description: string;
  recommendedVoice: string;
  autoTagsRecommended?: boolean;
  stylePrompt: string;
}

export interface TtsTestScript {
  id: string;
  label: string;
  script: string;
}

export interface TtsAcousticTag {
  tag: string;
  label: string;
}

export interface TtsSpeakerConfig {
  id: string;
  name: string;
  voice: string;
}

export interface TtsDialogueTurn {
  id: string;
  speaker: string;
  text: string;
}

export interface TtsDraftCache {
  mode: TtsMode;
  model: TtsModel;
  voice: string;
  customVoiceId: string;
  stylePrompt: string;
  script: string;
  autoInsertTags: boolean;
  speakers: TtsSpeakerConfig[];
  turns: TtsDialogueTurn[];
  fluxSettings?: DeepgramFluxSettings;
}

export const TTS_DRAFT_STORAGE_KEY = 'nl_tts_draft_v1';
export const TTS_FAVORITE_VOICES_STORAGE_KEY = 'nl_tts_favorite_voices_v1';

export const EXTENDED_VOICE_ID_RE = /^[a-zA-Z0-9_.-]{2,96}$/;

export const XD_MELODIC_STYLE_PROMPT =
  'A mature male vocalist sings slowly and calmly with rich, deeply melodic, Auto-Tuned vocals, using smooth pitch slides, expressive melisma, sustained notes and delicate vocal inflections. Pure melodic singing, never rapping or speaking; unhurried phrasing, soulful emotional delivery, subtle rhythmic breathing and intricate vocal manipulation, with every word sung clearly and beautifully.';

export const OFFICIAL_TTS_VOICES: readonly TtsVoiceOption[] = [
  {
    name: 'gulf_arabic_special',
    displayLabel: 'صوت عربي خليجي خاص',
    tone: 'warm',
    gender: 'male',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية (الخليج)',
    character: 'Gulf Arabic Special',
    arNote: 'نبرة خليجية عربية أصيلة ودافئة',
    contexts: ['Audiobook', 'Conversational', 'News'],
  },
  {
    name: 'Charon',
    tone: 'deep',
    gender: 'male',
    pitch: 'low',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Deep & Resonant',
    arNote: 'عميق رزين وممتلئ النبرة',
    contexts: ['Audiobook', 'News', 'Conversational'],
  },
  {
    name: 'Orus',
    tone: 'deep',
    gender: 'male',
    pitch: 'low',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Firm & Grounded',
    arNote: 'ثابت رصين للوثائقيات والسرد',
    contexts: ['Audiobook', 'News'],
  },
  {
    name: 'Fenrir',
    tone: 'dramatic',
    gender: 'male',
    pitch: 'low',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Bold & Commanding',
    arNote: 'جهوري قوي للحماسة والعروض',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Enceladus',
    tone: 'calm',
    gender: 'male',
    pitch: 'low',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Breathy & Soft',
    arNote: 'هادئ ناعم ودافئ التنفس',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Kore',
    tone: 'warm',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Balanced & Clear',
    arNote: 'واضح متزن ومتماسك',
    contexts: ['Audiobook', 'Conversational', 'News'],
  },
  {
    name: 'Zephyr',
    tone: 'bright',
    gender: 'female',
    pitch: 'high',
    languageCode: 'ar-EG',
    accent: 'العربية (مصر / عام)',
    character: 'Crisp & Airy',
    arNote: 'مشرق صافٍ وسلس',
    contexts: ['Conversational', 'News'],
  },
  {
    name: 'Puck',
    tone: 'bright',
    gender: 'male',
    pitch: 'high',
    languageCode: 'ar-EG',
    accent: 'العربية (مصر / عام)',
    character: 'Energetic & Lively',
    arNote: 'حيوي مرح وسريع التفاعل',
    contexts: ['Conversational'],
  },
  {
    name: 'Leda',
    tone: 'calm',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Gentle & Cinematic',
    arNote: 'رقيق سينمائي وهادئ',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Aoede',
    tone: 'warm',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Melodic & Expressive',
    arNote: 'انسيابي معبّر ومرن',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Callirrhoe',
    tone: 'calm',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Natural Flow',
    arNote: 'مريح طبيعي الانسياب',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Autonoe',
    tone: 'bright',
    gender: 'female',
    pitch: 'high',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Bright & Articulated',
    arNote: 'مشرق دقيق المخارج',
    contexts: ['News', 'Conversational'],
  },
  {
    name: 'Iapetus',
    tone: 'deep',
    gender: 'male',
    pitch: 'low',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Measured Baritone',
    arNote: 'باريتون واضح ومتزن',
    contexts: ['News', 'Audiobook'],
  },
  {
    name: 'Umbriel',
    tone: 'calm',
    gender: 'male',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Easy-going & Mellow',
    arNote: 'ناعم هادئ ومتأمل',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Algieba',
    tone: 'warm',
    gender: 'male',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Velvet Warmth',
    arNote: 'مخملي دافئ وناعم',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Despina',
    tone: 'warm',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'ar-EG',
    accent: 'العربية (مصر / عام)',
    character: 'Smooth & Intimate',
    arNote: 'سلس قريب وهادئ',
    contexts: ['Conversational', 'Audiobook'],
  },
  {
    name: 'Erinome',
    tone: 'bright',
    gender: 'female',
    pitch: 'high',
    languageCode: 'en-US',
    accent: 'الإنجليزية (أمريكي)',
    character: 'Studio Crisp',
    arNote: 'نقي وواضح للمحتوى التعليمي',
    contexts: ['News', 'Conversational'],
  },
  {
    name: 'Algenib',
    tone: 'dramatic',
    gender: 'male',
    pitch: 'low',
    languageCode: 'en-US',
    accent: 'الإنجليزية (أمريكي)',
    character: 'Textured Drama',
    arNote: 'خشن درامي مؤثر',
    contexts: ['Audiobook'],
  },
  {
    name: 'Rasalgethi',
    tone: 'deep',
    gender: 'male',
    pitch: 'low',
    languageCode: 'en-GB',
    accent: 'الإنجليزية (بريطاني)',
    character: 'Documentary Tone',
    arNote: 'وثائقي رصين وواضح',
    contexts: ['Audiobook', 'News'],
  },
  {
    name: 'Laomedeia',
    tone: 'bright',
    gender: 'female',
    pitch: 'high',
    languageCode: 'en-US',
    accent: 'الإنجليزية (أمريكي)',
    character: 'Upbeat Conversational',
    arNote: 'حواري نشيط وطبيعي',
    contexts: ['Conversational'],
  },
  {
    name: 'Achernar',
    tone: 'calm',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'fr-FR',
    accent: 'الفرنسية',
    character: 'Tender Storytelling',
    arNote: 'ناعم للسرد الهادئ',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Alnilam',
    tone: 'dramatic',
    gender: 'male',
    pitch: 'low',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Firm & Authoritative',
    arNote: 'حازم ومؤثر للإعلانات',
    contexts: ['News'],
  },
  {
    name: 'Schedar',
    tone: 'warm',
    gender: 'male',
    pitch: 'medium',
    languageCode: 'de-DE',
    accent: 'الألمانية / متعدد اللغات',
    character: 'Steady Narrative',
    arNote: 'متزن ومستقر للكتب الصوتية',
    contexts: ['Audiobook', 'News'],
  },
  {
    name: 'Gacrux',
    tone: 'deep',
    gender: 'male',
    pitch: 'low',
    languageCode: 'en-GB',
    accent: 'الإنجليزية (بريطاني)',
    character: 'Mature Gravity',
    arNote: 'ناضج وقور وعميق',
    contexts: ['Audiobook', 'News'],
  },
  {
    name: 'Pulcherrima',
    tone: 'bright',
    gender: 'female',
    pitch: 'high',
    languageCode: 'es-ES',
    accent: 'الإسبانية / متعدد اللغات',
    character: 'Expressive Spark',
    arNote: 'معبر وبارز النبرة',
    contexts: ['Conversational', 'Audiobook'],
  },
  {
    name: 'Achird',
    tone: 'warm',
    gender: 'male',
    pitch: 'medium',
    languageCode: 'ar-EG',
    accent: 'العربية (مصر / عام)',
    character: 'Friendly & Approachable',
    arNote: 'ودود وقريب للمستمع',
    contexts: ['Conversational'],
  },
  {
    name: 'Zubenelgenubi',
    tone: 'calm',
    gender: 'male',
    pitch: 'medium',
    languageCode: 'fr-FR',
    accent: 'الفرنسية / متعدد اللغات',
    character: 'Casual & Relaxed',
    arNote: 'عفوي ومريح للحوارات',
    contexts: ['Conversational'],
  },
  {
    name: 'Vindemiatrix',
    tone: 'calm',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'ja-JP',
    accent: 'اليابانية / متعدد اللغات',
    character: 'Gentle & Reflective',
    arNote: 'لطيف تأملي',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'Sadachbia',
    tone: 'bright',
    gender: 'male',
    pitch: 'high',
    languageCode: 'es-ES',
    accent: 'الإسبانية / متعدد اللغات',
    character: 'Lively & Dynamic',
    arNote: 'حيوي متدفق',
    contexts: ['Conversational', 'News'],
  },
  {
    name: 'Sadaltager',
    tone: 'deep',
    gender: 'male',
    pitch: 'low',
    languageCode: 'de-DE',
    accent: 'الألمانية / متعدد اللغات',
    character: 'Calm Authority',
    arNote: 'معرفي هادئ ورصين',
    contexts: ['Audiobook', 'News'],
  },
  {
    name: 'Sulafat',
    tone: 'warm',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Emotional Depth',
    arNote: 'دافئ ذو عمق تعبيري',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'kokoro_tts',
    displayLabel: 'Kokoro-82M (نطق فائق السرعة)',
    tone: 'bright',
    gender: 'female',
    pitch: 'medium',
    languageCode: 'en-US',
    accent: 'متعدد اللغات / فائق السرعة',
    character: 'Ultra-Fast Neural TTS',
    arNote: 'محرك نطق عصبي فائق السرعة بنقاء استوديو طبيعي',
    contexts: ['Conversational', 'Audiobook', 'News'],
  },
  {
    name: 'qwen3_tts',
    displayLabel: 'Qwen3-TTS (توليد صوتي موجّه بالوصف)',
    tone: 'warm',
    gender: 'neutral',
    pitch: 'medium',
    languageCode: 'ar-XA',
    accent: 'العربية / متعدد اللغات',
    character: 'Voice Design & Instruct TTS',
    arNote: 'تصميم خامة الصوت والأسلوب مباشرة عبر التوجيه النصي',
    contexts: ['Audiobook', 'Conversational'],
  },
  {
    name: 'dia_1_6b',
    displayLabel: 'Dia-1.6B (حوار درامي ثنائي بالانفعالات)',
    tone: 'dramatic',
    gender: 'neutral',
    pitch: 'medium',
    languageCode: 'en-US',
    accent: 'حوار درامي ثنائي [S1] / [S2]',
    character: 'Multi-Speaker Expressive Dialogue',
    arNote: 'حوار تمثيلي واقعي يدعم الضحك والتنفس والانفعالات الحية',
    contexts: ['Conversational', 'Audiobook'],
  },
  {
    name: 'vibevoice_1_5b',
    displayLabel: 'VibeVoice (سرد بودكاست وكتب صوتية طويلة)',
    tone: 'calm',
    gender: 'male',
    pitch: 'low',
    languageCode: 'en-US',
    accent: 'سرد طويل / بودكاست',
    character: 'Long-Form Podcast & Audiobook',
    arNote: 'ثبات صوتي فائق للمقالات الطويلة والبودكاست والكتب الصوتية',
    contexts: ['Audiobook', 'News'],
  },
];

export function featuredVoiceToCatalogEntry(v: TtsVoiceOption): ExtendedVoiceCatalogEntry {
  return {
    id: v.name,
    name: v.displayLabel || v.name,
    languageCode: v.languageCode,
    accent: v.accent,
    gender: v.gender,
    pitch: v.pitch,
    description: v.arNote,
    contexts: v.contexts,
  };
}

export function loadFavoriteVoices(): ExtendedVoiceCatalogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TTS_FAVORITE_VOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ExtendedVoiceCatalogEntry =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim()),
    );
  } catch {
    return [];
  }
}

export function saveFavoriteVoices(voices: ExtendedVoiceCatalogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      TTS_FAVORITE_VOICES_STORAGE_KEY,
      JSON.stringify(voices.slice(0, 120)),
    );
  } catch {
    // ignore storage quota errors
  }
}

export const TTS_STYLE_PRESETS: readonly TtsStylePreset[] = [
  {
    id: 'classic_radio',
    label: 'مذيع راديو كلاسيكي',
    description: 'نبرة إذاعية دافئة وجذابة بطابع FM الكلاسيكي ومخارج واضحة',
    recommendedVoice: 'Iapetus',
    stylePrompt:
      'Warm vintage FM radio broadcaster speaking with lively charisma, subtle analog broadcast warmth and gentle radio compression, clear diction, and engaging on-air cadence.',
  },
  {
    id: 'enthusiastic',
    label: 'شخص متحمس وحيوي',
    description: 'متحدث مفعم بالطاقة الإيجابية والابتسامة الطبيعية والتنغيم الحيوي',
    recommendedVoice: 'Puck',
    stylePrompt:
      'Genuinely excited, upbeat everyday speaker with bright energy, a natural smile in the voice, lively pitch variation, and expressive conversational enthusiasm.',
  },
  {
    id: 'news_anchor',
    label: 'مذيع أخبار رسمي',
    description: 'إلقاء إخباري احترافي حازم بإيقاع متزن ووضوح استوديو عالي',
    recommendedVoice: 'Alnilam',
    stylePrompt:
      'Crisp, authoritative broadcast news anchor with steady professional pacing, crystal-clear articulation, balanced projection, and confident studio delivery.',
  },
  {
    id: 'podcast_casual',
    label: 'بودكاست عفوي',
    description: 'حديث ودي طبيعي وقريب من المستمع مع وقفات تلقائية ودفء حواري',
    recommendedVoice: 'Achird',
    stylePrompt:
      'Relaxed, friendly conversational podcast host speaking naturally and intimately to the listener with authentic pauses, warmth, and light humor.',
  },
  {
    id: 'cinematic_doc',
    label: 'راوي وثائقي سينمائي',
    description: 'سرد وثائقي عميق وآسر بإيقاع سينمائي مهيب ونبرة قصصية',
    recommendedVoice: 'Orus',
    stylePrompt:
      'Deep, captivating documentary narrator with cinematic gravity, unhurried dramatic pacing, and resonant storytelling tone.',
  },
  {
    id: 'dramatic_whisper',
    label: 'همس درامي غامض',
    description: 'همس قريب من الميكروفون بإحساس تشويقي وتفاصيل تنفس دقيقة',
    recommendedVoice: 'Enceladus',
    stylePrompt:
      'Soft, intimate suspenseful whisper with delicate breathy texture, slow tension-building rhythm, and close-microphone proximity.',
  },
  {
    id: 'xd',
    label: 'غناء لحني (XD)',
    description: 'أداء غنائي لحني متقن بانتقالات نغمية سلسة وإحساس موسيقي هادئ',
    recommendedVoice: 'Charon',
    autoTagsRecommended: true,
    stylePrompt: XD_MELODIC_STYLE_PROMPT,
  },
];

export const TTS_TEST_SCRIPTS: readonly TtsTestScript[] = [
  {
    id: 'ar_vocalized',
    label: 'العربية (مشكّلة)',
    script:
      'مَرْحَباً بِكُمْ في اخْتِبارِ الصَّوْتِ التَّفاعُلِيِّ! <short pause> سَأَتَنَفَّسُ عَميقاً أوَّلاً <breath> رائِعٌ... الآنَ سَأَسْعُلُ قَليلاً، اسْمَعْ جَيِّداً: <cough> عُذْراً! <chuckle> هَلْ سَمِعْتَ ذٰلِكَ؟ <gasp> وَالآنَ تَنَهِّيدَةٌ خَفيفَةٌ بَعْدَ هٰذا التَّعَبِ <sigh> وَاخْتِتامٌ بِضَحْكَةٍ صَادِقَةٍ <laugh> أَرَأَيْتَ كَيْفَ تَعمَلُ التَّأْثيراتُ بِطَبيعِيَّةٍ تَامَّةٍ؟',
  },
  {
    id: 'ar_darija',
    label: 'الدارجة المغربية',
    script:
      'أهلاً بيكوم فهاد التجربة ديال الصوت! <short pause> بلاتي ناخد نفس عميق هو اللول <breath> مزيان... دابا غادي نكح شوية، سمع مزيان: <cough> سمحو ليا! <chuckle> سمعتيها؟ <gasp> ودابا واحد التنهيدة خفيفة من بعد هاد الشي <sigh> وختامها بضحكة زوينة <laugh> شفتي كيفاش التأثيرات كيتخدمو بحال بصح؟',
  },
  {
    id: 'ar_egyptian',
    label: 'العامية المصرية',
    script:
      'أهلاً بيكم في تجربة الصوت التفاعلي! <short pause> استنّى آخد نفس عميق الأول <breath> تمام كده... دلوقتي هكح شوية، اسمع كويس: <cough> معلش! <chuckle> سمعتها؟ <gasp> ودلوقتي تنهيدة خفيفة بعد كل ده <sigh> ونختم بضحكة حلوة <laugh> شفت إزاي المؤثرات شغالة بشكل طبيعي جداً؟',
  },
  {
    id: 'en',
    label: 'English',
    script:
      "Welcome to the interactive voice test! <short pause> First, let me take a deep breath <breath> nice... Now I am going to cough a little, listen closely: <cough> excuse me! <chuckle> Did you hear that? <gasp> Now a soft sigh after all that effort <sigh> and let's finish with a real laugh <laugh> See how naturally the effects come alive?",
  },
  {
    id: 'fr',
    label: 'Français',
    script:
      "Bienvenue dans ce test vocal interactif ! <short pause> D'abord, je prends une grande inspiration <breath> parfait... Maintenant je vais tousser un peu, écoutez bien : <cough> pardon ! <chuckle> Vous avez entendu ? <gasp> Et maintenant un léger soupir après cet effort <sigh> pour finir sur un vrai rire <laugh> Vous voyez à quel point les effets sont naturels ?",
  },
];

export const TTS_ACOUSTIC_TAGS: readonly TtsAcousticTag[] = [
  { tag: '<short pause>', label: 'وقفة قصيرة' },
  { tag: '<breath>', label: 'نَفَس' },
  { tag: '<sigh>', label: 'تنهيدة' },
  { tag: '<laugh>', label: 'ضحكة' },
  { tag: '<gasp>', label: 'شهقة' },
  { tag: '<chuckle>', label: 'ضحكة خفيفة' },
  { tag: '<cough>', label: 'سعلة' },
];

export const DEFAULT_SPEAKERS: TtsSpeakerConfig[] = [
  { id: 'sp-1', name: 'المتحدث 1', voice: 'Charon' },
  { id: 'sp-2', name: 'المتحدث 2', voice: 'Kore' },
];

export const DEFAULT_TURNS: TtsDialogueTurn[] = [
  { id: 't-1', speaker: 'المتحدث 1', text: 'مرحباً بك في استوديو تحويل النص إلى صوت على منصة NL.' },
  { id: 't-2', speaker: 'المتحدث 2', text: '<short pause> أهلاً! يمكنك اختيار أي صوت وتجربة التوجيه الصوتي والحوار المتعدد بسهولة.' },
];

export function normalizeFluxSettings(
  raw?: Partial<DeepgramFluxSettings> | null,
): DeepgramFluxSettings {
  const numSpeed = Number(raw?.speed);
  const clampedSpeed = Number.isFinite(numSpeed)
    ? Math.max(0.5, Math.min(1.5, numSpeed))
    : DEFAULT_FLUX_SETTINGS.speed;
  const snappedSpeed = Number((Math.round(clampedSpeed * 20) / 20).toFixed(2));

  const numExpr = Number(raw?.expressivity);
  const clampedExpr = Number.isFinite(numExpr)
    ? (Math.max(-2, Math.min(2, Math.round(numExpr))) as DeepgramExpressivity)
    : DEFAULT_FLUX_SETTINGS.expressivity;

  return {
    speed: snappedSpeed,
    expressivity: clampedExpr,
    normalizeVolume:
      typeof raw?.normalizeVolume === 'boolean'
        ? raw.normalizeVolume
        : DEFAULT_FLUX_SETTINGS.normalizeVolume,
  };
}

export function loadTtsDraft(): Partial<TtsDraftCache> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TTS_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TtsDraftCache>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.fluxSettings && typeof parsed.fluxSettings === 'object') {
      return {
        ...parsed,
        fluxSettings: normalizeFluxSettings(parsed.fluxSettings),
      };
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveTtsDraft(draft: TtsDraftCache): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TTS_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore quota errors
  }
}

export function clearTtsDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TTS_DRAFT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
