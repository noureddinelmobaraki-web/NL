/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/themes/retro.css';
import { Volume2, VolumeX, X } from 'lucide-react';
import type Hls from 'hls.js';
import { audioManager } from '../../audio/audioManager';
import { ensureAutoplay } from '../../audio/ensureAutoplay';
import { useAppActions, useAppNavigation } from '../../context/AppContext';
import { useBackToClose } from '../../hooks/useBackToClose';
import { RetroViewportProvider } from '../RetroViewportProvider';
import { trackVaultActivity } from '../../features/universalVault/vaultActivityQueue';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../../features/agentControl/pageCapabilityRegistry';

interface RetroWorldPageProps {
  onClose?: () => void;
}

const RETRO_STREAM_URL =
  'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/Kid_Cudi_By_Design/Kid_Cudi_By_Design.m3u8';

export const RetroWorldPage: React.FC<RetroWorldPageProps> = ({ onClose }) => {
  const { isRetroOpen } = useAppNavigation();
  const { closeRetro } = useAppActions();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [isAudioMuted, setIsAudioMuted] = useState(false);

  const isAudioMutedRef = useRef(isAudioMuted);
  useEffect(() => {
    isAudioMutedRef.current = isAudioMuted;
  }, [isAudioMuted]);

  useEffect(() => {
    if (isRetroOpen) {
      document.body.classList.add('retro-active');
      trackVaultActivity({
        domain: 'games',
        tool: 'retro',
        action: 'open_retro',
        title: 'Retro 3D World',
        itemId: 'retro',
      });
    }
    return () => {
      document.body.classList.remove('retro-active');
    };
  }, [isRetroOpen]);

  useEffect(() => {
    const purge = (a: HTMLAudioElement | null) => {
      if (!a) return;
      try {
        a.pause();
      } catch {
        /* ignore */
      }
      try {
        a.removeAttribute('src');
        a.load();
      } catch {
        /* ignore */
      }
    };

    if (!isRetroOpen) {
      if (hlsRef.current) {
        try {
          hlsRef.current.stopLoad();
          hlsRef.current.detachMedia();
          hlsRef.current.destroy();
        } catch {
          /* ignore */
        }
        hlsRef.current = null;
      }
      if (audioRef.current) {
        audioManager.stop('retro');
        purge(audioRef.current);
        audioRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const audio = new Audio();
    audioRef.current = audio;
    audio.loop = true;
    audio.crossOrigin = 'anonymous';
    audio.muted = isAudioMutedRef.current;
    audioManager.register('retro', audio, 0.7);

    const onAudioError = (e: Event) => {
      console.warn('[RetroWorld] Audio source failed:', RETRO_STREAM_URL, e);
    };
    audio.addEventListener('error', onAudioError);

    const tryPlay = () => {
      if (isRetroOpen && !cancelled && !isAudioMutedRef.current) {
        audioManager.play('retro', { force: true }).catch(() => {
          /* Autoplay prevented, waiting for user gesture */
        });
      }
    };

    audio.addEventListener('canplay', tryPlay);

    if (audio.canPlayType('application/vnd.apple.mpegurl')) {
      audio.src = RETRO_STREAM_URL;
    } else {
      void import('hls.js').then(({ default: HlsCtor }) => {
        if (cancelled) return;
        if (HlsCtor.isSupported()) {
          const hls = new HlsCtor({ startPosition: -1 });
          hlsRef.current = hls;
          hls.on(HlsCtor.Events.ERROR, (_, data) => {
            console.error('[RetroWorld] HLS error:', data.type, data.details);
          });
          hls.on(HlsCtor.Events.MANIFEST_PARSED, tryPlay);
          hls.loadSource(RETRO_STREAM_URL);
          hls.attachMedia(audio);
        }
      });
    }

    const cleanupAutoplay = ensureAutoplay('retro', {
      force: true,
      verify: () => !audio.paused,
    });
    tryPlay();

    // Forward first user gesture inside the same-origin full-screen iframe so clicks/scrolls unlock audio
    const iframeEvents = ['pointerdown', 'touchstart', 'keydown', 'wheel'] as const;
    let detachIframeListeners: (() => void) | null = null;
    const attachIframeGestureUnlock = () => {
      detachIframeListeners?.();
      detachIframeListeners = null;
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      const onIframeGesture = () => {
        if (cancelled) return;
        if (!audio.paused) {
          detachIframeListeners?.();
          detachIframeListeners = null;
          return;
        }
        tryPlay();
      };
      try {
        iframeEvents.forEach((ev) =>
          win.addEventListener(ev, onIframeGesture, { capture: true, passive: true }),
        );
        detachIframeListeners = () => {
          try {
            iframeEvents.forEach((ev) => win.removeEventListener(ev, onIframeGesture, true));
          } catch {
            /* ignore detached iframe */
          }
        };
      } catch {
        /* cross-origin safe */
      }
    };
    const iframeEl = iframeRef.current;
    attachIframeGestureUnlock();
    iframeEl?.addEventListener('load', attachIframeGestureUnlock);

    return () => {
      cancelled = true;
      iframeEl?.removeEventListener('load', attachIframeGestureUnlock);
      detachIframeListeners?.();
      audio.removeEventListener('error', onAudioError);
      audio.removeEventListener('canplay', tryPlay);
      if (hlsRef.current) {
        try {
          hlsRef.current.stopLoad();
          hlsRef.current.detachMedia();
          hlsRef.current.destroy();
        } catch {
          /* ignore */
        }
        hlsRef.current = null;
      }
      cleanupAutoplay();
      audioManager.stop('retro');
      try {
        audioManager.unregister('retro');
      } catch {
        /* ignore */
      }
      purge(audioRef.current);
      audioRef.current = null;
    };
  }, [isRetroOpen]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isAudioMuted;
      if (!isAudioMuted && audioRef.current.paused && isRetroOpen) {
        audioManager.play('retro', { force: true }).catch(() => {
          /* Autoplay prevented */
        });
      }
    }
    try {
      const targetOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      if (targetOrigin) {
        iframeRef.current?.contentWindow?.postMessage(
          { type: 'NL_RETRO_AUDIO', muted: isAudioMuted },
          targetOrigin,
        );
      }
    } catch {
      /* cross-origin safe */
    }
  }, [isAudioMuted, isRetroOpen]);

  const handleClose = useCallback(() => {
    if (onClose) onClose();
    else closeRetro();
  }, [onClose, closeRetro]);

  useBackToClose(isRetroOpen, handleClose, {
    priority: 10,
    layerId: 'retro-world',
  });

  const retroRef = useRef({ isAudioMuted, onClose, closeRetro });
  retroRef.current = { isAudioMuted, onClose, closeRetro };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('retro', () => ({
      muted: retroRef.current.isAudioMuted,
    }));

    const unregisterHandler = registerPageCommandHandler('retro', (command, params = {}) => {
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Retro World state read.',
            data: { muted: retroRef.current.isAudioMuted },
          };
        case 'set_audio': {
          const muted = Boolean(params.muted);
          setIsAudioMuted(muted);
          return { ok: true, message: `Retro audio muted=${muted}.`, data: { muted } };
        }
        case 'close':
          if (retroRef.current.onClose) retroRef.current.onClose();
          else retroRef.current.closeRetro();
          return { ok: true, message: 'Closed Retro World.' };
        default:
          return { ok: false, message: `Unknown retro command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  if (!isRetroOpen) return null;

  return (
    <RetroViewportProvider desktopWidth={1024}>
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100dvh',
          zIndex: 'var(--nl-z-portal-page, 10050)' as unknown as number,
          backgroundColor: '#000',
        }}
      >
        <style>{`
          @media (hover: none) and (pointer: coarse) {
            body.retro-desktop-mode .retro-control-btn {
              min-width: 44px !important;
              min-height: 44px !important;
              top: max(60px, calc(env(safe-area-inset-top, 0px) + 52px)) !important;
            }
          }
          .retro-control-btn:focus-visible {
            outline: 3px solid #fff;
            outline-offset: 3px;
          }
        `}</style>

        <button
          onClick={handleClose}
          className="retro-control-btn hover:scale-105 active:scale-95 transition-transform"
          aria-label="Close Retro"
          style={{
            position: 'fixed',
            top: '20px',
            left: '20px',
            zIndex: 'calc(var(--nl-z-portal-page, 10050) + 1)' as unknown as number,
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: 'rgba(0, 0, 0, 0.8)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)',
          }}
        >
          <X size={18} />
        </button>

        <button
          onClick={() => setIsAudioMuted((m) => !m)}
          className="retro-control-btn hover:scale-105 active:scale-95 transition-transform"
          aria-label={isAudioMuted ? 'Unmute Audio' : 'Mute Audio'}
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 'calc(var(--nl-z-portal-page, 10050) + 1)' as unknown as number,
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: 'rgba(0, 0, 0, 0.8)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)',
          }}
        >
          {isAudioMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>

        <iframe
          ref={iframeRef}
          src={`${import.meta.env.BASE_URL}retro/world.html`}
          loading="lazy"
          style={{
            width: '100%',
            height: '100%',
            border: 'none',
            backgroundColor: '#000',
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: 1,
          }}
          title="Retro World"
          sandbox="allow-scripts allow-same-origin allow-pointer-lock"
          referrerPolicy="no-referrer"
        />
      </div>
    </RetroViewportProvider>
  );
};