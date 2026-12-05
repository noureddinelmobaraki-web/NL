import type { VoiceCloningModelId } from '../types/voiceCloning.types';

export interface VoiceFxTagOption {
  tag: string;
  labelAr: string;
  hintAr: string;
}

export interface VoiceScriptDialectOption {
  id:
    | 'ar_msa'
    | 'ar_darija_ma'
    | 'ar_egypt'
    | 'ar_gulf'
    | 'ar_levant'
    | 'en'
    | 'fr';
  labelAr: string;
  langCode: string;
}

export const VOICE_SCRIPT_DIALECT_OPTIONS: readonly VoiceScriptDialectOption[] =
  [
    { id: 'ar_msa', labelAr: 'الفصحى', langCode: 'ar' },
    { id: 'ar_darija_ma', labelAr: 'الدارجة المغربية', langCode: 'ar' },
    { id: 'ar_egypt', labelAr: 'المصرية', langCode: 'ar' },
    { id: 'ar_gulf', labelAr: 'الخليجية', langCode: 'ar' },
    { id: 'ar_levant', labelAr: 'الشامية', langCode: 'ar' },
    { id: 'en', labelAr: 'English', langCode: 'en' },
    { id: 'fr', labelAr: 'Français', langCode: 'fr' },
  ];

const FISH_DRAMA_TAGS: readonly VoiceFxTagOption[] = [
  { tag: '[laugh]', labelAr: '[laugh] ضحك', hintAr: 'ضحكة طبيعية' },
  { tag: '[sigh]', labelAr: '[sigh] تنهد', hintAr: 'تنهدة عاطفية' },
  { tag: '<whisper>', labelAr: '<whisper> همس', hintAr: 'أداء هامس' },
  { tag: '[gasp]', labelAr: '[gasp] شهقة', hintAr: 'شهقة مفاجأة' },
  { tag: '[chuckle]', labelAr: '[chuckle] ابتسامة', hintAr: 'ضحكة خفيفة' },
  { tag: '[excited]', labelAr: '[excited] حماس', hintAr: 'نبرة متحمسة' },
];

const SCENEMA_ACTION_TAGS: readonly VoiceFxTagOption[] = [
  {
    tag: '<action>laughs softly</action>',
    labelAr: 'ضحك خفيف',
    hintAr: 'توجيه تمثيلي بضحكة هادئة',
  },
  {
    tag: '<action>whispers</action>',
    labelAr: 'همس درامي',
    hintAr: 'توجيه تمثيلي بالهمس',
  },
  {
    tag: '<action>sighs deeply</action>',
    labelAr: 'تنهد عميق',
    hintAr: 'توجيه تمثيلي بالتنهد',
  },
  {
    tag: '<action>excited tone</action>',
    labelAr: 'نبرة حماسية',
    hintAr: 'توجيه تمثيلي بالحماس',
  },
];

const CHATTERBOX_TAGS: readonly VoiceFxTagOption[] = [
  { tag: '[cough]', labelAr: '[cough] سعال خفيف', hintAr: 'نحنحة أو سعال' },
  { tag: '[laugh]', labelAr: '[laugh] ضحك', hintAr: 'ضحكة تلقائية' },
  { tag: '[chuckle]', labelAr: '[chuckle] تبسّم صوتي', hintAr: 'ضحكة خفيفة' },
  { tag: '[sigh]', labelAr: '[sigh] تنهد', hintAr: 'تنهدة طبيعية' },
];

const DIA_DIALOGUE_TAGS: readonly VoiceFxTagOption[] = [
  { tag: '[S1]', labelAr: '[S1] المتحدث 1', hintAr: 'بداية دور المتحدث الأول' },
  { tag: '[S2]', labelAr: '[S2] المتحدث 2', hintAr: 'بداية دور المتحدث الثاني' },
  { tag: '(laughs)', labelAr: '(laughs) ضحك', hintAr: 'انفعال ضحك' },
  { tag: '(sighs)', labelAr: '(sighs) تنهد', hintAr: 'انفعال تنهد' },
  { tag: '(coughs)', labelAr: '(coughs) سعال', hintAr: 'سعال خفيف' },
  {
    tag: '(clears throat)',
    labelAr: '(clears throat) نحنحة',
    hintAr: 'تصفية الحنجرة',
  },
  { tag: '(gasps)', labelAr: '(gasps) شهقة', hintAr: 'شهقة دهشة' },
];

const VIBEVOICE_SPEAKER_TAGS: readonly VoiceFxTagOption[] = [
  {
    tag: 'Speaker 1:',
    labelAr: 'Speaker 1: المتحدث 1',
    hintAr: 'المتحدث الأول في البودكاست',
  },
  {
    tag: 'Speaker 2:',
    labelAr: 'Speaker 2: المتحدث 2',
    hintAr: 'المتحدث الثاني في البودكاست',
  },
  {
    tag: 'Speaker 3:',
    labelAr: 'Speaker 3: المتحدث 3',
    hintAr: 'المتحدث الثالث في البودكاست',
  },
];

const DEFAULT_PACING_TAGS: readonly VoiceFxTagOption[] = [
  { tag: '...', labelAr: '... وقفة تأملية', hintAr: 'سكتة قصيرة طبيعية' },
  { tag: '،', labelAr: '، فاصلة نفس', hintAr: 'وقفة تنفس خفيفة' },
  { tag: '—', labelAr: '— انتقال درامي', hintAr: 'فصل نغمي بين الجمل' },
];

export function getModelSupportedFxTags(
  modelId?: VoiceCloningModelId,
): readonly VoiceFxTagOption[] {
  switch (modelId) {
    case 'fish_drama_3':
    case 'fish_s2_pro':
    case 'api_fish_s3_pro_free':
      return FISH_DRAMA_TAGS;
    case 'scenema_audio':
      return SCENEMA_ACTION_TAGS;
    case 'chatterbox_turbo':
    case 'chatterbox_multilingual':
      return CHATTERBOX_TAGS;
    case 'dia_1_6b':
      return DIA_DIALOGUE_TAGS;
    case 'vibevoice_1_5b':
      return VIBEVOICE_SPEAKER_TAGS;
    default:
      return DEFAULT_PACING_TAGS;
  }
}

export function getModelSupportedTagValues(
  modelId?: VoiceCloningModelId,
): string[] {
  return getModelSupportedFxTags(modelId).map((item) => item.tag);
}
