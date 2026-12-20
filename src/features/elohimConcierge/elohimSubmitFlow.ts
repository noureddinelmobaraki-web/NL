/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Extracted prompt-submission orchestrator for Elohim Concierge:
 * streams hybrid AI replies, updates stage expressions, and dispatches `<nl_action>` payloads.
 */

import type { ControlNlSiteArgs } from '../agentControl/types';
import {
  getDarijaActionStatus,
  runElohimAction,
  type ElohimActionHost,
} from './elohimActionRunner';
import { shouldUseLiveSearchModel, streamElohimConciergeReply } from './elohimAiClient';
import type {
  ElohimChatTurn,
  ElohimEyeLayer,
  ElohimFaceOverride,
  ElohimStageState,
} from './elohimTypes';

export interface ElohimSubmitHooks {
  setStageState: (s: ElohimStageState) => void;
  setEyes: (e: ElohimEyeLayer) => void;
  setFaceOverride: (f: ElohimFaceOverride) => void;
  setIsStreaming: (v: boolean) => void;
  setTargetText: (t: string) => void;
  bumpLineKey: () => void;
  setStatusWhisper: (s: string) => void;
  setAnnouncedText: (s: string) => void;
  settleIdle: () => void;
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
  hooks.setIsStreaming(true);
  hooks.setTargetText('');
  hooks.bumpLineKey();
  hooks.setStatusWhisper(
    shouldUseLiveSearchModel(prompt) ? 'كيقلّب فالمعلومات المباشرة...' : 'إلوهيم كيفكّر...',
  );

  let firstAction: ControlNlSiteArgs | null = null;

  try {
    const result = await streamElohimConciergeReply({
      history,
      userText: prompt,
      signal,
      callbacks: {
        onTextDelta: (_delta, fullText) => {
          hooks.setStageState('speaking');
          hooks.setEyes('none');
          hooks.setFaceOverride('none');
          hooks.setStatusWhisper('');
          hooks.setTargetText(fullText);
        },
        onActionStart: () => {
          hooks.setStatusWhisper('كنجهّز الطلب ديالك...');
        },
        onActionComplete: (action) => {
          if (!firstAction) firstAction = action;
        },
      },
    });

    if (signal.aborted) return history;

    hooks.setIsStreaming(false);
    const replyText =
      result.text ||
      (firstAction ? getDarijaActionStatus(firstAction) : 'حاضر، شنو بغيتي ندير ليك دابا؟');
    hooks.setTargetText(replyText);
    hooks.setAnnouncedText(replyText);

    const nextHistory: ElohimChatTurn[] = [
      ...history.slice(-6),
      { role: 'user', content: prompt },
      { role: 'assistant', content: replyText },
    ];

    const pendingAction = firstAction ?? result.actions[0] ?? null;
    if (pendingAction) {
      hooks.setStageState('speaking');
      hooks.setEyes('none');
      hooks.setFaceOverride('happy_eyes_smile');
      hooks.setStatusWhisper(getDarijaActionStatus(pendingAction));
      const outcome = await runElohimAction(pendingAction, host, signal);
      if (!outcome.ok && !signal.aborted) {
        hooks.setStageState('idle');
        hooks.setFaceOverride('surprised_oh');
        hooks.setStatusWhisper(outcome.statusText);
      }
    } else {
      hooks.setStatusWhisper('');
      hooks.settleIdle();
    }

    return nextHistory;
  } catch (err: unknown) {
    if (signal.aborted) return history;
    hooks.setIsStreaming(false);
    const msg =
      err instanceof Error && err.message
        ? err.message
        : 'وقع مشكل صغير فالاتصال، جرب تكتب ليا مرة أخرى.';
    hooks.setStageState('idle');
    hooks.setEyes('none');
    hooks.setFaceOverride('surprised_oh');
    hooks.setStatusWhisper('');
    hooks.setTargetText(msg);
    hooks.bumpLineKey();
    hooks.setAnnouncedText(msg);
    return history;
  }
}
