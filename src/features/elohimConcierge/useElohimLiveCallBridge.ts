/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified in-place Live Call bridge for the `/` Elohim Sanctum.
 * Connects directly to `useCallSessionStore`, auto-silences typewriter audio,
 * drives 60fps audio-reactive lip-sync with 85ms hysteresis from `outputLevel`,
 * binds all 22 live SFX clips to facial reactions, and supports live text input.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getCallOutputRms,
  isCallPhaseActive,
  useCallSessionStore,
} from '../call/callSessionLite';
import { subscribeSfxPulse } from '../call/sfxPlayer';
import { emitReactionForSfx } from './elohimReactionBus';
import type { ElohimMouthLayer } from './elohimTypes';

const MOUTH_OPEN_THRESHOLD = 0.13;
const MOUTH_SMALL_THRESHOLD = 0.038;
const MOUTH_HYSTERESIS_MS = 85;
const SAMPLE_INTERVAL_MS = 33;

export interface UseElohimLiveCallBridgeOptions {
  onMountCallHost: () => void;
  onStopTypewriterAudio: () => void;
}

export interface ElohimLiveCallBridge {
  isLiveCallActive: boolean;
  isLiveConnecting: boolean;
  isLiveSpeaking: boolean;
  liveMuted: boolean;
  liveTranscript: string;
  liveMouth: ElohimMouthLayer;
  startInPlaceCall: () => void;
  endInPlaceCall: () => void;
  toggleLiveMic: () => void;
  sendLiveText: (text: string) => boolean;
}

export function useElohimLiveCallBridge({
  onMountCallHost,
  onStopTypewriterAudio,
}: UseElohimLiveCallBridgeOptions): ElohimLiveCallBridge {
  const phase = useCallSessionStore((s) => s.phase);
  const muted = useCallSessionStore((s) => s.muted);
  const assistantTranscript = useCallSessionStore((s) => s.assistantTranscript);
  const startCall = useCallSessionStore((s) => s.startCall);
  const endCall = useCallSessionStore((s) => s.endCall);
  const toggleMute = useCallSessionStore((s) => s.toggleMute);
  const notifyLiveEvent = useCallSessionStore((s) => s.notifyLiveEvent);

  const isLiveCallActive = isCallPhaseActive(phase);
  const isLiveConnecting = phase === 'connecting';
  const isLiveSpeaking = phase === 'speaking';

  const [liveMouth, setLiveMouth] = useState<ElohimMouthLayer>('none');
  const stopAudioRef = useRef(onStopTypewriterAudio);
  stopAudioRef.current = onStopTypewriterAudio;

  // Silence typewriter talk loop immediately whenever a live call becomes active
  useEffect(() => {
    if (isLiveCallActive) {
      stopAudioRef.current();
    }
  }, [isLiveCallActive]);

  // Auto-trigger matching facial expressions/poses for all 22 live SFX clips
  useEffect(() => {
    if (!isLiveCallActive) return;
    return subscribeSfxPulse((sfxId) => {
      emitReactionForSfx(sfxId);
    });
  }, [isLiveCallActive]);

  // 60fps audio-driven lip-sync with 85ms hysteresis while live call is active
  useEffect(() => {
    if (!isLiveCallActive || typeof window === 'undefined') {
      setLiveMouth('none');
      return;
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setLiveMouth('none');
      return;
    }

    let rafId = 0;
    let currentMouth: ElohimMouthLayer = 'none';
    let lastSwitchMs = 0;
    let lastSampleMs = 0;

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }

      if (now - lastSampleMs >= SAMPLE_INTERVAL_MS) {
        lastSampleMs = now;
        const outputLevel = getCallOutputRms();
        const target: ElohimMouthLayer =
          outputLevel >= MOUTH_OPEN_THRESHOLD
            ? 'mouth_open'
            : outputLevel >= MOUTH_SMALL_THRESHOLD
              ? 'mouth_small'
              : 'none';

        if (target !== currentMouth && now - lastSwitchMs >= MOUTH_HYSTERESIS_MS) {
          currentMouth = target;
          lastSwitchMs = now;
          setLiveMouth(target);
        }
      }

      if (!document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (!document.hidden) {
      rafId = window.requestAnimationFrame(tick);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
      setLiveMouth('none');
    };
  }, [isLiveCallActive]);

  const startInPlaceCall = useCallback(() => {
    stopAudioRef.current();
    onMountCallHost();
    void startCall({ startFloating: true });
  }, [onMountCallHost, startCall]);

  const endInPlaceCall = useCallback(() => {
    void endCall('user');
  }, [endCall]);

  const toggleLiveMic = useCallback(() => {
    toggleMute();
  }, [toggleMute]);

  const sendLiveText = useCallback(
    (text: string): boolean => {
      const cleaned = text.trim();
      if (!cleaned) return false;
      return notifyLiveEvent(cleaned);
    },
    [notifyLiveEvent],
  );

  return {
    isLiveCallActive,
    isLiveConnecting,
    isLiveSpeaking,
    liveMuted: muted,
    liveTranscript: assistantTranscript,
    liveMouth,
    startInPlaceCall,
    endInPlaceCall,
    toggleLiveMic,
    sendLiveText,
  };
}
