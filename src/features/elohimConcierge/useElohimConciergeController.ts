/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * State & orchestration hook for ElohimConciergeScreen: manages intro cues,
 * gapless voice loop synced to `isActivelyTyping`, in-place unified Live Call,
 * extensible SFX/model reaction bus, quick prompt chips, and hybrid AI flow.
 */

import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useAppActions, useAppNavigation } from '../../context/AppContext';
import { useAuthActionsOptional } from '../../context/AuthContext';
import { useSiteControlRuntime } from '../adminCommandCenter/hooks/useSiteControlRuntime';
import { isPageBlockedByHiddenOrbs } from '../adminCommandCenter/utils/hiddenOrbRouteMap';
import { useElohimReactionSubscription } from './elohimReactionBus';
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
import type { ElohimAnimId } from './elohimAnimations';
import { ElohimVoiceSynth } from './elohimVoiceSynth';
import { useElohimAutonomousLife, useElohimIntroAnims } from './useElohimAutonomousLife';
import { useElohimLiveCallBridge } from './useElohimLiveCallBridge';
import { useElohimSpriteAnim } from './useElohimSpriteAnim';
import { splitSpeechWords, useElohimTypewriter } from './useElohimTypewriter';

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
    if (introTimerRef.current !== null) { window.clearTimeout(introTimerRef.current); introTimerRef.current = null; }
  }, []);
  const stopTypewriterAudio = useCallback(() => { synthRef.current?.stopImmediately(); }, []);
  const liveCall = useElohimLiveCallBridge({ onMountCallHost: onStartVoiceCall, onStopTypewriterAudio: stopTypewriterAudio });
  const lastChatReactionAtRef = useRef(0);
  const { activeSpriteAnim, triggerAnim, cancelAnim } = useElohimSpriteAnim();
  const triggerChatReactionAnim = useCallback((id: ElohimAnimId) => {
    const now = Date.now();
    if (now - lastChatReactionAtRef.current < 4000) return;
    lastChatReactionAtRef.current = now;
    triggerAnim(id, 'reaction');
  }, [triggerAnim]);
  useElohimReactionSubscription(setUi, triggerAnim, cancelAnim);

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
    if (!ui.introActive || liveCall.isLiveCallActive) return;
    const cue = ELOHIM_INTRO_CUES[ui.introIndex];
    if (cue?.endFace) setUi((s) => ({ ...s, pose: 'none', faceOverride: cue.endFace ?? 'none' }));
    clearIntroTimer();
    introTimerRef.current = window.setTimeout(() => {
      if (ui.introIndex + 1 < ELOHIM_INTRO_CUES.length) applyIntroCue(ui.introIndex + 1);
      else settleIdle();
    }, cue?.holdMs ?? 1300);
  }, [ui.introActive, ui.introIndex, liveCall.isLiveCallActive, clearIntroTimer, applyIntroCue, settleIdle]);

  const { words, revealedCount, visibleText, isTyping, isActivelyTyping, mouth, completeNow } = useElohimTypewriter({
    targetText: ui.targetText, lineKey: ui.lineKey, streaming: ui.isStreaming, onLineComplete: handleLineComplete,
  });

  useEffect(() => {
    if (isActivelyTyping && !liveCall.isLiveCallActive) synthRef.current?.startTalkingLoop();
    else synthRef.current?.stopTalkingLoop();
  }, [isActivelyTyping, liveCall.isLiveCallActive]);

  const advanceDialogue = useCallback(() => {
    if (liveCall.isLiveCallActive) return;
    synthRef.current?.unlock();
    if (isTyping && !ui.isStreaming) return completeNow();
    if (ui.introActive) {
      clearIntroTimer();
      if (ui.introIndex + 1 < ELOHIM_INTRO_CUES.length) applyIntroCue(ui.introIndex + 1);
      else settleIdle();
    }
  }, [liveCall.isLiveCallActive, isTyping, ui.isStreaming, ui.introActive, ui.introIndex, completeNow, clearIntroTimer, applyIntroCue, settleIdle]);

  const toggleSound = useCallback(() => {
    setSoundMuted((prev) => {
      const next = !prev;
      synthRef.current?.setMuted(next);
      if (!next) synthRef.current?.unlock();
      return next;
    });
  }, []);

  const stopAndSkip = useCallback((persist: boolean) => {
    if (persist) setAlwaysSkip(true);
    abortRef.current?.abort();
    synthRef.current?.stopImmediately();
    onSkipToWheel(persist);
  }, [onSkipToWheel]);

  const toggleVoiceCall = useCallback(() => {
    if (liveCall.isLiveCallActive) return liveCall.endInPlaceCall();
    abortRef.current?.abort();
    clearIntroTimer();
    setUi((s) => ({ ...s, introActive: false, spotlight: 'none', statusWhisper: '', eyes: 'none', pose: 'none', faceOverride: 'none' }));
    liveCall.startInPlaceCall();
  }, [liveCall, clearIntroTimer]);

  const updateInput = useCallback((value: string) => {
    if (ui.introActive) clearIntroTimer();
    setUi((s) => ({ ...s, introActive: false, spotlight: 'none', stageState: s.stageState === 'idle' && value.length > 0 ? 'listening' : s.stageState }));
    setInputValue(value);
  }, [ui.introActive, clearIntroTimer]);

  const selectQuickPrompt = useCallback((text: string) => {
    synthRef.current?.unlock();
    clearIntroTimer();
    setUi((s) => ({ ...s, introActive: false, spotlight: 'none', pose: 'none', stageState: 'listening' }));
    setInputValue(text);
  }, [clearIntroTimer]);

  const submitPrompt = useCallback(async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const prompt = inputValue.trim();
    if (!prompt) return;
    if (liveCall.isLiveCallActive) {
      liveCall.sendLiveText(prompt);
      setInputValue('');
      return;
    }
    if (ui.isStreaming) return;
    synthRef.current?.unlock();
    clearIntroTimer();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setInputValue('');
    setUi((s) => ({ ...s, introActive: false, spotlight: 'none' }));

    historyRef.current = await runElohimPromptFlow({
      prompt, history: historyRef.current, signal: controller.signal,
      host: {
        getCurrentPage: () => activePage, navigateTo, openLiquidGlass, openArt, setArtTab,
        openProfile: () => authActions?.openProfile?.(), returnToWelcome,
        isPageHiddenByAdmin: (pageId, opts) => isPageBlockedByHiddenOrbs(pageId, siteControl.hiddenSolarOrbs, opts),
        onDismissForNavigation,
      },
      hooks: createElohimSubmitHooks(setUi, settleIdle, triggerChatReactionAnim),
    });
  }, [inputValue, liveCall, ui.isStreaming, clearIntroTimer, activePage, navigateTo, openLiquidGlass, openArt, setArtTab, authActions, returnToWelcome, siteControl.hiddenSolarOrbs, onDismissForNavigation, settleIdle, triggerChatReactionAnim]);

  const isLive = liveCall.isLiveCallActive;
  const effectiveMouth = isLive ? liveCall.liveMouth : mouth;
  const effectiveVisibleText = isLive ? liveCall.liveTranscript || (liveCall.isLiveConnecting ? 'كنوصلك دابا...' : 'راني كنسمعك...') : visibleText;
  const speechWords = isLive ? splitSpeechWords(effectiveVisibleText) : words;
  const revealedWordCount = isLive ? speechWords.length : revealedCount;
  const effectiveStageState = isLive ? (liveCall.isLiveSpeaking ? 'speaking' : liveCall.isLiveConnecting ? 'thinking' : 'listening') : ui.stageState;

  useElohimIntroAnims(ui.introActive, ui.introIndex, isLive, triggerAnim);
  const { onVoiceButtonHoverStart, onVoiceButtonHoverEnd } = useElohimAutonomousLife({
    isThinking: effectiveStageState === 'thinking', isSpeaking: effectiveStageState === 'speaking' || isTyping,
    isVoiceCallActive: isLive, isIntroRunning: ui.introActive, draftText: inputValue, triggerAnim,
  });

  return {
    ...ui, activeSpriteAnim, effectiveMouth, effectiveVisibleText, speechWords, revealedWordCount, effectiveStageState,
    isLiveCallActive: isLive, liveMuted: liveCall.liveMuted,
    visibleText, isTyping, inputValue, isInputFocused, ghostIndex, soundMuted, alwaysSkip, setIsInputFocused,
    unlockAudio: useCallback(() => synthRef.current?.unlock(), []),
    advanceDialogue, toggleSound,
    triggerAlwaysSkip: useCallback(() => stopAndSkip(true), [stopAndSkip]),
    skipNow: useCallback(() => stopAndSkip(false), [stopAndSkip]),
    toggleVoiceCall, toggleLiveMic: liveCall.toggleLiveMic,
    onVoiceButtonHoverStart, onVoiceButtonHoverEnd,
    cycleGhost: useCallback(() => setGhostIndex((i) => (i + 1) % ELOHIM_GHOST_EXAMPLES.length), []),
    updateInput, selectQuickPrompt, submitPrompt,
  };
}
