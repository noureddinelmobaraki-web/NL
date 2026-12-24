/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { getRecentPages } from '../../../core/navigationHistoryStack';
import {
  getNodeForPage,
  type RouteCapabilityNode,
} from '../../../core/routeCapabilityGraph';
import { normalize } from '../../music/utils/search';
import type { CommandItem, CommandProvider, CommandQueryContext } from './types';

function mapNodeLiquidMode(
  mode: RouteCapabilityNode['liquidGlassMode'],
): CommandItem['liquidGlassMode'] {
  if (mode === 'books' || mode === 'audiobooks') return mode;
  if (mode === 'albums') return 'sun';
  if (mode === 'videos') return 'video';
  return undefined;
}

export const recentProvider: CommandProvider = {
  id: 'recent',
  category: 'recent',
  isAsync: false,
  query(ctx: CommandQueryContext): readonly CommandItem[] {
    const recents = getRecentPages(6);
    if (recents.length === 0) return [];

    const rawQ = ctx.query.trim().toLowerCase();
    const normQ = normalize(ctx.query);
    const items: CommandItem[] = [];

    for (let i = 0; i < recents.length; i += 1) {
      const entry = recents[i];
      if (entry.page === 'admin' || entry.page === ctx.activePage) continue;
      const node = getNodeForPage(entry.page, {
        cinemaTab: entry.cinemaTab,
      });
      const route = entry.url || node?.route || `/${entry.page}`;
      const title = ctx.isRtl
        ? node?.titleAr || entry.page
        : node?.titleEn || entry.page;

      const haystack = `${title.toLowerCase()} ${normalize(title)} ${route.toLowerCase()}`;
      if (rawQ && !haystack.includes(rawQ) && !(normQ && haystack.includes(normQ))) {
        continue;
      }

      items.push({
        id: `recent:${entry.page}:${entry.cinemaTab ?? 'default'}:${route}`,
        category: 'recent',
        title,
        subtitle: route,
        score: rawQ ? 68 - i : 92 - i,
        targetPage: entry.page,
        cinemaTab: entry.cinemaTab,
        liquidGlassMode: mapNodeLiquidMode(node?.liquidGlassMode),
        targetRoute: route,
        badge: ctx.isRtl ? 'مؤخراً' : 'Recent',
      });
    }

    return items;
  },
};
