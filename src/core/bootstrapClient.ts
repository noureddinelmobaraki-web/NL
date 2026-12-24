/**
 * Layer L2 unified client bootstrap and single-flight public bootstrap fetcher.
 * Coordinates synchronous glass-tier initialization, optional idle maintenance,
 * and deduplicated /api/public/bootstrap hydration with graceful fallback.
 */

import { initGlassTier } from './glassTier';
import { clearExpiredHandoffs } from './intentHandoffBus';
import { isAutomatedEnv } from '../utils/env';
import { getNetworkPolicy } from '../utils/networkPolicy';
import { WORKER_STUDIO_BASE } from '../config/studioWorker';

export interface PublicBootstrapPayload {
  readonly ok: true;
  readonly settings: Record<string, unknown> | null;
  readonly backgrounds: Record<string, unknown>;
  readonly fetchedAt: number;
}

export interface BootstrapClientOptions {
  readonly prefetchBootstrap?: boolean;
  readonly onIdleCleanup?: () => void;
}

const BOOTSTRAP_CACHE_TTL_MS = 10 * 60 * 1000;

let bootstrapped = false;
let cachedPayload: PublicBootstrapPayload | null = null;
let inflight: Promise<PublicBootstrapPayload | null> | null = null;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isEdgePublicProxyEnabled(): boolean {
  try {
    return import.meta.env.VITE_ENABLE_EDGE_PUBLIC_PROXY === 'true';
  } catch {
    return false;
  }
}

function isTestMode(): boolean {
  try {
    return import.meta.env.MODE === 'test';
  } catch {
    return false;
  }
}

function raceWithSignal<T>(
  promise: Promise<T>,
  signal?: AbortSignal,
): Promise<T | null> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.resolve(null);
  }
  return new Promise<T | null>((resolve, reject) => {
    const onAbort = (): void => {
      resolve(null);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

async function runBootstrapFetch(): Promise<PublicBootstrapPayload | null> {
  const base = WORKER_STUDIO_BASE.replace(/\/+$/, '');
  const url = `${base}/api/public/bootstrap`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return null;
    }
    const raw: unknown = await res.json().catch(() => null);
    if (!isPlainObject(raw) || raw.ok !== true) {
      return null;
    }
    const settings = isPlainObject(raw.settings) ? raw.settings : null;
    const backgrounds = isPlainObject(raw.backgrounds) ? raw.backgrounds : {};
    const payload: PublicBootstrapPayload = {
      ok: true,
      settings,
      backgrounds,
      fetchedAt: Date.now(),
    };
    cachedPayload = payload;
    return payload;
  } catch {
    return null;
  }
}

export function isClientBootstrapped(): boolean {
  return bootstrapped;
}

export async function fetchPublicBootstrap(options?: {
  force?: boolean;
  signal?: AbortSignal;
}): Promise<PublicBootstrapPayload | null> {
  if (!isEdgePublicProxyEnabled() || isTestMode()) {
    return null;
  }
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return null;
  }
  if (options?.signal?.aborted) {
    return null;
  }

  const now = Date.now();
  if (
    !options?.force &&
    cachedPayload &&
    now - cachedPayload.fetchedAt < BOOTSTRAP_CACHE_TTL_MS
  ) {
    return cachedPayload;
  }

  const policy = getNetworkPolicy();
  if (!policy.online || policy.saveData) {
    return null;
  }

  if (!inflight) {
    inflight = runBootstrapFetch().finally(() => {
      inflight = null;
    });
  }

  return raceWithSignal(inflight, options?.signal);
}

export function bootstrapClient(options?: BootstrapClientOptions): () => void {
  const disposeGlassTier = initGlassTier();
  let idleHandle: number | null = null;
  let usedIdleCallback = false;

  if (!bootstrapped) {
    bootstrapped = true;

    if (options?.prefetchBootstrap === true) {
      void fetchPublicBootstrap();
    }

    if (typeof window !== 'undefined' && !isAutomatedEnv()) {
      const runCleanup = (): void => {
        clearExpiredHandoffs();
        options?.onIdleCleanup?.();
      };
      if (typeof window.requestIdleCallback === 'function') {
        usedIdleCallback = true;
        idleHandle = window.requestIdleCallback(() => {
          idleHandle = null;
          runCleanup();
        });
      } else {
        idleHandle = window.setTimeout(() => {
          idleHandle = null;
          runCleanup();
        }, 2000);
      }
    }
  }

  return () => {
    disposeGlassTier();
    if (idleHandle !== null && typeof window !== 'undefined') {
      if (usedIdleCallback && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      } else {
        window.clearTimeout(idleHandle);
      }
      idleHandle = null;
    }
    bootstrapped = false;
  };
}
