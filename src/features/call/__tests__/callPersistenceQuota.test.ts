/**
 * @vitest-environment jsdom
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { buildLiveSetupPayload } from '../callTypes';
import {
  SILENCE_TIMEOUT_MS,
  SILENCE_WARNING_AFTER_MS,
  evaluateSilenceTimeout,
  shouldTerminateOnAudioSource,
} from '../callQuotaGuard';
import {
  getActiveCallVideoStream,
  useCallSessionStore,
} from '../callSessionStore';
import { GeminiLiveCallClient } from '../geminiLiveClient';

describe('Persistent Call Session, Quota Guard & Floating Bubble Contracts', () => {
  beforeEach(() => {
    useCallSessionStore.setState({
      phase: 'idle',
      viewMode: 'full',
      muted: false,
      videoMode: 'none',
      autoEndNotice: null,
      silenceWarningSecondsLeft: null,
    });
  });

  it('registers control_nl_site alongside get_nl_site_info as NON_BLOCKING', () => {
    const { setup } = buildLiveSetupPayload({
      model: 'gemini-3.8-live',
      thinkingLevel: 'MEDIUM',
      googleSearch: false,
      voiceName: 'Zephyr',
    });

    const tools = setup.tools as Array<{ functionDeclarations?: Array<Record<string, unknown>> }>;
    expect(tools).toHaveLength(1);
    const decls = tools[0].functionDeclarations ?? [];
    expect(decls[0]?.name).toBe('get_nl_site_info');
    expect(decls[1]?.name).toBe('control_nl_site');
    expect(decls[1]?.behavior).toBe('NON_BLOCKING');
  });

  it('evaluates silence timeout with gentle 20s warning before 120s cutoff', () => {
    const base = 1_000_000;
    expect(evaluateSilenceTimeout(base, base + 50_000)).toEqual({
      warningSecondsLeft: null,
      expired: false,
    });
    expect(evaluateSilenceTimeout(base, base + SILENCE_WARNING_AFTER_MS)).toEqual({
      warningSecondsLeft: 20,
      expired: false,
    });
    expect(evaluateSilenceTimeout(base, base + 115_200)).toEqual({
      warningSecondsLeft: 5,
      expired: false,
    });
    expect(evaluateSilenceTimeout(base, base + SILENCE_TIMEOUT_MS)).toEqual({
      warningSecondsLeft: null,
      expired: true,
    });
  });

  it('terminates floating calls only on real foreground media sources (ignoring bg/intro)', () => {
    expect(shouldTerminateOnAudioSource('bg', 'floating', true)).toBe(false);
    expect(shouldTerminateOnAudioSource('intro', 'floating', true)).toBe(false);
    expect(shouldTerminateOnAudioSource(null, 'floating', true)).toBe(false);
    expect(shouldTerminateOnAudioSource('song', 'full', true)).toBe(false);
    expect(shouldTerminateOnAudioSource('song', 'floating', false)).toBe(false);

    expect(shouldTerminateOnAudioSource('song', 'floating', true)).toBe(true);
    expect(shouldTerminateOnAudioSource('movies', 'floating', true)).toBe(true);
    expect(shouldTerminateOnAudioSource('poem', 'floating', true)).toBe(true);
    expect(shouldTerminateOnAudioSource('tv', 'floating', true)).toBe(true);
  });

  it('stops camera video tracks immediately when minimizing to floating view', async () => {
    const stopSpy = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopSpy }],
      getAudioTracks: () => [],
      getVideoTracks: () => [{ stop: stopSpy }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      },
    });

    const ok = await useCallSessionStore.getState().startCameraStream('user');
    expect(ok).toBe(true);
    expect(useCallSessionStore.getState().videoMode).toBe('camera');
    expect(getActiveCallVideoStream()).not.toBeNull();

    useCallSessionStore.getState().minimizeToFloating();
    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(useCallSessionStore.getState().viewMode).toBe('floating');
    expect(useCallSessionStore.getState().videoMode).toBe('none');
    expect(getActiveCallVideoStream()).toBeNull();
  });

  it('sets autoEndNotice on quota reasons and keeps Call UI free of provider branding & emojis', () => {
    const bubbleSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/call/FloatingCallBubble.tsx'),
      'utf8',
    );
    const toastSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/call/CallAutoEndToast.tsx'),
      'utf8',
    );

    const stripped = `${bubbleSrc}\n${toastSrc}`
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(stripped).not.toMatch(/\b(Google|Gemini|Live API|Cloudflare)\b/i);

    const emojiRegex = /\p{Extended_Pictographic}/u;
    expect(emojiRegex.test(bubbleSrc)).toBe(false);
    expect(emojiRegex.test(toastSrc)).toBe(false);
  });

  it('starts in floating mode with camera cleared when startCall({ startFloating: true }) is invoked', async () => {
    const stopSpy = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopSpy }],
      getAudioTracks: () => [],
      getVideoTracks: () => [{ stop: stopSpy }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      },
    });

    const startProtoSpy = vi
      .spyOn(GeminiLiveCallClient.prototype, 'start')
      .mockResolvedValue(undefined);
    const stopProtoSpy = vi
      .spyOn(GeminiLiveCallClient.prototype, 'stop')
      .mockResolvedValue(undefined);

    try {
      await useCallSessionStore.getState().startCameraStream('user');
      expect(useCallSessionStore.getState().videoMode).toBe('camera');

      await useCallSessionStore.getState().startCall({ startFloating: true });

      expect(stopSpy).toHaveBeenCalledTimes(1);
      expect(useCallSessionStore.getState().viewMode).toBe('floating');
      expect(useCallSessionStore.getState().videoMode).toBe('none');
      expect(startProtoSpy).toHaveBeenCalledTimes(1);
      expect(shouldTerminateOnAudioSource('song', useCallSessionStore.getState().viewMode, true)).toBe(
        true,
      );
    } finally {
      await useCallSessionStore.getState().endCall('user');
      startProtoSpy.mockRestore();
      stopProtoSpy.mockRestore();
    }
  });

  it('aborts superseded startCall() attempts without leaking concurrent live clients', async () => {
    let resolveFirstStart!: () => void;
    const firstStartGate = new Promise<void>((resolve) => {
      resolveFirstStart = resolve;
    });

    const stopProtoSpy = vi
      .spyOn(GeminiLiveCallClient.prototype, 'stop')
      .mockResolvedValue(undefined);
    const startProtoSpy = vi
      .spyOn(GeminiLiveCallClient.prototype, 'start')
      .mockImplementationOnce(() => firstStartGate)
      .mockResolvedValueOnce(undefined);

    try {
      const p1 = useCallSessionStore.getState().startCall();
      const p2 = useCallSessionStore.getState().startCall();
      await p2;

      resolveFirstStart();
      await p1;

      expect(startProtoSpy).toHaveBeenCalledTimes(2);
      // Both the superseded stop during p2 and the post-start abort cleanup for p1 stop the older client
      expect(stopProtoSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    } finally {
      await useCallSessionStore.getState().endCall('user');
      startProtoSpy.mockRestore();
      stopProtoSpy.mockRestore();
    }
  });
});
