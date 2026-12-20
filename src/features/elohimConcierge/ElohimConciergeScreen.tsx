/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Elohim AI Concierge Sanctum — Root `/` entry experience for NL.
 */

import { type KeyboardEvent, useCallback, useRef } from 'react';
import { ArrowRight, FastForward, Mic, Send, Volume2, VolumeX } from 'lucide-react';
import { ElohimPortraitRig } from './ElohimPortraitRig';
import { ELOHIM_GHOST_EXAMPLES } from './elohimTypes';
import { useElohimConciergeController } from './useElohimConciergeController';
import { useElohimVisualViewport } from './useElohimVisualViewport';
import './elohimSanctum.css';

export interface ElohimConciergeScreenProps {
  onSkipToWheel: (alwaysSkip?: boolean) => void;
  onDismissForNavigation: () => void;
  onStartVoiceCall: () => void;
}

export function ElohimConciergeScreen({
  onSkipToWheel,
  onDismissForNavigation,
  onStartVoiceCall,
}: ElohimConciergeScreenProps) {
  const stageRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useElohimVisualViewport(stageRef);

  const ctrl = useElohimConciergeController({
    onSkipToWheel,
    onDismissForNavigation,
    onStartVoiceCall,
  });

  const handleStageKeyDown = useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      if (document.activeElement === inputRef.current) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        ctrl.advanceDialogue();
      }
    },
    [ctrl],
  );

  const showGhost = ctrl.inputValue.length === 0 && !ctrl.isInputFocused;

  return (
    <main
      ref={stageRef}
      data-nl-skin="elohim-sanctum"
      data-state={ctrl.stageState}
      className="elohim-stage"
      aria-label="Elohim AI Concierge"
      onPointerDown={ctrl.unlockAudio}
      onKeyDown={handleStageKeyDown}
    >
      <div className="elohim-aura-primary" aria-hidden="true" />
      <div className="elohim-aura-secondary" aria-hidden="true" />
      <div className="elohim-vignette" aria-hidden="true" />
      <div className="elohim-grain" aria-hidden="true" />

      <header className="elohim-topbar">
        <div className="elohim-top-left">
          <button
            type="button"
            className="elohim-chrome-btn"
            onClick={ctrl.toggleSound}
            aria-label={ctrl.soundMuted ? 'Unmute sound' : 'Mute sound'}
          >
            {ctrl.soundMuted ? (
              <VolumeX size={16} aria-hidden="true" />
            ) : (
              <Volume2 size={16} aria-hidden="true" />
            )}
            <span>{ctrl.soundMuted ? 'Mute' : 'Sound'}</span>
          </button>
          <span className="elohim-brand">ELOHIM</span>
        </div>

        <div className="elohim-top-right">
          <button
            type="button"
            className="elohim-chrome-btn"
            data-active={ctrl.alwaysSkip ? 'true' : 'false'}
            onClick={ctrl.triggerAlwaysSkip}
          >
            <FastForward size={15} aria-hidden="true" />
            <span>Always skip</span>
          </button>
          <button
            type="button"
            className="elohim-chrome-btn elohim-chrome-btn--pill"
            onClick={ctrl.skipNow}
          >
            <span>Skip</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </header>

      <ElohimPortraitRig
        eyes={ctrl.eyes}
        mouth={ctrl.effectiveMouth}
        faceOverride={ctrl.faceOverride}
        stageState={ctrl.stageState}
      />

      <section className="elohim-dialogue-mist">
        <div className="elohim-dock">
          <div
            className="elohim-dialogue-zone"
            role="button"
            tabIndex={0}
            aria-label="Advance Elohim dialogue"
            onClick={ctrl.advanceDialogue}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                ctrl.advanceDialogue();
              }
            }}
          >
            <div className="elohim-status-whisper" aria-hidden="true">
              {ctrl.statusWhisper}
            </div>
            <div className="elohim-speech-grid">
              <p className="elohim-speech-sizer" aria-hidden="true">
                {ctrl.targetText || '\u00A0'}
              </p>
              <p className="elohim-speech-live" aria-hidden="true">
                {ctrl.visibleText}
                {(ctrl.isTyping || ctrl.stageState === 'thinking') && (
                  <span className="elohim-caret" aria-hidden="true" />
                )}
              </p>
            </div>
          </div>

          <form className="elohim-command-row" onSubmit={ctrl.submitPrompt}>
            <div
              className="elohim-input-wrap"
              data-spotlight={ctrl.spotlight === 'input' ? 'true' : 'false'}
            >
              {showGhost && (
                <span
                  dir="rtl"
                  lang="ar"
                  className="elohim-wave-text"
                  aria-hidden="true"
                  onAnimationIteration={ctrl.cycleGhost}
                >
                  {ELOHIM_GHOST_EXAMPLES[ctrl.ghostIndex]}
                </span>
              )}
              <input
                ref={inputRef}
                type="text"
                className="elohim-input"
                value={ctrl.inputValue}
                onChange={(e) => ctrl.updateInput(e.target.value)}
                onFocus={() => {
                  ctrl.setIsInputFocused(true);
                  ctrl.unlockAudio();
                }}
                onBlur={() => ctrl.setIsInputFocused(false)}
                aria-label="Ask Elohim"
                autoComplete="off"
                enterKeyHint="send"
              />
              <button
                type="submit"
                className="elohim-send-btn"
                disabled={!ctrl.inputValue.trim() || ctrl.isStreaming}
                aria-label="Send"
              >
                <Send size={17} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="elohim-voice-btn"
              data-spotlight={ctrl.spotlight === 'voice' ? 'true' : 'false'}
              onClick={ctrl.startVoiceCall}
              aria-label="Voice"
            >
              <Mic size={17} aria-hidden="true" />
              <span>Voice</span>
            </button>
          </form>
        </div>
      </section>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {ctrl.announcedText}
      </div>
    </main>
  );
}

export default ElohimConciergeScreen;
