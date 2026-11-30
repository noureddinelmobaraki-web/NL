/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Domain types, multi-model registry, in-chat image configuration, and starter cards
 * for NL `Chat` Studio (`/NL/chat`).
 */

import type { AiImageAspectId, AiImageTierId } from '../aiImages/aiImagesTypes';

export type ChatModelId =
  | 'auto'
  | 'gemini:gemini-3.8-flash'
  | 'mistralai/mistral-large-4-1t-a52b'
  | 'moonshotai/kimi-k3.1-pro'
  | 'z-ai/glm-5-3-flash'
  | 'minimaxai/minimax-m3.1-flash'
  | 'stepfun-ai/step-5-preview'
  | 'nvidia/nemotron-3.5-super-vl-120b-a12b'
  | 'nvidia/nemotron-3.5-parse'
  | 'groq:qwen/qwen3.8-27b'
  | 'groq:openai/gpt-oss-120b';

export type ChatThinkingMode = 'off' | 'light' | 'deep';

export type ChatModelGroupId = 'auto' | 'flagship' | 'vision' | 'speed';

export interface ChatModelSpec {
  id: ChatModelId;
  group: ChatModelGroupId;
  name: string;
  subtitleAr: string;
  badgeText: string;
  supportsVision: boolean;
  supportsReasoning: boolean;
}

export interface ChatModelGroup {
  id: ChatModelGroupId;
  titleAr: string;
}

export const CHAT_MODEL_GROUPS: readonly ChatModelGroup[] = [
  { id: 'auto', titleAr: 'التوجيه الذكي Auto' },
  { id: 'speed', titleAr: 'النماذج فائقة السرعة' },
  { id: 'flagship', titleAr: 'النماذج العملاقة والمتعددة' },
  { id: 'vision', titleAr: 'نماذج الرؤية والـ OCR' },
] as const;

export const CHAT_MODELS: readonly ChatModelSpec[] = [
  {
    id: 'auto',
    group: 'auto',
    name: 'Auto Smart Router',
    subtitleAr: 'التوجيه الذكي السريع — فوري للمحادثة اليومية وعملاق للتفكير العميق',
    badgeText: 'تلقائي',
    supportsVision: true,
    supportsReasoning: true,
  },
  {
    id: 'gemini:gemini-3.8-flash',
    group: 'speed',
    name: 'Gemini 3.8 Flash',
    subtitleAr: 'عربية أصلية فائقة السرعة · سياق 1M ورؤية مدمجة وبحث ويب',
    badgeText: '1M • فوري',
    supportsVision: true,
    supportsReasoning: true,
  },
  {
    id: 'groq:qwen/qwen3.8-27b',
    group: 'speed',
    name: 'Qwen 3.8 27B',
    subtitleAr: 'استجابة فورية فائقة السرعة للنصوص والكود (< 0.5ث)',
    badgeText: 'فوري',
    supportsVision: false,
    supportsReasoning: true,
  },
  {
    id: 'groq:openai/gpt-oss-120b',
    group: 'speed',
    name: 'GPT-OSS 120B',
    subtitleAr: 'تفكير فائق السرعة والتحليل المنطقي',
    badgeText: '120B فوري',
    supportsVision: false,
    supportsReasoning: true,
  },
  {
    id: 'mistralai/mistral-large-4-1t-a52b',
    group: 'flagship',
    name: 'Mistral Large 4',
    subtitleAr: '1T Multimodal — نص، رؤية، وعربية فائقة الدقة',
    badgeText: '1T • رؤية',
    supportsVision: true,
    supportsReasoning: true,
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    group: 'flagship',
    name: 'Kimi K3.1 Pro',
    subtitleAr: '3T-Class • سياق 1M • برمجة وتحليل عميق',
    badgeText: '1M سياق',
    supportsVision: false,
    supportsReasoning: true,
  },
  {
    id: 'z-ai/glm-5-3-flash',
    group: 'flagship',
    name: 'GLM 5.3 Flash',
    subtitleAr: '320B Multimodal MoE — تفكير واستجابة سريعة',
    badgeText: 'MoE • رؤية',
    supportsVision: true,
    supportsReasoning: true,
  },
  {
    id: 'minimaxai/minimax-m3.1-flash',
    group: 'flagship',
    name: 'MiniMax M3.1 Flash',
    subtitleAr: 'برمجة سريعة ووكلاء مهام متعددة',
    badgeText: 'برمجة',
    supportsVision: false,
    supportsReasoning: true,
  },
  {
    id: 'stepfun-ai/step-5-preview',
    group: 'flagship',
    name: 'Step 5 Preview',
    subtitleAr: 'تفكير منطقي وحوار متعدد اللغات',
    badgeText: 'تفكير',
    supportsVision: false,
    supportsReasoning: true,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    group: 'vision',
    name: 'Nemotron 3.5 Super VL 120B',
    subtitleAr: 'متخصص تحليل الصور والمشاهد البصرية',
    badgeText: 'رؤية 120B',
    supportsVision: true,
    supportsReasoning: true,
  },
  {
    id: 'nvidia/nemotron-3.5-parse',
    group: 'vision',
    name: 'Nemotron 3.5 Parse',
    subtitleAr: 'استخراج النصوص والجداول من الوثائق والصور (OCR)',
    badgeText: 'OCR',
    supportsVision: true,
    supportsReasoning: false,
  },
] as const;

export function getChatModelLabel(modelId: string | undefined): string {
  if (!modelId) return 'Auto Smart Router';
  const exact = CHAT_MODELS.find((m) => m.id === modelId);
  if (exact) return exact.name;
  if (modelId === 'groq:llama-3.3-70b-versatile') return 'Llama 3.3 70B';
  if (modelId.startsWith('@cf/')) return 'Cloudflare Edge AI';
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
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
  suggestedModel?: ChatModelId;
  enableImageMode?: boolean;
  iconKey: 'feather' | 'code' | 'image' | 'scan';
}

export const CHAT_STARTER_CARDS: readonly ChatStarterCard[] = [
  {
    id: 'arabic-diacritics',
    titleAr: 'كتابة وتشكيل نص عربي',
    descriptionAr: 'صياغة فصيحة وضبط التشكيل الكامل للنصوص والقصائد',
    prompt: 'اكتب فقرة أدبية فصيحة ومشكّلة بالكامل عن هدوء الليل وبريق النجوم فوق الصحراء.',
    suggestedModel: 'mistralai/mistral-large-4-1t-a52b',
    iconKey: 'feather',
  },
  {
    id: 'tech-coding',
    titleAr: 'برمجة وحل مشكلة تقنية',
    descriptionAr: 'هندسة، مراجعة كود، وحلول TypeScript & React النظيفة',
    prompt: 'اكتب دالة TypeScript عالية الكفاءة لتنظيم طلبات الشبكة المتزامنة (Concurrency Queue) مع شرح مختصر.',
    suggestedModel: 'moonshotai/kimi-k3.1-pro',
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
    suggestedModel: 'nvidia/nemotron-3.5-parse',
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
