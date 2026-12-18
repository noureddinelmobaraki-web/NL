/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Asset URL resolution and readiness probe for NL Craft Suite WASM apps
 * delivered via Cloudflare Worker (`/craft-assets/<craftSlug>/...`).
 */

import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import type { CraftEngineSlug } from '../craftSuiteRegistry';

export type CraftRendererMode = 'auto' | 'webgl' | 'cpu';

export type CraftAppStatus = 'checking' | 'ready' | 'not_synced' | 'unreachable';

export function getCraftAppIframeUrl(
  craftSlug: CraftEngineSlug,
  renderer: CraftRendererMode = 'auto',
): string {
  const base = `${WORKER_STUDIO_BASE}/craft-assets/${encodeURIComponent(craftSlug)}/index.html`;
  if (renderer === 'webgl') return `${base}?webgl`;
  if (renderer === 'cpu') return `${base}?cpu`;
  return base;
}

export async function probeCraftApp(
  craftSlug: CraftEngineSlug,
  signal?: AbortSignal,
): Promise<CraftAppStatus> {
  const url = `${WORKER_STUDIO_BASE}/craft-assets/${encodeURIComponent(craftSlug)}/index.html`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal,
    });
    if (res.ok) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html') || !ct.includes('application/json')) {
        return 'ready';
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      return data?.ok === false ? 'not_synced' : 'ready';
    }
    if (res.status === 404) {
      return 'not_synced';
    }
    return 'unreachable';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return 'unreachable';
  }
}
