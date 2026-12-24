/**
 * Layer L0 network capability and bandwidth policy.
 * Zero internal imports from src/; SSR-safe and Safari/iOS-safe.
 */

export type NetworkEffectiveType = 'slow-2g' | '2g' | '3g' | '4g';
export type NetworkQuality = 'offline' | 'slow' | 'medium' | 'fast' | 'unknown';
export type NetworkTier = 'offline' | 'constrained' | 'standard' | 'high';

export interface NetworkConnectionLike {
  readonly effectiveType?: string;
  readonly saveData?: boolean;
  readonly downlink?: number;
  readonly rtt?: number;
  readonly addEventListener?: (type: 'change', listener: () => void) => void;
  readonly removeEventListener?: (type: 'change', listener: () => void) => void;
}

export interface NavigatorLike {
  readonly onLine?: boolean;
  readonly hardwareConcurrency?: number;
  readonly connection?: NetworkConnectionLike;
  readonly mozConnection?: NetworkConnectionLike;
  readonly webkitConnection?: NetworkConnectionLike;
}

export interface NetworkPolicy {
  readonly online: boolean;
  readonly saveData: boolean;
  readonly effectiveType: NetworkEffectiveType | 'unknown';
  readonly downlink: number | null;
  readonly rtt: number | null;
  readonly quality: NetworkQuality;
  readonly tier: NetworkTier;
  readonly isSlow: boolean;
  readonly canPrefetch: boolean;
  readonly maxPrefetchConcurrency: number;
  readonly canAutoplayVideo: boolean;
  readonly canRunMobileSuperCache: boolean;
}

const OFFLINE_POLICY: NetworkPolicy = Object.freeze({
  online: false,
  saveData: false,
  effectiveType: 'unknown',
  downlink: null,
  rtt: null,
  quality: 'offline',
  tier: 'offline',
  isSlow: false,
  canPrefetch: false,
  maxPrefetchConcurrency: 0,
  canAutoplayVideo: false,
  canRunMobileSuperCache: false,
});

function getNavigatorSafe(override?: NavigatorLike | null): NavigatorLike | null {
  if (override !== undefined) {
    return override;
  }
  if (typeof navigator === 'undefined') {
    return null;
  }
  return navigator as unknown as NavigatorLike;
}

function getConnection(nav: NavigatorLike | null): NetworkConnectionLike | null {
  if (!nav) {
    return null;
  }
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection ?? null;
}

function normalizeEffectiveType(raw?: string): NetworkEffectiveType | 'unknown' {
  if (raw === 'slow-2g' || raw === '2g' || raw === '3g' || raw === '4g') {
    return raw;
  }
  return 'unknown';
}

function prefersReducedMotionSafe(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function getNetworkPolicy(navOverride?: NavigatorLike | null): NetworkPolicy {
  const nav = getNavigatorSafe(navOverride);
  if (!nav) {
    return OFFLINE_POLICY;
  }

  const online = nav.onLine !== false;
  const conn = getConnection(nav);
  const saveData = conn?.saveData === true;
  const effectiveType = normalizeEffectiveType(conn?.effectiveType);
  const downlink =
    typeof conn?.downlink === 'number' && Number.isFinite(conn.downlink) ? conn.downlink : null;
  const rtt = typeof conn?.rtt === 'number' && Number.isFinite(conn.rtt) ? conn.rtt : null;

  const isSlow =
    effectiveType === 'slow-2g' ||
    effectiveType === '2g' ||
    (downlink !== null && downlink > 0 && downlink < 0.7) ||
    (rtt !== null && rtt >= 600);

  const isMedium =
    !isSlow &&
    (effectiveType === '3g' ||
      (downlink !== null && downlink > 0 && downlink < 2) ||
      (rtt !== null && rtt >= 250));

  let quality: NetworkQuality;
  if (!online) {
    quality = 'offline';
  } else if (isSlow) {
    quality = 'slow';
  } else if (isMedium) {
    quality = 'medium';
  } else if (
    conn &&
    (effectiveType === '4g' ||
      (downlink !== null && downlink >= 2) ||
      (rtt !== null && rtt < 250))
  ) {
    quality = 'fast';
  } else {
    quality = 'unknown';
  }

  let tier: NetworkTier;
  if (!online) {
    tier = 'offline';
  } else if (saveData || quality === 'slow') {
    tier = 'constrained';
  } else if (quality === 'medium' || quality === 'unknown') {
    tier = 'standard';
  } else {
    tier = 'high';
  }

  const hw =
    typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : null;

  let concurrency: number;
  if (!online || saveData || quality === 'slow') {
    concurrency = 0;
  } else if (quality === 'medium') {
    concurrency = 1;
  } else if (quality === 'unknown' || (hw !== null && hw <= 2)) {
    concurrency = 2;
  } else {
    concurrency = 4;
  }

  const canPrefetchFlag = concurrency > 0;
  const canAutoplayVideo = online && !saveData && !isSlow && !prefersReducedMotionSafe();
  const canRunSuperCache = online && !saveData && !isSlow && effectiveType !== '3g';

  return {
    online,
    saveData,
    effectiveType,
    downlink,
    rtt,
    quality,
    tier,
    isSlow,
    canPrefetch: canPrefetchFlag,
    maxPrefetchConcurrency: concurrency,
    canAutoplayVideo,
    canRunMobileSuperCache: canRunSuperCache,
  };
}

export function isSaveData(nav?: NavigatorLike): boolean {
  return getNetworkPolicy(nav).saveData;
}

export function isSlowConnection(nav?: NavigatorLike): boolean {
  return getNetworkPolicy(nav).isSlow;
}

export function getNetworkQuality(nav?: NavigatorLike): NetworkQuality {
  return getNetworkPolicy(nav).quality;
}

export function maxPrefetchConcurrency(nav?: NavigatorLike): number {
  return getNetworkPolicy(nav).maxPrefetchConcurrency;
}

export function canPrefetch(nav?: NavigatorLike): boolean {
  return getNetworkPolicy(nav).canPrefetch;
}

export const shouldPrefetch = canPrefetch;

export function shouldAutoplayVideo(nav?: NavigatorLike): boolean {
  return getNetworkPolicy(nav).canAutoplayVideo;
}

export function canRunMobileSuperCache(nav?: NavigatorLike): boolean {
  return getNetworkPolicy(nav).canRunMobileSuperCache;
}

export const shouldEnableSuperCache = canRunMobileSuperCache;

type PolicyListener = (policy: NetworkPolicy) => void;

const listeners = new Set<PolicyListener>();
let lastSnapshot: NetworkPolicy | null = null;
let detachDomListeners: (() => void) | null = null;

function arePoliciesEqual(a: NetworkPolicy, b: NetworkPolicy): boolean {
  return (
    a.online === b.online &&
    a.saveData === b.saveData &&
    a.effectiveType === b.effectiveType &&
    a.downlink === b.downlink &&
    a.rtt === b.rtt &&
    a.quality === b.quality &&
    a.tier === b.tier &&
    a.isSlow === b.isSlow &&
    a.canPrefetch === b.canPrefetch &&
    a.maxPrefetchConcurrency === b.maxPrefetchConcurrency &&
    a.canAutoplayVideo === b.canAutoplayVideo &&
    a.canRunMobileSuperCache === b.canRunMobileSuperCache
  );
}

function handleNetworkChange(): void {
  const next = getNetworkPolicy();
  if (lastSnapshot && arePoliciesEqual(lastSnapshot, next)) {
    return;
  }
  lastSnapshot = next;
  listeners.forEach((listener) => {
    listener(next);
  });
}

function ensureDomListeners(): void {
  if (detachDomListeners || typeof window === 'undefined') {
    return;
  }
  lastSnapshot = getNetworkPolicy();
  window.addEventListener('online', handleNetworkChange);
  window.addEventListener('offline', handleNetworkChange);

  const conn = getConnection(getNavigatorSafe());
  conn?.addEventListener?.('change', handleNetworkChange);

  detachDomListeners = () => {
    window.removeEventListener('online', handleNetworkChange);
    window.removeEventListener('offline', handleNetworkChange);
    conn?.removeEventListener?.('change', handleNetworkChange);
    detachDomListeners = null;
  };
}

export function subscribeNetworkPolicy(listener: PolicyListener): () => void {
  listeners.add(listener);
  ensureDomListeners();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && detachDomListeners) {
      detachDomListeners();
      lastSnapshot = null;
    }
  };
}
