import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAllHandoffs,
  clearExpiredHandoffs,
  consumeHandoff,
  getEnvelopeBlob,
  peekHandoff,
  stageHandoff,
  subscribeHandoff,
} from '../intentHandoffBus';

describe('intentHandoffBus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearAllHandoffs();
  });

  afterEach(() => {
    clearAllHandoffs();
    vi.useRealTimers();
  });

  it('stages, peeks without consuming, and consumes once without consumerId', () => {
    const blob = new Blob(['audio'], { type: 'audio/mpeg' });
    const env = stageHandoff('sub', { name: 'track.mp3' }, { blob, kind: 'audio' });
    expect(env.id.startsWith('ih_')).toBe(true);
    expect(peekHandoff('sub')?.id).toBe(env.id);
    expect(getEnvelopeBlob(env)).toBe(blob);

    const consumed = consumeHandoff('sub');
    expect(consumed?.id).toBe(env.id);
    expect(consumeHandoff('sub')).toBeNull();
  });

  it('replays within 250ms StrictMode grace window only for identical consumerId', () => {
    stageHandoff('aiVideo', { prompt: 'sunset' });
    const first = consumeHandoff('aiVideo', { consumerId: 'ai_video_page' });
    expect(first).not.toBeNull();

    vi.advanceTimersByTime(100);
    const replay = consumeHandoff('aiVideo', { consumerId: 'ai_video_page' });
    expect(replay?.id).toBe(first?.id);

    const other = consumeHandoff('aiVideo', { consumerId: 'other_consumer' });
    expect(other).toBeNull();
  });

  it('expires slots on TTL and isolates throwing subscribers', () => {
    const goodListener = vi.fn();
    const unsubBad = subscribeHandoff('bgRe', () => {
      throw new Error('listener boom');
    });
    const unsubGood = subscribeHandoff(goodListener);

    stageHandoff('bgRe', { id: 1 }, { ttlMs: 1500 });
    expect(goodListener).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1500);
    expect(clearExpiredHandoffs()).toBeGreaterThanOrEqual(1);
    expect(peekHandoff('bgRe')).toBeNull();

    unsubBad();
    unsubGood();
  });
});
