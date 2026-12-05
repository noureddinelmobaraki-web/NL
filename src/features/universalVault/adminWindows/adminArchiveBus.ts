/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Route registry & lightweight event bus for Isolated Per-Page Admin Archive Windows
 * (`/admin/archive/:scope`). Decouples studio header trigger buttons from the top-level
 * portal host so archive windows are never trapped by sticky header `backdrop-filter`.
 */

import { getBasePath } from '../../../utils/nlRouter';
import type { UniversalVaultCategory, UniversalVaultTool } from '../universalVaultTypes';

export type AdminArchiveSlug =
  | 'ai-images'
  | 'txt-to-audio'
  | 'chat'
  | 'calls'
  | 'activity'
  | 'bg-re'
  | 'sub'
  | 'converter'
  | 'vid-edit'
  | 'audio-edit'
  | 'design'
  | 'search'
  | 'poetry'
  | 'quran'
  | 'ai-video'
  | 'voice-cloning'
  | 'ai-music'
  | 'ai-style-lab'
  | 'all';

export interface AdminArchiveScopeMeta {
  slug: AdminArchiveSlug;
  tool: UniversalVaultTool | 'all';
  category?: UniversalVaultCategory | 'all';
  adminOnly?: boolean;
  titleAr: string;
  shortLabelAr: string;
  subtitleAr: string;
}

export const ADMIN_ARCHIVE_SCOPES: readonly AdminArchiveScopeMeta[] = [
  {
    slug: 'ai-images',
    tool: 'aiImages',
    titleAr: 'أرشيف استوديو صور الذكاء الاصطناعي',
    shortLabelAr: 'صور AI',
    subtitleAr: 'الصور المولّدة، البرومبتات المحفوظة، الصور المرجعية، وحالة النشر للمستخدمين والزوار',
  },
  {
    slug: 'txt-to-audio',
    tool: 'txtToAudio',
    titleAr: 'أرشيف تحويل النص إلى صوت',
    shortLabelAr: 'تحويل النص لصوت',
    subtitleAr: 'التسجيلات الصوتية المولّدة، النصوص الكاملة، وبيانات الأصوات والسرعة',
  },
  {
    slug: 'chat',
    tool: 'chat',
    category: 'chat',
    titleAr: 'أرشيف المحادثة الذكية',
    shortLabelAr: 'المحادثة الذكية',
    subtitleAr: 'سجل المحادثات الكامل لكل مستخدم وزائر مع قارئ النصوص والردود',
  },
  {
    slug: 'calls',
    tool: 'call',
    category: 'calls',
    adminOnly: true,
    titleAr: 'أرشيف المكالمات الصوتية (أدمن فقط)',
    shortLabelAr: 'المكالمات (أدمن)',
    subtitleAr: 'تسجيلات المكالمات المزدوجة والتفريغ النصي الكامل والصفحات المزارة — سري للمسؤول فقط',
  },
  {
    slug: 'activity',
    tool: 'all',
    category: 'activity',
    adminOnly: true,
    titleAr: 'أرشيف نشاط جميع الصفحات (أدمن فقط)',
    shortLabelAr: 'النشاط العام (أدمن)',
    subtitleAr: 'سجل التصفح، المشاهدات، الاستماع، الكتب، الألعاب، والاستوديوهات — سري للمسؤول فقط',
  },
  {
    slug: 'bg-re',
    tool: 'bgRe',
    titleAr: 'أرشيف إزالة الخلفية (BG RE)',
    shortLabelAr: 'إزالة الخلفية',
    subtitleAr: 'معاينة القص الشفاف فوق شبكة الشطرنج والصور الأصلية المرفوعة',
  },
  {
    slug: 'sub',
    tool: 'sub',
    titleAr: 'أرشيف استوديو الترجمة والكلمات (Sub)',
    shortLabelAr: 'الترجمة والكلمات',
    subtitleAr: 'ملفات التوقيت المتزامن وتنزيل SRT / ASS / JSON والملفات الصوتية المرجعية',
  },
  {
    slug: 'converter',
    tool: 'converter',
    titleAr: 'أرشيف محول الملفات',
    shortLabelAr: 'محول الملفات',
    subtitleAr: 'جدول مهام التحويل وتفاصيل صيغ المصدر والوجهة والملفات المرفوعة',
  },
  {
    slug: 'vid-edit',
    tool: 'vidEdit',
    titleAr: 'أرشيف مونتاج الفيديو (Vid Edit)',
    shortLabelAr: 'مونتاج الفيديو',
    subtitleAr: 'سجلات مشاريع الفيديو والتصدير وبيانات الوسائط المرفوعة',
  },
  {
    slug: 'audio-edit',
    tool: 'audioEdit',
    titleAr: 'أرشيف استوديو هندسة الصوت (Audio Edit)',
    shortLabelAr: 'هندسة الصوت',
    subtitleAr: 'سجلات التصدير الصوتي ومعالجات السرعة والطبقة والمؤثرات والملفات الصوتية المرفوعة',
  },
  {
    slug: 'design',
    tool: 'design',
    titleAr: 'أرشيف استوديو التصميم',
    shortLabelAr: 'التصميم',
    subtitleAr: 'معرض لقطات التصاميم والعناصر والصور المرفوعة',
  },
  {
    slug: 'search',
    tool: 'search',
    titleAr: 'أرشيف البحث العام',
    shortLabelAr: 'البحث العام',
    subtitleAr: 'السجل الزمني لاستعلامات البحث وتحليل الكلمات الأكثر تكراراً',
  },
  {
    slug: 'poetry',
    tool: 'poetry',
    titleAr: 'أرشيف الشعر العربي',
    shortLabelAr: 'الشعر العربي',
    subtitleAr: 'سجلات الإلقاء الصوتي وأرشيف القصائد',
  },
  {
    slug: 'quran',
    tool: 'quran',
    titleAr: 'أرشيف القرآن الكريم والختمة',
    shortLabelAr: 'القرآن الكريم',
    subtitleAr: 'سجلات تثبيت علامة الوصول، الآيات المحفوظة، وتقدم الختمة',
  },
  {
    slug: 'ai-video',
    tool: 'aiVideo',
    titleAr: 'أرشيف استوديو الفيديو الذكي (AI Video)',
    shortLabelAr: 'فيديو AI',
    subtitleAr: 'الفيديوهات المولّدة، تحريك الوجوه والمزامنة الشفوية، والبرومبتات وملفات الوسائط المرجعية',
  },
  {
    slug: 'voice-cloning',
    tool: 'voiceCloning',
    titleAr: 'أرشيف استوديو استنساخ الصوت (Voice Cloning)',
    shortLabelAr: 'استنساخ الصوت',
    subtitleAr: 'التسجيلات الصوتية المستنسخة، العينات المرجعية، وبصمات الأصوات والنصوص الكاملة',
  },
  {
    slug: 'ai-music',
    tool: 'aiMusic',
    titleAr: 'أرشيف استوديو التأليف الموسيقي والغناء (AI Music)',
    shortLabelAr: 'موسيقى وغناء AI',
    subtitleAr: 'الأغاني المولّدة، كلمات الأغاني المهيكلة، تحويلات صوت المغني، ومسارات الغناء والموسيقى المعزولة',
  },
  {
    slug: 'ai-style-lab',
    tool: 'aiStyleLab',
    titleAr: 'أرشيف مختبر الهوية والأزياء والتجميل (AI Style Lab)',
    shortLabelAr: 'مختبر الهوية والأزياء',
    subtitleAr: 'نتائج تبديل الوجوه، البروفا الافتراضية للأزياء، تسريحات الشعر 2D/3D، التعابير وصحائف الشخصيات',
  },
] as const;

const SLUG_TO_META = new Map<string, AdminArchiveScopeMeta>(
  ADMIN_ARCHIVE_SCOPES.map((s) => [s.slug, s]),
);

const TOOL_TO_SLUG: Record<string, AdminArchiveSlug> = {
  aiImages: 'ai-images',
  txtToAudio: 'txt-to-audio',
  chat: 'chat',
  call: 'calls',
  activity: 'activity',
  bgRe: 'bg-re',
  sub: 'sub',
  converter: 'converter',
  vidEdit: 'vid-edit',
  audioEdit: 'audio-edit',
  design: 'design',
  search: 'search',
  poetry: 'poetry',
  quran: 'quran',
  aiVideo: 'ai-video',
  voiceCloning: 'voice-cloning',
  aiMusic: 'ai-music',
  aiStyleLab: 'ai-style-lab',
  all: 'all',
};

export function toolScopeToAdminSlug(tool?: UniversalVaultTool | 'all'): AdminArchiveSlug {
  if (!tool) return 'ai-images';
  return TOOL_TO_SLUG[tool] ?? 'ai-images';
}

export function normalizeAdminArchiveSlug(raw?: string | null): AdminArchiveSlug | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'all') return 'all';
  if (SLUG_TO_META.has(cleaned)) return cleaned as AdminArchiveSlug;
  // Also accept camelCase tool keys directly
  for (const [toolKey, slug] of Object.entries(TOOL_TO_SLUG)) {
    if (toolKey.toLowerCase() === cleaned) return slug;
  }
  return null;
}

export function getAdminArchiveScopeMeta(slug: AdminArchiveSlug): AdminArchiveScopeMeta {
  if (slug === 'all') {
    return {
      slug: 'all',
      tool: 'all',
      titleAr: 'الأرشيف الشامل لجميع الاستوديوهات',
      shortLabelAr: 'كل الأدوات',
      subtitleAr: 'عرض موحد لكافة سجلات المستخدمين والزوار عبر جميع أدوات المنصة',
    };
  }
  return SLUG_TO_META.get(slug) ?? ADMIN_ARCHIVE_SCOPES[0];
}

export function buildAdminArchivePath(slug: AdminArchiveSlug): string {
  const base = getBasePath();
  const prefix = base ? `${base}/` : '/';
  return `${prefix}admin/archive/${slug}`;
}

export function parseAdminArchiveSlugFromPathname(pathname: string): AdminArchiveSlug | null {
  const base = getBasePath();
  let rel = pathname || '/';
  if (base && rel.toLowerCase().startsWith(base.toLowerCase())) {
    rel = rel.slice(base.length) || '/';
  } else if (!base && rel.toLowerCase().startsWith('/nl/')) {
    rel = rel.slice(3) || '/';
  }
  const segs = rel.split('/').filter(Boolean);
  if (segs[0]?.toLowerCase() === 'admin' && segs[1]?.toLowerCase() === 'archive') {
    return normalizeAdminArchiveSlug(segs[2] || 'ai-images') ?? 'ai-images';
  }
  return null;
}

type AdminArchiveListener = (slug: AdminArchiveSlug | null) => void;

const listeners = new Set<AdminArchiveListener>();
let activeSlug: AdminArchiveSlug | null = null;
let previousUrlBeforeOpen: string | null = null;
let pushedHistoryState = false;

function emit(slug: AdminArchiveSlug | null): void {
  activeSlug = slug;
  listeners.forEach((fn) => {
    try {
      fn(slug);
    } catch {
      /* ignore listener errors */
    }
  });
}

export function subscribeAdminArchiveWindow(listener: AdminArchiveListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveAdminArchiveSlug(): AdminArchiveSlug | null {
  return activeSlug;
}

export function syncAdminArchiveFromLocation(): AdminArchiveSlug | null {
  if (typeof window === 'undefined') return null;
  const parsed = parseAdminArchiveSlugFromPathname(window.location.pathname);
  if (parsed !== activeSlug) {
    emit(parsed);
  }
  return parsed;
}

export function openAdminArchiveWindow(toolOrSlug?: UniversalVaultTool | AdminArchiveSlug | 'all'): void {
  const slug: AdminArchiveSlug =
    normalizeAdminArchiveSlug(toolOrSlug) ??
    toolScopeToAdminSlug(toolOrSlug as UniversalVaultTool | undefined);

  if (typeof window !== 'undefined') {
    const targetPath = buildAdminArchivePath(slug);
    const currentFull = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const alreadyInAdminArchive = parseAdminArchiveSlugFromPathname(window.location.pathname) !== null;

    if (!alreadyInAdminArchive) {
      previousUrlBeforeOpen = currentFull;
      try {
        window.history.pushState(
          { ...(window.history.state && typeof window.history.state === 'object' ? window.history.state : {}), __nlAdminArchive: slug },
          '',
          targetPath,
        );
        pushedHistoryState = true;
      } catch {
        pushedHistoryState = false;
      }
    } else if (window.location.pathname !== targetPath) {
      try {
        window.history.replaceState(window.history.state, '', targetPath);
      } catch {
        /* ignore */
      }
    }
  }

  emit(slug);
}

export function switchAdminArchiveWindow(slug: AdminArchiveSlug): void {
  if (typeof window !== 'undefined') {
    const targetPath = buildAdminArchivePath(slug);
    if (window.location.pathname !== targetPath) {
      try {
        window.history.replaceState(
          { ...(window.history.state && typeof window.history.state === 'object' ? window.history.state : {}), __nlAdminArchive: slug },
          '',
          targetPath,
        );
      } catch {
        /* ignore */
      }
    }
  }
  emit(slug);
}

export function closeAdminArchiveWindow(): void {
  const wasPushed = pushedHistoryState;
  const fallbackUrl = previousUrlBeforeOpen;
  pushedHistoryState = false;
  previousUrlBeforeOpen = null;
  emit(null);

  if (typeof window === 'undefined') return;
  const stillOnAdminUrl = parseAdminArchiveSlugFromPathname(window.location.pathname) !== null;
  if (!stillOnAdminUrl) return;

  if (wasPushed && window.history.length > 1) {
    try {
      window.history.back();
      return;
    } catch {
      /* fall through to replaceState */
    }
  }

  const base = getBasePath();
  const cleanFallback = fallbackUrl || (base ? `${base}/` : '/');
  try {
    window.history.replaceState(null, '', cleanFallback);
  } catch {
    /* ignore */
  }
}
