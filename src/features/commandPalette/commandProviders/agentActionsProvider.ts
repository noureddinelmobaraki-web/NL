/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import {
  normalizeCapabilityPageKey,
  type CompactCommandSpec,
  type CompactPageManifest,
} from '../../agentControl/pageCapabilityRegistry';
import { STATIC_PAGE_MANIFESTS } from '../../agentControl/pageManifests';
import { isForbiddenTarget } from '../../agentControl/pageRegistry';
import { normalize } from '../../music/utils/search';
import type { CommandItem, CommandProvider, CommandQueryContext } from './types';

const SAFE_ZERO_ARG_COMMANDS = new Set<string>([
  'read_state',
  'toggle_play',
  'pause',
  'resume',
  'next',
  'previous',
  'toggle_mute',
  'reload',
  'reset_filters',
  'clear_search',
  'close_modal',
]);

function extractCommandName(entry: string | CompactCommandSpec): string {
  if (typeof entry === 'string') {
    return entry.split('(')[0].trim();
  }
  return entry.name.trim();
}

export function isCommandPaletteSafe(
  manifest: CompactPageManifest,
  entry: string | CompactCommandSpec,
): boolean {
  const commandName = extractCommandName(entry);
  if (!commandName) return false;

  if (isForbiddenTarget(manifest.page) || isForbiddenTarget(commandName)) {
    return false;
  }

  if (typeof entry !== 'string' && entry.tier !== undefined) {
    if (entry.tier !== 0 && entry.tier !== 1) return false;
  }

  if (manifest.confirmRequired?.some((c) => c === commandName)) {
    return false;
  }

  if (manifest.forbidden?.some((f) => f === commandName || commandName.includes(f))) {
    return false;
  }

  return SAFE_ZERO_ARG_COMMANDS.has(commandName);
}

function formatCommandLabel(commandName: string, isRtl: boolean): string {
  const mapAr: Record<string, string> = {
    read_state: 'قراءة حالة الصفحة',
    toggle_play: 'تشغيل / إيقاف مؤقت',
    pause: 'إيقاف مؤقت',
    resume: 'استئناف التشغيل',
    next: 'التالي',
    previous: 'السابق',
    toggle_mute: 'كتم / إلغاء كتم الصوت',
    reload: 'إعادة تحميل',
    reset_filters: 'إعادة ضبط الفلاتر',
    clear_search: 'مسح البحث',
    close_modal: 'إغلاق النافذة المنبثقة',
  };
  if (isRtl && mapAr[commandName]) return mapAr[commandName];
  return commandName.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
}

export const agentActionsProvider: CommandProvider = {
  id: 'agentActions',
  category: 'actions',
  isAsync: false,
  query(ctx: CommandQueryContext): readonly CommandItem[] {
    if (ctx.activePage === 'admin') return [];
    const activeKey = normalizeCapabilityPageKey(ctx.activePage);
    const rawQ = ctx.query.trim().toLowerCase();
    const normQ = normalize(ctx.query);
    const items: CommandItem[] = [];

    for (const manifest of STATIC_PAGE_MANIFESTS) {
      if (isForbiddenTarget(manifest.page)) continue;
      const manifestKey = normalizeCapabilityPageKey(manifest.page);
      const canonicalKey = manifest.canonicalId
        ? normalizeCapabilityPageKey(manifest.canonicalId)
        : '';
      const matchesPage =
        manifestKey === activeKey ||
        (canonicalKey !== '' && canonicalKey === activeKey) ||
        manifest.page === 'global_audio';
      if (!matchesPage) continue;

      for (const entry of manifest.commands) {
        if (!isCommandPaletteSafe(manifest, entry)) continue;
        const cmdName = extractCommandName(entry);
        const title = formatCommandLabel(cmdName, ctx.isRtl);
        const haystack = `${cmdName} ${title.toLowerCase()} ${normalize(title)} ${manifest.page}`;
        if (rawQ && !haystack.includes(rawQ) && !(normQ && haystack.includes(normQ))) {
          continue;
        }
        items.push({
          id: `action:${manifest.page}:${cmdName}`,
          category: 'actions',
          title,
          subtitle:
            manifest.page === 'global_audio'
              ? ctx.isRtl
                ? 'المشغل الصوتي العام'
                : 'Global Audio'
              : ctx.isRtl
                ? 'أمر الصفحة الحالية'
                : 'Current Page Action',
          score: rawQ ? 72 : 52,
          commandPage: manifest.page,
          commandName: cmdName,
          badge: ctx.isRtl ? 'أمر' : 'Action',
        });
      }
    }

    return items.slice(0, 8);
  },
};
