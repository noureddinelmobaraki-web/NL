/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Extensible pub-sub facial reaction & head-pose bus for Elohim Concierge.
 * Binds all 22 live-call SFX clips (`CALL_SFX_IDS`), live Gemini model expression
 * tool calls, call phase cues, and future touch/tap gestures onto one typed channel.
 */

import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from 'react';
import type { CallSfxId } from '../call/sfxCatalog';
import {
  SFX_TO_ANIM_MAP,
  type ElohimAnimId,
  type ElohimAnimPriority,
} from './elohimAnimations';
import type { ElohimStageUi } from './elohimSubmitFlow';
import type {
  ElohimEyeLayer,
  ElohimFaceOverride,
  ElohimPoseLayer,
  ElohimRecoilDir,
} from './elohimTypes';

export type ElohimReactionSource = 'sfx' | 'model' | 'call_phase' | 'touch';

export interface ElohimReactionEvent {
  source: ElohimReactionSource;
  face?: ElohimFaceOverride;
  pose?: ElohimPoseLayer;
  eyes?: ElohimEyeLayer;
  preserveFacePose?: boolean;
  blush?: boolean;
  recoil?: ElohimRecoilDir;
  animId?: ElohimAnimId;
  animPriority?: ElohimAnimPriority;
  durationMs?: number;
  priority?: number;
}

export interface ElohimRecoilEvent {
  dir: ElohimRecoilDir;
  nonce: number;
}

export interface ElohimReactionChannels {
  touchEyeOverride: ElohimEyeLayer;
  blushActive: boolean;
  recoilEvent: ElohimRecoilEvent;
}

type ReactionListener = (event: ElohimReactionEvent) => void;
const listeners = new Set<ReactionListener>();

export function emitElohimReaction(event: ElohimReactionEvent): void {
  for (const fn of listeners) {
    try {
      fn(event);
    } catch {
      /* isolate listener errors */
    }
  }
}

export function subscribeElohimReactions(listener: ReactionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const SFX_TO_ELOHIM_REACTION: Readonly<
  Record<CallSfxId, { face?: ElohimFaceOverride; pose?: ElohimPoseLayer; durationMs: number }>
> = {
  liar_catch: { face: 'face_skeptical', durationMs: 4200 },
  unfair_shame: { face: 'face_angry', durationMs: 4200 },
  anime_ahh: { face: 'surprised_oh', durationMs: 1400 },
  applause: { face: 'happy_eyes_smile', durationMs: 4000 },
  got_it_ayeh: { face: 'face_smirk', durationMs: 2800 },
  sarcastic_fart: { face: 'face_tongue', durationMs: 1600 },
  gender_gag: { face: 'face_wink', durationMs: 3200 },
  heavy_task_start: { pose: 'pose_hand_head', durationMs: 4200 },
  virus_prank: { face: 'face_smirk', durationMs: 2400 },
  site_flex: { face: 'face_wink', durationMs: 3800 },
  huh_confused_1: { pose: 'pose_head_tilt_left', durationMs: 1700 },
  huh_confused_2: { pose: 'pose_head_tilt_right', durationMs: 1700 },
  refusal_limit: { face: 'face_skeptical', durationMs: 3800 },
  pushy_user: { face: 'face_angry', durationMs: 4200 },
  opening_greeting: { face: 'happy_eyes_smile', durationMs: 2800 },
  hacking_request: { face: 'face_skeptical', durationMs: 3400 },
  cat_meow: { face: 'face_tongue', durationMs: 2200 },
  social_engineering: { face: 'face_angry', durationMs: 2500 },
  cant_change_setting: { face: 'face_sad', durationMs: 2800 },
  sad_disappointed: { face: 'face_sad', durationMs: 3200 },
  report_threat: { pose: 'pose_hand_head', durationMs: 4200 },
  darija_complaint: { pose: 'pose_hand_head', durationMs: 2400 },
};

export function emitReactionForSfx(id: CallSfxId): void {
  const mapped = SFX_TO_ELOHIM_REACTION[id];
  if (!mapped) return;
  emitElohimReaction({
    source: 'sfx',
    face: mapped.face ?? 'none',
    pose: mapped.pose ?? 'none',
    animId: SFX_TO_ANIM_MAP[id],
    animPriority: 'sfx',
    durationMs: mapped.durationMs,
    priority: 2,
  });
}

export function useElohimReactionSubscription(
  setUi: Dispatch<SetStateAction<ElohimStageUi>>,
  onTriggerAnim?: (id: ElohimAnimId, priority?: ElohimAnimPriority) => void,
  onCancelAnim?: () => void,
): ElohimReactionChannels {
  const timerRef = useRef<number | null>(null);
  const eyeTimerRef = useRef<number | null>(null);
  const blushTimerRef = useRef<number | null>(null);
  const priorityRef = useRef(0);
  const [touchEyeOverride, setTouchEyeOverride] = useState<ElohimEyeLayer>('none');
  const [blushActive, setBlushActive] = useState(false);
  const [recoilEvent, setRecoilEvent] = useState<ElohimRecoilEvent>({ dir: 'none', nonce: 0 });

  useEffect(() => {
    const clearTimer = (ref: { current: number | null }) => {
      if (ref.current !== null) { window.clearTimeout(ref.current); ref.current = null; }
    };

    const unsub = subscribeElohimReactions((ev) => {
      const face = ev.face ?? 'none';
      const pose = ev.pose ?? 'none';
      const durationMs = ev.durationMs ?? 2400;
      const priority = ev.priority ?? 1;

      if (ev.animId) onTriggerAnim?.(ev.animId, ev.animPriority ?? 'call_explicit');
      if (ev.recoil && ev.recoil !== 'none') {
        const dir = ev.recoil;
        setRecoilEvent((prev) => ({ dir, nonce: prev.nonce + 1 }));
      }
      if (ev.blush) {
        clearTimer(blushTimerRef);
        setBlushActive(true);
        blushTimerRef.current = window.setTimeout(() => { blushTimerRef.current = null; setBlushActive(false); }, Math.max(durationMs > 0 ? durationMs : 1600, 1600));
      }

      if (ev.preserveFacePose && ev.eyes) {
        clearTimer(eyeTimerRef);
        setTouchEyeOverride(ev.eyes);
        if (ev.eyes !== 'none' && durationMs > 0) {
          eyeTimerRef.current = window.setTimeout(() => { eyeTimerRef.current = null; setTouchEyeOverride('none'); }, durationMs);
        }
        return;
      }

      if (durationMs <= 0) {
        clearTimer(timerRef); clearTimer(eyeTimerRef); clearTimer(blushTimerRef);
        priorityRef.current = 0;
        setTouchEyeOverride('none');
        setBlushActive(false);
        if (!ev.animId) onCancelAnim?.();
        setUi((s) => ({ ...s, faceOverride: 'none', pose: 'none', eyes: 'none' }));
        return;
      }

      if (face === 'none' && pose === 'none' && (!ev.eyes || ev.eyes === 'none')) {
        if (!ev.animId) {
          clearTimer(timerRef);
          priorityRef.current = 0;
          setUi((s) => ({ ...s, faceOverride: 'none', pose: 'none', eyes: 'none' }));
        }
        return;
      }
      if (timerRef.current !== null && priority < priorityRef.current) return;

      clearTimer(timerRef);
      priorityRef.current = priority;
      setUi((s) => ({ ...s, faceOverride: face, pose, ...(ev.eyes ? { eyes: ev.eyes } : {}) }));
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        priorityRef.current = 0;
        setUi((s) => ({ ...s, faceOverride: 'none', pose: 'none', eyes: 'none' }));
      }, durationMs);
    });

    return () => { unsub(); clearTimer(timerRef); clearTimer(eyeTimerRef); clearTimer(blushTimerRef); priorityRef.current = 0; };
  }, [setUi, onTriggerAnim, onCancelAnim]);

  return { touchEyeOverride, blushActive, recoilEvent };
}
