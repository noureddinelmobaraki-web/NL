/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { agentActionsProvider } from './agentActionsProvider';
import { handoffActionsProvider } from './handoffActionsProvider';
import { recentProvider } from './recentProvider';
import { routesProvider } from './routesProvider';
import { searchIndexProvider } from './searchIndexProvider';
import type { CommandItem, CommandProvider, CommandQueryContext } from './types';

export type { CommandCategory, CommandItem, CommandProvider, CommandQueryContext } from './types';
export { routesProvider, matchRoutes } from './routesProvider';
export { searchIndexProvider, resolveSearchItemRoute } from './searchIndexProvider';
export { handoffActionsProvider } from './handoffActionsProvider';
export { recentProvider } from './recentProvider';
export { agentActionsProvider, isCommandPaletteSafe } from './agentActionsProvider';

export const DEFAULT_COMMAND_PROVIDERS: readonly CommandProvider[] = [
  recentProvider,
  routesProvider,
  handoffActionsProvider,
  agentActionsProvider,
  searchIndexProvider,
];

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

export async function queryCommandProviders(
  ctx: CommandQueryContext,
  providers: readonly CommandProvider[] = DEFAULT_COMMAND_PROVIDERS,
): Promise<CommandItem[]> {
  const settled = await Promise.all(
    providers.map(async (provider) => {
      try {
        const out = provider.query(ctx);
        if (out instanceof Promise) {
          return await withTimeout(out, provider.timeoutMs ?? 1200, [] as readonly CommandItem[]);
        }
        return out;
      } catch {
        return [] as readonly CommandItem[];
      }
    }),
  );

  if (ctx.signal?.aborted) return [];

  const deduped = new Map<string, CommandItem>();
  for (const batch of settled) {
    for (const item of batch) {
      const prev = deduped.get(item.id);
      if (!prev || item.score > prev.score) {
        deduped.set(item.id, item);
      }
    }
  }

  return Array.from(deduped.values()).sort((a, b) => b.score - a.score);
}
