/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Types & deduplicated 8-model capability registry for NL `AI Images` Studio (`/ai-images`).
 */

export type AiImageStudioTab =
  | 'create'
  | 'edit'
  | 'creative_labs'
  | 'vision'
  | 'model3d'
  | 'vault'
  | 'explore'
  | 'admin';

export type AiImageStudioMode = 'text_to_image' | 'image_edit';

export type GenerationProgressStage =
  | 'enhancing'
  | 'generating'
  | 'cutting_bg'
  | 'finalizing';

/**
 * 24 unified models (13 Golden Primary + 11 Extended / Experimental) backed by multi-provider
 * parallel wave racing (Cloudflare Workers AI, NVIDIA NIM, Pollinations.ai, deAPI, SiliconFlow,
 * WaveSpeedAI, Hugging Face ZeroGPU, AI Horde, and optional Zhipu BigModel).
 */
export type AiImageModelId =
  | 'flux_1_schnell'
  | 'flux_2_klein'
  | 'flux_2_dev'
  | 'flux_1_dev'
  | 'sd35_large'
  | 'leonardo_lucid'
  | 'leonardo_phoenix'
  | 'sdxl_horde'
  | 'flux_2_klein_9b'
  | 'flux_3_klein'
  | 'z_image_turbo'
  | 'qwen_image_2_1'
  | 'flux_kontext_edit'
  | 'flux_1_krea_dev'
  | 'minimax_h3_image'
  | 'ideogram_4_6_dev'
  | 'seedream_5_5'
  | 'recraft_v4_vector'
  | 'gpt_image_2_5'
  | 'grok_imagine'
  | 'ernie_image_turbo'
  | 'hidream_o1'
  | 'juggernaut_xl_horde'
  | 'prefect_pony_horde'
  | 'cogview_3_flash';

export type AiImageTierGroup = 'primary' | 'extended';

/** Legacy tier IDs preserved for backward compatibility across callers and saved metadata. */
export type AiImageLegacyTierId =
  | 'flux_1_schnell_cf'
  | 'flux_2_klein_cf'
  | 'flux_2_dev_cf'
  | 'leonardo_lucid_cf'
  | 'leonardo_phoenix_cf'
  | 'flux_1_dev_nv'
  | 'sd35_large_nv'
  | 'pollinations_flux'
  | 'ai_horde_flux'
  | 'nextgen_ultra'
  | 'cinematic_pro'
  | 'photoreal_alt'
  | 'design_covers'
  | 'creative_art'
  | 'fast_nextgen'
  | 'instant'
  | 'ultra_realistic'
  | 'edit_multi_ultra'
  | 'edit_smart_balanced'
  | 'edit_fast'
  | 'smart_edit'
  | 'fast_edit'
  | 'ming_image_02';

export type AiImageTextTierId = AiImageModelId;
export type AiImageEditTierId =
  | 'flux_2_klein_9b'
  | 'flux_2_dev'
  | 'flux_2_klein'
  | 'flux_kontext_edit'
  | 'qwen_image_2_1'
  | 'minimax_h3_image'
  | 'ideogram_4_6_dev';
export type AiImageTierId = AiImageModelId | AiImageLegacyTierId;

export interface AiImageModelStepsSpec {
  min: number;
  default: number;
  max: number;
}

export interface AiImageModelSpec {
  id: AiImageModelId;
  rank: number;
  tierGroup: AiImageTierGroup;
  name: string;
  labelAr: string;
  badge: string;
  badgeAr: string;
  providerBadge: string;
  providerCountLabel: string;
  descAr: string;
  etaLabelAr: string;
  etaMinSec: number;
  etaMaxSec: number;
  supportsNegativePrompt: boolean;
  maxReferenceImages: number;
  supportsGuidance: boolean;
  steps: AiImageModelStepsSpec;
  defaultSteps: number;
  maxSteps: number;
  defaultGuidance: number;
  supportsReferences: boolean;
  supportsTransparentBg: boolean;
}

/** Alias kept for backward compatibility with existing components. */
export type AiImageTierOption = AiImageModelSpec;

export const AI_IMAGE_MODELS: readonly AiImageModelSpec[] = [
  // ---- Golden 13 Primary Models (Ranks 1–13) ----
  {
    id: 'flux_1_schnell',
    rank: 1,
    tierGroup: 'primary',
    name: 'FLUX.1 Schnell',
    labelAr: 'FLUX.1 Schnell',
    badge: 'فائق السرعة',
    badgeAr: 'فائق السرعة',
    providerBadge: '6 مزودين • سباق متوازٍ',
    providerCountLabel: '6 مزودين (موجتان)',
    descAr: 'أسرع محرك لتوليد الصور بدقة عالية واستجابة شبه فورية لمختلف الأفكار.',
    etaLabelAr: '2–5 ثوانٍ',
    etaMinSec: 2,
    etaMaxSec: 5,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: false,
    steps: { min: 1, default: 4, max: 8 },
    defaultSteps: 4,
    maxSteps: 8,
    defaultGuidance: 3.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'flux_2_klein',
    rank: 2,
    tierGroup: 'primary',
    name: 'FLUX.2 Klein 4B',
    labelAr: 'FLUX.2 Klein 4B',
    badge: 'تعديل حتى 4 صور',
    badgeAr: 'تعديل حتى 4 صور',
    providerBadge: 'Cloudflare Workers AI',
    providerCountLabel: 'مزود مباشر • يدعم 4 مراجع',
    descAr:
      'الجيل الثاني السريع من FLUX لتوليد الصور أو تعديل ودمج حتى 4 صور مرجعية باستجابة فائقة.',
    etaLabelAr: '4–8 ثوانٍ',
    etaMinSec: 4,
    etaMaxSec: 8,
    supportsNegativePrompt: false,
    maxReferenceImages: 4,
    supportsGuidance: true,
    steps: { min: 4, default: 8, max: 20 },
    defaultSteps: 8,
    maxSteps: 20,
    defaultGuidance: 3.5,
    supportsReferences: true,
    supportsTransparentBg: true,
  },
  {
    id: 'flux_2_dev',
    rank: 3,
    tierGroup: 'primary',
    name: 'FLUX.2 Dev',
    labelAr: 'FLUX.2 Dev',
    badge: 'جودة استوديو • حتى 4 صور',
    badgeAr: 'جودة استوديو • حتى 4 صور',
    providerBadge: 'Cloudflare Workers AI',
    providerCountLabel: 'مزود مباشر • يدعم 4 مراجع',
    descAr:
      'أعلى دقة وتفاصيل فوتوغرافية مع إضاءة واقعية متقدمة ودعم كامل لتعديل ودمج حتى 4 صور مرجعية.',
    etaLabelAr: '8–14 ثانية',
    etaMinSec: 8,
    etaMaxSec: 14,
    supportsNegativePrompt: false,
    maxReferenceImages: 4,
    supportsGuidance: true,
    steps: { min: 10, default: 20, max: 40 },
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 3.5,
    supportsReferences: true,
    supportsTransparentBg: true,
  },
  {
    id: 'flux_1_dev',
    rank: 4,
    tierGroup: 'primary',
    name: 'FLUX.1 Dev',
    labelAr: 'FLUX.1 Dev',
    badge: 'سينمائي احترافي',
    badgeAr: 'سينمائي احترافي',
    providerBadge: 'NVIDIA NIM + Pollinations',
    providerCountLabel: 'مزودان (تبديل تلقائي)',
    descAr: 'تدرجات لونية سينمائية عميقة وخامات استوديو واقعية بدقة عالية.',
    etaLabelAr: '8–16 ثانية',
    etaMinSec: 8,
    etaMaxSec: 16,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 10, default: 20, max: 50 },
    defaultSteps: 20,
    maxSteps: 50,
    defaultGuidance: 3.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'sd35_large',
    rank: 5,
    tierGroup: 'primary',
    name: 'Stable Diffusion 3.5 Large',
    labelAr: 'Stable Diffusion 3.5 Large',
    badge: 'تفاصيل ونصوص دقيقة',
    badgeAr: 'تفاصيل ونصوص دقيقة',
    providerBadge: 'NVIDIA NIM',
    providerCountLabel: 'مزود مباشر • يدعم الاستبعاد',
    descAr:
      'محرك Stability AI SD 3.5 Large الممتاز للبورتريه والتفاصيل الدقيقة والنصوص مع دعم كامل للوصف السلبي.',
    etaLabelAr: '10–18 ثانية',
    etaMinSec: 10,
    etaMaxSec: 18,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 12, default: 28, max: 50 },
    defaultSteps: 28,
    maxSteps: 50,
    defaultGuidance: 5.0,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'leonardo_lucid',
    rank: 6,
    tierGroup: 'primary',
    name: 'Leonardo Lucid Origin',
    labelAr: 'Leonardo Lucid Origin',
    badge: 'تصميم وأغلفة',
    badgeAr: 'تصميم وأغلفة',
    providerBadge: 'Cloudflare Workers AI',
    providerCountLabel: 'مزود مباشر • يدعم الاستبعاد',
    descAr:
      'مثالي لأغلفة الألبومات والبوسترات والتكوينات الجرافيكية عالية التباين مع دعم الوصف السلبي.',
    etaLabelAr: '7–13 ثانية',
    etaMinSec: 7,
    etaMaxSec: 13,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 10, default: 20, max: 40 },
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 4.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'leonardo_phoenix',
    rank: 7,
    tierGroup: 'primary',
    name: 'Leonardo Phoenix 1.0',
    labelAr: 'Leonardo Phoenix 1.0',
    badge: 'فني وإبداعي',
    badgeAr: 'فني وإبداعي',
    providerBadge: 'Cloudflare Workers AI',
    providerCountLabel: 'مزود مباشر • يدعم الاستبعاد',
    descAr:
      'التزام دقيق بالوصف مع لمسة فنية غنية بالظلال والألوان ودعم الوصف السلبي وتثبيت البذرة.',
    etaLabelAr: '7–13 ثانية',
    etaMinSec: 7,
    etaMaxSec: 13,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 10, default: 20, max: 40 },
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 4.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'sdxl_horde',
    rank: 8,
    tierGroup: 'primary',
    name: 'SDXL Community',
    labelAr: 'SDXL Community',
    badge: 'مجاني دائماً',
    badgeAr: 'مجاني دائماً',
    providerBadge: 'AI Horde',
    providerCountLabel: 'شبكة مجتمعية مفتوحة',
    descAr:
      'محرك إبداعي متوازن للتفاصيل والأساليب الفنية المتنوعة مع دعم الوصف السلبي.',
    etaLabelAr: '10–24 ثانية',
    etaMinSec: 10,
    etaMaxSec: 24,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 12, default: 20, max: 35 },
    defaultSteps: 20,
    maxSteps: 35,
    defaultGuidance: 7.0,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'flux_2_klein_9b',
    rank: 9,
    tierGroup: 'primary',
    name: 'FLUX.2 Klein 9B',
    labelAr: 'FLUX.2 Klein 9B',
    badge: 'مقطّر 4 خطوات • حتى 4 صور',
    badgeAr: 'مقطّر 4 خطوات • حتى 4 صور',
    providerBadge: 'Cloudflare Workers AI',
    providerCountLabel: 'مزود مباشر • يدعم 4 مراجع',
    descAr:
      'نسخة 9B عالية الدقة بمسار مقطّر ثابت (4 خطوات) لتوليد سريع جداً وتعديل ودمج حتى 4 صور مرجعية.',
    etaLabelAr: '3–7 ثوانٍ',
    etaMinSec: 3,
    etaMaxSec: 7,
    supportsNegativePrompt: false,
    maxReferenceImages: 4,
    supportsGuidance: false,
    steps: { min: 4, default: 4, max: 4 },
    defaultSteps: 4,
    maxSteps: 4,
    defaultGuidance: 3.5,
    supportsReferences: true,
    supportsTransparentBg: true,
  },
  {
    id: 'flux_3_klein',
    rank: 10,
    tierGroup: 'primary',
    name: 'FLUX 3 Image Klein',
    labelAr: 'FLUX 3 Image Klein',
    badge: 'الجيل الثالث الجديد',
    badgeAr: 'الجيل الثالث الجديد',
    providerBadge: 'Pollinations + Workers AI',
    providerCountLabel: 'مزودان (تبديل تلقائي)',
    descAr:
      'أحدث أجيال FLUX Klein بتناسق بصري متقدم وإضاءة نظيفة مع تبديل تلقائي فوري لـ FLUX.2 Klein 9B.',
    etaLabelAr: '4–10 ثوانٍ',
    etaMinSec: 4,
    etaMaxSec: 10,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 4, default: 8, max: 20 },
    defaultSteps: 8,
    maxSteps: 20,
    defaultGuidance: 3.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'z_image_turbo',
    rank: 11,
    tierGroup: 'primary',
    name: 'Z-Image Turbo',
    labelAr: 'Z-Image Turbo',
    badge: 'تيربو متوازٍ',
    badgeAr: 'تيربو متوازٍ',
    providerBadge: 'Pollinations + deAPI + SiliconFlow',
    providerCountLabel: '3 مزودين (موجتان)',
    descAr:
      'محرك Tongyi Z-Image Turbo الفائق للصور الواقعية والخطوط الواضحة مع سباق متوازٍ عبر 3 مزودين.',
    etaLabelAr: '2–6 ثوانٍ',
    etaMinSec: 2,
    etaMaxSec: 6,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: false,
    steps: { min: 4, default: 8, max: 16 },
    defaultSteps: 8,
    maxSteps: 16,
    defaultGuidance: 3.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'qwen_image_2_1',
    rank: 12,
    tierGroup: 'primary',
    name: 'Qwen-Image 2512',
    labelAr: 'Qwen-Image 2512',
    badge: 'كتابة ونصوص متقنة',
    badgeAr: 'كتابة ونصوص متقنة',
    providerBadge: 'Pollinations + SiliconFlow + ZeroGPU',
    providerCountLabel: '3 مزودين (موجتان)',
    descAr:
      'متميز في فهم الأوصاف المعقدة ودمج النصوص والتصاميم البصرية النظيفة بدقة عالية.',
    etaLabelAr: '5–14 ثانية',
    etaMinSec: 5,
    etaMaxSec: 14,
    supportsNegativePrompt: true,
    maxReferenceImages: 2,
    supportsGuidance: true,
    steps: { min: 8, default: 20, max: 40 },
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 4.0,
    supportsReferences: true,
    supportsTransparentBg: true,
  },
  {
    id: 'flux_kontext_edit',
    rank: 13,
    tierGroup: 'primary',
    name: 'FLUX.1 Kontext / Qwen-Edit',
    labelAr: 'FLUX.1 Kontext / Qwen-Edit',
    badge: 'تحرير سياقي ذكي',
    badgeAr: 'تحرير سياقي ذكي',
    providerBadge: 'Pollinations + WaveSpeed + SiliconFlow',
    providerCountLabel: '5 مزودين (موجتان)',
    descAr:
      'محرك تعديل سياقي يحافظ على ملامح وهوية الصورة المرجعية مع تنفيذ التعديلات النصية بدقة مذهلة.',
    etaLabelAr: '5–13 ثانية',
    etaMinSec: 5,
    etaMaxSec: 13,
    supportsNegativePrompt: false,
    maxReferenceImages: 4,
    supportsGuidance: true,
    steps: { min: 8, default: 20, max: 35 },
    defaultSteps: 20,
    maxSteps: 35,
    defaultGuidance: 3.5,
    supportsReferences: true,
    supportsTransparentBg: true,
  },

  // ---- Extended / Experimental Secondary Models (Ranks 14–25) ----
  {
    id: 'flux_1_krea_dev',
    rank: 14,
    tierGroup: 'extended',
    name: 'FLUX.1 Krea Dev',
    labelAr: 'FLUX.1 Krea Dev',
    badge: 'واقعية وتصميم ZeroGPU',
    badgeAr: 'واقعية وتصميم ZeroGPU',
    providerBadge: 'HF ZeroGPU',
    providerCountLabel: 'مساحة ZeroGPU رسمية',
    descAr:
      'نموذج FLUX.1 Krea Dev المفتوح للتصوير الفوتوغرافي الفائق والجماليات التحريرية الطبيعية عبر Hugging Face ZeroGPU.',
    etaLabelAr: '8–25 ثانية',
    etaMinSec: 8,
    etaMaxSec: 25,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 12, default: 28, max: 40 },
    defaultSteps: 28,
    maxSteps: 40,
    defaultGuidance: 4.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'minimax_h3_image',
    rank: 15,
    tierGroup: 'extended',
    name: 'MiniMax H3-Image 4K',
    labelAr: 'MiniMax H3-Image 4K',
    badge: 'تفاصيل فائقة 4K',
    badgeAr: 'تفاصيل فائقة 4K',
    providerBadge: 'HF ZeroGPU + WaveSpeedAI + Pollinations',
    providerCountLabel: '3 مزودين (موجتان)',
    descAr:
      'توليد بصري فائق الوضوح بتفاصيل إضاءة وخامات دقيقة يدعم التوليد والتعديل المرجعي.',
    etaLabelAr: '12–65 ثانية',
    etaMinSec: 12,
    etaMaxSec: 65,
    supportsNegativePrompt: false,
    maxReferenceImages: 2,
    supportsGuidance: true,
    steps: { min: 8, default: 20, max: 40 },
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 4.0,
    supportsReferences: true,
    supportsTransparentBg: true,
  },
  {
    id: 'ideogram_4_6_dev',
    rank: 16,
    tierGroup: 'extended',
    name: 'Ideogram 4.6 Dev',
    labelAr: 'Ideogram 4.6 Dev',
    badge: 'تعديل دقيق ZeroGPU',
    badgeAr: 'تعديل دقيق ZeroGPU',
    providerBadge: 'HF ZeroGPU',
    providerCountLabel: 'مساحة ZeroGPU رسمية',
    descAr:
      'نموذج Ideogram 4.6 مفتوح الأوزان (12 خطوة، Qwen3-VL) للتوليد النصي الاحترافي والتعديل الدقيق مع حتى 4 صور مرجعية عبر ZeroGPU.',
    etaLabelAr: '6–25 ثانية',
    etaMinSec: 6,
    etaMaxSec: 25,
    supportsNegativePrompt: false,
    maxReferenceImages: 4,
    supportsGuidance: false,
    steps: { min: 4, default: 12, max: 20 },
    defaultSteps: 12,
    maxSteps: 20,
    defaultGuidance: 1.0,
    supportsReferences: true,
    supportsTransparentBg: true,
  },
  {
    id: 'seedream_5_5',
    rank: 17,
    tierGroup: 'extended',
    name: 'Seedream 5.5',
    labelAr: 'Seedream 5.5',
    badge: 'جمالي وواقعي',
    badgeAr: 'جمالي وواقعي',
    providerBadge: 'Pollinations + WaveSpeedAI',
    providerCountLabel: 'مزودان (موجتان)',
    descAr:
      'محرك ByteDance Seedream لتوليد بورتريهات ومشاهد جمالية غنية بالتفاصيل والألوان المتوازنة.',
    etaLabelAr: '5–14 ثانية',
    etaMinSec: 5,
    etaMaxSec: 14,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 8, default: 20, max: 35 },
    defaultSteps: 20,
    maxSteps: 35,
    defaultGuidance: 4.0,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'recraft_v4_vector',
    rank: 18,
    tierGroup: 'extended',
    name: 'Recraft V4.1 Vector SVG',
    labelAr: 'Recraft V4.1 Vector SVG',
    badge: 'فيكتور SVG نقي',
    badgeAr: 'فيكتور SVG نقي',
    providerBadge: 'Pollinations.ai',
    providerCountLabel: 'مزود مباشر • مخرجات SVG',
    descAr:
      'متخصص في الشعارات والأيقونات والرسوم المتجهية القابلة للتكبير اللانهائي بصيغة SVG الأصلية.',
    etaLabelAr: '4–11 ثانية',
    etaMinSec: 4,
    etaMaxSec: 11,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: false,
    steps: { min: 4, default: 8, max: 20 },
    defaultSteps: 8,
    maxSteps: 20,
    defaultGuidance: 3.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'gpt_image_2_5',
    rank: 19,
    tierGroup: 'extended',
    name: 'GPT Image 2.5',
    labelAr: 'GPT Image 2.5',
    badge: 'فهم نصي عميق',
    badgeAr: 'فهم نصي عميق',
    providerBadge: 'Pollinations.ai',
    providerCountLabel: 'مزود مباشر',
    descAr:
      'التزام عالٍ جداً بالتفاصيل الدقيقة والتركيبات الإعلانية متعددة العناصر والنصوص المدمجة.',
    etaLabelAr: '6–16 ثانية',
    etaMinSec: 6,
    etaMaxSec: 16,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: false,
    steps: { min: 4, default: 12, max: 25 },
    defaultSteps: 12,
    maxSteps: 25,
    defaultGuidance: 3.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'grok_imagine',
    rank: 20,
    tierGroup: 'extended',
    name: 'Grok Imagine',
    labelAr: 'Grok Imagine',
    badge: 'جريء وسريع',
    badgeAr: 'جريء وسريع',
    providerBadge: 'Pollinations.ai',
    providerCountLabel: 'مزود مباشر',
    descAr:
      'توليد فوتوغرافي وفني بتباين عالٍ وتكوينات سينمائية جريئة واستجابة سريعة.',
    etaLabelAr: '5–13 ثانية',
    etaMinSec: 5,
    etaMaxSec: 13,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: false,
    steps: { min: 4, default: 12, max: 25 },
    defaultSteps: 12,
    maxSteps: 25,
    defaultGuidance: 3.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'ernie_image_turbo',
    rank: 21,
    tierGroup: 'extended',
    name: 'ERNIE-Image-Turbo',
    labelAr: 'ERNIE-Image-Turbo',
    badge: 'سريع ZeroGPU',
    badgeAr: 'سريع ZeroGPU',
    providerBadge: 'HF ZeroGPU',
    providerCountLabel: 'مساحة مجتمعية ZeroGPU',
    descAr:
      'نموذج ERNIE-Image-Turbo السريع عبر Hugging Face ZeroGPU بتكوين متوازن وألوان دافئة.',
    etaLabelAr: '8–22 ثانية',
    etaMinSec: 8,
    etaMaxSec: 22,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 4, default: 8, max: 20 },
    defaultSteps: 8,
    maxSteps: 20,
    defaultGuidance: 4.0,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'hidream_o1',
    rank: 22,
    tierGroup: 'extended',
    name: 'HiDream-O1-Image',
    labelAr: 'HiDream-O1-Image',
    badge: 'فني ZeroGPU',
    badgeAr: 'فني ZeroGPU',
    providerBadge: 'HF ZeroGPU',
    providerCountLabel: 'مساحة مجتمعية ZeroGPU',
    descAr:
      'نموذج HiDream مفتوح المصدر للتفاصيل الفنية واللوحات الخيالية عالية الإتقان عبر ZeroGPU.',
    etaLabelAr: '10–25 ثانية',
    etaMinSec: 10,
    etaMaxSec: 25,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 10, default: 20, max: 40 },
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 5.0,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'juggernaut_xl_horde',
    rank: 23,
    tierGroup: 'extended',
    name: 'Juggernaut XL Cinematic',
    labelAr: 'Juggernaut XL Cinematic',
    badge: 'واقعي مجتمعي',
    badgeAr: 'واقعي مجتمعي',
    providerBadge: 'AI Horde',
    providerCountLabel: 'شبكة مجتمعية مفتوحة',
    descAr:
      'أشهر إصدارات SDXL السينمائية للواقعية والإضاءة الدرامية عبر شبكة AI Horde المجتمعية.',
    etaLabelAr: '12–26 ثانية',
    etaMinSec: 12,
    etaMaxSec: 26,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 12, default: 24, max: 35 },
    defaultSteps: 24,
    maxSteps: 35,
    defaultGuidance: 7.0,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'prefect_pony_horde',
    rank: 24,
    tierGroup: 'extended',
    name: 'Prefect Pony Anime',
    labelAr: 'Prefect Pony Anime',
    badge: 'أنمي ورسوم',
    badgeAr: 'أنمي ورسوم',
    providerBadge: 'AI Horde',
    providerCountLabel: 'شبكة مجتمعية مفتوحة',
    descAr:
      'مخصص لأسلوب الأنمي والرسوم التوضيحية الملونة بدقة خطوط عالية عبر شبكة AI Horde.',
    etaLabelAr: '12–26 ثانية',
    etaMinSec: 12,
    etaMaxSec: 26,
    supportsNegativePrompt: true,
    maxReferenceImages: 0,
    supportsGuidance: true,
    steps: { min: 12, default: 24, max: 35 },
    defaultSteps: 24,
    maxSteps: 35,
    defaultGuidance: 7.0,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
  {
    id: 'cogview_3_flash',
    rank: 25,
    tierGroup: 'extended',
    name: 'CogView-3-Flash',
    labelAr: 'CogView-3-Flash',
    badge: 'اختياري BigModel',
    badgeAr: 'اختياري BigModel',
    providerBadge: 'Zhipu BigModel',
    providerCountLabel: 'مزود اختياري (مفتاح Zhipu)',
    descAr:
      'نموذج CogView-3-Flash السريع من Zhipu BigModel (يتفعل تلقائياً عند توفر مفتاح ZHIPU_API_KEY).',
    etaLabelAr: '4–10 ثوانٍ',
    etaMinSec: 4,
    etaMaxSec: 10,
    supportsNegativePrompt: false,
    maxReferenceImages: 0,
    supportsGuidance: false,
    steps: { min: 4, default: 8, max: 20 },
    defaultSteps: 8,
    maxSteps: 20,
    defaultGuidance: 3.5,
    supportsReferences: false,
    supportsTransparentBg: true,
  },
] as const;

export const AI_IMAGE_PRIMARY_MODELS: readonly AiImageModelSpec[] =
  AI_IMAGE_MODELS.filter((m) => m.tierGroup === 'primary');

export const AI_IMAGE_EXTENDED_MODELS: readonly AiImageModelSpec[] =
  AI_IMAGE_MODELS.filter((m) => m.tierGroup === 'extended');

export const AI_IMAGE_TIERS: readonly AiImageModelSpec[] = AI_IMAGE_MODELS;

/** Models that support reference-guided image editing (Primary + Extended edit models). */
export const AI_IMAGE_EDIT_TIERS: readonly AiImageModelSpec[] = [
  AI_IMAGE_MODELS.find((m) => m.id === 'flux_2_klein_9b')!,
  AI_IMAGE_MODELS.find((m) => m.id === 'flux_2_dev')!,
  AI_IMAGE_MODELS.find((m) => m.id === 'flux_2_klein')!,
  AI_IMAGE_MODELS.find((m) => m.id === 'flux_kontext_edit')!,
  AI_IMAGE_MODELS.find((m) => m.id === 'qwen_image_2_1')!,
  AI_IMAGE_MODELS.find((m) => m.id === 'minimax_h3_image')!,
  AI_IMAGE_MODELS.find((m) => m.id === 'ideogram_4_6_dev')!,
];

export const LEGACY_TO_UNIFIED_MODEL_MAP: Readonly<Record<string, AiImageModelId>> = {
  flux_1_schnell_cf: 'flux_1_schnell',
  flux_2_klein_cf: 'flux_2_klein',
  flux_2_dev_cf: 'flux_2_dev',
  leonardo_lucid_cf: 'leonardo_lucid',
  leonardo_phoenix_cf: 'leonardo_phoenix',
  flux_1_dev_nv: 'flux_1_dev',
  sd35_large_nv: 'sd35_large',
  pollinations_flux: 'flux_1_schnell',
  ai_horde_flux: 'sdxl_horde',
  nextgen_ultra: 'flux_2_dev',
  cinematic_pro: 'flux_1_dev',
  photoreal_alt: 'sd35_large',
  design_covers: 'leonardo_lucid',
  creative_art: 'leonardo_phoenix',
  fast_nextgen: 'flux_2_klein',
  instant: 'flux_1_schnell',
  ultra_realistic: 'flux_2_dev',
  edit_multi_ultra: 'flux_2_dev',
  edit_smart_balanced: 'flux_2_klein',
  edit_fast: 'flux_2_klein',
  smart_edit: 'flux_2_klein',
  fast_edit: 'flux_2_klein',
  ming_image_02: 'flux_1_krea_dev',
};

export function normalizeUnifiedModelId(rawId?: string | null): AiImageModelId {
  const key = String(rawId || '').trim();
  const direct = AI_IMAGE_MODELS.find((m) => m.id === key);
  if (direct) return direct.id;
  if (key && LEGACY_TO_UNIFIED_MODEL_MAP[key]) {
    return LEGACY_TO_UNIFIED_MODEL_MAP[key];
  }
  return 'flux_1_schnell';
}

export function resolveUnifiedModelSpec(rawId?: string | null): AiImageModelSpec {
  const id = normalizeUnifiedModelId(rawId);
  return AI_IMAGE_MODELS.find((m) => m.id === id) ?? AI_IMAGE_MODELS[0];
}

export type AiImageAspectId = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

export interface AiImageAspectPreset {
  id: AiImageAspectId;
  labelAr: string;
  ratioLabel: string;
  width: number;
  height: number;
}

/**
 * All dimensions are exact multiples of 16 and satisfy width * height <= 1,062,400.
 */
export const AI_IMAGE_ASPECT_PRESETS: readonly AiImageAspectPreset[] = [
  {
    id: '1:1',
    labelAr: 'مربع (غلاف ألبوم)',
    ratioLabel: '1:1',
    width: 1024,
    height: 1024,
  },
  {
    id: '16:9',
    labelAr: 'سينمائي عريض',
    ratioLabel: '16:9',
    width: 1344,
    height: 768,
  },
  {
    id: '9:16',
    labelAr: 'عمودي (ستوري / ريلز)',
    ratioLabel: '9:16',
    width: 768,
    height: 1344,
  },
  {
    id: '4:3',
    labelAr: 'كلاسيكي أفقي',
    ratioLabel: '4:3',
    width: 1152,
    height: 864,
  },
  {
    id: '3:4',
    labelAr: 'بورتريه عمودي',
    ratioLabel: '3:4',
    width: 864,
    height: 1152,
  },
] as const;

export interface AiImageStyleChip {
  id: string;
  labelAr: string;
  promptSuffix: string;
}

export const AI_IMAGE_STYLE_CHIPS: readonly AiImageStyleChip[] = [
  {
    id: 'cinematic_realistic',
    labelAr: 'واقعي سينمائي',
    promptSuffix:
      'cinematic photorealistic studio shot, dramatic rim lighting, 85mm f/1.4 lens, shallow depth of field, ultra-detailed texture, 8k resolution',
  },
  {
    id: 'album_cover',
    labelAr: 'غلاف ألبوم 1:1',
    promptSuffix:
      'iconic vinyl album cover art composition, striking visual focal point, bold contrast, atmospheric lighting, editorial art direction',
  },
  {
    id: 'noir_bw',
    labelAr: 'أبيض وأسود نوير',
    promptSuffix:
      'pure monochrome black and white film noir photography, deep obsidian shadows, crisp silver highlights, fine analog film grain, dramatic chiaroscuro',
  },
  {
    id: 'hd_anime',
    labelAr: 'أنمي عالي الدقة',
    promptSuffix:
      'masterpiece theatrical anime key visual, atmospheric cinematic lighting, luminous cel shading, intricate background details',
  },
  {
    id: 'classic_oil',
    labelAr: 'رسم زيتي كلاسيكي',
    promptSuffix:
      'classical museum oil painting on canvas, rich impasto brushstrokes, dramatic museum lighting, warm renaissance palette, fine texture',
  },
  {
    id: 'modern_graphic',
    labelAr: 'تصميم جرافيكي حديث',
    promptSuffix:
      'minimalist modern Swiss graphic design poster, clean geometric balance, razor-sharp vector precision, high contrast aesthetic',
  },
  {
    id: 'render_3d',
    labelAr: 'ثلاثي الأبعاد 3D',
    promptSuffix:
      'physically based 3D studio render, subsurface scattering, soft global illumination, tactile materials, ultra clean composition',
  },
] as const;

export interface ReferenceImageSlot {
  id: string;
  file: File;
  previewUrl: string;
  base64: string;
}

export interface ProviderAttemptDiagnostic {
  provider: string;
  model?: string;
  status?: number;
  reason: string;
  elapsedMs?: number;
}

export type ImageGenerationJobStatus =
  | 'queued'
  | 'cooldown'
  | 'running'
  | 'cutting_bg'
  | 'done'
  | 'error'
  | 'cancelled';

export type AdminTempProviderKind =
  | 'pollinations'
  | 'wavespeed'
  | 'siliconflow'
  | 'nvidia'
  | 'hf_space'
  | 'deapi'
  | 'zhipu'
  | 'ai_horde';

export type AdminTempApiKeysMap = Partial<Record<AdminTempProviderKind, string>>;

export const ADMIN_ZEROGPU_MODEL_IDS: readonly AiImageModelId[] = [
  'qwen_image_2_1',
  'minimax_h3_image',
  'flux_1_krea_dev',
  'ideogram_4_6_dev',
] as const;

export interface ImageGenerationJobRetryPayload {
  prompt: string;
  negativePrompt: string;
  modelId: AiImageModelId;
  aspectId: AiImageAspectId;
  width: number;
  height: number;
  steps: number;
  guidance: number;
  seed: number | null;
  enhancePrompt: boolean;
  transparentBg: boolean;
  styleChipIds: string[];
  referenceImages?: string[];
  beforePreviewUrl?: string;
  mode: AiImageStudioMode;
  forceProvider?: AdminTempProviderKind | 'workers_ai';
  adminTempProvider?: AdminTempProviderKind;
  displayLabelOverride?: string;
  zeroGpuMode?: boolean;
}

export interface ImageGenerationJob {
  id: string;
  prompt: string;
  negativePrompt?: string;
  modelId: AiImageModelId;
  modelName: string;
  aspectId: AiImageAspectId;
  width: number;
  height: number;
  transparentBg: boolean;
  cutoutSucceeded?: boolean;
  status: ImageGenerationJobStatus;
  startedAt: number;
  finishedAt?: number;
  elapsedMs: number;
  cooldownRemainingSec?: number;
  queuePosition?: number;
  liveStageAr?: string;
  usedProvider?: string;
  usedModelName?: string;
  authMode?: string;
  seed?: number;
  enhancedPrompt?: string;
  outputItemId?: string;
  previewUrl?: string;
  userError?: string;
  adminDetail?: string;
  adminAttempts?: ProviderAttemptDiagnostic[];
  retryPayload?: ImageGenerationJobRetryPayload;
}

export interface GeneratedSessionImage {
  id: string;
  blob: Blob;
  objectUrl: string;
  prompt: string;
  enhancedPrompt?: string;
  negativePrompt: string;
  tierId: AiImageTierId;
  usedTierId: AiImageTierId;
  usedModelName?: string;
  usedProvider?: string;
  authMode?: string;
  isTransparentCutout?: boolean;
  aspectId: AiImageAspectId;
  width: number;
  height: number;
  seed: number;
  steps: number;
  guidance: number;
  elapsedMs?: number;
  createdAt: number;
  mode: AiImageStudioMode;
  beforePreviewUrl?: string;
  vaultRecordId?: string;
  isPublic?: boolean;
  vaultSyncState?: 'idle' | 'saving' | 'saved' | 'error';
}

export type VisionDetailLevel = 'concise' | 'cinema_pro';

export interface VisionPromptAnalysisResult {
  ok: boolean;
  englishPrompt: string;
  arabicSummary: string;
  negativePrompt: string;
  suggestedAspect: AiImageAspectId;
  styleTags: string[];
}

export interface Generated3dModelItem {
  id: string;
  blob: Blob;
  objectUrl: string;
  prompt: string;
  seed: number;
  ssCfgScale: number;
  slCfgScale: number;
  createdAt: number;
}

export type ImageExportFormat = 'image/png' | 'image/webp' | 'image/jpeg';

export type ExploreSortMode = 'top' | 'recent';

export interface VaultImageRecord {
  id: string;
  userKey: string;
  isGuest?: boolean;
  authorName: string;
  prompt: string;
  enhancedPrompt?: string;
  tier: string;
  width: number;
  height: number;
  seed: number;
  imagePath: string;
  imageUrl: string;
  createdAt: number;
  isPublic: boolean;
  starsCount: number;
  avgRating: number;
  featured: boolean;
}

export interface VaultUploadRecord {
  id: string;
  name: string;
  path: string;
  imageUrl: string;
  width: number;
  height: number;
  createdAt: number;
}
