/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Topbar and live-call voice control chrome for ElohimConciergeScreen.
 */

import { ArrowRight, FastForward, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';

export interface ElohimTopbarProps {
  soundMuted: boolean;
  alwaysSkip: boolean;
  onToggleSound: () => void;
  onTriggerAlwaysSkip: () => void;
  onSkipNow: () => void;
}

export function ElohimTopbar({
  soundMuted,
  alwaysSkip,
  onToggleSound,
  onTriggerAlwaysSkip,
  onSkipNow,
}: ElohimTopbarProps) {
  return (
    <header className="elohim-topbar">
      <div className="elohim-top-left">
        <button
          type="button"
          className="elohim-chrome-btn"
          onClick={onToggleSound}
          aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
        >
          {soundMuted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
          <span>{soundMuted ? 'Mute' : 'Sound'}</span>
        </button>
      </div>
      <div className="elohim-top-right">
        <button
          type="button"
          className="elohim-chrome-btn"
          data-active={alwaysSkip ? 'true' : 'false'}
          onClick={onTriggerAlwaysSkip}
        >
          <FastForward size={15} aria-hidden="true" />
          <span>Always skip</span>
        </button>
        <button type="button" className="elohim-chrome-btn elohim-chrome-btn--pill" onClick={onSkipNow}>
          <span>Skip</span>
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

export interface ElohimVoiceControlsProps {
  isLive: boolean;
  liveMuted: boolean;
  spotlightVoice: boolean;
  onToggleVoiceCall: () => void;
  onToggleLiveMic: () => void;
  onVoiceButtonHoverStart?: () => void;
  onVoiceButtonHoverEnd?: () => void;
}

export function ElohimVoiceControls({
  isLive,
  liveMuted,
  spotlightVoice,
  onToggleVoiceCall,
  onToggleLiveMic,
  onVoiceButtonHoverStart,
  onVoiceButtonHoverEnd,
}: ElohimVoiceControlsProps) {
  return (
    <>
      {isLive && (
        <button
          type="button"
          className="elohim-live-mic-btn"
          data-muted={liveMuted ? 'true' : 'false'}
          onClick={onToggleLiveMic}
          aria-label={liveMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {liveMuted ? <MicOff size={17} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}
        </button>
      )}
      <button
        type="button"
        className="elohim-voice-btn"
        data-spotlight={spotlightVoice ? 'true' : 'false'}
        data-live={isLive ? 'true' : 'false'}
        onClick={onToggleVoiceCall}
        onPointerEnter={onVoiceButtonHoverStart}
        onPointerLeave={onVoiceButtonHoverEnd}
        onFocus={onVoiceButtonHoverStart}
        onBlur={onVoiceButtonHoverEnd}
        aria-label={isLive ? 'End live voice call' : 'Voice'}
      >
        {isLive ? (
          <>
            <span className="elohim-voice-dot" aria-hidden="true" />
            <span>Live</span>
          </>
        ) : (
          <>
            <Mic size={17} aria-hidden="true" />
            <span>Voice</span>
          </>
        )}
      </button>
    </>
  );
}
