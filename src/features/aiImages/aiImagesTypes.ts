/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Types & model registry for NL `AI Images` Super-Studio (`/ai-images`).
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

export type GenerationProgressStage = 'enhancing' | 'generating' | 'finalizing';

/**
 * 9 verified Text-to-Image models (Cloudflare Workers AI + NVIDIA NIM + Pollinations + AI Horde)
 * + 3 Image-to-Image / Multi-Reference editing models
 * + Legacy tier aliases for backward compatibility.
 */
export type AiImageTextTierId =
  | 'flux_1_schnell_cf'
  | 'flux_2_klein_cf'
  | 'flux_2_dev_cf'
  | 'leonardo_lucid_cf'
  | 'leonardo_phoenix_cf'
  | 'flux_1_dev_nv'
  | 'sd35_large_nv'
  | 'pollinations_flux'
  | 'ai_horde_flux';

export type AiImageLegacyTierId =
  | 'nextgen_ultra'
  | 'cinematic_pro'
  | 'photoreal_alt'
  | 'design_covers'
  | 'creative_art'
  | 'fast_nextgen'
  | 'instant'
  | 'ultra_realistic'
  | 'smart_edit'
  | 'fast_edit';

export type AiImageEditTierId =
  | 'edit_multi_ultra'
  | 'edit_smart_balanced'
  | 'edit_fast';

export type AiImageTierId =
  | AiImageTextTierId
  | AiImageEditTierId
  | AiImageLegacyTierId;

export interface AiImageTierOption {
  id: AiImageTierId;
  rank: number;
  labelAr: string;
  providerBadge: string;
  badgeAr: string;
  descAr: string;
  etaLabelAr: string;
  etaMinSec: number;
  etaMaxSec: number;
  defaultSteps: number;
  maxSteps: number;
  defaultGuidance: number;
  supportsReferences: boolean;
}

/**
 * 9 Verified Text-to-Image Models with automatic failover
 */
export const AI_IMAGE_TIERS: readonly AiImageTierOption[] = [
  {
    id: 'flux_1_schnell_cf',
    rank: 1,
    labelAr: 'FLUX.1 Schnell — Cloudflare',
    providerBadge: 'Cloudflare Workers AI',
    badgeAr: 'فائق السرعة',
    descAr: 'توليد فوري خلال 2–5 ثوانٍ بدقة عالية عبر @cf/black-forest-labs/flux-1-schnell (4 خطوات مثالية).',
    etaLabelAr: '2–5 ثوانٍ',
    etaMinSec: 2,
    etaMaxSec: 5,
    defaultSteps: 4,
    maxSteps: 8,
    defaultGuidance: 3.5,
    supportsReferences: false,
  },
  {
    id: 'flux_2_klein_cf',
    rank: 2,
    labelAr: 'FLUX.2 Klein 4B — Cloudflare',
    providerBadge: 'Cloudflare Workers AI',
    badgeAr: 'سريع ومتوازن',
    descAr: 'الجيل الثاني السريع من FLUX (@cf/black-forest-labs/flux-2-klein-4b) بتفاصيل حديثة واستجابة فائقة.',
    etaLabelAr: '4–8 ثوانٍ',
    etaMinSec: 4,
    etaMaxSec: 8,
    defaultSteps: 8,
    maxSteps: 20,
    defaultGuidance: 3.5,
    supportsReferences: true,
  },
  {
    id: 'flux_2_dev_cf',
    rank: 3,
    labelAr: 'FLUX.2 Dev — Cloudflare',
    providerBadge: 'Cloudflare Workers AI',
    badgeAr: 'جودة استوديو',
    descAr: 'أعلى دقة وتفاصيل فوتوغرافية عبر @cf/black-forest-labs/flux-2-dev مع إضاءة واقعية متقدمة.',
    etaLabelAr: '8–14 ثانية',
    etaMinSec: 8,
    etaMaxSec: 14,
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 3.5,
    supportsReferences: true,
  },
  {
    id: 'leonardo_lucid_cf',
    rank: 4,
    labelAr: 'Leonardo Lucid Origin — Cloudflare',
    providerBadge: 'Cloudflare Workers AI',
    badgeAr: 'تصميم وأغلفة',
    descAr: 'مثالي لأغلفة الألبومات والبوسترات والتكوينات الجرافيكية عالية التباين (@cf/leonardo/lucid-origin).',
    etaLabelAr: '7–13 ثانية',
    etaMinSec: 7,
    etaMaxSec: 13,
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 4.5,
    supportsReferences: false,
  },
  {
    id: 'leonardo_phoenix_cf',
    rank: 5,
    labelAr: 'Leonardo Phoenix 1.0 — Cloudflare',
    providerBadge: 'Cloudflare Workers AI',
    badgeAr: 'فني وإبداعي',
    descAr: 'التزام دقيق بالوصف مع لمسة فنية غنية بالظلال والألوان (@cf/leonardo/phoenix-1.0).',
    etaLabelAr: '7–13 ثانية',
    etaMinSec: 7,
    etaMaxSec: 13,
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 4.5,
    supportsReferences: false,
  },
  {
    id: 'flux_1_dev_nv',
    rank: 6,
    labelAr: 'FLUX.1 Dev — NVIDIA',
    providerBadge: 'NVIDIA NIM',
    badgeAr: 'سينمائي احترافي',
    descAr: 'تدرجات لونية سينمائية عميقة وخامات استوديو واقعية عبر NVIDIA NIM FLUX.1 Dev.',
    etaLabelAr: '10–18 ثانية',
    etaMinSec: 10,
    etaMaxSec: 18,
    defaultSteps: 20,
    maxSteps: 50,
    defaultGuidance: 3.5,
    supportsReferences: false,
  },
  {
    id: 'sd35_large_nv',
    rank: 7,
    labelAr: 'Stable Diffusion 3.5 Large — NVIDIA',
    providerBadge: 'NVIDIA NIM',
    badgeAr: 'واقعي ونصوص',
    descAr: 'محرك Stability AI SD 3.5 Large عبر NVIDIA NIM — ممتاز للبورتريه والتفاصيل الدقيقة والنصوص.',
    etaLabelAr: '10–18 ثانية',
    etaMinSec: 10,
    etaMaxSec: 18,
    defaultSteps: 28,
    maxSteps: 50,
    defaultGuidance: 5.0,
    supportsReferences: false,
  },
  {
    id: 'pollinations_flux',
    rank: 8,
    labelAr: 'Pollinations FLUX — مجاني مفتوح',
    providerBadge: 'Pollinations.ai',
    badgeAr: 'مجاني بلا مفتاح',
    descAr: 'توليد مفتوح ومجاني عبر Pollinations FLUX يعمل دائماً بدون الحاجة لأي مفاتيح API.',
    etaLabelAr: '4–10 ثوانٍ',
    etaMinSec: 4,
    etaMaxSec: 10,
    defaultSteps: 4,
    maxSteps: 8,
    defaultGuidance: 3.5,
    supportsReferences: false,
  },
  {
    id: 'ai_horde_flux',
    rank: 9,
    labelAr: 'AI Horde FLUX/SDXL — مجاني مجتمعي',
    providerBadge: 'AI Horde Grid',
    badgeAr: 'مجتمعي مفتوح',
    descAr: 'شبكة مجتمعية مجانية مفتوحة (FLUX.1-schnell / SDXL 1.0) تعمل كمسار بديل مضمون على الدوام.',
    etaLabelAr: '10–24 ثانية',
    etaMinSec: 10,
    etaMaxSec: 24,
    defaultSteps: 20,
    maxSteps: 30,
    defaultGuidance: 7.0,
    supportsReferences: false,
  },
] as const;

/**
 * 3-Tier Image-to-Image / Multi-Reference Editing Models (1–3 reference images)
 */
export const AI_IMAGE_EDIT_TIERS: readonly AiImageTierOption[] = [
  {
    id: 'edit_multi_ultra',
    rank: 1,
    labelAr: 'FLUX.2 Dev — تعديل متعدد المراجع',
    providerBadge: 'Cloudflare Workers AI',
    badgeAr: 'أعلى دقة تعديل',
    descAr: 'دمج وتعديل حتى 3 صور مرجعية بأعلى دقة عبر @cf/black-forest-labs/flux-2-dev مع الحفاظ على الملامح.',
    etaLabelAr: '10–18 ثانية',
    etaMinSec: 10,
    etaMaxSec: 18,
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 4.5,
    supportsReferences: true,
  },
  {
    id: 'edit_smart_balanced',
    rank: 2,
    labelAr: 'FLUX.2 Klein 9B — تعديل ذكي متوازن',
    providerBadge: 'Cloudflare Workers AI',
    badgeAr: 'دمج ذكي متوازن',
    descAr: 'توازن ممتاز بين السرعة ودقة تعديل الصور المرجعية عبر @cf/black-forest-labs/flux-2-klein-9b.',
    etaLabelAr: '7–12 ثانية',
    etaMinSec: 7,
    etaMaxSec: 12,
    defaultSteps: 12,
    maxSteps: 24,
    defaultGuidance: 4.5,
    supportsReferences: true,
  },
  {
    id: 'edit_fast',
    rank: 3,
    labelAr: 'FLUX.2 Klein 4B — تعديل فائق السرعة',
    providerBadge: 'Cloudflare Workers AI',
    badgeAr: 'تعديل سريع',
    descAr: 'معالجة سريعة لتعديل الصور المرجعية عبر @cf/black-forest-labs/flux-2-klein-4b.',
    etaLabelAr: '4–8 ثوانٍ',
    etaMinSec: 4,
    etaMaxSec: 8,
    defaultSteps: 8,
    maxSteps: 20,
    defaultGuidance: 4.0,
    supportsReferences: true,
  },
] as const;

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
    height: 1024, // 1,048,576 px
  },
  {
    id: '16:9',
    labelAr: 'سينمائي عريض',
    ratioLabel: '16:9',
    width: 1344,
    height: 768, // 1,032,192 px
  },
  {
    id: '9:16',
    labelAr: 'عمودي (ستوري / ريلز)',
    ratioLabel: '9:16',
    width: 768,
    height: 1344, // 1,032,192 px
  },
  {
    id: '4:3',
    labelAr: 'كلاسيكي أفقي',
    ratioLabel: '4:3',
    width: 1152,
    height: 864, // 995,328 px
  },
  {
    id: '3:4',
    labelAr: 'بورتريه عمودي',
    ratioLabel: '3:4',
    width: 864,
    height: 1152, // 995,328 px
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
