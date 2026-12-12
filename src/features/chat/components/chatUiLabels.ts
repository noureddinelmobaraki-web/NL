/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Presentation-only English UI label mappings for AI Chat Studio (`/chat/`).
 * Keeps domain data in `chatTypes.ts`, `chatMemory.ts`, `chatSkills.ts`, and `chatStorage.ts` untouched.
 */

import type { ChatMemoryCategory } from '../chatMemory';
import type { ChatSkill } from '../chatSkills';
import type { ChatDateGroupKey } from '../chatStorage';
import type {
  ChatImageTierOption,
  ChatModelGroupId,
  ChatModelSpec,
  ChatStarterCard,
  UnifiedChatModelId,
} from '../chatTypes';

export const MODEL_GROUP_LABELS_EN: Readonly<Record<ChatModelGroupId, string>> = {
  auto: 'Smart Routing',
  flagship: 'Flagship & Reasoning',
  speed: 'High-Speed Models',
  vision: 'Vision & OCR',
};

export interface ModelDisplayMeta {
  name: string;
  badge: string;
  subtitle: string;
}

const MODEL_META_EN: Readonly<Record<UnifiedChatModelId, ModelDisplayMeta>> = {
  auto: {
    name: 'Auto Router',
    badge: 'AUTO',
    subtitle: 'Routes each prompt to the fastest suitable model automatically.',
  },
  'nemotron-3-ultra-550b': {
    name: 'Nemotron 3 Ultra 550B',
    badge: '550B · RACE',
    subtitle: 'Flagship multi-provider reasoning for deep analysis and synthesis.',
  },
  'deepseek-v4-flash': {
    name: 'DeepSeek V4.1 Flash',
    badge: 'REASON · RACE',
    subtitle: 'Structured logic, math, and high-precision code generation.',
  },
  'gemini-3.8-flash': {
    name: 'Gemini 3.8 Flash',
    badge: '1M · VISION',
    subtitle: 'Fast multimodal reasoning with a 1M token context window.',
  },
  'gemma-4-31b': {
    name: 'Gemma 4 31B',
    badge: '31B · RACE',
    subtitle: 'Balanced editorial prose and logic raced across 4 routes.',
  },
  'glm-flash': {
    name: 'GLM-4.7 / 5.3 Flash',
    badge: 'MOE · VISION',
    subtitle: 'Low-latency MoE reasoning with built-in image understanding.',
  },
  'kimi-k2-pro': {
    name: 'Kimi K2 / K3.1',
    badge: 'CODE · LONG',
    subtitle: 'Advanced software engineering and long-context workflows.',
  },
  'gpt-oss-120b': {
    name: 'GPT-OSS 120B',
    badge: '120B · FAST',
    subtitle: 'Instant multi-route analytical reasoning at high throughput.',
  },
  'qwen-3.8': {
    name: 'Qwen 3.8 27B',
    badge: 'FAST · RACE',
    subtitle: 'Snappy code and technical writing with automatic failover.',
  },
  'llama-4-scout': {
    name: 'Llama 4 Scout',
    badge: 'INSTANT',
    subtitle: 'Ultra-fast everyday chat, summaries, and visual Q&A.',
  },
  'llama-3.3-70b': {
    name: 'Llama 3.3 70B',
    badge: '70B',
    subtitle: 'Reliable 70B generalist for drafting and quick explanations.',
  },
  'mistral-large': {
    name: 'Mistral Large 4 / 3',
    badge: '1T · VISION',
    subtitle: 'Multilingual writing, document analysis, and multimodal chat.',
  },
  'nemotron-vl-vision': {
    name: 'Nemotron VL Vision',
    badge: 'VISION · OCR',
    subtitle: 'Dedicated document OCR, table extraction, and image inspection.',
  },
};

export function getModelDisplayMeta(spec: ChatModelSpec): ModelDisplayMeta {
  return (
    MODEL_META_EN[spec.id] ?? {
      name: spec.name,
      badge: spec.badgeText,
      subtitle: spec.subtitleAr,
    }
  );
}

export const DATE_GROUP_LABELS_EN: Readonly<Record<ChatDateGroupKey, string>> = {
  today: 'Today',
  yesterday: 'Yesterday',
  week: 'Previous 7 Days',
  older: 'Older',
};

export const MEMORY_CATEGORY_LABELS_EN: Readonly<Record<ChatMemoryCategory, string>> = {
  preference: 'Preference',
  profile: 'Profile',
  project: 'Project',
  style: 'Style',
  general: 'General',
};

export interface StarterCardDisplayMeta {
  tag: string;
  tagBg: string;
  title: string;
  description: string;
}

const STARTER_META_EN: Readonly<Record<string, StarterCardDisplayMeta>> = {
  'arabic-diacritics': {
    tag: 'EDITORIAL',
    tagBg: 'bg-[#FFE566]',
    title: 'Editorial & Prose Polish',
    description: 'Draft rhythmic, publication-ready copy with clean structure.',
  },
  'tech-coding': {
    tag: 'CODE',
    tagBg: 'bg-[#B8F2E6]',
    title: 'TypeScript & Systems',
    description: 'Architect APIs, refactor components, and debug edge cases.',
  },
  'cinematic-image': {
    tag: 'VISUAL',
    tagBg: 'bg-[#D8C7FF]',
    title: 'In-Chat Image Studio',
    description: 'Generate studio visuals and iterate edits in the same thread.',
  },
  'vision-ocr': {
    tag: 'VISION',
    tagBg: 'bg-[#B8F2E6]',
    title: 'Vision & Document OCR',
    description: 'Attach screenshots or documents to extract clean structured data.',
  },
};

export function getStarterDisplayMeta(card: ChatStarterCard): StarterCardDisplayMeta {
  return (
    STARTER_META_EN[card.id] ?? {
      tag: 'PROMPT',
      tagBg: 'bg-[#FFE566]',
      title: card.titleAr,
      description: card.descriptionAr,
    }
  );
}

const BUILTIN_SKILL_META_EN: Readonly<
  Record<string, { name: string; description: string }>
> = {
  builtin_arabic_poet: {
    name: 'Classical Poet & Editor',
    description: 'Literary meter, diacritics, and polished classical phrasing.',
  },
  builtin_software_engineer: {
    name: 'Senior Systems Engineer',
    description: 'Clean TypeScript, React, Python, and Cloudflare Workers code.',
  },
  builtin_content_writer: {
    name: 'Editorial Content Writer',
    description: 'Crisp articles, structured outlines, and sharp headlines.',
  },
  builtin_pro_translator: {
    name: 'Pro Translator',
    description: 'Accurate, natural translation across Arabic, English, and French.',
  },
  builtin_image_prompter: {
    name: 'Visual Prompt Director',
    description: 'Turns rough visual ideas into detailed studio image prompts.',
  },
  builtin_doc_ocr: {
    name: 'Document & OCR Analyst',
    description: 'Extracts tables, invoices, and structured text from images.',
  },
};

export function getSkillDisplayMeta(skill: ChatSkill): { name: string; description: string } {
  const mapped = BUILTIN_SKILL_META_EN[skill.id];
  if (mapped) return mapped;
  return { name: skill.name, description: skill.description };
}

export const IMAGE_TIER_TOOLTIPS_EN: Readonly<Record<ChatImageTierOption['id'], string>> = {
  fast_nextgen: 'Fast 4-step studio generation (FLUX Klein)',
  nextgen_ultra: 'High-detail ultra tier (FLUX 3)',
  cinematic_pro: 'Cinematic composition & lighting (FLUX.1-dev)',
  photoreal_alt: 'Photorealistic texture rendering (FLUX.2 dev)',
  design_covers: 'Poster, typography, and graphic covers (Lucid Origin)',
  instant: 'Instant lightweight preview (FLUX.1 schnell)',
};
