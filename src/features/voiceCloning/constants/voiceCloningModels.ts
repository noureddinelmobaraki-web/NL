import type { VoiceCloningModelId, VoiceCloningModelSpec } from '../types/voiceCloning.types';

export const VOICE_CLONING_MODELS: readonly VoiceCloningModelSpec[] = [
  {
    id: 'chatterbox_multilingual',
    rank: 1,
    titleAr: 'Chatterbox Multilingual — استنساخ عربي أصيل وتعبير عاطفي',
    titleEn: 'Chatterbox Multilingual Zero-Shot Clone',
    badgeAr: 'الأقوى للعربية · 23 لغة · تعبير عاطفي',
    descriptionAr:
      'أقوى محرك لاستنساخ الصوت باللغة العربية و 23 لغة من عينة قصيرة (5 ثوانٍ) مع شريط التحكم في قوة الانفعال والتعبير.',
    arabicNative: true,
    zeroShotClone: true,
    controls: ['language', 'exaggeration', 'cfgWeight', 'temperature'],
    recommendedSampleSec: [4, 15],
  },
  {
    id: 'higgs_audio_v3',
    rank: 2,
    titleAr: 'Higgs Audio v3 — مطابقة فائقة لخامة الصوت والنبرة',
    titleEn: 'Higgs Audio v3 Zero-Shot TTS',
    badgeAr: 'عربي أصيل · مطابقة استوديو',
    descriptionAr:
      'نموذج الجيل الثالث لاستنساخ البصمة الصوتية بدقة مذهلة مع دعم النص المرجعي لرفع تطابق مخارج الحروف العربية.',
    arabicNative: true,
    zeroShotClone: true,
    controls: ['refTranscript', 'temperature'],
    recommendedSampleSec: [3, 15],
  },
  {
    id: 'index_tts_2_5',
    rank: 3,
    titleAr: 'IndexTTS 2.5 — تحكم مستقل بالمشاعر والسرعة',
    titleEn: 'IndexTTS 2.5 Emotion & Clone',
    badgeAr: 'عربي · متجهات المشاعر الـ8',
    descriptionAr:
      'يفصل بين خامة الصوت المستنسخة ونبرة المشاعر (فرح، حزن، هدوء، حماس) مع التحكم الدقيق بسرعة الإلقاء.',
    arabicNative: true,
    zeroShotClone: true,
    controls: ['speed', 'emotionMode', 'emotionVectors', 'emotionAudio'],
    recommendedSampleSec: [4, 20],
  },
  {
    id: 'qwen3_tts',
    rank: 4,
    titleAr: 'Qwen3-TTS — استنساخ وتصميم الصوت بالتوجيه النصي',
    titleEn: 'Qwen3-TTS Clone & Voice Design',
    badgeAr: 'عربي · توجيه أسلوبي نصي',
    descriptionAr:
      'يدمج استنساخ الصوت المرجعي مع إمكانية توجيه الأداء نصياً (مثل: بنبرة وثائقية عميقة أو همس دافئ).',
    arabicNative: true,
    zeroShotClone: true,
    controls: ['instructPrompt', 'language', 'refTranscript'],
    recommendedSampleSec: [3, 15],
  },
  {
    id: 'fish_speech_1_5',
    rank: 5,
    titleAr: 'Fish Speech 1.5 — استنساخ فوري متعدد اللغات',
    titleEn: 'Fish Speech 1.5 Zero-Shot',
    badgeAr: 'عربي · استجابة سريعة',
    descriptionAr:
      'استنساخ صوتي سريع وطبيعي يدعم العربية واللغات العالمية مع الحفاظ على إيقاع المتحدث الأصلي.',
    arabicNative: true,
    zeroShotClone: true,
    controls: ['refTranscript', 'temperature'],
    recommendedSampleSec: [5, 18],
  },
  {
    id: 'f5_tts',
    rank: 6,
    titleAr: 'F5-TTS Flow Matching — نقاء صوتي وانسيابية عالية',
    titleEn: 'F5-TTS Flow-Matching Clone',
    badgeAr: 'Flow Matching · تحكم بالسرعة',
    descriptionAr:
      'تقنية المطابقة التدفقية (Flow-Matching) لدمج العينة المرجعية مع النص الجديد بنقاء استوديو خالٍ من التقطيع.',
    arabicNative: false,
    zeroShotClone: true,
    controls: ['refTranscript', 'speed'],
    recommendedSampleSec: [4, 15],
  },
  {
    id: 'zyphra_zonos',
    rank: 7,
    titleAr: 'Zyphra Zonos v0.1 — تخصيص أبعاد الانفعال والطبقة',
    titleEn: 'Zyphra Zonos Expressive Clone',
    badgeAr: 'متجهات عاطفية · 44kHz',
    descriptionAr:
      'محرك استنساخ تعبيري بدقة 44kHz يتيح ضبط متجهات المشاعر والسرعة والدفء الصوتي.',
    arabicNative: false,
    zeroShotClone: true,
    controls: ['language', 'emotionVectors', 'speed'],
    recommendedSampleSec: [5, 20],
  },
  {
    id: 'cosyvoice_2',
    rank: 8,
    titleAr: 'CosyVoice 2 (0.5B) — استنساخ عابر للغات وتوجيه فوري',
    titleEn: 'CosyVoice 2 Cross-Lingual Clone',
    badgeAr: 'عابر للغات · Instruct',
    descriptionAr:
      'يستنسخ عينة صوتية بأي لغة وينطق بها بلغة أخرى مع دعم أوامر التوجيه الأسلوبية.',
    arabicNative: false,
    zeroShotClone: true,
    controls: ['refTranscript', 'instructPrompt', 'speed'],
    recommendedSampleSec: [3, 12],
  },
  {
    id: 'vibevoice_1_5b',
    rank: 9,
    titleAr: 'VibeVoice 1.5B — سرد الكتب الصوتية والبودكاست الطويل',
    titleEn: 'VibeVoice 1.5B Long-Form',
    badgeAr: 'سرد طويل · ثبات النبرة',
    descriptionAr:
      'مصمم للنصوص الطويلة والبودكاست مع الحفاظ على ثبات البصمة الصوتية دون تدهور عبر الفقرات.',
    arabicNative: false,
    zeroShotClone: true,
    controls: ['cfgWeight'],
    recommendedSampleSec: [5, 20],
  },
  {
    id: 'kokoro_tts',
    rank: 10,
    titleAr: 'Kokoro-82M — توليد صوتي عصبي فائق السرعة',
    titleEn: 'Kokoro-82M Ultra-Fast TTS',
    badgeAr: 'فائق السرعة · فوري',
    descriptionAr:
      'توليد نطق عصبي فوري بأقل زمن استجابة ممكن مع وضوح مخارج استثنائي.',
    arabicNative: false,
    zeroShotClone: false,
    controls: ['speed'],
    recommendedSampleSec: [3, 10],
  },
  {
    id: 'dia_1_6b',
    rank: 11,
    titleAr: 'Dia-1.6B — حوار ثنائي درامي مع استنساخ الصوت',
    titleEn: 'Dia-1.6B Multi-Speaker Dialogue Clone',
    badgeAr: 'حوار [S1] / [S2] · ضحك وتنفس',
    descriptionAr:
      'يدعم كتابة حوار ثنائي بوسوم [S1] و [S2] وتعبيرات حية مثل (laughs) و (sighs) مع استنساخ الصوت.',
    arabicNative: false,
    zeroShotClone: true,
    controls: ['speakerTags', 'speed'],
    recommendedSampleSec: [5, 15],
  },
];

export function getVoiceCloningModelById(id: VoiceCloningModelId): VoiceCloningModelSpec {
  return VOICE_CLONING_MODELS.find((m) => m.id === id) ?? VOICE_CLONING_MODELS[0];
}
