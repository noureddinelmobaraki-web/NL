/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared Admin-Only Cloud Runner Pre-Warm Standby Client (`/api/cloud-runner/warm*`).
 * Never auto-triggered on page load; strictly invoked by explicit Admin click and
 * persisted across `/converter` and `/sub` via `sessionStorage`.
 */

import { WORKER_STUDIO_BASE } from '../features/sub/audioChunker';

export type CloudWarmState =
  | 'idle'
  | 'warming'
  | 'ready'
  | 'busy'
  | 'stopped'
  | 'expired'
  | 'failed';

export interface CloudWarmSession {
  warmId: string;
  state: CloudWarmState;
  expiresAt: string;
  stage?: string;
}

export interface CloudWarmStatusResponse {
  ok: boolean;
  warmId: string;
  state: CloudWarmState;
  stage?: string;
  expiresAt?: string | null;
  remainingSeconds?: number;
  assignedJobId?: string | null;
  updatedAt?: string | null;
}

const SESSION_KEY = 'nl_admin_cloud_warm_slot_v1';
const WARM_EVENT_NAME = 'nl-cloud-warm-change';

function notifyWarmListeners(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WARM_EVENT_NAME));
  }
}

export function subscribeWarmSession(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(WARM_EVENT_NAME, cb);
  return () => window.removeEventListener(WARM_EVENT_NAME, cb);
}

export function readStoredWarmSession(): CloudWarmSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudWarmSession>;
    if (!parsed || typeof parsed.warmId !== 'string' || !parsed.warmId) return null;
    const expMs = parsed.expiresAt ? Date.parse(parsed.expiresAt) : 0;
    if (expMs && Number.isFinite(expMs) && Date.now() >= expMs) {
      window.sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return {
      warmId: parsed.warmId,
      state: (parsed.state as CloudWarmState) || 'warming',
      expiresAt: parsed.expiresAt || new Date(Date.now() + 600_000).toISOString(),
      stage: parsed.stage,
    };
  } catch {
    return null;
  }
}

export function saveStoredWarmSession(session: CloudWarmSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    notifyWarmListeners();
  } catch {
    // ignore storage quota errors
  }
}

export function clearWarmSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
    notifyWarmListeners();
  } catch {
    // ignore
  }
}

/**
 * Returns the active `warmId` ONLY when a warm standby slot is `ready` and unexpired.
 */
export function getReadyWarmId(): string | null {
  const session = readStoredWarmSession();
  if (!session || session.state !== 'ready') return null;
  const expMs = Date.parse(session.expiresAt);
  if (Number.isFinite(expMs) && Date.now() >= expMs) {
    clearWarmSession();
    return null;
  }
  return session.warmId;
}

export async function startCloudRunnerWarm(ttlSeconds = 600): Promise<CloudWarmStatusResponse> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/api/cloud-runner/warm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ ttlSeconds }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new Error(
      errBody?.error === 'cloud_warm_not_configured'
        ? 'وضع التجهيز المسبق غير مفعّل على الخادم.'
        : `تعذر تشغيل وضع الاستعداد السحابي (رمز ${res.status}).`,
    );
  }

  const data = (await res.json()) as CloudWarmStatusResponse;
  if (data?.ok && data.warmId) {
    saveStoredWarmSession({
      warmId: data.warmId,
      state: data.state || 'warming',
      expiresAt: data.expiresAt || new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      stage: data.stage,
    });
  }
  return data;
}

export async function fetchCloudRunnerWarmStatus(warmId: string): Promise<CloudWarmStatusResponse> {
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/api/cloud-runner/warm/${encodeURIComponent(warmId)}?t=${Date.now()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    },
  );
  if (!res.ok) {
    throw new Error(`تعذر فحص حالة الاستعداد السحابي (رمز ${res.status}).`);
  }
  const data = (await res.json()) as CloudWarmStatusResponse;
  if (data.state === 'expired' || data.state === 'stopped' || data.state === 'failed') {
    clearWarmSession();
  } else if (data.warmId) {
    saveStoredWarmSession({
      warmId: data.warmId,
      state: data.state,
      expiresAt: data.expiresAt || new Date(Date.now() + 60_000).toISOString(),
      stage: data.stage,
    });
  }
  return data;
}

export async function stopCloudRunnerWarm(warmId: string): Promise<void> {
  try {
    await fetch(`${WORKER_STUDIO_BASE}/api/cloud-runner/warm/${encodeURIComponent(warmId)}/stop`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
  } finally {
    clearWarmSession();
  }
}
