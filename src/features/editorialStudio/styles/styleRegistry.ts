import type { StyleId, StyleRendererPlugin } from '../types/editorial.types';

const registry = new Map<StyleId, StyleRendererPlugin>();
const registrationOrder: StyleId[] = [];

export function registerStyle(plugin: StyleRendererPlugin): void {
  if (!registry.has(plugin.id)) {
    registrationOrder.push(plugin.id);
  }
  registry.set(plugin.id, plugin);
}

export function getStyle(id: StyleId): StyleRendererPlugin | undefined {
  return registry.get(id);
}

export function listStyles(): StyleRendererPlugin[] {
  return registrationOrder
    .map((id) => registry.get(id))
    .filter((p): p is StyleRendererPlugin => Boolean(p));
}

export function disposeAllStyleCaches(runtimeCache: Map<string, unknown>): void {
  for (const plugin of registry.values()) {
    try {
      plugin.dispose?.(runtimeCache);
    } catch {
      // ignore disposal errors
    }
  }
  for (const val of runtimeCache.values()) {
    if (val && typeof val === 'object' && 'dispose' in val && typeof (val as { dispose?: unknown }).dispose === 'function') {
      try {
        (val as { dispose: () => void }).dispose();
      } catch {
        // ignore disposal errors
      }
    }
  }
  runtimeCache.clear();
}
