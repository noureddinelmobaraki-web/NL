/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * State & orchestration hook for ElohimConciergeScreen: manages intro cues,
 * RPG typewriter blips, hybrid AI submission, and synchronous Voice Call handoff.
 */

import { type Dispatch, type FormEvent, type SetStateAction, useCallback, useEffect, useRef, useState } from 'react';
import { useAppActions, useAppNavigation } from '../../context/AppContext';
import { useAuthActionsOptional } from '../../context/AuthContext';
import { useSiteControlRuntime } from '../adminCommandCenter/hooks/useSiteControlRuntime';
import { isPageBlockedByHiddenOrbs } from '../adminCommandCenter/utils/hiddenOrbRouteMap';
import { useCallSessionStore } from '../call/callSessionStore';
import { runElohimPromptFlow, type ElohimSubmitHooks } from './elohimSubmitFlow';
import {
  ELOHIM_GHOST_EXAMPLES,
  ELOHIM_INTRO_CUES,
  readAlwaysSkipPreference,
  type ElohimChatTurn,
  type ElohimEyeLayer,
  type ElohimFaceOverride,
  type ElohimSpotlightTarget,
  type ElohimStageState,
} from './elohimTypes';
import { ElohimVoiceSynth } from './elohimVoiceSynth';
import { useElohimTypewriter } from './useElohimTypewriter';

export interface ElohimControllerParams {
  onSkipToWheel: (alwaysSkip?: boolean) => void;
  onDismissForNavigation: () => void;
  onStartVoiceCall: () => void;
}

interface ElohimStageUi {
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
  spotlight: ElohimSpotlightTarget;
}

const INITIAL_UI: ElohimStageUi = {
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
  spotlight: ELOHIM_INTRO_CUES[0].spotlight,
};

function createSubmitHooks(
  setUi: Dispatch<SetStateAction<ElohimStageUi>>,
  settleIdle: () => void,
): ElohimSubmitHooks {
  return {
    setStageState: (stageState) => setUi((s) => ({ ...s, stageState })),
    setEyes: (eyes) => setUi((s) => ({ ...s, eyes })),
    setFaceOverride: (faceOverride) => setUi((s) => ({ ...s, faceOverride })),
    setIsStreaming: (isStreaming) => setUi((s) => ({ ...s, isStreaming })),
    setTargetText: (targetText) => setUi((s) => ({ ...s, targetText })),
    bumpLineKey: () => setUi((s) => ({ ...s, lineKey: s.lineKey + 1 })),
    setStatusWhisper: (statusWhisper) => setUi((s) => ({ ...s, statusWhisper })),
    setAnnouncedText: (announcedText) => setUi((s) => ({ ...s, announcedText })),
    settleIdle,
  };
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

  const [ui, setUi] = useState<ElohimStageUi>(INITIAL_UI);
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
    setUi((s) => ({ ...s, introActive: false, stageState: 'idle', eyes: 'none', faceOverride: 'none', spotlight: 'none' }));
  }, []);

  const applyIntroCue = useCallback(
    (nextIdx: number) => {
      const cue = ELOHIM_INTRO_CUES[nextIdx];
      if (!cue) return settleIdle();
      setUi((s) => ({
        ...s,
        introIndex: nextIdx,
        stageState: 'speaking',
        targetText: cue.text,
        lineKey: s.lineKey + 1,
        eyes: cue.eyes,
        faceOverride: 'none',
        spotlight: cue.spotlight,
        announcedText: cue.text,
      }));
    },
    [settleIdle],
  );

  const handleLineComplete = useCallback(() => {
    if (!ui.introActive) return;
    const cue = ELOHIM_INTRO_CUES[ui.introIndex];
    if (cue?.endFace) setUi((s) => ({ ...s, faceOverride: cue.endFace ?? 'none' }));
    clearIntroTimer();
    introTimerRef.current = window.setTimeout(() => {
      if (ui.introIndex + 1 < ELOHIM_INTRO_CUES.length) applyIntroCue(ui.introIndex + 1);
      else settleIdle();
    }, cue?.holdMs ?? 1300);
  }, [ui.introActive, ui.introIndex, clearIntroTimer, applyIntroCue, settleIdle]);

  const { visibleText, isTyping, mouth, completeNow } = useElohimTypewriter({
    targetText: ui.targetText,
    lineKey: ui.lineKey,
    streaming: ui.isStreaming,
    onBlip: useCallback((ch: string) => synthRef.current?.blip(ch), []),
    onLineComplete: handleLineComplete,
  });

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
      setUi((s) => ({ ...s, introActive: false, stageState: s.stageState === 'idle' && value.length > 0 ? 'listening' : s.stageState }));
      setInputValue(value);
    },
    [ui.introActive, clearIntroTimer],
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

      historyRef.current = await runElohimPromptFlow({
        prompt,
        history: historyRef.current,
        signal: controller.signal,
        host: {
          getCurrentPage: () => activePage,
          navigateTo,
          openLiquidGlass,
          openArt,
          setArtTab,
          openProfile: () => authActions?.openProfile?.(),
          returnToWelcome,
          isPageHiddenByAdmin: (pageId, opts) => isPageBlockedByHiddenOrbs(pageId, siteControl.hiddenSolarOrbs, opts),
          onDismissForNavigation,
        },
        hooks: createSubmitHooks(setUi, settleIdle),
      });
    },
    [inputValue, ui.isStreaming, clearIntroTimer, activePage, navigateTo, openLiquidGlass, openArt, setArtTab, authActions, returnToWelcome, siteControl.hiddenSolarOrbs, onDismissForNavigation, settleIdle],
  );

  return {
    ...ui,
    effectiveMouth: !isTyping && ui.stageState === 'idle' ? ('mouth_soft_smile' as const) : mouth,
    visibleText, isTyping, inputValue, isInputFocused, ghostIndex, soundMuted, alwaysSkip, setIsInputFocused,
    unlockAudio: useCallback(() => synthRef.current?.unlock(), []),
    advanceDialogue, toggleSound,
    triggerAlwaysSkip: useCallback(() => stopAndSkip(true), [stopAndSkip]),
    skipNow: useCallback(() => stopAndSkip(false), [stopAndSkip]),
    startVoiceCall,
    cycleGhost: useCallback(() => setGhostIndex((i) => (i + 1) % ELOHIM_GHOST_EXAMPLES.length), []),
    updateInput, submitPrompt,
  };
}
