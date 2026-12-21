/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Orchestrates Elohim's 6 live Cloudflare R2 presentation sprite sheets
 * (`stage_side_enter -> stage_side_loop -> stage_side_exit` on desktop,
 * `stage_up_enter -> stage_up_loop -> stage_up_exit` on mobile <= 640px)
 * with instant local static pose fallbacks (`pose_stage_side` / `pose_stage_up`).
 */

import { useEffect, useRef, useState } from 'react';
import type { ElohimAnimId, ElohimAnimPriority } from './elohimAnimations';
import type { ElohimPoseLayer } from './elohimTypes';
import type { TriggerElohimAnimOptions } from './useElohimSpriteAnim';

const MOBILE_MEDIA_QUERY = '(max-width: 640px)';

function readIsMobileViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

export interface UseElohimStageChoreographyParams {
  isPresenting: boolean;
  triggerAnim: (
    id: ElohimAnimId,
    priority?: ElohimAnimPriority,
    options?: TriggerElohimAnimOptions,
  ) => void;
}

export function useElohimStageChoreography({
  isPresenting,
  triggerAnim,
}: UseElohimStageChoreographyParams): {
  isMobileStage: boolean;
  stageHoldPose: ElohimPoseLayer;
} {
  const [isMobileStage, setIsMobileStage] = useState<boolean>(readIsMobileViewport);
  const wasPresentingRef = useRef(false);
  const presentingRef = useRef(isPresenting);
  const mobileRef = useRef(isMobileStage);

  presentingRef.current = isPresenting;
  mobileRef.current = isMobileStage;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
    const onChange = (e: MediaQueryListEvent) => {
      setIsMobileStage(e.matches);
      if (presentingRef.current) {
        triggerAnim(e.matches ? 'stage_up_loop' : 'stage_side_loop', 'stage', { loop: true });
      }
    };
    setIsMobileStage(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [triggerAnim]);

  useEffect(() => {
    const prev = wasPresentingRef.current;
    wasPresentingRef.current = isPresenting;

    if (isPresenting && !prev) {
      const enterId: ElohimAnimId = mobileRef.current ? 'stage_up_enter' : 'stage_side_enter';
      triggerAnim(enterId, 'stage', {
        loop: false,
        onComplete: () => {
          if (!presentingRef.current) return;
          const loopId: ElohimAnimId = mobileRef.current ? 'stage_up_loop' : 'stage_side_loop';
          triggerAnim(loopId, 'stage', { loop: true });
        },
      });
    } else if (!isPresenting && prev) {
      const exitId: ElohimAnimId = mobileRef.current ? 'stage_up_exit' : 'stage_side_exit';
      triggerAnim(exitId, 'stage', { loop: false });
    }
  }, [isPresenting, triggerAnim]);

  const stageHoldPose: ElohimPoseLayer = isPresenting
    ? isMobileStage
      ? 'pose_stage_up'
      : 'pose_stage_side'
    : 'none';

  return { isMobileStage, stageHoldPose };
}
