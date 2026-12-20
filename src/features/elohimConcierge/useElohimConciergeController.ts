/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * State & orchestration hook for ElohimConciergeScreen: manages intro cues,
 * gapless voice loop synced to `isActivelyTyping`, quick prompt chips,
 * hybrid AI submission, and synchronous Voice Call handoff.
 */

import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useAppActions, useAppNavigation } from '../../context/AppContext';
import { useAuthActionsOptional } from '../../context/AuthContext';
import { useSiteControlRuntime } from '../adminCommandCenter/hooks/useSiteControlRuntime';
import { isPageBlockedByHiddenOrbs } from '../adminCommandCenter/utils/hiddenOrbRouteMap';
import { useCallSessionStore } from '../call/callSessionStore';
import {
  createElohimSubmitHooks,
  INITIAL_ELOHIM_UI,
  runElohimPromptFlow,
  type ElohimStageUi,
} from './elohimSubmitFlow';
import {
  ELOHIM_GHOST_EXAMPLES,
  ELOHIM_INTRO_CUES,
  readAlwaysSkipPreference,
  type ElohimChatTurn,
} from './elohimTypes';
import { ElohimVoiceSynth } from './elohimVoiceSynth';
import { useElohimTypewriter } from './useElohimTypewriter';

export interface ElohimControllerParams {
  onSkipToWheel: (alwaysSkip?: boolean) => void;
  onDismissForNavigation: () => void;
  onStartVoiceCall: () => void;
}

export function useElohimConciergeController({
  onSkipToWheel,
  onDismissForNavigation,
  onStartVoiceCall,
}: ElohimControllerParams) {
  const { activePage } = useAppNavigation();
  const { navigateTo, openLiquidGlass, openArt, setArtTab, returnToWelcome } = useAppActions();
  const authActions = useAuthActionsOptional();
  const siteControl = useSiteControlRuntime();

  const synthRef = useRef<ElohimVoiceSynth | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const introTimerRef = useRef<number | null>(null);
  const historyRef = useRef<ElohimChatTurn[]>([]);

  const [ui, setUi] = useState<ElohimStageUi>(INITIAL_ELOHIM_UI);
  const [inputValue, setInputValue] = useState('');
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [ghostIndex, setGhostIndex] = useState(0);
  const [soundMuted, setSoundMuted] = useState(false);
  const [alwaysSkip, setAlwaysSkip] = useState(() => readAlwaysSkipPreference());

  const clearIntroTimer = useCallback(() => {
    if (introTimerRef.current !== null) {
      window.clearTimeout(introTimerRef.current);
      introTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-elohim-concierge', 'true');
    const synth = new ElohimVoiceSynth(false);
    synthRef.current = synth;
    return () => {
      document.documentElement.removeAttribute('data-elohim-concierge');
      clearIntroTimer();
      abortRef.current?.abort();
      synth.dispose();
      synthRef.current = null;
    };
  }, [clearIntroTimer]);

  const settleIdle = useCallback(() => {
    setUi((s) => ({
      ...s, introActive: false, stageState: 'idle', eyes: 'none', faceOverride: 'none', pose: 'none', spotlight: 'none',
    }));
  }, []);

  const applyIntroCue = useCallback(
    (nextIdx: number) => {
      const cue = ELOHIM_INTRO_CUES[nextIdx];
      if (!cue) return settleIdle();
      setUi((s) => ({
        ...s, introIndex: nextIdx, stageState: 'speaking', targetText: cue.text, lineKey: s.lineKey + 1,
        eyes: cue.eyes, faceOverride: 'none', pose: cue.pose ?? 'none', spotlight: cue.spotlight, announcedText: cue.text,
      }));
    },
    [settleIdle],
  );

  const handleLineComplete = useCallback(() => {
    if (!ui.introActive) return;
    const cue = ELOHIM_INTRO_CUES[ui.introIndex];
    if (cue?.endFace) setUi((s) => ({ ...s, pose: 'none', faceOverride: cue.endFace ?? 'none' }));
    clearIntroTimer();
    introTimerRef.current = window.setTimeout(() => {
      if (ui.introIndex + 1 < ELOHIM_INTRO_CUES.length) applyIntroCue(ui.introIndex + 1);
      else settleIdle();
    }, cue?.holdMs ?? 1300);
  }, [ui.introActive, ui.introIndex, clearIntroTimer, applyIntroCue, settleIdle]);

  const { visibleText, isTyping, isActivelyTyping, mouth, completeNow } = useElohimTypewriter({
    targetText: ui.targetText, lineKey: ui.lineKey, streaming: ui.isStreaming, onLineComplete: handleLineComplete,
  });

  useEffect(() => {
    if (isActivelyTyping) synthRef.current?.startTalkingLoop();
    else synthRef.current?.stopTalkingLoop();
  }, [isActivelyTyping]);

  const advanceDialogue = useCallback(() => {
    synthRef.current?.unlock();
    if (isTyping && !ui.isStreaming) return completeNow();
    if (ui.introActive) {
      clearIntroTimer();
      if (ui.introIndex + 1 < ELOHIM_INTRO_CUES.length) applyIntroCue(ui.introIndex + 1);
      else settleIdle();
    }
  }, [isTyping, ui.isStreaming, ui.introActive, ui.introIndex, completeNow, clearIntroTimer, applyIntroCue, settleIdle]);

  const toggleSound = useCallback(() => {
    setSoundMuted((prev) => {
      const next = !prev;
      synthRef.current?.setMuted(next);
      if (!next) synthRef.current?.unlock();
      return next;
    });
  }, []);

  const stopAndSkip = useCallback(
    (persist: boolean) => {
      if (persist) setAlwaysSkip(true);
      abortRef.current?.abort();
      synthRef.current?.stopImmediately();
      onSkipToWheel(persist);
    },
    [onSkipToWheel],
  );

  const startVoiceCall = useCallback(() => {
    abortRef.current?.abort();
    clearIntroTimer();
    synthRef.current?.stopImmediately();
    void useCallSessionStore.getState().startCall();
    onStartVoiceCall();
  }, [clearIntroTimer, onStartVoiceCall]);

  const updateInput = useCallback(
    (value: string) => {
      if (ui.introActive) clearIntroTimer();
      setUi((s) => ({
        ...s,
        introActive: false,
        spotlight: 'none',
        stageState: s.stageState === 'idle' && value.length > 0 ? 'listening' : s.stageState,
      }));
      setInputValue(value);
    },
    [ui.introActive, clearIntroTimer],
  );

  const selectQuickPrompt = useCallback(
    (text: string) => {
      synthRef.current?.unlock();
      clearIntroTimer();
      setUi((s) => ({ ...s, introActive: false, spotlight: 'none', pose: 'none', stageState: 'listening' }));
      setInputValue(text);
    },
    [clearIntroTimer],
  );

  const submitPrompt = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const prompt = inputValue.trim();
      if (!prompt || ui.isStreaming) return;
      synthRef.current?.unlock();
      clearIntroTimer();
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setInputValue('');
      setUi((s) => ({ ...s, introActive: false, spotlight: 'none' }));

      const host = {
        getCurrentPage: () => activePage,
        navigateTo,
        openLiquidGlass,
        openArt,
        setArtTab,
        openProfile: () => authActions?.openProfile?.(),
        returnToWelcome,
        isPageHiddenByAdmin: (pageId: string, opts?: { liquidGlassMode?: string }) =>
          isPageBlockedByHiddenOrbs(pageId, siteControl.hiddenSolarOrbs, opts),
        onDismissForNavigation,
      };
      historyRef.current = await runElohimPromptFlow({
        prompt,
        history: historyRef.current,
        signal: controller.signal,
        host,
        hooks: createElohimSubmitHooks(setUi, settleIdle),
      });
    },
    [inputValue, ui.isStreaming, clearIntroTimer, activePage, navigateTo, openLiquidGlass, openArt, setArtTab, authActions, returnToWelcome, siteControl.hiddenSolarOrbs, onDismissForNavigation, settleIdle],
  );

  const unlockAudio = useCallback(() => synthRef.current?.unlock(), []);
  const triggerAlwaysSkip = useCallback(() => stopAndSkip(true), [stopAndSkip]);
  const skipNow = useCallback(() => stopAndSkip(false), [stopAndSkip]);
  const cycleGhost = useCallback(() => setGhostIndex((i) => (i + 1) % ELOHIM_GHOST_EXAMPLES.length), []);

  return {
    ...ui, effectiveMouth: mouth, visibleText, isTyping, inputValue, isInputFocused, ghostIndex, soundMuted, alwaysSkip,
    setIsInputFocused, unlockAudio, advanceDialogue, toggleSound, triggerAlwaysSkip, skipNow, startVoiceCall, cycleGhost,
    updateInput, selectQuickPrompt, submitPrompt,
  };
}
