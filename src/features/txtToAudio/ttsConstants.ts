/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Studio voices, general-purpose style presets, multilingual interactive test scripts,
 * inline acoustic tags, and lightweight browser-only text draft persistence (NEVER stores audio).
 */

export type TtsModel = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
export type TtsMode = 'single' | 'multi';
export type TtsVoiceTone = 'all' | 'deep' | 'warm' | 'bright' | 'calm' | 'dramatic';

export interface TtsVoiceOption {
  name: string;
  displayLabel?: string;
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
}

export const TTS_DRAFT_STORAGE_KEY = 'nl_tts_draft_v1';

export const XD_MELODIC_STYLE_PROMPT =
  'A mature male vocalist sings slowly and calmly with rich, deeply melodic, Auto-Tuned vocals, using smooth pitch slides, expressive melisma, sustained notes and delicate vocal inflections. Pure melodic singing, never rapping or speaking; unhurried phrasing, soulful emotional delivery, subtle rhythmic breathing and intricate vocal manipulation, with every word sung clearly and beautifully.';

export const OFFICIAL_TTS_VOICES: readonly TtsVoiceOption[] = [
  {
    name: 'gulf_arabic_special',
    displayLabel: 'صوت عربي خليجي خاص',
    tone: 'warm',
    character: 'Gulf Arabic Special',
    arNote: 'نبرة خليجية عربية أصيلة ودافئة',
  },
  { name: 'Charon', tone: 'deep', character: 'Deep & Resonant', arNote: 'عميق رزين وممتلئ النبرة' },
  { name: 'Orus', tone: 'deep', character: 'Firm & Grounded', arNote: 'ثابت رصين للوثائقيات والسرد' },
  { name: 'Fenrir', tone: 'dramatic', character: 'Bold & Commanding', arNote: 'جهوري قوي للحماسة والعروض' },
  { name: 'Enceladus', tone: 'calm', character: 'Breathy & Soft', arNote: 'هادئ ناعم ودافئ التنفس' },
  { name: 'Kore', tone: 'warm', character: 'Balanced & Clear', arNote: 'واضح متزن ومتماسك' },
  { name: 'Zephyr', tone: 'bright', character: 'Crisp & Airy', arNote: 'مشرق صافٍ وسلس' },
  { name: 'Puck', tone: 'bright', character: 'Energetic & Lively', arNote: 'حيوي مرح وسريع التفاعل' },
  { name: 'Leda', tone: 'calm', character: 'Gentle & Cinematic', arNote: 'رقيق سينمائي وهادئ' },
  { name: 'Aoede', tone: 'warm', character: 'Melodic & Expressive', arNote: 'انسيابي معبّر ومرن' },
  { name: 'Callirrhoe', tone: 'calm', character: 'Natural Flow', arNote: 'مريح طبيعي الانسياب' },
  { name: 'Autonoe', tone: 'bright', character: 'Bright & Articulated', arNote: 'مشرق دقيق المخارج' },
  { name: 'Iapetus', tone: 'deep', character: 'Measured Baritone', arNote: 'باريتون واضح ومتزن' },
  { name: 'Umbriel', tone: 'calm', character: 'Easy-going & Mellow', arNote: 'ناعم هادئ ومتأمل' },
  { name: 'Algieba', tone: 'warm', character: 'Velvet Warmth', arNote: 'مخملي دافئ وناعم' },
  { name: 'Despina', tone: 'warm', character: 'Smooth & Intimate', arNote: 'سلس قريب وهادئ' },
  { name: 'Erinome', tone: 'bright', character: 'Studio Crisp', arNote: 'نقي وواضح للمحتوى التعليمي' },
  { name: 'Algenib', tone: 'dramatic', character: 'Textured Drama', arNote: 'خشن درامي مؤثر' },
  { name: 'Rasalgethi', tone: 'deep', character: 'Documentary Tone', arNote: 'وثائقي رصين وواضح' },
  { name: 'Laomedeia', tone: 'bright', character: 'Upbeat Conversational', arNote: 'حواري نشيط وطبيعي' },
  { name: 'Achernar', tone: 'calm', character: 'Tender Storytelling', arNote: 'ناعم للسرد الهادئ' },
  { name: 'Alnilam', tone: 'dramatic', character: 'Firm & Authoritative', arNote: 'حازم ومؤثر للإعلانات' },
  { name: 'Schedar', tone: 'warm', character: 'Steady Narrative', arNote: 'متزن ومستقر للكتب الصوتية' },
  { name: 'Gacrux', tone: 'deep', character: 'Mature Gravity', arNote: 'ناضج وقور وعميق' },
  { name: 'Pulcherrima', tone: 'bright', character: 'Expressive Spark', arNote: 'معبر وبارز النبرة' },
  { name: 'Achird', tone: 'warm', character: 'Friendly & Approachable', arNote: 'ودود وقريب للمستمع' },
  { name: 'Zubenelgenubi', tone: 'calm', character: 'Casual & Relaxed', arNote: 'عفوي ومريح للحوارات' },
  { name: 'Vindemiatrix', tone: 'calm', character: 'Gentle & Reflective', arNote: 'لطيف تأملي' },
  { name: 'Sadachbia', tone: 'bright', character: 'Lively & Dynamic', arNote: 'حيوي متدفق' },
  { name: 'Sadaltager', tone: 'deep', character: 'Calm Authority', arNote: 'معرفي هادئ ورصين' },
  { name: 'Sulafat', tone: 'warm', character: 'Emotional Depth', arNote: 'دافئ ذو عمق تعبيري' },
];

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
