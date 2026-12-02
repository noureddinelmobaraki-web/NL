/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Types & deduplicated 8-model capability registry for NL `AI Images` Studio (`/ai-images`).
 */

export type AiImageStudioTab =
  | 'create'
  | 'edit'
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
 * 8 deduplicated unified models backed by multi-provider parallel wave racing
 * (Cloudflare Workers AI, NVIDIA NIM, Pollinations.ai, deAPI, SiliconFlow, WaveSpeedAI, AI Horde).
 */
export type AiImageModelId =
  | 'flux_1_schnell'
  | 'flux_2_klein'
  | 'flux_2_dev'
  | 'flux_1_dev'
  | 'sd35_large'
  | 'leonardo_lucid'
  | 'leonardo_phoenix'
  | 'sdxl_horde';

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
  | 'fast_edit';

export type AiImageTextTierId = AiImageModelId;
export type AiImageEditTierId = 'flux_2_dev' | 'flux_2_klein';
export type AiImageTierId = AiImageModelId | AiImageLegacyTierId;

export interface AiImageModelStepsSpec {
  min: number;
  default: number;
  max: number;
}

export interface AiImageModelSpec {
  id: AiImageModelId;
  rank: number;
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
  {
    id: 'flux_1_schnell',
    rank: 1,
    name: 'FLUX.1 Schnell',
    labelAr: 'FLUX.1 Schnell',
    badge: 'فائق السرعة • 6 مزودين',
    badgeAr: 'فائق السرعة • 6 مزودين',
    providerBadge: '6 مزودين • سباق متوازٍ',
    providerCountLabel: '6 مزودين (موجتان)',
    descAr:
      'أسرع محرك توليد صور بسباق متوازٍ تلقائي بين Cloudflare و Pollinations و deAPI و SiliconFlow و WaveSpeedAI و AI Horde.',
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
    name: 'FLUX.1 Dev',
    labelAr: 'FLUX.1 Dev',
    badge: 'سينمائي احترافي • مزودان',
    badgeAr: 'سينمائي احترافي • مزودان',
    providerBadge: 'NVIDIA NIM + Pollinations',
    providerCountLabel: 'مزودان (تبديل تلقائي)',
    descAr:
      'تدرجات لونية سينمائية عميقة وخامات استوديو واقعية مع مسار بديل تلقائي لضمان الاستمرارية.',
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
    name: 'SDXL Community',
    labelAr: 'SDXL Community',
    badge: 'مجاني دائماً',
    badgeAr: 'مجاني دائماً',
    providerBadge: 'AI Horde',
    providerCountLabel: 'شبكة مجتمعية مفتوحة',
    descAr:
      'محرك SDXL 1.0 و Deliberate عبر الشبكة المجتمعية المفتوحة — يعمل دائماً مجاناً مع دعم الوصف السلبي.',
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
] as const;

export const AI_IMAGE_TIERS: readonly AiImageModelSpec[] = AI_IMAGE_MODELS;

/** Models that support multi-reference image editing (up to 4 reference images). */
export const AI_IMAGE_EDIT_TIERS: readonly AiImageModelSpec[] = [
  AI_IMAGE_MODELS.find((m) => m.id === 'flux_2_dev')!,
  AI_IMAGE_MODELS.find((m) => m.id === 'flux_2_klein')!,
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
  | 'running'
  | 'cutting_bg'
  | 'done'
  | 'error'
  | 'cancelled';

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
  usedProvider?: string;
  usedModelName?: string;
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
