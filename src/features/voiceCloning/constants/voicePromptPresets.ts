export interface VoiceCloneSampleScript {
  id: string;
  labelAr: string;
  language: string;
  text: string;
}

export const VOICE_CLONE_SAMPLE_SCRIPTS: readonly VoiceCloneSampleScript[] = [
  {
    id: 'ar_documentary',
    labelAr: 'سرد وثائقي عربي فصيح',
    language: 'ar',
    text: 'في أعماق الصحراء العربية، حيث تلتقي الكثبان الذهبية بضوء النجوم، تبدأ حكاية الحضارات التي صاغت تاريخ المعرفة الإنسانية.',
  },
  {
    id: 'ar_podcast',
    labelAr: 'مقدمة بودكاست حوارية',
    language: 'ar',
    text: 'أهلاً بكم في حلقة جديدة من استوديو الإبداع الصوتي. اليوم سنتحدث عن كيف غيّرت تقنيات استنساخ الصوت صناعة المحتوى والكتب الصوتية.',
  },
  {
    id: 'ar_poetic',
    labelAr: 'إلقاء أدبي وشعري مُشكَّل',
    language: 'ar',
    text: 'عَلَى قَدْرِ أَهْلِ العَزْمِ تَأْتِي العَزَائِمُ، وَتَأْتِي عَلَى قَدْرِ الكِرَامِ المَكَارِمُ.',
  },
  {
    id: 'en_narration',
    labelAr: 'English Cinematic Narration',
    language: 'en',
    text: 'Across the horizon of modern sound engineering, a single five-second acoustic signature can now bring entire stories to life with authentic emotion.',
  },
  {
    id: 'fr_story',
    labelAr: 'Français — Narration Studio',
    language: 'fr',
    text: 'Bienvenue dans le studio de clonage vocal haute précision, où chaque nuance et chaque timbre sont préservés avec une clarté cristalline.',
  },
];

export const MOROCCAN_DARIJA_SAMPLE_SCRIPTS: readonly VoiceCloneSampleScript[] = [
  {
    id: 'darija_welcome',
    labelAr: 'ترحيب مغربي (دارجة)',
    language: 'ar',
    text: 'السلام عليكم ومرحبا بكم فهاد الاستوديو الجديد، اليوم غادي نجربو تقنية استنساخ الصوت بالدارجة المغربية بصوت واضح وطبيعي.',
  },
  {
    id: 'darija_story',
    labelAr: 'حكاية من مراكش وفاس',
    language: 'ar',
    text: 'من أزقة فاس العتيقة حتى لساحة جامع الفنا فمراكش، كيبقى الصوت المغربي الأصيل حاضر فكل حكاية وفكل نغمة.',
  },
  {
    id: 'darija_podcast',
    labelAr: 'بودكاست تقني بالدارجة',
    language: 'ar',
    text: 'واش كنتي كتعرف باللي دابا غير من تسجيل ديال خمسة ثواني تقدر تصاوب تعليق صوتي كامل بالدارجة وبنفس النبرة ديالك؟',
  },
];

export const STAGE_DIRECTION_CUES: readonly { tag: string; labelAr: string }[] = [
  { tag: '[sigh]', labelAr: '[sigh] تنهيدة' },
  { tag: '<whisper>', labelAr: '<whisper> همس' },
  { tag: '[laugh]', labelAr: '[laugh] ضحك' },
  { tag: '<action>excited</action>', labelAr: '<action>excited</action> حماس' },
];

export const VOICE_PROFILE_AVATAR_COLORS = [
  '#e11d48',
  '#be123c',
  '#f43f5e',
  '#fb7185',
  '#9f1239',
  '#ec4899',
  '#d946ef',
] as const;

export const VOICE_CLONING_LANGUAGES = [
  { code: 'ar', labelAr: 'العربية (Arabic & Darija)' },
  { code: 'en', labelAr: 'الإنجليزية (English)' },
  { code: 'fr', labelAr: 'الفرنسية (Français)' },
  { code: 'es', labelAr: 'الإسبانية (Español)' },
  { code: 'de', labelAr: 'الألمانية (Deutsch)' },
  { code: 'tr', labelAr: 'التركية (Türkçe)' },
  { code: 'ja', labelAr: 'اليابانية (日本語)' },
  { code: 'zh', labelAr: 'الصينية (中文)' },
] as const;
