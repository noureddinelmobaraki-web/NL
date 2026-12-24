import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const canPrefetchMock = vi.fn(() => true);
const maxConcurrencyMock = vi.fn(() => 2);
const preloadPageMock = vi.fn(() => Promise.resolve());
const preloadHandlerMock = vi.fn(() => Promise.resolve());

vi.mock('../../utils/networkPolicy', () => ({
  canPrefetch: () => canPrefetchMock(),
  maxPrefetchConcurrency: () => maxConcurrencyMock(),
}));

vi.mock('../pageChunkLoaders', () => ({
  preloadPageId: () => preloadPageMock(),
  preloadOpenHandler: () => preloadHandlerMock(),
}));

vi.mock('../routeCapabilityGraph', () => ({
  getRelatedTools: () => [],
}));

describe('predictivePrefetcher', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    canPrefetchMock.mockReturnValue(true);
    maxConcurrencyMock.mockReturnValue(2);
    preloadPageMock.mockReset().mockResolvedValue(undefined);
    preloadHandlerMock.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('dedupes identical pages and skips home route', async () => {
    const mod = await import('../predictivePrefetcher');
    mod.prefetchPage('home');
    expect(preloadPageMock).not.toHaveBeenCalled();

    mod.prefetchPage('aiVideo');
    mod.prefetchPage('aiVideo');
    await Promise.resolve();
    expect(preloadPageMock).toHaveBeenCalledTimes(1);
  });

  it('respects networkPolicy saveData / slow connection guard', async () => {
    canPrefetchMock.mockReturnValue(false);
    const mod = await import('../predictivePrefetcher');
    mod.prefetchPage('bgRe');
    expect(preloadPageMock).not.toHaveBeenCalled();
    expect(mod.getPrefetchStats().skippedByPolicy).toBeGreaterThanOrEqual(1);
  });

  it('debounces pointerenter by 50ms and cancels cleanly', async () => {
    const mod = await import('../predictivePrefetcher');
    mod.prefetchPage('converter', { trigger: 'pointerenter' });
    vi.advanceTimersByTime(49);
    expect(preloadPageMock).not.toHaveBeenCalled();
    mod.cancelPrefetchQueue();
    vi.advanceTimersByTime(50);
    expect(preloadPageMock).not.toHaveBeenCalled();
  });
});
