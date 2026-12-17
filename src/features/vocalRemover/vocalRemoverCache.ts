/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Vocal Remover Local Cache & Non-Blocking Stereo Audio Staging Compression
 * - IndexedDB `nl_vocal_remover_cache_v1` with two stores:
 *   1. `staged_sources` (keyPath: `fileHash`)
 *   2. `stem_results` (keyPath: `cacheKey`)
 * - LRU eviction capped at 5 files / 150 MB total, safely wrapped for Incognito / QuotaExceededError.
 * - Non-blocking chunked stereo 320 kbps MP3 encoding for oversized lossless WAV/FLAC files
 *   using `@breezystack/lamejs`.
 */

import { Mp3Encoder } from '@breezystack/lamejs';

const DB_NAME = 'nl_vocal_remover_cache_v1';
const DB_VERSION = 1;
const STORE_STAGED = 'staged_sources';
const STORE_STEMS = 'stem_results';
const LAST_ACTIVE_HASH_KEY = 'nl_vr_last_active_hash_v1';

const MAX_CACHED_FILES = 5;
const MAX_CACHED_BYTES = 150 * 1024 * 1024; // 150 MB

const COMPRESSED_PASSTHROUGH_LIMIT = 30 * 1024 * 1024; // 30 MB
const LOSSLESS_PASSTHROUGH_LIMIT = 15 * 1024 * 1024; // 15 MB

export interface CachedStagedSource {
  fileHash: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  compressedBlob: Blob;
  sourceToken: string;
  sourceTokenExp: number;
  vaultPath: string;
  vaultItemId: string;
  lossless: boolean;
  wasCompressed: boolean;
  updatedAt: number;
}

export interface CachedStemEntry {
  id: string;
  label: string;
  labelAr: string;
  mimeType: string;
  downloadUrl: string;
}

export interface CachedStemResult {
  cacheKey: string;
  fileHash: string;
  engine: string;
  mode: string;
  outputFormat: string;
  optionsHash: string;
  provider: string;
  stems: CachedStemEntry[];
  updatedAt: number;
}

export interface StagingCompressionResult {
  file: File;
  wasCompressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_STAGED)) {
          const store = db.createObjectStore(STORE_STAGED, { keyPath: 'fileHash' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_STEMS)) {
          const store = db.createObjectStore(STORE_STEMS, { keyPath: 'cacheKey' });
          store.createIndex('fileHash', 'fileHash', { unique: false });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function stableSortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableSortValue);
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const v = record[key];
      if (v !== undefined) {
        sorted[key] = stableSortValue(v);
      }
    }
    return sorted;
  }
  return value;
}

export function buildOptionsHash(options?: Record<string, unknown>): string {
  try {
    const serialized = JSON.stringify(stableSortValue(options ?? {}));
    let h = 2166136261;
    for (let i = 0; i < serialized.length; i += 1) {
      h ^= serialized.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  } catch {
    return 'default';
  }
}

export function buildStemResultCacheKey(params: {
  fileHash: string;
  engine: string;
  mode: string;
  outputFormat: string;
  optionsHash: string;
}): string {
  return `${params.fileHash}::${params.engine}::${params.mode}::${params.outputFormat}::${params.optionsHash}`;
}

export async function computeFileSha256Hex(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    try {
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
      // Fallback below
    }
  }
  // Deterministic FNV-1a 64-bit pair fallback for non-secure test contexts
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i] ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}${bytes.length.toString(16).padStart(8, '0')}`;
}

export function saveLastActiveFileHash(fileHash: string | null): void {
  try {
    if (!fileHash) {
      localStorage.removeItem(LAST_ACTIVE_HASH_KEY);
    } else {
      localStorage.setItem(LAST_ACTIVE_HASH_KEY, fileHash);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function loadLastActiveFileHash(): string | null {
  try {
    const val = localStorage.getItem(LAST_ACTIVE_HASH_KEY);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export async function getStagedSourceFromCache(fileHash: string): Promise<CachedStagedSource | null> {
  if (!fileHash) return null;
  const db = await openCacheDb();
  if (!db) return null;
  try {
    return await new Promise<CachedStagedSource | null>((resolve) => {
      const tx = db.transaction(STORE_STAGED, 'readonly');
      const req = tx.objectStore(STORE_STAGED).get(fileHash);
      req.onsuccess = () => resolve((req.result as CachedStagedSource | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function pruneStagedSourcesLru(db: IDBDatabase): Promise<void> {
  try {
    const allEntries = await new Promise<CachedStagedSource[]>((resolve) => {
      const tx = db.transaction(STORE_STAGED, 'readonly');
      const req = tx.objectStore(STORE_STAGED).getAll();
      req.onsuccess = () => resolve((req.result as CachedStagedSource[]) || []);
      req.onerror = () => resolve([]);
    });

    if (allEntries.length === 0) return;

    allEntries.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    let runningBytes = 0;
    const evictedHashes: string[] = [];
    for (let i = 0; i < allEntries.length; i += 1) {
      const entry = allEntries[i];
      const entryBytes = entry.compressedBlob?.size || entry.sizeBytes || 0;
      const keep = i < MAX_CACHED_FILES && (i === 0 || runningBytes + entryBytes <= MAX_CACHED_BYTES);
      if (keep) {
        runningBytes += entryBytes;
      } else {
        evictedHashes.push(entry.fileHash);
      }
    }

    if (evictedHashes.length === 0) return;

    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_STAGED, STORE_STEMS], 'readwrite');
      const stagedStore = tx.objectStore(STORE_STAGED);
      const stemsStore = tx.objectStore(STORE_STEMS);
      const stemsByHash = stemsStore.index('fileHash');

      for (const hash of evictedHashes) {
        stagedStore.delete(hash);
        const cursorReq = stemsByHash.openKeyCursor(IDBKeyRange.only(hash));
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            stemsStore.delete(cursor.primaryKey);
            cursor.continue();
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore prune failure
  }
}

export async function saveStagedSourceToCache(entry: CachedStagedSource): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const record: CachedStagedSource = {
      ...entry,
      updatedAt: entry.updatedAt || Date.now(),
    };
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_STAGED, 'readwrite');
      tx.objectStore(STORE_STAGED).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
    await pruneStagedSourcesLru(db);
  } catch {
    // Gracefully handle QuotaExceededError or private mode
  } finally {
    db.close();
  }
}

export async function getStemResultFromCache(cacheKey: string): Promise<CachedStemResult | null> {
  if (!cacheKey) return null;
  const db = await openCacheDb();
  if (!db) return null;
  try {
    return await new Promise<CachedStemResult | null>((resolve) => {
      const tx = db.transaction(STORE_STEMS, 'readonly');
      const req = tx.objectStore(STORE_STEMS).get(cacheKey);
      req.onsuccess = () => resolve((req.result as CachedStemResult | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function saveStemResultToCache(entry: CachedStemResult): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const record: CachedStemResult = {
      ...entry,
      updatedAt: entry.updatedAt || Date.now(),
    };
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_STEMS, 'readwrite');
      tx.objectStore(STORE_STEMS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Gracefully handle QuotaExceededError
  } finally {
    db.close();
  }
}

export async function deleteCachedFileAndStems(fileHash: string): Promise<void> {
  if (!fileHash) return;
  const db = await openCacheDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_STAGED, STORE_STEMS], 'readwrite');
      tx.objectStore(STORE_STAGED).delete(fileHash);
      const stemsStore = tx.objectStore(STORE_STEMS);
      const stemsByHash = stemsStore.index('fileHash');
      const cursorReq = stemsByHash.openKeyCursor(IDBKeyRange.only(fileHash));
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          stemsStore.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore cache delete failure
  } finally {
    db.close();
  }
}

function isAlreadyCompressedAudio(file: File): boolean {
  const name = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  return (
    /\.(mp3|m4a|ogg|aac|opus)$/i.test(name) ||
    mime.includes('mpeg') ||
    mime.includes('mp3') ||
    mime.includes('mp4') ||
    mime.includes('m4a') ||
    mime.includes('ogg') ||
    mime.includes('aac') ||
    mime.includes('opus')
  );
}

function isLosslessAudio(file: File): boolean {
  const name = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  return (
    /\.(wav|flac|aiff|aif)$/i.test(name) ||
    mime.includes('wav') ||
    mime.includes('flac') ||
    mime.includes('aiff')
  );
}

function floatToInt16Slice(input: Float32Array, offset: number, length: number): Int16Array {
  const out = new Int16Array(length);
  for (let i = 0; i < length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[offset + i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Prepares an audio file for instant cloud staging:
 * - Passthrough if `keepLossless` is enabled.
 * - Passthrough for `.mp3/.m4a/.ogg/.aac/.opus <= 30 MB` and `.wav/.flac <= 15 MB`.
 * - Auto-compresses larger lossless `.wav/.flac` (> 15 MB) to stereo 320 kbps MP3
 *   in chunked non-blocking frames so the UI stays responsive.
 */
export async function compressAudioForStaging(
  file: File,
  options?: {
    keepLossless?: boolean;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  },
): Promise<StagingCompressionResult> {
  const originalBytes = file.size;

  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  if (options?.keepLossless) {
    return { file, wasCompressed: false, originalBytes, finalBytes: originalBytes };
  }

  if (isAlreadyCompressedAudio(file) && originalBytes <= COMPRESSED_PASSTHROUGH_LIMIT) {
    return { file, wasCompressed: false, originalBytes, finalBytes: originalBytes };
  }

  if (isLosslessAudio(file) && originalBytes <= LOSSLESS_PASSTHROUGH_LIMIT) {
    return { file, wasCompressed: false, originalBytes, finalBytes: originalBytes };
  }

  // Only auto-compress large lossless files or oversized audio > 30 MB
  if (!isLosslessAudio(file) && originalBytes <= COMPRESSED_PASSTHROUGH_LIMIT) {
    return { file, wasCompressed: false, originalBytes, finalBytes: originalBytes };
  }

  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!AudioCtx) {
    return { file, wasCompressed: false, originalBytes, finalBytes: originalBytes };
  }

  let tempCtx: AudioContext | null = null;
  try {
    options?.onProgress?.(5);
    const rawBuf = await file.arrayBuffer();
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    tempCtx = new AudioCtx();
    const audioBuffer = await tempCtx.decodeAudioData(rawBuf.slice(0));
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const sampleRate = audioBuffer.sampleRate;
    const totalSamples = audioBuffer.length;
    const leftChannel = audioBuffer.getChannelData(0);
    const rightChannel =
      audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : leftChannel;

    const encoder = new Mp3Encoder(2, sampleRate, 320);
    const mp3Chunks: BlobPart[] = [];
    const blockSamples = 1152 * 16; // 18,432 samples (~0.4s per chunk)
    let chunksSinceYield = 0;

    for (let offset = 0; offset < totalSamples; offset += blockSamples) {
      if (options?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const len = Math.min(blockSamples, totalSamples - offset);
      const leftI16 = floatToInt16Slice(leftChannel, offset, len);
      const rightI16 = floatToInt16Slice(rightChannel, offset, len);
      const encoded = encoder.encodeBuffer(leftI16, rightI16);
      if (encoded.length > 0) {
        mp3Chunks.push(new Uint8Array(encoded));
      }

      chunksSinceYield += 1;
      if (chunksSinceYield >= 4) {
        chunksSinceYield = 0;
        const pct = Math.min(96, Math.round(10 + ((offset + len) / totalSamples) * 86));
        options?.onProgress?.(pct);
        await yieldToMainThread();
      }
    }

    const flushed = encoder.flush();
    if (flushed.length > 0) {
      mp3Chunks.push(new Uint8Array(flushed));
    }

    options?.onProgress?.(100);
    const baseName = (file.name || 'audio').replace(/\.[^.]+$/, '');
    const compressedBlob = new Blob(mp3Chunks, { type: 'audio/mpeg' });
    const compressedFile = new File([compressedBlob], `${baseName}.mp3`, {
      type: 'audio/mpeg',
      lastModified: file.lastModified,
    });

    // Only adopt compressed result if it is actually smaller than the original
    if (compressedFile.size > 0 && compressedFile.size < originalBytes) {
      return {
        file: compressedFile,
        wasCompressed: true,
        originalBytes,
        finalBytes: compressedFile.size,
      };
    }

    return { file, wasCompressed: false, originalBytes, finalBytes: originalBytes };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { file, wasCompressed: false, originalBytes, finalBytes: originalBytes };
  } finally {
    if (tempCtx && tempCtx.state !== 'closed') {
      void tempCtx.close().catch(() => undefined);
    }
  }
}
