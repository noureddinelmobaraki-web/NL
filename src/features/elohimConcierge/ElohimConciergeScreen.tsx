/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Elohim AI Concierge Sanctum — Root `/` entry experience for NL.
 */

import { Fragment, type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef } from 'react';
import { ArrowUpLeft, Send } from 'lucide-react';
import './elohimSanctum.css';
import './elohimFogLayer.css';
import './elohimStageV7.css';
import { ElohimBackdropMedia } from './ElohimBackdropMedia';
import { ElohimTopbar, ElohimVoiceControls } from './ElohimChromeControls';
import { ElohimCrownMistCanopy } from './ElohimCrownMistCanopy';
import { ElohimFramelessMediaStage } from './ElohimFramelessMediaStage';
import { ElohimMatrixThinkingHalo } from './ElohimMatrixThinkingHalo';
import { ElohimPortraitRig } from './ElohimPortraitRig';
import { ElohimVolumetricFog } from './ElohimVolumetricFog';
import { useElohimBackdropConfig } from './elohimBackdropConfig';
import { ELOHIM_FOG_DEFAULT, FOG_STATE_MODIFIERS } from './elohimFogShaders';
import { useElohimMediaStageStore } from './elohimMediaStageStore';
import { ELOHIM_GHOST_EXAMPLES, ELOHIM_QUICK_PROMPTS } from './elohimTypes';
import { useElohimConciergeController } from './useElohimConciergeController';
import { useElohimStageChoreography } from './useElohimStageChoreography';
import { useElohimVisualViewport } from './useElohimVisualViewport';

export interface ElohimConciergeScreenProps {
  onSkipToWheel: (alwaysSkip?: boolean) => void;
  onDismissForNavigation: () => void;
  onStartVoiceCall: () => void;
}

const INLINE_TOKEN_RE = /(Voice|PDF|music-battle|room)/g;

function renderStyledSpeech(text: string): ReactNode {
  if (!text) return '\u00A0';
  return text.split(INLINE_TOKEN_RE).map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={`${idx}-${part}`} className="elohim-inline-token" dir="ltr">{part}</span>
    ) : (
      <Fragment key={idx}>{part}</Fragment>
    ),
  );
}

export function ElohimConciergeScreen({
  onSkipToWheel, onDismissForNavigation, onStartVoiceCall,
}: ElohimConciergeScreenProps) {
  const stageRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useElohimVisualViewport(stageRef);

  const ctrl = useElohimConciergeController({ onSkipToWheel, onDismissForNavigation, onStartVoiceCall });
  const activeMedia = useElohimMediaStageStore((s) => s.activeMedia);
  const isPresenting = Boolean(activeMedia);

  useEffect(() => {
    useElohimMediaStageStore.getState().setElohimHomeMounted(true);
    return () => {
      const latest = useElohimMediaStageStore.getState();
      latest.setElohimHomeMounted(false);
      latest.clearMedia();
    };
  }, []);

  const { stageHoldPose } = useElohimStageChoreography({ isPresenting, triggerAnim: ctrl.triggerAnim });

  const handleStageKeyDown = useCallback((e: KeyboardEvent<HTMLElement>) => {
    if (document.activeElement === inputRef.current) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctrl.advanceDialogue(); }
  }, [ctrl]);

  const handleQuickPromptClick = useCallback((prompt: string) => {
    ctrl.selectQuickPrompt(prompt);
    inputRef.current?.focus();
  }, [ctrl]);

  const { backdrop } = useElohimBackdropConfig();
  const showGhost = ctrl.inputValue.length === 0 && !ctrl.isInputFocused;

  return (
    <main
      ref={stageRef} data-nl-skin="elohim-sanctum" data-state={ctrl.effectiveStageState}
      data-presenting={isPresenting ? 'true' : 'false'}
      data-input-focused={ctrl.isInputFocused ? 'true' : 'false'} className="elohim-stage" aria-label="NL"
      onPointerDown={ctrl.unlockAudio} onKeyDown={handleStageKeyDown}
    >
      <ElohimBackdropMedia />
      <div className="elohim-aura-primary" aria-hidden="true" />
      <div className="elohim-aura-secondary" aria-hidden="true" />
      <div className="elohim-vignette" aria-hidden="true" />
      <ElohimVolumetricFog stageState={ctrl.effectiveStageState} hasCustomBackdrop={Boolean(backdrop?.url)} />
      <div className="elohim-grain" aria-hidden="true" />
      <div className="elohim-spotlight-dim" data-active={ctrl.spotlight !== 'none' ? 'true' : 'false'} aria-hidden="true" />

      <ElohimTopbar
        soundMuted={ctrl.soundMuted} alwaysSkip={ctrl.alwaysSkip}
        onToggleSound={ctrl.toggleSound} onTriggerAlwaysSkip={ctrl.triggerAlwaysSkip} onSkipNow={ctrl.skipNow}
      />

      <ElohimMatrixThinkingHalo active={ctrl.effectiveStageState === 'thinking'} presenting={isPresenting} />

      <ElohimPortraitRig
        eyes={ctrl.eyes} mouth={ctrl.effectiveMouth} faceOverride={ctrl.faceOverride}
        pose={ctrl.pose !== 'none' ? ctrl.pose : stageHoldPose}
        stageState={ctrl.effectiveStageState} activeSpriteAnim={ctrl.activeSpriteAnim}
        touchEyeOverride={ctrl.touchEyeOverride} blushActive={ctrl.blushActive} recoilEvent={ctrl.recoilEvent}
        fogLightWrap={ELOHIM_FOG_DEFAULT.lightWrap * FOG_STATE_MODIFIERS[ctrl.effectiveStageState].lightWrapMul}
      />

      <ElohimCrownMistCanopy presenting={isPresenting} />
      <ElohimFramelessMediaStage />

      <section className="elohim-dialogue-mist">
        <div className="elohim-dock">
          <div
            className="elohim-dialogue-zone" role="button" tabIndex={0} aria-label="Advance dialogue"
            onClick={ctrl.advanceDialogue}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctrl.advanceDialogue(); } }}
          >
            <div className="elohim-status-whisper" aria-hidden="true">{ctrl.statusWhisper}</div>
            <div className="elohim-speech-grid">
              <p className="elohim-speech-live" aria-hidden="true">
                {ctrl.speechWords.length === 0 ? '\u00A0' : ctrl.speechWords.map((word, idx) => (
                  <span key={`${ctrl.lineKey}-${idx}`} className="elohim-word" data-visible={idx < ctrl.revealedWordCount ? 'true' : 'false'}>
                    {renderStyledSpeech(word)}
                  </span>
                ))}
                {!ctrl.isLiveCallActive && ctrl.effectiveStageState === 'thinking' && (
                  <span className="elohim-caret" aria-hidden="true" />
                )}
              </p>
            </div>
          </div>

          <div className="elohim-quick-row" role="group" aria-label="Quick requests">
            {ELOHIM_QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt} type="button" className="elohim-quick-chip" data-compact-touch="true"
                onClick={() => handleQuickPromptClick(prompt)}
              >
                <span>{prompt}</span>
                <ArrowUpLeft size={12} className="elohim-quick-arrow" aria-hidden="true" />
              </button>
            ))}
          </div>

          <form className="elohim-command-row" onSubmit={ctrl.submitPrompt}>
            <div className="elohim-input-wrap" data-spotlight={ctrl.spotlight === 'input' ? 'true' : 'false'}>
              {showGhost && (
                <span dir="rtl" lang="ar" className="elohim-wave-text" aria-hidden="true" onAnimationIteration={ctrl.cycleGhost}>
                  {ELOHIM_GHOST_EXAMPLES[ctrl.ghostIndex]}
                </span>
              )}
              <input
                ref={inputRef} type="text" className="elohim-input" value={ctrl.inputValue}
                onChange={(e) => ctrl.updateInput(e.target.value)} onFocus={ctrl.onInputFocus}
                onBlur={() => ctrl.setIsInputFocused(false)} aria-label="Write your request"
                autoComplete="off" enterKeyHint="send"
              />
              <button
                type="submit" className="elohim-send-btn"
                disabled={!ctrl.inputValue.trim() || (!ctrl.isLiveCallActive && ctrl.isStreaming)} aria-label="Send"
              >
                <Send size={17} aria-hidden="true" />
              </button>
            </div>

            <ElohimVoiceControls
              isLive={ctrl.isLiveCallActive} liveMuted={ctrl.liveMuted} spotlightVoice={ctrl.spotlight === 'voice'}
              onToggleVoiceCall={ctrl.toggleVoiceCall} onToggleLiveMic={ctrl.toggleLiveMic}
            />
          </form>
        </div>
      </section>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{ctrl.announcedText}</div>
    </main>
  );
}

export default ElohimConciergeScreen;
