/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Agent-control capability hook for the Liquid Glass Portal (`liquid_glass`).
 * Extracted from LiquidGlassPortalPage to keep the portal shell modular and under ESLint max-lines.
 */

import { useEffect, useRef } from 'react';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';
import { useAgentTabListener } from '../agentControl/useAgentTabListener';
import type { XFeedVideoItem } from './services/xInfiniteFeedService';
import type { LiquidGlassMode } from './stages/orbs/useQuadLensWebGL';

export interface UseLiquidGlassAgentControlParams {
  mode: LiquidGlassMode;
  effectiveMuted: boolean;
  currentVideoIndex: number | null;
  activeFeedItem: XFeedVideoItem | null;
  handleReturnToOrbs: () => void;
  onOpenBooksWindow: () => void;
  onOpenAudiobooksWindow: () => void;
  onOpenSunWindow: () => void;
  triggerRandomVideo: () => void;
  setLocalMuted: (muted: boolean) => void;
}

export function useLiquidGlassAgentControl({
  mode,
  effectiveMuted,
  currentVideoIndex,
  activeFeedItem,
  handleReturnToOrbs,
  onOpenBooksWindow,
  onOpenAudiobooksWindow,
  onOpenSunWindow,
  triggerRandomVideo,
  setLocalMuted,
}: UseLiquidGlassAgentControlParams): void {
  useAgentTabListener('liquidGlass', (tab) => {
    if (tab === 'orbs') handleReturnToOrbs();
    else if (tab === 'books') onOpenBooksWindow();
    else if (tab === 'audiobooks') onOpenAudiobooksWindow();
    else if (tab === 'sun') onOpenSunWindow();
    else if (tab === 'video') triggerRandomVideo();
  });

  const lgRef = useRef<UseLiquidGlassAgentControlParams>({
    mode,
    effectiveMuted,
    currentVideoIndex,
    activeFeedItem,
    handleReturnToOrbs,
    onOpenBooksWindow,
    onOpenAudiobooksWindow,
    onOpenSunWindow,
    triggerRandomVideo,
    setLocalMuted,
  });

  lgRef.current = {
    mode,
    effectiveMuted,
    currentVideoIndex,
    activeFeedItem,
    handleReturnToOrbs,
    onOpenBooksWindow,
    onOpenAudiobooksWindow,
    onOpenSunWindow,
    triggerRandomVideo,
    setLocalMuted,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('liquid_glass', () => {
      const s = lgRef.current;
      return {
        mode: s.mode,
        muted: s.effectiveMuted,
        currentVideoIndex: s.currentVideoIndex,
        activeVideoId: s.activeFeedItem?.id ?? null,
      };
    });

    const unregisterHandler = registerPageCommandHandler('liquid_glass', (command, params = {}) => {
      const s = lgRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Liquid Glass portal state read.',
            data: {
              mode: s.mode,
              muted: s.effectiveMuted,
              activeVideoId: s.activeFeedItem?.id ?? null,
            },
          };
        case 'set_mode': {
          const next = String(params.mode || '');
          if (next === 'orbs') s.handleReturnToOrbs();
          else if (next === 'books') s.onOpenBooksWindow();
          else if (next === 'audiobooks') s.onOpenAudiobooksWindow();
          else if (next === 'sun') s.onOpenSunWindow();
          else if (next === 'video') s.triggerRandomVideo();
          else return { ok: false, message: `Unsupported liquid_glass mode: ${next}` };
          return { ok: true, message: `Switched Liquid Glass mode to ${next}.`, data: { mode: next } };
        }
        case 'return_to_orbs':
          s.handleReturnToOrbs();
          return { ok: true, message: 'Returned to Liquid Glass orbs.' };
        case 'video_control': {
          const action = String(params.action || '');
          if (action === 'next_random') {
            s.triggerRandomVideo();
            return { ok: true, message: 'Loaded next random video.' };
          }
          if (action === 'set_mute') {
            const wantMuted = Boolean(params.muted);
            s.setLocalMuted(wantMuted);
            return { ok: true, message: `Video muted set to ${wantMuted}.` };
          }
          const vid = document.querySelector<HTMLVideoElement>('.lg-portal-root video');
          if (!vid) return { ok: false, message: 'No active portal video element.' };
          if (action === 'play') {
            void vid.play().catch(() => undefined);
            return { ok: true, message: 'Playing portal video.' };
          }
          if (action === 'pause') {
            vid.pause();
            return { ok: true, message: 'Paused portal video.' };
          }
          if (action === 'seek' && typeof params.seconds === 'number') {
            vid.currentTime = Math.max(0, params.seconds);
            return { ok: true, message: `Seeked video to ${params.seconds}s.` };
          }
          return { ok: false, message: `Unsupported video_control action: ${action}` };
        }
        default:
          return { ok: false, message: `Unknown liquid_glass command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);
}
