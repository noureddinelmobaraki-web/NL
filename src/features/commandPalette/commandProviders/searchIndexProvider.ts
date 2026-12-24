/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import type { PageId } from '../../../context/navigationController';
import { runSearch, type SearchRecord } from '../../search/searchEngine';
import type { CommandItem, CommandProvider, CommandQueryContext } from './types';

export interface ResolvedSearchRoute {
  readonly page: PageId;
  readonly route: string;
  readonly itemId?: string;
}

export function resolveSearchItemRoute(record: SearchRecord): ResolvedSearchRoute {
  if (record.t === 'game') {
    return { page: 'games', route: record.link || '/games', itemId: record.id };
  }
  if (record.t === 'video') {
    return { page: 'cinema', route: record.link || '/movies', itemId: record.id };
  }
  return { page: 'music', route: record.link || '/music', itemId: record.id };
}

function getRecordBadge(t: SearchRecord['t'], isRtl: boolean): string {
  switch (t) {
    case 'song':
      return isRtl ? 'أغنية' : 'Song';
    case 'library':
      return isRtl ? 'مكتبة' : 'Library';
    case 'video':
      return isRtl ? 'فيديو' : 'Video';
    case 'game':
      return isRtl ? 'لعبة' : 'Game';
    default:
      return isRtl ? 'محتوى' : 'Item';
  }
}

export const searchIndexProvider: CommandProvider = {
  id: 'searchIndex',
  category: 'content',
  isAsync: true,
  timeoutMs: 1200,
  async query(ctx: CommandQueryContext): Promise<readonly CommandItem[]> {
    const trimmed = ctx.query.trim();
    if (trimmed.length < 2) return [];
    const records = await runSearch(trimmed, 16);
    if (ctx.signal?.aborted) return [];
    return records.map((rec, idx) => {
      const resolved = resolveSearchItemRoute(rec);
      return {
        id: `search:${rec.t}:${rec.id}`,
        category: 'content' as const,
        title: rec.title,
        subtitle: rec.artist || undefined,
        score: Math.max(40, 78 - idx),
        targetPage: resolved.page,
        targetRoute: resolved.route,
        itemId: resolved.itemId,
        badge: getRecordBadge(rec.t, ctx.isRtl),
      };
    });
  },
};
