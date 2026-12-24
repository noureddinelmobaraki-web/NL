/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import {
  getNodeForPage,
  getTargetsForPayload,
  type ResolveNodeOptions,
  type RouteCapabilityNode,
} from '../../../core/routeCapabilityGraph';
import { normalize } from '../../music/utils/search';
import type { CommandItem, CommandProvider, CommandQueryContext } from './types';

function mapContextModeToNodeOption(
  mode: string | undefined,
): ResolveNodeOptions['liquidGlassMode'] {
  if (mode === 'books' || mode === 'audiobooks') return mode;
  if (mode === 'sun' || mode === 'albums') return 'albums';
  if (mode === 'video' || mode === 'videos') return 'videos';
  return undefined;
}

function mapNodeLiquidMode(
  mode: RouteCapabilityNode['liquidGlassMode'],
): CommandItem['liquidGlassMode'] {
  if (mode === 'books' || mode === 'audiobooks') return mode;
  if (mode === 'albums') return 'sun';
  if (mode === 'videos') return 'video';
  return undefined;
}

export const handoffActionsProvider: CommandProvider = {
  id: 'handoffActions',
  category: 'handoff',
  isAsync: false,
  query(ctx: CommandQueryContext): readonly CommandItem[] {
    if (ctx.activePage === 'admin') return [];
    const current = getNodeForPage(ctx.activePage, {
      liquidGlassMode: mapContextModeToNodeOption(ctx.liquidGlassMode),
    });
    if (!current || current.produces.length === 0) return [];

    const rawQ = ctx.query.trim().toLowerCase();
    const normQ = normalize(ctx.query);
    const seen = new Set<string>();
    const results: CommandItem[] = [];

    for (const kind of current.produces) {
      const targets = getTargetsForPayload(kind, current.id);
      for (const target of targets) {
        if (
          target.isVirtual ||
          target.page === 'virtual' ||
          (target.page as string) === 'admin' ||
          seen.has(target.id)
        ) {
          continue;
        }
        seen.add(target.id);

        const title = ctx.isRtl
          ? `أرسل إلى ${target.titleAr}`
          : `Send to ${target.titleEn}`;
        const haystack = `${title.toLowerCase()} ${normalize(title)} ${target.titleEn.toLowerCase()} ${normalize(target.titleAr)} send handoff ارسال`;

        if (rawQ && !haystack.includes(rawQ) && !(normQ && haystack.includes(normQ))) {
          continue;
        }

        results.push({
          id: `handoff:${current.id}:${target.id}`,
          category: 'handoff',
          title,
          subtitle: ctx.isRtl ? target.hintAr : target.hintEn,
          score: rawQ ? 74 : 58,
          targetPage: target.page,
          cinemaTab: target.cinemaTab,
          liquidGlassMode: mapNodeLiquidMode(target.liquidGlassMode),
          targetRoute: target.route,
          mediaKind: kind,
          badge: ctx.isRtl ? 'نقل' : 'Send',
        });
      }
    }

    return results.slice(0, 6);
  },
};
