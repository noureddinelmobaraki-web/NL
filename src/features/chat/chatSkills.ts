/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Skills System (`المهارات / Skills`) for NL Chat Studio:
 * - 6 built-in ready skills (1-click toggle or `@skill` mention in composer)
 * - Full user-creatable custom skills CRUD persisted locally & synced to Hugging Face Vault
 * - Clean system-prompt composition helper combining user prompt, active skills, and memory
 */

import type { ChatModelId } from './chatTypes';

export type ChatSkillIconKey =
  | 'feather'
  | 'code'
  | 'pen'
  | 'languages'
  | 'image'
  | 'scan'
  | 'sparkles';

export interface ChatSkill {
  id: string;
  name: string;
  slug: string;
  description: string;
  instructions: string;
  preferredModel?: ChatModelId;
  enabled: boolean;
  builtIn?: boolean;
  iconKey?: ChatSkillIconKey;
  updatedAt: number;
}

export interface PersistedSkillsPayload {
  customSkills: ChatSkill[];
  builtInEnabledIds: string[];
  updatedAt: number;
}

const LS_SKILLS_KEY = 'nl_chat_skills_v1';

export const BUILTIN_CHAT_SKILLS: readonly ChatSkill[] = [
  {
    id: 'builtin_arabic_poet',
    name: 'مشكّل وشاعر عربي',
    slug: 'poet',
    description: 'ضبط التشكيل الكامل، صياغة الشعر العمودي والتفعيلة، وبلاغة الفصحى.',
    instructions:
      'أنت أديب وشاعر عربي متمكّن وعالم بالنحو والعروض. عند كتابة الشعر أو النصوص العربية الفصيحة، اضبط الحركات والتشكيل بدقة نحوية وصرفية تامة، واحرص على جزالة اللفظ وجمال التصوير وسلامة الوزن والقافية.',
    preferredModel: 'gemini:gemini-3.8-flash',
    enabled: false,
    builtIn: true,
    iconKey: 'feather',
    updatedAt: 1,
  },
  {
    id: 'builtin_software_engineer',
    name: 'مهندس برمجيات خبير',
    slug: 'engineer',
    description: 'هندسة وتصحيح TypeScript / React / Python بأفضل المعايير النظيفة.',
    instructions:
      'You are a Principal Software Engineer specializing in TypeScript, React, Node.js, and Python. Provide clean, modular, type-safe, production-ready code with concise root-cause analysis and zero filler.',
    preferredModel: 'moonshotai/kimi-k3.1-pro',
    enabled: false,
    builtIn: true,
    iconKey: 'code',
    updatedAt: 1,
  },
  {
    id: 'builtin_content_writer',
    name: 'كاتب ومحرّر محتوى',
    slug: 'writer',
    description: 'مقالات قوية، سكريبتات فيديو، وخطافات يوتيوب جذابة ومباشرة.',
    instructions:
      'أنت كاتب ومحرّر محتوى احترافي. اكتب بنبرة حيوية ومباشرة وجذابة، مع افتتاحيات قوية (Hooks)، فقرات قصيرة سهلة القراءة، وتسلسل منطقي يشدّ القارئ أو المشاهد حتى النهاية.',
    preferredModel: 'gemini:gemini-3.8-flash',
    enabled: false,
    builtIn: true,
    iconKey: 'pen',
    updatedAt: 1,
  },
  {
    id: 'builtin_pro_translator',
    name: 'مترجم احترافي',
    slug: 'translator',
    description: 'ترجمة دقيقة بين العربية والإنجليزية والفرنسية والدارجة مع حفظ النبرة.',
    instructions:
      'أنت مترجم أدبي وتقني محترف تتقن العربية الفصحى، الدارجة المغربية، الإنجليزية، والفرنسية. حافظ على النبرة والسياق الثقافي والمعنى الدقيق دون ترجمة حرفية ركيكة، وقدّم الترجمة مباشرة بشكل واضح.',
    preferredModel: 'gemini:gemini-3.8-flash',
    enabled: false,
    builtIn: true,
    iconKey: 'languages',
    updatedAt: 1,
  },
  {
    id: 'builtin_image_prompter',
    name: 'مصمم برومبتات صور',
    slug: 'prompts',
    description: 'تحويل الأفكار البسيطة إلى أوصاف بصرية سينمائية متكاملة للصور.',
    instructions:
      'You are an expert cinematic art director and visual prompt engineer. Transform user ideas into vivid, richly detailed English image prompts specifying subject, composition, lens, lighting, mood, texture, and color palette—ready for high-end diffusion models.',
    preferredModel: 'groq:qwen/qwen3.8-27b',
    enabled: false,
    builtIn: true,
    iconKey: 'image',
    updatedAt: 1,
  },
  {
    id: 'builtin_doc_ocr',
    name: 'محلل وثائق و OCR',
    slug: 'ocr',
    description: 'استخراج منظم للنصوص والجداول والبيانات من الصور والملفات المرفقة.',
    instructions:
      'أنت خبير استخراج وتحليل وثائق (OCR). استخرج كل النصوص والأرقام والجداول بدقة عالية من الصور أو الملفات المرفقة، ونسّقها في Markdown نظيف وجداول مرتّبة مع تلخيص أهم النقاط.',
    preferredModel: 'nvidia/nemotron-3.5-parse',
    enabled: false,
    builtIn: true,
    iconKey: 'scan',
    updatedAt: 1,
  },
] as const;

export function slugifySkillName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .replace(/\s+/g, '-')
    .slice(0, 32);
  return cleaned || 'skill';
}

export function loadPersistedSkillsPayload(): PersistedSkillsPayload {
  if (typeof window === 'undefined') {
    return { customSkills: [], builtInEnabledIds: [], updatedAt: 0 };
  }
  try {
    const raw = window.localStorage.getItem(LS_SKILLS_KEY);
    if (!raw) return { customSkills: [], builtInEnabledIds: [], updatedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<PersistedSkillsPayload>;
    const customSkills = Array.isArray(parsed.customSkills)
      ? parsed.customSkills
          .filter((s): s is ChatSkill => Boolean(s && typeof s.id === 'string' && typeof s.name === 'string'))
          .map((s) => ({
            ...s,
            slug: s.slug || slugifySkillName(s.name),
            builtIn: false,
            enabled: Boolean(s.enabled),
            updatedAt: Number(s.updatedAt) || Date.now(),
          }))
      : [];
    const builtInEnabledIds = Array.isArray(parsed.builtInEnabledIds)
      ? parsed.builtInEnabledIds.filter((id): id is string => typeof id === 'string')
      : [];
    return {
      customSkills,
      builtInEnabledIds,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return { customSkills: [], builtInEnabledIds: [], updatedAt: 0 };
  }
}

export function buildMergedSkillsList(payload: PersistedSkillsPayload): ChatSkill[] {
  const enabledBuiltIns = new Set(payload.builtInEnabledIds);
  const builtIns: ChatSkill[] = BUILTIN_CHAT_SKILLS.map((skill) => ({
    ...skill,
    enabled: enabledBuiltIns.has(skill.id),
  }));
  return [...builtIns, ...payload.customSkills];
}

export function extractPersistedSkillsPayload(skills: ChatSkill[]): PersistedSkillsPayload {
  const builtInEnabledIds = skills
    .filter((s) => s.builtIn && s.enabled)
    .map((s) => s.id);
  const customSkills = skills
    .filter((s) => !s.builtIn)
    .map((s) => ({ ...s, builtIn: false }));
  return {
    customSkills,
    builtInEnabledIds,
    updatedAt: Date.now(),
  };
}

export function loadAllSkills(): ChatSkill[] {
  return buildMergedSkillsList(loadPersistedSkillsPayload());
}

export function saveAllSkills(skills: ChatSkill[]): PersistedSkillsPayload {
  const payload = extractPersistedSkillsPayload(skills);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LS_SKILLS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }
  return payload;
}

export function createCustomSkill(input: {
  name: string;
  description: string;
  instructions: string;
  preferredModel?: ChatModelId;
  enabled?: boolean;
}): ChatSkill {
  const now = Date.now();
  const cleanName = input.name.trim().slice(0, 60) || 'مهارة مخصصة';
  return {
    id: `skill_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    slug: slugifySkillName(cleanName),
    description: input.description.trim().slice(0, 180),
    instructions: input.instructions.trim().slice(0, 2400),
    preferredModel: input.preferredModel && input.preferredModel !== 'auto' ? input.preferredModel : undefined,
    enabled: input.enabled !== false,
    builtIn: false,
    iconKey: 'sparkles',
    updatedAt: now,
  };
}

export function updateCustomSkill(
  skills: ChatSkill[],
  id: string,
  patch: Partial<Pick<ChatSkill, 'name' | 'description' | 'instructions' | 'preferredModel' | 'enabled'>>,
): ChatSkill[] {
  const now = Date.now();
  return skills.map((skill) => {
    if (skill.id !== id || skill.builtIn) return skill;
    const nextName = patch.name !== undefined ? patch.name.trim().slice(0, 60) || skill.name : skill.name;
    return {
      ...skill,
      name: nextName,
      slug: patch.name !== undefined ? slugifySkillName(nextName) : skill.slug,
      description: patch.description !== undefined ? patch.description.trim().slice(0, 180) : skill.description,
      instructions:
        patch.instructions !== undefined ? patch.instructions.trim().slice(0, 2400) : skill.instructions,
      preferredModel:
        patch.preferredModel !== undefined
          ? patch.preferredModel === 'auto'
            ? undefined
            : patch.preferredModel
          : skill.preferredModel,
      enabled: patch.enabled !== undefined ? patch.enabled : skill.enabled,
      updatedAt: now,
    };
  });
}

export function deleteCustomSkill(skills: ChatSkill[], id: string): ChatSkill[] {
  return skills.filter((s) => s.builtIn || s.id !== id);
}

export function toggleSkillEnabled(skills: ChatSkill[], id: string): ChatSkill[] {
  const now = Date.now();
  return skills.map((s) => (s.id === id ? { ...s, enabled: !s.enabled, updatedAt: now } : s));
}

export function mergeRemoteSkillsPayload(
  local: PersistedSkillsPayload,
  remote: PersistedSkillsPayload | null,
): PersistedSkillsPayload {
  if (!remote) return local;
  const byId = new Map<string, ChatSkill>();
  for (const s of remote.customSkills || []) {
    if (s?.id) byId.set(s.id, { ...s, builtIn: false });
  }
  for (const s of local.customSkills || []) {
    if (!s?.id) continue;
    const existing = byId.get(s.id);
    if (!existing || (s.updatedAt || 0) >= (existing.updatedAt || 0)) {
      byId.set(s.id, { ...s, builtIn: false });
    }
  }
  const builtInEnabledIds =
    (local.updatedAt || 0) >= (remote.updatedAt || 0)
      ? local.builtInEnabledIds
      : remote.builtInEnabledIds || [];
  return {
    customSkills: Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    builtInEnabledIds,
    updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0),
  };
}

/**
 * Resolves `@skill` mentions inside a prompt (by slug or first word of Arabic/English name).
 * Returns matched skills plus the cleaned prompt text.
 */
export function extractMentionedSkills(
  promptText: string,
  allSkills: ChatSkill[],
): { matchedSkills: ChatSkill[]; cleanedPrompt: string } {
  const matched: ChatSkill[] = [];
  const seen = new Set<string>();
  const mentionRe = /(?:^|\s)@([^\s@]{2,40})/gu;
  let cleaned = promptText;

  const matches = [...promptText.matchAll(mentionRe)];
  for (const m of matches) {
    const token = m[1].trim().toLowerCase();
    const found = allSkills.find(
      (s) =>
        s.slug.toLowerCase() === token ||
        s.name.toLowerCase() === token ||
        s.name.toLowerCase().replace(/\s+/g, '-') === token,
    );
    if (found && !seen.has(found.id)) {
      seen.add(found.id);
      matched.push(found);
      cleaned = cleaned.replace(`@${m[1]}`, '').replace(/\s{2,}/g, ' ');
    }
  }

  return {
    matchedSkills: matched,
    cleanedPrompt: cleaned.trim() || promptText.trim(),
  };
}

/**
 * Composes the effective `systemPrompt` sent to `/studio/chat` by cleanly merging:
 * - Conversation custom system prompt
 * - Enabled + `@mentioned` skill instructions
 * - Active user memory block (when memory is enabled)
 */
export function composeEffectiveSystemPrompt(params: {
  baseSystemPrompt?: string;
  activeSkills: ChatSkill[];
  memoryBlock?: string;
}): string {
  const sections: string[] = [];

  if (params.baseSystemPrompt?.trim()) {
    sections.push(params.baseSystemPrompt.trim());
  }

  if (params.activeSkills.length > 0) {
    const skillLines = params.activeSkills.map(
      (s) => `[Skill: ${s.name}]\n${s.instructions.trim()}`,
    );
    sections.push(`Active Skills:\n${skillLines.join('\n\n')}`);
  }

  if (params.memoryBlock?.trim()) {
    sections.push(params.memoryBlock.trim());
  }

  return sections.join('\n\n---\n\n').slice(0, 7600);
}
