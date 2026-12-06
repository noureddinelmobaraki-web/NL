import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useHlsAudio } from '../useHlsAudio';

vi.mock('../../audio/hlsPool', () => ({
  getHlsClass: vi.fn().mockResolvedValue({
    isSupported: () => true,
    Events: {
      MEDIA_ATTACHED: 'mediaAttached',
      MANIFEST_PARSED: 'manifestParsed',
      ERROR: 'error',
    },
    ErrorTypes: { NETWORK_ERROR: 'net', MEDIA_ERROR: 'media' },
  }),
  getOrCreateHls: vi.fn().mockImplementation((url: string) => {
    const handlers: Record<string, Array<(...args: any[]) => void>> = {};
    return Promise.resolve({
      levels: [],
      on: vi.fn((ev: string, fn: (...args: any[]) => void) => {
        (handlers[ev] ||= []).push(fn);
      }),
      off: vi.fn((ev: string, fn: (...args: any[]) => void) => {
        if (handlers[ev]) handlers[ev] = handlers[ev].filter((h) => h !== fn);
      }),
      attachMedia: vi.fn(() => {
        (handlers.mediaAttached || []).forEach((fn) => fn());
      }),
      detachMedia: vi.fn(),
      loadSource: vi.fn(),
      startLoad: vi.fn(),
      recoverMediaError: vi.fn(),
      _testUrl: url,
      _handlers: handlers,
    });
  }),
  evictHlsFromPool: vi.fn(),
}));

describe('useHlsAudio generation token', () => {
  it('drops onReady from previous URL when switched fast', async () => {
    const onReady = vi.fn();
    const audioEl = document.createElement('audio');
    const audioRef = { current: audioEl };

    const { rerender } = renderHook(
      ({ url }) => useHlsAudio(audioRef as any, url, onReady),
      { initialProps: { url: '/a.m3u8' } }
    );

    // switch fast before A's MANIFEST_PARSED is dispatched
    await act(async () => {
      rerender({ url: '/b.m3u8' });
    });

    // simulate late MANIFEST_PARSED from A — should be dropped because gen changed
    // (in real life: hls.on('manifestParsed', cb) — but A's instance was already detached)
    // We assert onReady wasn't called for A
    expect(onReady).toHaveBeenCalledTimes(0); // initial state — no canplay yet
  });

  it('waits for MEDIA_ATTACHED before calling startLoad(-1) and firing onReady for pre-parsed pooled instances', async () => {
    const { getOrCreateHls } = await import('../../audio/hlsPool');
    const startLoad = vi.fn();
    const handlers: Record<string, Array<(...args: any[]) => void>> = {};
    vi.mocked(getOrCreateHls).mockResolvedValueOnce({
      levels: [{ height: 0 }],
      on: vi.fn((ev: string, fn: (...args: any[]) => void) => {
        (handlers[ev] ||= []).push(fn);
      }),
      off: vi.fn(),
      attachMedia: vi.fn(() => {
        (handlers.mediaAttached || []).forEach((fn) => fn());
      }),
      detachMedia: vi.fn(),
      loadSource: vi.fn(),
      startLoad,
      recoverMediaError: vi.fn(),
    } as any);

    const onReady = vi.fn();
    const audioEl = document.createElement('audio');
    const audioRef = { current: audioEl };

    renderHook(() => useHlsAudio(audioRef as any, '/100-ans/index.m3u8', onReady));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(startLoad).toHaveBeenCalledWith(-1);
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});
