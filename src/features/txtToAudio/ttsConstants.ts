/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Official Gemini 3.8 TTS voices, style presets, inline acoustic tags,
 * and lightweight browser-only text draft persistence (NEVER stores audio).
 */

export type TtsModel = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
export type TtsMode = 'single' | 'multi';
export type TtsVoiceTone = 'all' | 'deep' | 'warm' | 'bright' | 'calm' | 'dramatic';

export interface TtsVoiceOption {
  name: string;
  tone: Exclude<TtsVoiceTone, 'all'>;
  character: string;
  arNote: string;
}

export interface TtsStylePreset {
  id: string;
  label: string;
  description: string;
  recommendedVoice: string;
  autoTagsRecommended?: boolean;
  stylePrompt: string;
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
}

export const TTS_DRAFT_STORAGE_KEY = 'nl_tts_draft_v1';

export const XD_MELODIC_STYLE_PROMPT =
  'A mature male vocalist sings slowly and calmly with rich, deeply melodic, Auto-Tuned vocals, using smooth pitch slides, expressive melisma, sustained notes and delicate vocal inflections. Pure melodic singing, never rapping or speaking; unhurried phrasing, soulful emotional delivery, subtle rhythmic breathing and intricate vocal manipulation, with every word sung clearly and beautifully.';

export const OFFICIAL_TTS_VOICES: readonly TtsVoiceOption[] = [
  { name: 'Charon', tone: 'deep', character: 'Informative · Deep & Resonant', arNote: 'عميق رزين مثالي للشعر والإنشاد' },
  { name: 'Orus', tone: 'deep', character: 'Firm · Grounded Narrator', arNote: 'ثابت رصين للوثائقيات والسرد' },
  { name: 'Fenrir', tone: 'dramatic', character: 'Excitable · Bold & Commanding', arNote: 'جهوري قوي للحماسة والخطابة' },
  { name: 'Enceladus', tone: 'calm', character: 'Breathy · Poetic & Soft', arNote: 'هادئ شاعري دافئ التنفس' },
  { name: 'Kore', tone: 'warm', character: 'Firm · Balanced & Clear', arNote: 'واضح متزن ومتماسك' },
  { name: 'Zephyr', tone: 'bright', character: 'Bright · Crisp & Airy', arNote: 'مشرق صافٍ وسلس' },
  { name: 'Puck', tone: 'bright', character: 'Upbeat · Energetic & Lively', arNote: 'حيوي مرح وسريع التفاعل' },
  { name: 'Leda', tone: 'calm', character: 'Youthful · Gentle & Cinematic', arNote: 'رقيق سينمائي وهادئ' },
  { name: 'Aoede', tone: 'warm', character: 'Breezy · Lyrical & Expressive', arNote: 'غنائي انسيابي ومعبّر' },
  { name: 'Callirrhoe', tone: 'calm', character: 'Easy-going · Natural Flow', arNote: 'مريح طبيعي الانسياب' },
  { name: 'Autonoe', tone: 'bright', character: 'Bright · Articulated', arNote: 'مشرق دقيق المخارج' },
  { name: 'Iapetus', tone: 'deep', character: 'Clear · Measured Baritone', arNote: 'باريتون واضح ومتزن' },
  { name: 'Umbriel', tone: 'calm', character: 'Easy-going · Mellow', arNote: 'ناعم هادئ ومتأمل' },
  { name: 'Algieba', tone: 'warm', character: 'Smooth · Velvet Warmth', arNote: 'مخملي دافئ وناعم' },
  { name: 'Despina', tone: 'warm', character: 'Smooth · Intimate', arNote: 'سلس قريب وهادئ' },
  { name: 'Erinome', tone: 'bright', character: 'Clear · Studio Crisp', arNote: 'نقي وواضح للنصوص التعليمية' },
  { name: 'Algenib', tone: 'dramatic', character: 'Gravelly · Textured Drama', arNote: 'خشن درامي مؤثر' },
  { name: 'Rasalgethi', tone: 'deep', character: 'Informative · Documentary', arNote: 'وثائقي رصين وواضح' },
  { name: 'Laomedeia', tone: 'bright', character: 'Upbeat · Conversational', arNote: 'حواري نشيط وطبيعي' },
  { name: 'Achernar', tone: 'calm', character: 'Soft · Tender Storytelling', arNote: 'ناعم للقصص الهادئة' },
  { name: 'Alnilam', tone: 'dramatic', character: 'Firm · Authoritative', arNote: 'حازم ومؤثر للخطابات' },
  { name: 'Schedar', tone: 'warm', character: 'Even · Steady Narrative', arNote: 'متزن ومستقر للكتب الصوتية' },
  { name: 'Gacrux', tone: 'deep', character: 'Mature · Wise Gravity', arNote: 'ناضج وقور وعميق' },
  { name: 'Pulcherrima', tone: 'bright', character: 'Forward · Expressive Spark', arNote: 'معبر وبارز النبرة' },
  { name: 'Achird', tone: 'warm', character: 'Friendly · Approachable', arNote: 'ودود وقريب للمستمع' },
  { name: 'Zubenelgenubi', tone: 'calm', character: 'Casual · Relaxed', arNote: 'عفوي ومريح للحوارات' },
  { name: 'Vindemiatrix', tone: 'calm', character: 'Gentle · Reflective', arNote: 'لطيف تأملي' },
  { name: 'Sadachbia', tone: 'bright', character: 'Lively · Dynamic', arNote: 'حيوي متدفق' },
  { name: 'Sadaltager', tone: 'deep', character: 'Knowledgeable · Calm Authority', arNote: 'معرفي هادئ ورصين' },
  { name: 'Sulafat', tone: 'warm', character: 'Warm · Emotional Depth', arNote: 'دافئ ذو عمق عاطفي' },
];

export const TTS_STYLE_PRESETS: readonly TtsStylePreset[] = [
  {
    id: 'xd',
    label: 'XD',
    description: 'أداء غنائي لحني أكابيلا مؤثر مع وقفات وتنفس طبيعي',
    recommendedVoice: 'Charon',
    autoTagsRecommended: true,
    stylePrompt: XD_MELODIC_STYLE_PROMPT,
  },
  {
    id: 'majestic',
    label: 'فصيح مهيب',
    description: 'إلقاء عربي فصيح وقور بمخارج دقيقة وإيقاع رزين',
    recommendedVoice: 'Charon',
    stylePrompt:
      'Recite with dignified, majestic eloquence, deep gravitas, crystal-clear pronunciation, and measured classical rhythm.',
  },
  {
    id: 'lyrical',
    label: 'شاعري هادئ',
    description: 'نبرة عاطفية شاعرية دافئة مع سلاسة وتأمل',
    recommendedVoice: 'Enceladus',
    stylePrompt:
      'Deliver in a warm, intimate, lyrical tone with gentle emotional resonance, unhurried phrasing, and soft musical cadence.',
  },
  {
    id: 'documentary',
    label: 'راوي كتب وثائقي',
    description: 'سرد رصين واضح مناسب للكتب الصوتية والأفلام الوثائقية',
    recommendedVoice: 'Orus',
    stylePrompt:
      'Narrate like a seasoned documentary and audiobook storyteller: clear diction, calm authority, engaging pacing, and natural pauses.',
  },
  {
    id: 'heroic',
    label: 'حماسي جهوري',
    description: 'أداء قوي ملحمي بطاقة عالية وحضور بارز',
    recommendedVoice: 'Fenrir',
    stylePrompt:
      'Speak with bold, heroic intensity, commanding resonant projection, dramatic emphasis, and gripping momentum.',
  },
  {
    id: 'whisper',
    label: 'همس سينمائي',
    description: 'همس قريب درامي ومؤثر للمشاهد السينمائية',
    recommendedVoice: 'Leda',
    stylePrompt:
      'Perform in a hushed, cinematic close-mic whisper with delicate breath texture, suspenseful pauses, and intimate emotional depth.',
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

export function loadTtsDraft(): Partial<TtsDraftCache> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TTS_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TtsDraftCache>;
    return parsed && typeof parsed === 'object' ? parsed : null;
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
