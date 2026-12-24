/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import {
  ROUTE_CAPABILITY_NODES,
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

function scoreNode(node: RouteCapabilityNode, rawQ: string, normQ: string): number {
  if (!rawQ) return 50;
  const titleEn = node.titleEn.toLowerCase();
  const titleAr = normalize(node.titleAr);
  const route = node.route.toLowerCase();
  const aliases = node.aliases.map((a) => `${a.toLowerCase()} ${normalize(a)}`);

  if (titleEn === rawQ || titleAr === normQ || route === rawQ || route === `/${rawQ}`) {
    return 100;
  }
  if (titleEn.startsWith(rawQ) || (normQ && titleAr.startsWith(normQ))) {
    return 88;
  }
  if (aliases.some((a) => a.includes(rawQ) || (normQ && a.includes(normQ)))) {
    return 80;
  }
  const haystack = `${titleEn} ${titleAr} ${node.hintEn.toLowerCase()} ${normalize(node.hintAr)} ${route}`;
  if (haystack.includes(rawQ) || (normQ && haystack.includes(normQ))) {
    return 70;
  }
  return 0;
}

export function matchRoutes(query: string, isRtl = true, limit = 16): CommandItem[] {
  const rawQ = query.trim().toLowerCase();
  const normQ = normalize(query);
  const scored: CommandItem[] = [];

  for (const node of ROUTE_CAPABILITY_NODES) {
    if (node.isVirtual || node.page === 'virtual' || (node.page as string) === 'admin') {
      continue;
    }
    const score = scoreNode(node, rawQ, normQ);
    if (score <= 0) continue;
    scored.push({
      id: `route:${node.id}`,
      category: 'routes',
      title: isRtl ? node.titleAr : node.titleEn,
      subtitle: isRtl ? `${node.titleEn} - ${node.hintAr}` : node.hintEn,
      keywords: node.aliases,
      score,
      targetPage: node.page,
      cinemaTab: node.cinemaTab,
      liquidGlassMode: mapNodeLiquidMode(node.liquidGlassMode),
      targetRoute: node.route,
      badge: node.isCraftSuite ? (isRtl ? 'مختبر' : 'Lab') : undefined,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export const routesProvider: CommandProvider = {
  id: 'routes',
  category: 'routes',
  isAsync: false,
  query(ctx: CommandQueryContext): readonly CommandItem[] {
    return matchRoutes(ctx.query, ctx.isRtl, ctx.query.trim() ? 18 : 10);
  },
};
