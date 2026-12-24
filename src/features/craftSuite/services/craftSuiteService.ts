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

const PROBE_CACHE_TTL_MS = 60_000;
const probeCache = new Map<string, { status: CraftAppStatus; expiresAt: number }>();

export async function probeCraftApp(
  craftSlug: CraftEngineSlug,
  signal?: AbortSignal,
): Promise<CraftAppStatus> {
  const now = Date.now();
  const cached = probeCache.get(craftSlug);
  if (cached && cached.expiresAt > now) {
    return cached.status;
  }

  const url = `${WORKER_STUDIO_BASE}/craft-assets/${encodeURIComponent(craftSlug)}/index.html`;
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
      signal,
    });
    if (res.ok) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      const status: CraftAppStatus = ct.includes('application/json') ? 'not_synced' : 'ready';
      if (status === 'ready') {
        probeCache.set(craftSlug, { status, expiresAt: Date.now() + PROBE_CACHE_TTL_MS });
      }
      return status;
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
