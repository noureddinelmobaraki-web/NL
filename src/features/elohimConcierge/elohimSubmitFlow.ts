/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Extracted UI state model and prompt-submission orchestrator for Elohim Concierge:
 * streams leak-proof hybrid AI replies, applies Tier 1 `<nl_mood>` micro-patches,
 * defers explicit `[[ANIM:<id>]]` tags until post-speech, cancels wait clips on
 * first token, and dispatches `<nl_action>` sequences via AgentActionDispatcher.
 */

import type { Dispatch, SetStateAction } from 'react';
import type { ControlNlSiteArgs } from '../agentControl/types';
import {
  getDarijaActionStatus,
  runElohimActions,
  type ElohimActionHost,
} from './elohimActionRunner';
import { streamElohimConciergeReply } from './elohimAiClient';
import {
  inferDeterministicTier1Mood,
  parseElohimAnimTag,
  sanitizeStreamingAnimText,
} from './elohimAnimDirector';
import type { ElohimAnimId } from './elohimAnimations';
import { resolveElohimMood } from './elohimSpriteManifest';
import {
  ELOHIM_INTRO_CUES,
  ELOHIM_OFFLINE_MESSAGE,
  type ElohimChatTurn,
  type ElohimEyeLayer,
  type ElohimFaceOverride,
  type ElohimPoseLayer,
  type ElohimSpotlightTarget,
  type ElohimStageState,
} from './elohimTypes';

export interface ElohimStageUi {
  stageState: ElohimStageState;
  introIndex: number;
  introActive: boolean;
  targetText: string;
  lineKey: number;
  isStreaming: boolean;
  statusWhisper: string;
  announcedText: string;
  eyes: ElohimEyeLayer;
  faceOverride: ElohimFaceOverride;
  pose: ElohimPoseLayer;
  spotlight: ElohimSpotlightTarget;
}

export const INITIAL_ELOHIM_UI: ElohimStageUi = {
  stageState: 'speaking',
  introIndex: 0,
  introActive: true,
  targetText: ELOHIM_INTRO_CUES[0].text,
  lineKey: 0,
  isStreaming: false,
  statusWhisper: '',
  announcedText: ELOHIM_INTRO_CUES[0].text,
  eyes: ELOHIM_INTRO_CUES[0].eyes,
  faceOverride: 'none',
  pose: ELOHIM_INTRO_CUES[0].pose ?? 'none',
  spotlight: ELOHIM_INTRO_CUES[0].spotlight,
};

export interface ElohimSubmitHooks {
  setStageState: (s: ElohimStageState) => void;
  setEyes: (e: ElohimEyeLayer) => void;
  setFaceOverride: (f: ElohimFaceOverride) => void;
  setPose: (p: ElohimPoseLayer) => void;
  setIsStreaming: (v: boolean) => void;
  setTargetText: (t: string) => void;
  bumpLineKey: () => void;
  setStatusWhisper: (s: string) => void;
  setAnnouncedText: (s: string) => void;
  settleIdle: () => void;
  queuePostSpeechAnim?: (id: ElohimAnimId) => void;
  clearPostSpeechAnim?: () => void;
  onFirstToken?: () => void;
}

export interface ElohimSubmitCallbacks {
  queuePostSpeechAnim?: (id: ElohimAnimId) => void;
  clearPostSpeechAnim?: () => void;
  onFirstToken?: () => void;
}

export function createElohimSubmitHooks(
  setUi: Dispatch<SetStateAction<ElohimStageUi>>,
  settleIdle: () => void,
  callbacks: ElohimSubmitCallbacks = {},
): ElohimSubmitHooks {
  return {
    setStageState: (stageState) => setUi((s) => ({ ...s, stageState })),
    setEyes: (eyes) => setUi((s) => ({ ...s, eyes })),
    setFaceOverride: (faceOverride) => setUi((s) => ({ ...s, faceOverride })),
    setPose: (pose) => setUi((s) => ({ ...s, pose })),
    setIsStreaming: (isStreaming) => setUi((s) => ({ ...s, isStreaming })),
    setTargetText: (targetText) => setUi((s) => ({ ...s, targetText })),
    bumpLineKey: () => setUi((s) => ({ ...s, lineKey: s.lineKey + 1 })),
    setStatusWhisper: (statusWhisper) => setUi((s) => ({ ...s, statusWhisper })),
    setAnnouncedText: (announcedText) => setUi((s) => ({ ...s, announcedText })),
    settleIdle,
    queuePostSpeechAnim: callbacks.queuePostSpeechAnim,
    clearPostSpeechAnim: callbacks.clearPostSpeechAnim,
    onFirstToken: callbacks.onFirstToken,
  };
}

export async function runElohimPromptFlow(params: {
  prompt: string;
  history: ElohimChatTurn[];
  signal: AbortSignal;
  host: ElohimActionHost;
  hooks: ElohimSubmitHooks;
}): Promise<ElohimChatTurn[]> {
  const { prompt, history, signal, host, hooks } = params;

  hooks.setStageState('thinking');
  hooks.setEyes('eyes_thinking');
  hooks.setFaceOverride('none');
  hooks.setPose('none');
  hooks.setIsStreaming(true);
  hooks.setTargetText('');
  hooks.bumpLineKey();
  hooks.setStatusWhisper('');

  const collectedActions: ControlNlSiteArgs[] = [];
  let appliedMood: { face: ElohimFaceOverride; pose: ElohimPoseLayer } | null = null;
  let animQueued = false;
  let firstTokenEmitted = false;

  try {
    const result = await streamElohimConciergeReply({
      history,
      userText: prompt,
      signal,
      callbacks: {
        onTextDelta: (_delta, fullText) => {
          const sanitized = sanitizeStreamingAnimText(fullText);
          if (sanitized.animId && !animQueued) {
            animQueued = true;
            hooks.queuePostSpeechAnim?.(sanitized.animId);
          }
          if (sanitized.holdForTag || !sanitized.cleanText) return;
          if (!firstTokenEmitted) {
            firstTokenEmitted = true;
            hooks.onFirstToken?.();
          }
          hooks.setStageState('speaking');
          hooks.setEyes('none');
          if (!appliedMood) {
            hooks.setFaceOverride('none');
            hooks.setPose('none');
          }
          hooks.setTargetText(sanitized.cleanText);
        },
        onActionStart: () => {
          hooks.setStatusWhisper('صبر...');
        },
        onActionComplete: (action) => {
          collectedActions.push(action);
        },
        onMood: (rawMood) => {
          const resolved = resolveElohimMood(rawMood);
          if (resolved) {
            appliedMood = resolved;
            hooks.setFaceOverride(resolved.face);
            hooks.setPose(resolved.pose);
          }
        },
      },
    });

    if (signal.aborted) return history;

    hooks.setIsStreaming(false);
    const pendingActions = collectedActions.length > 0 ? collectedActions : result.actions;
    const { cleanText, animId } = parseElohimAnimTag(result.text);
    const replyText =
      cleanText || (pendingActions.length > 0 ? getDarijaActionStatus() : 'شنو بغيتي ندير ليك دابا؟');
    if (!firstTokenEmitted && replyText) {
      firstTokenEmitted = true;
      hooks.onFirstToken?.();
    }
    hooks.setTargetText(replyText);
    hooks.setAnnouncedText(replyText);

    if (!animQueued && animId) {
      animQueued = true;
      hooks.queuePostSpeechAnim?.(animId);
    }

    if (!appliedMood) {
      const deterministicTier1 = inferDeterministicTier1Mood(prompt, replyText);
      if (deterministicTier1) {
        appliedMood = {
          face: deterministicTier1.face ?? 'none',
          pose: deterministicTier1.pose ?? 'none',
        };
      }
    }

    const nextHistory: ElohimChatTurn[] = [
      ...history.slice(-6),
      { role: 'user', content: prompt },
      { role: 'assistant', content: replyText },
    ];

    if (pendingActions.length > 0) {
      hooks.setStageState('speaking');
      hooks.setEyes('none');
      hooks.setStatusWhisper('صبر...');
      const outcome = await runElohimActions(pendingActions, host, signal);
      if (!signal.aborted) {
        hooks.setStatusWhisper(outcome.statusText);
        if (outcome.navigated) hooks.clearPostSpeechAnim?.();
        else hooks.settleIdle();
      }
    } else {
      hooks.setStatusWhisper('');
      hooks.setStageState('idle');
      hooks.setEyes('none');
      hooks.setFaceOverride(appliedMood?.face ?? 'none');
      hooks.setPose(appliedMood?.pose ?? 'none');
    }

    return nextHistory;
  } catch {
    if (signal.aborted) return history;
    hooks.clearPostSpeechAnim?.();
    hooks.setIsStreaming(false);
    hooks.setStageState('idle');
    hooks.setEyes('none');
    hooks.setFaceOverride('none');
    hooks.setPose('pose_hand_head');
    hooks.setStatusWhisper('');
    hooks.setTargetText(ELOHIM_OFFLINE_MESSAGE);
    hooks.bumpLineKey();
    hooks.setAnnouncedText(ELOHIM_OFFLINE_MESSAGE);
    return history;
  }
}
