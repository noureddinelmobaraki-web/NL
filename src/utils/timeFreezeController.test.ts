/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unit tests for the two-stage GTA Time-Freeze controller (`timeFreezeController.ts`).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  beginTimeFreeze,
  endTimeFreeze,
  getTimeFreezePhase,
  isTimeFrozen,
  resetTimeFreezeForTests,
  subscribeTimeFreeze,
  type TimeFreezeSnapshot,
} from './timeFreezeController';

describe('timeFreezeController — Two-Stage Time-Dilation & Deep Freeze', () => {
  let stage: HTMLDivElement;

  beforeEach(() => {
    vi.useFakeTimers();
    resetTimeFreezeForTests();
    stage = document.createElement('div');
    stage.className = 'nl-time-freeze-stage';
    document.body.appendChild(stage);
  });

  afterEach(() => {
    resetTimeFreezeForTests();
    stage.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('transitions idle -> warping (0ms) -> deep (180ms) -> idle cleanly and dispatches events', () => {
    const snapshots: TimeFreezeSnapshot[] = [];
    const events: Array<{ frozen: boolean; phase: string }> = [];

    const unsubscribe = subscribeTimeFreeze((snap) => snapshots.push(snap));
    const onEvent = (e: Event) => {
      events.push((e as CustomEvent<{ frozen: boolean; phase: string }>).detail);
    };
    window.addEventListener('nl:time-freeze', onEvent);

    try {
      expect(isTimeFrozen()).toBe(false);
      expect(getTimeFreezePhase()).toBe('idle');

      beginTimeFreeze({ playAudio: false });

      expect(isTimeFrozen()).toBe(true);
      expect(getTimeFreezePhase()).toBe('warping');
      expect(document.documentElement.getAttribute('data-nl-time-freeze')).toBe('true');
      expect(document.documentElement.hasAttribute('data-nl-deep-freeze')).toBe(false);
      expect((stage as HTMLElement & { inert: boolean }).inert).toBe(true);

      vi.advanceTimersByTime(179);
      expect(getTimeFreezePhase()).toBe('warping');
      expect(stage.hasAttribute('data-nl-deep-freeze')).toBe(false);

      vi.advanceTimersByTime(1);
      expect(getTimeFreezePhase()).toBe('deep');
      expect(document.documentElement.getAttribute('data-nl-deep-freeze')).toBe('true');
      expect(stage.getAttribute('data-nl-deep-freeze')).toBe('true');

      endTimeFreeze({ navigated: false, playAudio: false });

      expect(isTimeFrozen()).toBe(false);
      expect(getTimeFreezePhase()).toBe('idle');
      expect(document.documentElement.hasAttribute('data-nl-time-freeze')).toBe(false);
      expect(document.documentElement.hasAttribute('data-nl-deep-freeze')).toBe(false);
      expect(stage.hasAttribute('data-nl-deep-freeze')).toBe(false);
      expect((stage as HTMLElement & { inert: boolean }).inert).toBe(false);

      expect(snapshots.map((s) => s.phase)).toEqual(['warping', 'deep', 'idle']);
      expect(events).toEqual([
        { frozen: true, phase: 'warping' },
        { frozen: true, phase: 'deep' },
        { frozen: false, phase: 'idle' },
      ]);
    } finally {
      unsubscribe();
      window.removeEventListener('nl:time-freeze', onEvent);
    }
  });

  it('slows active videos and Web Animations on warp, pauses at 160ms, and restores only if not navigated', () => {
    const video = document.createElement('video');
    let pausedState = false;
    Object.defineProperty(video, 'paused', {
      configurable: true,
      get: () => pausedState,
    });
    Object.defineProperty(video, 'ended', {
      configurable: true,
      get: () => false,
    });
    video.playbackRate = 1.25;
    const pauseSpy = vi.spyOn(video, 'pause').mockImplementation(() => {
      pausedState = true;
    });
    const playSpy = vi.spyOn(video, 'play').mockImplementation(() => {
      pausedState = false;
      return Promise.resolve();
    });
    stage.appendChild(video);

    let animState: AnimationPlayState = 'running';
    let animRate = 1;
    const fakeAnim = {
      get playState() {
        return animState;
      },
      get playbackRate() {
        return animRate;
      },
      set playbackRate(val: number) {
        animRate = val;
      },
      updatePlaybackRate: vi.fn((rate: number) => {
        animRate = rate;
      }),
      pause: vi.fn(() => {
        animState = 'paused';
      }),
      play: vi.fn(() => {
        animState = 'running';
      }),
    } as unknown as Animation;

    (stage as unknown as { getAnimations: () => Animation[] }).getAnimations = () => [fakeAnim];

    // Cycle 1: Close without navigating -> video & animation resume
    beginTimeFreeze({ playAudio: false });
    expect(video.playbackRate).toBe(0.25);
    expect(fakeAnim.updatePlaybackRate).toHaveBeenCalledWith(0.15);
    expect(pauseSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(160);
    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(fakeAnim.pause).toHaveBeenCalledTimes(1);

    endTimeFreeze({ navigated: false, playAudio: false });
    expect(video.playbackRate).toBe(1.25);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(fakeAnim.updatePlaybackRate).toHaveBeenCalledWith(1);
    expect(fakeAnim.play).toHaveBeenCalledTimes(1);

    // Cycle 2: Close WITH navigated: true -> playbackRate restored, but video/anim NOT resumed
    pauseSpy.mockClear();
    playSpy.mockClear();
    (fakeAnim.play as ReturnType<typeof vi.fn>).mockClear();

    beginTimeFreeze({ playAudio: false });
    vi.advanceTimersByTime(180);
    expect(pauseSpy).toHaveBeenCalledTimes(1);

    endTimeFreeze({ navigated: true, playAudio: false });
    expect(video.playbackRate).toBe(1.25);
    expect(playSpy).not.toHaveBeenCalled();
    expect(fakeAnim.play).not.toHaveBeenCalled();
  });

  it('survives 10x rapid spam toggles without leaving stage frozen or inert', () => {
    for (let i = 0; i < 10; i++) {
      beginTimeFreeze({ playAudio: false });
      vi.advanceTimersByTime(i % 2 === 0 ? 40 : 190);
      endTimeFreeze({ navigated: false, playAudio: false });
      vi.advanceTimersByTime(15);
    }

    vi.advanceTimersByTime(500);

    expect(isTimeFrozen()).toBe(false);
    expect(getTimeFreezePhase()).toBe('idle');
    expect(document.documentElement.hasAttribute('data-nl-time-freeze')).toBe(false);
    expect(document.documentElement.hasAttribute('data-nl-deep-freeze')).toBe(false);
    expect(stage.hasAttribute('data-nl-deep-freeze')).toBe(false);
    expect((stage as HTMLElement & { inert: boolean }).inert).toBe(false);
  });
});
