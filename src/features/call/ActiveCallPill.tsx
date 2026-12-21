import { memo } from 'react';
import { Maximize2, Mic, MicOff, PhoneOff } from 'lucide-react';
import { isCallPhaseActive, useCallSessionStore } from './callSessionStore';
import { useAppActions, useAppNavigation } from '../../context/AppContext';

export const ActiveCallPill = memo(function ActiveCallPill() {
  const { isCallOpen } = useAppNavigation();
  const { openCall } = useAppActions();
  const phase = useCallSessionStore((s) => s.phase);
  const muted = useCallSessionStore((s) => s.muted);
  const toggleMute = useCallSessionStore((s) => s.toggleMute);
  const endCall = useCallSessionStore((s) => s.endCall);
  const restoreFullCall = useCallSessionStore((s) => s.restoreFullCall);

  if (!isCallPhaseActive(phase) || isCallOpen) {
    return null;
  }

  return (
    <div className="nl-active-call-pill" role="region" aria-label="Active AI Call">
      <span className="nl-active-call-dot" aria-hidden="true" />
      <span className="nl-active-call-label">
        {phase === 'connecting' ? 'Connecting...' : 'AI Call Live'}
      </span>
      <button
        type="button"
        data-compact-touch="true"
        className="nl-call-pill-btn"
        aria-label={muted ? 'Unmute call' : 'Mute call'}
        onClick={toggleMute}
      >
        {muted ? <MicOff size={13} aria-hidden="true" /> : <Mic size={13} aria-hidden="true" />}
      </button>
      <button
        type="button"
        data-compact-touch="true"
        className="nl-call-pill-btn"
        aria-label="Restore call screen"
        onClick={() => {
          restoreFullCall();
          openCall();
        }}
      >
        <Maximize2 size={13} aria-hidden="true" />
      </button>
      <button
        type="button"
        data-compact-touch="true"
        className="nl-call-pill-btn nl-call-pill-btn--end"
        aria-label="End AI call"
        onClick={() => void endCall()}
      >
        <PhoneOff size={13} aria-hidden="true" />
      </button>
    </div>
  );
});
