/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

/**
 * Layer L1 unified cross-tool handoff bus.
 * Replaces scattered module-level handoff stores with TTL eviction, returnTo
 * navigation metadata, Blob lifecycle integration, and React StrictMode safety.
 */

import type { CinemaTab, PageId } from '../context/navigationController';
import type { MediaKind } from './routeCapabilityGraph';
import {
  DEFAULT_BLOB_TTL_MS,
  getHandoffBlob,
  pruneExpiredBlobs,
  putHandoffBlob,
  releaseHandoffBlob,
} from './handoffBlobStore';

export type HandoffChannel =
  | 'sub'
  | 'bgRe'
  | 'editorialCover'
  | 'designImage'
  | 'voiceCloning'
  | 'audioLab'
  | 'aiVideo'
  | 'aiImages'
  | 'photoLab'
  | 'aiStyleLab'
  | 'aiMusic'
  | 'vocalRemover'
  | 'txtToAudio'
  | 'converter'
  | 'craftSuite'
  | 'deepLink'
  | (string & {});

export interface HandoffReturnTo {
  readonly page: PageId;
  readonly cinemaTab?: CinemaTab;
  readonly liquidGlassMode?: string;
  readonly artTab?: string;
  readonly label?: string;
}

export interface HandoffEnvelope<TPayload = unknown> {
  readonly id: string;
  readonly channel: HandoffChannel;
  readonly kind?: MediaKind;
  readonly payload: TPayload;
  readonly blobId?: string;
  readonly sourcePage?: PageId | string;
  readonly returnTo?: HandoffReturnTo;
  readonly createdAt: number;
  readonly expiresAt: number;
}

export interface StageHandoffOptions {
  readonly kind?: MediaKind;
  readonly blob?: Blob;
  readonly blobName?: string;
  readonly spillLargeToIdb?: boolean;
  readonly sourcePage?: PageId | string;
  readonly returnTo?: HandoffReturnTo;
  readonly ttlMs?: number;
}

export type HandoffListener = (envelope: HandoffEnvelope) => void;

const DEFAULT_HANDOFF_TTL_MS = DEFAULT_BLOB_TTL_MS;
const STRICT_MODE_GRACE_MS = 250;

const slots = new Map<HandoffChannel, HandoffEnvelope>();
const listeners = new Map<HandoffChannel, Set<HandoffListener>>();
const globalListeners = new Set<HandoffListener>();
const strictModeReplayCache = new Map<
  HandoffChannel,
  { envelope: HandoffEnvelope; consumerId: string; expiresAt: number }
>();

let envelopeSeq = 0;

function nowMs(): number {
  return Date.now();
}

function nextEnvelopeId(): string {
  envelopeSeq += 1;
  return `ih_${nowMs().toString(36)}_${envelopeSeq.toString(36)}`;
}

function disposeSlot(channel: HandoffChannel, releaseBlob: boolean): void {
  const existing = slots.get(channel);
  if (!existing) return;
  slots.delete(channel);
  if (releaseBlob && existing.blobId) {
    releaseHandoffBlob(existing.blobId);
  }
}

export function stageHandoff<TPayload>(
  channel: HandoffChannel,
  payload: TPayload,
  options?: StageHandoffOptions,
): HandoffEnvelope<TPayload> {
  clearExpiredHandoffs();
  disposeSlot(channel, true);
  strictModeReplayCache.delete(channel);

  const createdAt = nowMs();
  const ttlMs = Math.max(1000, options?.ttlMs ?? DEFAULT_HANDOFF_TTL_MS);

  let blobId: string | undefined;
  if (options?.blob) {
    const meta = putHandoffBlob(options.blob, {
      name: options.blobName,
      ttlMs,
      spillLargeToIdb: options.spillLargeToIdb,
    });
    blobId = meta.id;
  }

  const envelope: HandoffEnvelope<TPayload> = {
    id: nextEnvelopeId(),
    channel,
    kind: options?.kind,
    payload,
    blobId,
    sourcePage: options?.sourcePage,
    returnTo: options?.returnTo,
    createdAt,
    expiresAt: createdAt + ttlMs,
  };

  slots.set(channel, envelope);

  const channelListeners = listeners.get(channel);
  if (channelListeners) {
    for (const listener of Array.from(channelListeners)) {
      try {
        listener(envelope);
      } catch {
        // isolate subscriber errors
      }
    }
  }
  for (const listener of Array.from(globalListeners)) {
    try {
      listener(envelope);
    } catch {
      // isolate subscriber errors
    }
  }

  return envelope;
}

export function peekHandoff<TPayload = unknown>(
  channel: HandoffChannel,
): HandoffEnvelope<TPayload> | null {
  const existing = slots.get(channel);
  if (!existing) return null;
  if (existing.expiresAt <= nowMs()) {
    disposeSlot(channel, true);
    return null;
  }
  return existing as HandoffEnvelope<TPayload>;
}

/**
 * Synchronous single-consume read.
 * When `consumerId` is supplied (React StrictMode-safe mount effect), a second
 * call with the same `consumerId` within 250ms receives the same envelope so
 * StrictMode double-mount effects never drop a handoff.
 * When `consumerId` is omitted (e.g. legacy shims & unit tests), a second
 * immediate call strictly returns `null`.
 */
export function consumeHandoff<TPayload = unknown>(
  channel: HandoffChannel,
  options?: { consumerId?: string },
): HandoffEnvelope<TPayload> | null {
  const now = nowMs();
  const consumerId = options?.consumerId;

  if (consumerId) {
    const replay = strictModeReplayCache.get(channel);
    if (replay) {
      if (replay.expiresAt > now && replay.consumerId === consumerId) {
        return replay.envelope as HandoffEnvelope<TPayload>;
      }
      strictModeReplayCache.delete(channel);
    }
  }

  const existing = slots.get(channel);
  if (!existing) return null;
  if (existing.expiresAt <= now) {
    disposeSlot(channel, true);
    return null;
  }

  slots.delete(channel);
  if (consumerId) {
    strictModeReplayCache.set(channel, {
      envelope: existing,
      consumerId,
      expiresAt: now + STRICT_MODE_GRACE_MS,
    });
  }
  return existing as HandoffEnvelope<TPayload>;
}

export function getEnvelopeBlob(envelope: HandoffEnvelope | null | undefined): Blob | null {
  if (!envelope?.blobId) return null;
  return getHandoffBlob(envelope.blobId);
}

export function subscribeHandoff(
  channelOrListener: HandoffChannel | HandoffListener,
  maybeListener?: HandoffListener,
): () => void {
  if (typeof channelOrListener === 'function') {
    globalListeners.add(channelOrListener);
    return () => {
      globalListeners.delete(channelOrListener);
    };
  }
  const listener = maybeListener;
  if (!listener) return () => undefined;
  let set = listeners.get(channelOrListener);
  if (!set) {
    set = new Set<HandoffListener>();
    listeners.set(channelOrListener, set);
  }
  set.add(listener);
  return () => {
    const current = listeners.get(channelOrListener);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      listeners.delete(channelOrListener);
    }
  };
}

export function clearExpiredHandoffs(now: number = nowMs()): number {
  let cleared = 0;
  for (const [channel, env] of Array.from(slots.entries())) {
    if (env.expiresAt <= now) {
      disposeSlot(channel, true);
      cleared += 1;
    }
  }
  for (const [channel, replay] of Array.from(strictModeReplayCache.entries())) {
    if (replay.expiresAt <= now) {
      strictModeReplayCache.delete(channel);
    }
  }
  pruneExpiredBlobs(now);
  return cleared;
}

export function clearAllHandoffs(): void {
  for (const channel of Array.from(slots.keys())) {
    disposeSlot(channel, true);
  }
  strictModeReplayCache.clear();
}
