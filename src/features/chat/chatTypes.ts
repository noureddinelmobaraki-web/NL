/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Domain types, deduplicated multi-provider unified model registry, in-chat image configuration,
 * and starter cards for NL `Chat` Studio (`/NL/chat`).
 */

import type { AiImageAspectId, AiImageTierId } from '../aiImages/aiImagesTypes';

export type UnifiedChatProvider =
  | 'nvidia'
  | 'requesty'
  | 'openrouter'
  | 'kilo_gateway'
  | 'groq'
  | 'zai'
  | 'pollinations'
  | 'dashscope'
  | 'vercel_gateway'
  | 'gemini'
  | 'sambanova'
  | 'cloudflare_ai';

export interface UnifiedModelBackend {
  provider: UnifiedChatProvider;
  upstreamModel: string;
  supportsReasoning?: boolean;
  supportsVision?: boolean;
}

export type UnifiedChatModelId =
  | 'auto'
  | 'nemotron-3-ultra-550b'
  | 'deepseek-v4-flash'
  | 'gemini-3.8-flash'
  | 'gemma-4-31b'
  | 'glm-flash'
  | 'kimi-k2-pro'
  | 'gpt-oss-120b'
  | 'qwen-3.8'
  | 'llama-4-scout'
  | 'llama-3.3-70b'
  | 'mistral-large'
  | 'nemotron-vl-vision';

export type LegacyChatModelId =
  | 'gemini:gemini-3.8-flash'
  | 'mistralai/mistral-large-4-1t-a52b'
  | 'moonshotai/kimi-k3.1-pro'
  | 'z-ai/glm-5-3-flash'
  | 'minimaxai/minimax-m3.1-flash'
  | 'stepfun-ai/step-5-preview'
  | 'nvidia/nemotron-3.5-super-vl-120b-a12b'
  | 'nvidia/nemotron-3.5-parse'
  | 'groq:qwen/qwen3.8-27b'
  | 'groq:openai/gpt-oss-120b'
  | 'groq:llama-3.3-70b-versatile';

export type ChatModelId = UnifiedChatModelId | LegacyChatModelId;

export type ChatThinkingMode = 'off' | 'light' | 'deep';

export type ChatModelGroupId = 'auto' | 'flagship' | 'vision' | 'speed';

export interface ChatModelSpec {
  id: UnifiedChatModelId;
  group: ChatModelGroupId;
  name: string;
  subtitleAr: string;
  badgeText: string;
  supportsVision: boolean;
  supportsReasoning: boolean;
  backends: readonly UnifiedModelBackend[];
}

export interface ChatModelGroup {
  id: ChatModelGroupId;
  titleAr: string;
}

export const CHAT_MODEL_GROUPS: readonly ChatModelGroup[] = [
  { id: 'auto', titleAr: 'التوجيه الذكي Auto' },
  { id: 'flagship', titleAr: 'النماذج العملاقة والمتعددة' },
  { id: 'speed', titleAr: 'النماذج فائقة السرعة' },
  { id: 'vision', titleAr: 'نماذج الرؤية والـ OCR' },
] as const;

export const LEGACY_MODEL_ID_MAP: Readonly<Record<string, UnifiedChatModelId>> = {
  'gemini:gemini-3.8-flash': 'gemini-3.8-flash',
  'gemini-4-hydrogen': 'gemini-3.8-flash',
  'groq:qwen/qwen3.8-27b': 'qwen-3.8',
  'groq:openai/gpt-oss-120b': 'gpt-oss-120b',
  'groq:llama-3.3-70b-versatile': 'llama-3.3-70b',
  'mistralai/mistral-large-4-1t-a52b': 'mistral-large',
  'moonshotai/kimi-k3.1-pro': 'kimi-k2-pro',
  'z-ai/glm-5-3-flash': 'glm-flash',
  'minimaxai/minimax-m3.1-flash': 'deepseek-v4-flash',
  'stepfun-ai/step-5-preview': 'deepseek-v4-flash',
  'nvidia/nemotron-3.5-super-vl-120b-a12b': 'nemotron-vl-vision',
  'nvidia/nemotron-3.5-parse': 'nemotron-vl-vision',
};

export const CHAT_MODELS: readonly ChatModelSpec[] = [
  {
    id: 'auto',
    group: 'auto',
    name: 'التوجيه الذكي Auto',
    subtitleAr: 'يختار تلقائياً أسرع وأصح نموذج متاح حسب سؤالك والمرفقات',
    badgeText: 'تلقائي',
    supportsVision: true,
    supportsReasoning: true,
    backends: [],
  },
  {
    id: 'nemotron-3-ultra-550b',
    group: 'flagship',
    name: 'Nemotron 3 Ultra 550B',
    subtitleAr: 'نموذج عملاق بسباق متوازٍ بين عدة مزودين للاستدلال والتحليل العميق',
    badgeText: '550B • سباق',
    supportsVision: false,
    supportsReasoning: true,
    backends: [
      { provider: 'nvidia', upstreamModel: 'nvidia/nemotron-3-ultra-550b-a55b', supportsReasoning: true },
      { provider: 'requesty', upstreamModel: 'nvidia/nemotron-3-ultra-550b-a55b', supportsReasoning: true },
      { provider: 'openrouter', upstreamModel: 'nvidia/nemotron-3-ultra-550b-a55b:free', supportsReasoning: true },
      { provider: 'kilo_gateway', upstreamModel: 'nvidia/nemotron-3-ultra-550b-a55b:free', supportsReasoning: true },
    ],
  },
  {
    id: 'deepseek-v4-flash',
    group: 'flagship',
    name: 'DeepSeek V4.1 Flash',
    subtitleAr: 'تفكير منطقي عميق وبرمجة دقيقة بسباق متعدد المزودين',
    badgeText: 'تفكير • سباق',
    supportsVision: false,
    supportsReasoning: true,
    backends: [
      { provider: 'pollinations', upstreamModel: 'deepseek-v4-flash', supportsReasoning: true },
      { provider: 'cloudflare_ai', upstreamModel: '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b', supportsReasoning: true },
      { provider: 'openrouter', upstreamModel: 'nvidia/nemotron-3.5-lightning:free', supportsReasoning: true },
      { provider: 'kilo_gateway', upstreamModel: 'nvidia/nemotron-3.5-lightning:free', supportsReasoning: true },
    ],
  },
  {
    id: 'gemini-3.8-flash',
    group: 'speed',
    name: 'Gemini 4 Hydrogen / 3.8 Flash',
    subtitleAr: 'عربية ودارجة طبيعية فائقة السرعة · سياق 1M ورؤية مدمجة',
    badgeText: '1M • رؤية',
    supportsVision: true,
    supportsReasoning: true,
    backends: [
      { provider: 'gemini', upstreamModel: 'gemini-4-hydrogen', supportsReasoning: true, supportsVision: true },
      { provider: 'gemini', upstreamModel: 'gemini-3.8-flash', supportsReasoning: true, supportsVision: true },
    ],
  },
  {
    id: 'gemma-4-31b',
    group: 'flagship',
    name: 'Gemma 4 31B',
    subtitleAr: 'توازن عالٍ في اللغة والمنطق مع سباق متوازٍ عبر 4 مسارات',
    badgeText: '31B • سباق',
    supportsVision: false,
    supportsReasoning: true,
    backends: [
      { provider: 'requesty', upstreamModel: 'google/gemma-4-31b-it', supportsReasoning: true },
      { provider: 'openrouter', upstreamModel: 'google/gemma-4-31b-it:free', supportsReasoning: true },
      { provider: 'openrouter', upstreamModel: 'google/gemma-4-26b-a4b-it:free', supportsReasoning: true },
      { provider: 'cloudflare_ai', upstreamModel: '@cf/google/gemma-4-26b-a4b-it', supportsReasoning: true },
      { provider: 'sambanova', upstreamModel: 'gemma-4-31b', supportsReasoning: true },
    ],
  },
  {
    id: 'glm-flash',
    group: 'speed',
    name: 'GLM-4.7 / 5.3 Flash',
    subtitleAr: 'استجابة سريعة وتفكير متعدد المسارات مع دعم الرؤية',
    badgeText: 'MoE • سباق',
    supportsVision: true,
    supportsReasoning: true,
    backends: [
      { provider: 'zai', upstreamModel: 'glm-4.7-flash', supportsReasoning: true },
      { provider: 'nvidia', upstreamModel: 'z-ai/glm-5.3-flash', supportsReasoning: true, supportsVision: true },
      { provider: 'pollinations', upstreamModel: 'glm-5.3-flash', supportsReasoning: true },
      { provider: 'cloudflare_ai', upstreamModel: '@cf/zai-org/glm-5.3', supportsReasoning: true },
      { provider: 'cloudflare_ai', upstreamModel: '@cf/zai-org/glm-4.7-flash', supportsReasoning: true },
      { provider: 'openrouter', upstreamModel: 'z-ai/glm-5.3:free', supportsReasoning: true },
      { provider: 'kilo_gateway', upstreamModel: 'z-ai/glm-5.3:free', supportsReasoning: true },
    ],
  },
  {
    id: 'kimi-k2-pro',
    group: 'flagship',
    name: 'Kimi K2 / K3.1',
    subtitleAr: 'برمجة متقدمة وسياق طويل بسباق متوازٍ بين مسارين',
    badgeText: 'برمجة • سياق',
    supportsVision: false,
    supportsReasoning: true,
    backends: [
      { provider: 'nvidia', upstreamModel: 'moonshotai/kimi-k3.1-pro', supportsReasoning: true },
      { provider: 'cloudflare_ai', upstreamModel: '@cf/moonshotai/kimi-k2.6', supportsReasoning: true },
    ],
  },
  {
    id: 'gpt-oss-120b',
    group: 'speed',
    name: 'GPT-OSS 120B',
    subtitleAr: 'تفكير فائق السرعة والتحليل المنطقي بسباق متعدد المسارات',
    badgeText: '120B فوري',
    supportsVision: false,
    supportsReasoning: true,
    backends: [
      { provider: 'groq', upstreamModel: 'openai/gpt-oss-120b', supportsReasoning: true },
      { provider: 'cloudflare_ai', upstreamModel: '@cf/openai/gpt-oss-120b', supportsReasoning: true },
      { provider: 'sambanova', upstreamModel: 'gpt-oss-120b', supportsReasoning: true },
      { provider: 'pollinations', upstreamModel: 'gpt-oss-20b', supportsReasoning: true },
    ],
  },
  {
    id: 'qwen-3.8',
    group: 'speed',
    name: 'Qwen 3.8 27B / Qwen Plus',
    subtitleAr: 'استجابة فورية للنصوص والكود مع سباق متوازٍ وتبديل تلقائي',
    badgeText: 'فوري • سباق',
    supportsVision: false,
    supportsReasoning: true,
    backends: [
      { provider: 'groq', upstreamModel: 'qwen/qwen3.8-27b', supportsReasoning: true },
      { provider: 'cloudflare_ai', upstreamModel: '@cf/qwen/qwen3.8-27b', supportsReasoning: true },
      { provider: 'dashscope', upstreamModel: 'qwen-plus', supportsReasoning: true },
      { provider: 'nvidia', upstreamModel: 'qwen/qwen4-35b-a3b', supportsReasoning: true },
    ],
  },
  {
    id: 'llama-4-scout',
    group: 'speed',
    name: 'Llama 4 Scout',
    subtitleAr: 'سرعة خاطفة للحوار اليومي والملخصات السريعة',
    badgeText: 'فوري',
    supportsVision: true,
    supportsReasoning: false,
    backends: [
      { provider: 'cloudflare_ai', upstreamModel: '@cf/meta/llama-4-scout-17b-16e-instruct', supportsVision: true },
      { provider: 'openrouter', upstreamModel: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', supportsVision: true, supportsReasoning: true },
    ],
  },
  {
    id: 'llama-3.3-70b',
    group: 'speed',
    name: 'Llama 3.3 70B',
    subtitleAr: 'نموذج 70B متوازن للكتابة والشرح السريع',
    badgeText: '70B',
    supportsVision: false,
    supportsReasoning: false,
    backends: [
      { provider: 'vercel_gateway', upstreamModel: 'meta/llama-3.3-70b-instruct' },
      { provider: 'groq', upstreamModel: 'openai/gpt-oss-120b', supportsReasoning: true },
      { provider: 'openrouter', upstreamModel: 'openrouter/free' },
      { provider: 'kilo_gateway', upstreamModel: 'kilo-auto/free' },
    ],
  },
  {
    id: 'mistral-large',
    group: 'flagship',
    name: 'Mistral Large 4 / 3',
    subtitleAr: 'متعدد اللغات والوسائط — نص، رؤية، وعربية وفرنسية عالية الدقة',
    badgeText: '1T • رؤية',
    supportsVision: true,
    supportsReasoning: true,
    backends: [
      { provider: 'nvidia', upstreamModel: 'mistralai/mistral-large-4-1t-a52b', supportsReasoning: true, supportsVision: true },
      { provider: 'pollinations', upstreamModel: 'mistral-large-3', supportsReasoning: true },
    ],
  },
  {
    id: 'nemotron-vl-vision',
    group: 'vision',
    name: 'Nemotron 3.5 Super VL — Vision/OCR',
    subtitleAr: 'متخصص تحليل الصور والوثائق واستخراج النصوص والجداول (OCR)',
    badgeText: 'رؤية • OCR',
    supportsVision: true,
    supportsReasoning: true,
    backends: [
      { provider: 'nvidia', upstreamModel: 'nvidia/nemotron-3.5-super-vl-120b-a12b', supportsReasoning: true, supportsVision: true },
      { provider: 'requesty', upstreamModel: 'nvidia/nemotron-3-super-120b-a12b', supportsReasoning: true, supportsVision: true },
      { provider: 'openrouter', upstreamModel: 'nvidia/nemotron-3.5-super-vl:free', supportsReasoning: true, supportsVision: true },
      { provider: 'zai', upstreamModel: 'glm-4.6v-flash', supportsReasoning: true, supportsVision: true },
      { provider: 'kilo_gateway', upstreamModel: 'nvidia/nemotron-3.5-super-vl:free', supportsReasoning: true, supportsVision: true },
    ],
  },
] as const;

const UNIFIED_MODEL_ID_SET = new Set<string>(CHAT_MODELS.map((m) => m.id));

export function normalizeChatModelId(raw: string | undefined | null): UnifiedChatModelId {
  const clean = String(raw || '').trim();
  if (!clean) return 'auto';
  if (UNIFIED_MODEL_ID_SET.has(clean)) return clean as UnifiedChatModelId;
  if (clean in LEGACY_MODEL_ID_MAP) return LEGACY_MODEL_ID_MAP[clean];
  return 'auto';
}

export function getChatModelLabel(modelId: string | undefined): string {
  if (!modelId) return 'التوجيه الذكي Auto';
  const normalized = normalizeChatModelId(modelId);
  const exact = CHAT_MODELS.find((m) => m.id === normalized);
  if (exact && (modelId === normalized || modelId in LEGACY_MODEL_ID_MAP)) {
    return exact.name;
  }
  if (modelId.startsWith('@cf/')) return 'Edge AI';
  return modelId;
}

export interface ChatImageAspectOption {
  id: Extract<AiImageAspectId, '1:1' | '16:9' | '9:16'>;
  label: string;
  width: number;
  height: number;
}

export const CHAT_IMAGE_ASPECTS: readonly ChatImageAspectOption[] = [
  { id: '1:1', label: '1:1', width: 1024, height: 1024 },
  { id: '16:9', label: '16:9', width: 1344, height: 768 },
  { id: '9:16', label: '9:16', width: 768, height: 1344 },
] as const;

export interface ChatImageTierOption {
  id: Extract<
    AiImageTierId,
    'fast_nextgen' | 'nextgen_ultra' | 'cinematic_pro' | 'photoreal_alt' | 'design_covers' | 'instant'
  >;
  label: string;
  subtitleAr: string;
}

export const CHAT_IMAGE_TIERS: readonly ChatImageTierOption[] = [
  { id: 'fast_nextgen', label: 'FLUX Klein (سريع)', subtitleAr: 'جودة عالية وسرعة فائقة (< 10ث)' },
  { id: 'nextgen_ultra', label: 'FLUX 3', subtitleAr: 'الأحدث والأدق (18 خطوة)' },
  { id: 'cinematic_pro', label: 'FLUX.1-dev', subtitleAr: 'سينمائي عميق' },
  { id: 'photoreal_alt', label: 'FLUX.2 dev', subtitleAr: 'واقعي + تعديل' },
  { id: 'design_covers', label: 'Lucid Origin', subtitleAr: 'تصميم وأغلفة' },
  { id: 'instant', label: 'FLUX.1 schnell', subtitleAr: 'توليد فوري' },
] as const;

export interface ChatAttachment {
  id: string;
  kind: 'image' | 'text';
  name: string;
  mimeType: string;
  size: number;
  dataUrl?: string;
  textContent?: string;
}

export interface ChatGeneratedImage {
  id: string;
  dataUrl: string;
  prompt: string;
  enhancedPrompt: string;
  aspectId: ChatImageAspectOption['id'];
  width: number;
  height: number;
  seed: number;
  tierId: AiImageTierId;
  isEdit: boolean;
}

export interface RaceThoughtStream {
  slotIndex: number;
  model: string;
  text: string;
  /** Admin-only diagnostic field; never sent for non-admin callers. */
  provider?: string;
  isWinner?: boolean;
}

export interface ChatModelFailoverInfo {
  fromModel: string;
  toModel: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  raceThoughts?: RaceThoughtStream[];
  winningSlotIndex?: number;
  /** Admin-only diagnostic field; never populated for regular users. */
  winningProvider?: string;
  modelFailover?: ChatModelFailoverInfo;
  attachments?: ChatAttachment[];
  generatedImages?: ChatGeneratedImage[];
  modelUsed?: string;
  createdAt: number;
  isStreaming?: boolean;
  error?: string;
}

export interface ChatConversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  modelId: ChatModelId;
  systemPrompt: string;
  messages: ChatMessage[];
  cloudStub?: boolean;
  messageCount?: number;
}

export interface ChatStarterCard {
  id: string;
  titleAr: string;
  descriptionAr: string;
  prompt: string;
  suggestedModel?: UnifiedChatModelId;
  enableImageMode?: boolean;
  iconKey: 'feather' | 'code' | 'image' | 'scan';
}

export const CHAT_STARTER_CARDS: readonly ChatStarterCard[] = [
  {
    id: 'arabic-diacritics',
    titleAr: 'كتابة وتشكيل نص عربي',
    descriptionAr: 'صياغة فصيحة وضبط التشكيل الكامل للنصوص والقصائد',
    prompt: 'اكتب فقرة أدبية فصيحة ومشكّلة بالكامل عن هدوء الليل وبريق النجوم فوق الصحراء.',
    suggestedModel: 'mistral-large',
    iconKey: 'feather',
  },
  {
    id: 'tech-coding',
    titleAr: 'برمجة وحل مشكلة تقنية',
    descriptionAr: 'هندسة، مراجعة كود، وحلول TypeScript & React النظيفة',
    prompt: 'اكتب دالة TypeScript عالية الكفاءة لتنظيم طلبات الشبكة المتزامنة (Concurrency Queue) مع شرح مختصر.',
    suggestedModel: 'kimi-k2-pro',
    iconKey: 'code',
  },
  {
    id: 'cinematic-image',
    titleAr: 'إنشاء صورة سينمائية فورية',
    descriptionAr: 'توليد صورة داخل المحادثة مع إمكانية التعديل في الرد التالي',
    prompt: 'ارسم سيارة كلاسيكية سوداء تحت مطر خفيف في شارع نيويورك ليلاً بأسلوب سينمائي نوير أبيض وأسود.',
    enableImageMode: true,
    iconKey: 'image',
  },
  {
    id: 'vision-ocr',
    titleAr: 'تحليل صورة أو استخراج نص',
    descriptionAr: 'ارفق أي صورة أو وثيقة لاستخراج الجداول والنصوص أو وصف المشهد',
    prompt: 'سأرفق لك صورة أو مستنداً — استعد لاستخراج النص بدقة وتنسيقه في نقاط أو جدول واضح.',
    suggestedModel: 'nemotron-vl-vision',
    iconKey: 'scan',
  },
] as const;

export const ALLOWED_TEXT_ATTACHMENT_EXTS = [
  '.txt',
  '.md',
  '.json',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.py',
  '.srt',
  '.ass',
  '.vtt',
  '.lrc',
  '.sbv',
  '.csv',
  '.html',
  '.css',
] as const;
