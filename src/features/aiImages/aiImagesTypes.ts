/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Types & capability-only metadata for NL `AI Images` Super-Studio (`/NL/ai-images`).
 * STRICT RULE: Zero model/provider brand names anywhere in UI labels or descriptions.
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
 * 7-tier Text-to-Image capability ladder (Strongest -> Fastest)
 * + 3-tier Image-to-Image / Multi-Reference editing ladder
 * + Legacy tier aliases for backward compatibility.
 */
export type AiImageTextTierId =
  | 'nextgen_ultra'
  | 'cinematic_pro'
  | 'photoreal_alt'
  | 'design_covers'
  | 'creative_art'
  | 'fast_nextgen'
  | 'instant';

export type AiImageEditTierId =
  | 'edit_multi_ultra'
  | 'edit_smart_balanced'
  | 'edit_fast';

export type AiImageTierId =
  | AiImageTextTierId
  | AiImageEditTierId
  | 'ultra_realistic'
  | 'smart_edit'
  | 'fast_edit';

export interface AiImageTierOption {
  id: AiImageTierId;
  rank: number;
  labelAr: string;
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
 * 7-Tier Text-to-Image Capability Ladder (Strongest -> Fastest)
 */
export const AI_IMAGE_TIERS: readonly AiImageTierOption[] = [
  {
    id: 'nextgen_ultra',
    rank: 1,
    labelAr: 'الجيل الأحدث — فائق الدقة والتفاصيل',
    badgeAr: 'الأقوى والأحدث',
    descAr: 'أعلى دقة وتفاصيل بصرية من الجيل الأحدث مع إضاءة واقعية واستجابة فائقة للوصف.',
    etaLabelAr: '10–18 ثانية',
    etaMinSec: 10,
    etaMaxSec: 18,
    defaultSteps: 20,
    maxSteps: 50,
    defaultGuidance: 3.5,
    supportsReferences: false,
  },
  {
    id: 'cinematic_pro',
    rank: 2,
    labelAr: 'سينمائي فائق العمق — احترافي',
    badgeAr: 'سينمائي احترافي',
    descAr: 'تدرجات لونية سينمائية عميقة، ملامح واقعية متقنة، وتفاصيل خامات استوديو.',
    etaLabelAr: '10–18 ثانية',
    etaMinSec: 10,
    etaMaxSec: 18,
    defaultSteps: 20,
    maxSteps: 50,
    defaultGuidance: 3.5,
    supportsReferences: false,
  },
  {
    id: 'photoreal_alt',
    rank: 3,
    labelAr: 'واقعي متقدم — بديل عالي الدقة',
    badgeAr: 'واقعي متقدم',
    descAr: 'محرك واقعي متقدم عالي الاستقرار للمشاهد الفوتوغرافية والبورتريهات التفصيلية.',
    etaLabelAr: '8–14 ثانية',
    etaMinSec: 8,
    etaMaxSec: 14,
    defaultSteps: 24,
    maxSteps: 50,
    defaultGuidance: 4.5,
    supportsReferences: true,
  },
  {
    id: 'design_covers',
    rank: 4,
    labelAr: 'تصميم وأغلفة ونصوص — احترافي',
    badgeAr: 'تصميم وأغلفة',
    descAr: 'مثالي لأغلفة الألبومات، البوسترات، التباين العالي، والتكوينات الجرافيكية المتقنة.',
    etaLabelAr: '8–14 ثانية',
    etaMinSec: 8,
    etaMaxSec: 14,
    defaultSteps: 22,
    maxSteps: 40,
    defaultGuidance: 4.5,
    supportsReferences: false,
  },
  {
    id: 'creative_art',
    rank: 5,
    labelAr: 'فني وإبداعي متوازن',
    badgeAr: 'فني متوازن',
    descAr: 'توازن مثالي بين الالتزام الدقيق بالوصف واللمسة الفنية الغنية بالظلال والألوان.',
    etaLabelAr: '7–13 ثانية',
    etaMinSec: 7,
    etaMaxSec: 13,
    defaultSteps: 20,
    maxSteps: 40,
    defaultGuidance: 4.5,
    supportsReferences: false,
  },
  {
    id: 'fast_nextgen',
    rank: 6,
    labelAr: 'سريع ومتوازن',
    badgeAr: 'سريع متطور',
    descAr: 'توليد سريع بجودة حديثة عالية مع استجابة ممتازة للتفاصيل والأبعاد.',
    etaLabelAr: '4–8 ثوانٍ',
    etaMinSec: 4,
    etaMaxSec: 8,
    defaultSteps: 12,
    maxSteps: 24,
    defaultGuidance: 3.5,
    supportsReferences: true,
  },
  {
    id: 'instant',
    rank: 7,
    labelAr: 'الأسرع — فوري',
    badgeAr: 'فوري',
    descAr: 'توليد فوري خلال ثوانٍ معدودة لاستكشاف الأفكار والمسودات البصرية بسرعة.',
    etaLabelAr: '2–5 ثوانٍ',
    etaMinSec: 2,
    etaMaxSec: 5,
    defaultSteps: 4,
    maxSteps: 8,
    defaultGuidance: 3.5,
    supportsReferences: false,
  },
] as const;

/**
 * 3-Tier Image-to-Image / Multi-Reference Editing Capability Ladder (1–3 reference images)
 */
export const AI_IMAGE_EDIT_TIERS: readonly AiImageTierOption[] = [
  {
    id: 'edit_multi_ultra',
    rank: 1,
    labelAr: 'تعديل متعدد المراجع — أعلى دقة',
    badgeAr: 'أعلى دقة تعديل',
    descAr: 'دمج وتعديل حتى 3 صور مرجعية بأعلى دقة ممكنة مع الحفاظ على الملامح والإضاءة.',
    etaLabelAr: '10–18 ثانية',
    etaMinSec: 10,
    etaMaxSec: 18,
    defaultSteps: 24,
    maxSteps: 50,
    defaultGuidance: 4.5,
    supportsReferences: true,
  },
  {
    id: 'edit_smart_balanced',
    rank: 2,
    labelAr: 'تعديل ذكي متوازن',
    badgeAr: 'دمج ذكي متوازن',
    descAr: 'توازن ممتاز بين سرعة المعالجة ودقة تطبيق التعديلات على الصور المرجعية.',
    etaLabelAr: '7–12 ثانية',
    etaMinSec: 7,
    etaMaxSec: 12,
    defaultSteps: 16,
    maxSteps: 36,
    defaultGuidance: 4.5,
    supportsReferences: true,
  },
  {
    id: 'edit_fast',
    rank: 3,
    labelAr: 'تعديل فائق السرعة',
    badgeAr: 'تعديل سريع',
    descAr: 'معالجة سريعة لتعديل الصور المرجعية وتجربة التغييرات البصرية فوراً.',
    etaLabelAr: '4–8 ثوانٍ',
    etaMinSec: 4,
    etaMaxSec: 8,
    defaultSteps: 10,
    maxSteps: 24,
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
