import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BLOB_TTL_MS,
  MAX_TOTAL_MEMORY_BYTES,
  SAFARI_REVOKE_DELAY_MS,
  clearAllHandoffBlobs,
  getHandoffBlob,
  getHandoffBlobObjectUrl,
  pruneExpiredBlobs,
  putHandoffBlob,
  releaseHandoffBlob,
  retainHandoffBlob,
  revokeObjectUrlDeferred,
  takeHandoffBlob,
} from '../handoffBlobStore';

describe('handoffBlobStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearAllHandoffBlobs();
  });

  afterEach(() => {
    clearAllHandoffBlobs();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stores metadata with default TTL and clamps sub-1s TTL to 1000ms', () => {
    const blob = new Blob(['hello'], { type: 'text/plain' });
    const meta = putHandoffBlob(blob);
    expect(meta.id.startsWith('hb_')).toBe(true);
    expect(meta.mimeType).toBe('text/plain');
    expect(meta.expiresAt - meta.createdAt).toBe(DEFAULT_BLOB_TTL_MS);

    const shortMeta = putHandoffBlob(blob, { ttlMs: 100 });
    expect(shortMeta.expiresAt - shortMeta.createdAt).toBe(1000);
  });

  it('supports retain/release refCount and single-use takeHandoffBlob', () => {
    const blob = new Blob(['abc']);
    const meta = putHandoffBlob(blob);
    expect(retainHandoffBlob(meta.id)).toBe(true);
    releaseHandoffBlob(meta.id);
    expect(getHandoffBlob(meta.id)).toBe(blob);
    releaseHandoffBlob(meta.id);
    expect(getHandoffBlob(meta.id)).toBeNull();

    const meta2 = putHandoffBlob(blob);
    expect(takeHandoffBlob(meta2.id)).toBe(blob);
    expect(takeHandoffBlob(meta2.id)).toBeNull();
  });

  it('expires blobs at TTL boundary and prunes expired entries', () => {
    const meta = putHandoffBlob(new Blob(['x']), { ttlMs: 2000 });
    vi.advanceTimersByTime(1999);
    expect(getHandoffBlob(meta.id)).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(pruneExpiredBlobs()).toBe(1);
    expect(getHandoffBlob(meta.id)).toBeNull();
  });

  it('evicts oldest entries when exceeding MAX_TOTAL_MEMORY_BYTES', () => {
    const chunkSize = Math.floor(MAX_TOTAL_MEMORY_BYTES / 4);
    const makeBigBlob = () => new Blob([new Uint8Array(chunkSize)]);
    const first = putHandoffBlob(makeBigBlob());
    vi.advanceTimersByTime(100);
    putHandoffBlob(makeBigBlob());
    vi.advanceTimersByTime(100);
    putHandoffBlob(makeBigBlob());
    vi.advanceTimersByTime(100);
    putHandoffBlob(makeBigBlob());
    vi.advanceTimersByTime(100);
    const fifth = putHandoffBlob(new Blob([new Uint8Array(1024)]));

    expect(getHandoffBlob(first.id)).toBeNull();
    expect(getHandoffBlob(fifth.id)).not.toBeNull();
  });

  it('defers Safari object URL revocation until SAFARI_REVOKE_DELAY_MS', () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-1');

    const meta = putHandoffBlob(new Blob(['img']));
    const url = getHandoffBlobObjectUrl(meta.id);
    expect(url).toBe('blob:test-1');
    expect(createSpy).toHaveBeenCalledTimes(1);

    takeHandoffBlob(meta.id);
    expect(revokeSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SAFARI_REVOKE_DELAY_MS);
    expect(revokeSpy).toHaveBeenCalledWith('blob:test-1');

    revokeObjectUrlDeferred('blob:immediate', 0);
    expect(revokeSpy).toHaveBeenCalledWith('blob:immediate');
  });
});
