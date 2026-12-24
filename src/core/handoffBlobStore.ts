/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

/**
 * Layer L0 transient Blob/File store for cross-tool handoffs.
 * Zero internal src/ imports. Supports reference counting, TTL eviction,
 * Safari-safe deferred URL.revokeObjectURL, and optional IndexedDB spill above 5 MB.
 */

export const DEFAULT_BLOB_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_MEMORY_BLOB_BYTES = 5 * 1024 * 1024; // 5 MB spill threshold
export const MAX_TOTAL_MEMORY_BYTES = 40 * 1024 * 1024; // 40 MB in-memory cap
export const SAFARI_REVOKE_DELAY_MS = 1500;

const IDB_NAME = 'nl_handoff_blobs_v1';
const IDB_STORE = 'blobs';

export interface HandoffBlobMeta {
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly createdAt: number;
  readonly expiresAt: number;
  readonly spilledToIdb: boolean;
}

interface StoredBlobEntry {
  id: string;
  blob: Blob | null;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
  expiresAt: number;
  refCount: number;
  objectUrl: string | null;
  spilledToIdb: boolean;
}

const entries = new Map<string, StoredBlobEntry>();
let totalMemoryBytes = 0;
let seq = 0;

function nowMs(): number {
  return Date.now();
}

function nextBlobId(): string {
  seq += 1;
  return `hb_${nowMs().toString(36)}_${seq.toString(36)}`;
}

/**
 * Defer URL.revokeObjectURL by 1500ms so iOS Safari/WebKit finishes reading
 * the blob before the object URL is invalidated.
 */
export function revokeObjectUrlDeferred(
  url: string | null | undefined,
  delayMs: number = SAFARI_REVOKE_DELAY_MS,
): void {
  if (!url || typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
    return;
  }
  if (typeof window === 'undefined' || delayMs <= 0) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
    return;
  }
  window.setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, delayMs);
}

function openBlobDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutBlob(id: string, blob: Blob): Promise<boolean> {
  const db = await openBlobDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, id);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbGetBlob(id: string): Promise<Blob | null> {
  const db = await openBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        const result = req.result instanceof Blob ? req.result : null;
        db.close();
        resolve(result);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbDeleteBlob(id: string): Promise<void> {
  const db = await openBlobDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function disposeEntry(entry: StoredBlobEntry): void {
  entries.delete(entry.id);
  if (entry.blob) {
    totalMemoryBytes = Math.max(0, totalMemoryBytes - entry.size);
    entry.blob = null;
  }
  if (entry.objectUrl) {
    revokeObjectUrlDeferred(entry.objectUrl);
    entry.objectUrl = null;
  }
  if (entry.spilledToIdb) {
    void idbDeleteBlob(entry.id);
  }
}

function evictOldestIfOverBudget(): void {
  if (totalMemoryBytes <= MAX_TOTAL_MEMORY_BYTES) return;
  const sorted = Array.from(entries.values())
    .filter((e) => e.blob !== null)
    .sort((a, b) => a.createdAt - b.createdAt);
  for (const item of sorted) {
    if (totalMemoryBytes <= MAX_TOTAL_MEMORY_BYTES) break;
    disposeEntry(item);
  }
}

export function putHandoffBlob(
  blob: Blob,
  options?: { name?: string; ttlMs?: number; spillLargeToIdb?: boolean },
): HandoffBlobMeta {
  pruneExpiredBlobs();
  const id = nextBlobId();
  const createdAt = nowMs();
  const ttlMs = Math.max(1000, options?.ttlMs ?? DEFAULT_BLOB_TTL_MS);
  const name =
    options?.name ||
    (typeof File !== 'undefined' && blob instanceof File ? blob.name : `handoff_${id}`);
  const mimeType = blob.type || 'application/octet-stream';
  const size = blob.size;

  const entry: StoredBlobEntry = {
    id,
    blob,
    name,
    mimeType,
    size,
    createdAt,
    expiresAt: createdAt + ttlMs,
    refCount: 1,
    objectUrl: null,
    spilledToIdb: false,
  };

  entries.set(id, entry);
  totalMemoryBytes += size;
  evictOldestIfOverBudget();

  if (options?.spillLargeToIdb && size > MAX_MEMORY_BLOB_BYTES) {
    void idbPutBlob(id, blob).then((stored) => {
      const current = entries.get(id);
      if (stored && current && current.blob) {
        current.spilledToIdb = true;
        totalMemoryBytes = Math.max(0, totalMemoryBytes - current.size);
        current.blob = null;
      }
    });
  }

  return {
    id,
    name,
    mimeType,
    size,
    createdAt,
    expiresAt: entry.expiresAt,
    spilledToIdb: entry.spilledToIdb,
  };
}

export function getHandoffBlob(id: string): Blob | null {
  const entry = entries.get(id);
  if (!entry) return null;
  if (entry.expiresAt <= nowMs()) {
    disposeEntry(entry);
    return null;
  }
  return entry.blob;
}

export async function getHandoffBlobAsync(id: string): Promise<Blob | null> {
  const entry = entries.get(id);
  if (!entry) return null;
  if (entry.expiresAt <= nowMs()) {
    disposeEntry(entry);
    return null;
  }
  if (entry.blob) return entry.blob;
  if (entry.spilledToIdb) {
    return idbGetBlob(id);
  }
  return null;
}

export function getHandoffBlobObjectUrl(id: string): string | null {
  const entry = entries.get(id);
  if (!entry || entry.expiresAt <= nowMs()) {
    if (entry) disposeEntry(entry);
    return null;
  }
  if (entry.objectUrl) return entry.objectUrl;
  if (!entry.blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  entry.objectUrl = URL.createObjectURL(entry.blob);
  return entry.objectUrl;
}

export function retainHandoffBlob(id: string): boolean {
  const entry = entries.get(id);
  if (!entry || entry.expiresAt <= nowMs()) {
    if (entry) disposeEntry(entry);
    return false;
  }
  entry.refCount += 1;
  return true;
}

export function takeHandoffBlob(id: string): Blob | null {
  const entry = entries.get(id);
  if (!entry) return null;
  const expired = entry.expiresAt <= nowMs();
  const blob = expired ? null : entry.blob;
  disposeEntry(entry);
  return blob;
}

export function releaseHandoffBlob(id: string): void {
  const entry = entries.get(id);
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    disposeEntry(entry);
  }
}

export function pruneExpiredBlobs(now: number = nowMs()): number {
  let pruned = 0;
  for (const entry of Array.from(entries.values())) {
    if (entry.expiresAt <= now) {
      disposeEntry(entry);
      pruned += 1;
    }
  }
  return pruned;
}

export function clearAllHandoffBlobs(): void {
  for (const entry of Array.from(entries.values())) {
    disposeEntry(entry);
  }
  totalMemoryBytes = 0;
}
