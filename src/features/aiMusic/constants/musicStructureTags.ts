export interface MusicSectionTagChip {
  tag: string;
  labelAr: string;
  hintAr: string;
}

export const MUSIC_STRUCTURE_SECTION_TAGS: readonly MusicSectionTagChip[] = [
  { tag: '[Intro]', labelAr: '[Intro] مقدمة', hintAr: 'مقدمة موسيقية أو غنائية ممهدة' },
  { tag: '[Verse]', labelAr: '[Verse] مقطع غنائي', hintAr: 'المقطع السردي الأساسي للأغنية' },
  { tag: '[Pre-Chorus]', labelAr: '[Pre-Chorus] تمهيد اللازمة', hintAr: 'تصعيد لحني قبل اللازمة' },
  { tag: '[Chorus]', labelAr: '[Chorus] اللازمة', hintAr: 'اللازمة الغنائية الرئيسية المتكررة' },
  { tag: '[Bridge]', labelAr: '[Bridge] جسر لحني', hintAr: 'تحول نغمي وعاطفي وسط الأغنية' },
  { tag: '[Drop]', labelAr: '[Drop] ذروة إيقاعية', hintAr: 'انفجار إيقاعي أو إلكتروني' },
  { tag: '[Instrumental]', labelAr: '[Instrumental] فاصل عازف', hintAr: 'صولو آلات بدون غناء' },
  { tag: '[Outro]', labelAr: '[Outro] خاتمة', hintAr: 'تلاشي وخاتمة الأغنية' },
];

export interface MusicStylePresetChip {
  id: string;
  labelAr: string;
  stylePrompt: string;
  bpm: number;
  musicalKey: string;
}

export const MUSIC_STYLE_PRESETS: readonly MusicStylePresetChip[] = [
  {
    id: 'arabic_tarab',
    labelAr: 'عربي طربي أصيل',
    stylePrompt:
      'Authentic Arabic Tarab, warm acoustic oud, emotional qanun, lush orchestral strings, darbuka & riq percussion, expressive soulful Arabic vocals, 92 BPM, D Minor, studio master',
    bpm: 92,
    musicalKey: 'D Minor',
  },
  {
    id: 'moroccan_rap_darija',
    labelAr: 'راب مغربي / دارجة',
    stylePrompt:
      'Modern Moroccan Darija hip-hop trap beat, deep 808 sub-bass, subtle gnawa guembri groove, crisp hi-hats, melodic atmospheric synth pads, confident rhythmic vocal flow, 136 BPM, C Minor',
    bpm: 136,
    musicalKey: 'C Minor',
  },
  {
    id: 'oud_oriental_groove',
    labelAr: 'عود وإيقاع شرقي',
    stylePrompt:
      'Middle Eastern acoustic fusion, solo resonant Arabic oud, ney flute harmonies, warm oriental percussion groove, intimate acoustic reverb, 100 BPM, A Minor',
    bpm: 100,
    musicalKey: 'A Minor',
  },
  {
    id: 'cinematic_epic',
    labelAr: 'سينمائي ملحمي',
    stylePrompt:
      'Epic cinematic orchestral soundtrack, soaring cello & violin section, deep brass swells, thunderous taiko drums, ethereal choir harmonies, wide film score mastering, 110 BPM, E Minor',
    bpm: 110,
    musicalKey: 'E Minor',
  },
  {
    id: 'lofi_chill',
    labelAr: 'Lo-Fi هادئ',
    stylePrompt:
      'Warm dusty Lo-Fi chillhop, Rhodes electric piano jazz chords, mellow acoustic guitar, soft vinyl crackle, boom-bap laid-back drums, cozy nocturnal vibe, 82 BPM, F Major',
    bpm: 82,
    musicalKey: 'F Major',
  },
  {
    id: 'modern_arabic_pop',
    labelAr: 'بوب عربي عصري',
    stylePrompt:
      'Upbeat modern Arabic pop anthem, acoustic guitar strumming, punchy bassline, Mediterranean percussion, shimmering synth hooks, emotional catchy chorus vocals, 118 BPM, G Minor',
    bpm: 118,
    musicalKey: 'G Minor',
  },
  {
    id: 'indie_rock',
    labelAr: 'روك وجيتار',
    stylePrompt:
      'Atmospheric melodic indie rock, crisp electric guitars, driving live drum kit, warm bass guitar, passionate stadium vocals, dynamic chorus build, 124 BPM, A Minor',
    bpm: 124,
    musicalKey: 'A Minor',
  },
];

export const MUSICAL_KEYS: readonly string[] = [
  'C Minor',
  'C Major',
  'D Minor',
  'D Major',
  'E Minor',
  'F Minor',
  'F Major',
  'G Minor',
  'G Major',
  'A Minor',
  'A Major',
  'Bb Major',
];

export const DEFAULT_SONG_LYRICS_AR = `[Intro]
نسيمُ الليلِ يهمسُ في الحنايا
ويعزفُ للقلوبِ صدى الحكايا

[Verse]
مشينا في دروبِ الحلمِ شوقاً
نُضيءُ بنبضِنا أفقَ المرايا
ونرسمُ من خيوطِ الفجرِ لحناً
يُعانقُ في المدى أسمى الوصايا

[Chorus]
غَنِّ للحياةِ وافتحْ جناحَ الأملْ
كلُّ نغمةٍ في الرُّوحِ تُحيي العملْ
صوتُنا يعلو فوقَ حدودِ الزَّمنْ
لحنُنا باقٍ في القلبِ مهما رحلْ

[Outro]
لحنُنا باقٍ... في كلِّ زمنْ`;
