/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * LiquidGlassOrb — Unified Morphing Liquid-Glass Entity for `/NL/call`
 *  1. Voice Orb (transparent royal-glowing crystal + 1-wall 3D NL <-> voice mercury)
 *  2. Adaptive Video Frame (HLS/MP4, 16:9 / 9:16 / 1:1, minimal × close only)
 *  3. 3D Sculpted Liquid-Glass Musical Note (♪) with smooth AI auto-ducking
 *  4. Editorial Poetry & Adaptive Art Showcase Windows
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AudioMeterSnapshot,
  CallOrbEntityMode,
  CallOrbMediaPayload,
  CallPhase,
} from './callTypes';
import { CallOrbMediaOverlay } from './orb/CallOrbMediaOverlay';
import { useOrbWebGL } from './orb/useOrbWebGL';

export interface LiquidGlassOrbProps {
  phase: CallPhase;
  getMeterSnapshot: () => AudioMeterSnapshot;
  onActivate?: () => void;
  ariaLabel?: string;
  activeMedia?: CallOrbMediaPayload | null;
  onCloseMedia?: () => void;
  onEndCallForFullListen?: () => void;
}

export function LiquidGlassOrb({
  phase,
  getMeterSnapshot,
  onActivate,
  ariaLabel = 'التفاعل مع الفقاعة الصوتية',
  activeMedia = null,
  onCloseMedia,
  onEndCallForFullListen,
}: LiquidGlassOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const entityFrameRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const noteHudRef = useRef<HTMLDivElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const audioCurrentTimeRef = useRef(0);
  const audioVolumeRef = useRef(1);

  const [videoAspect, setVideoAspect] = useState(16 / 9);
  const [artAspect, setArtAspect] = useState(4 / 3);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [fullListenMode, setFullListenMode] = useState(false);

  const entityMode: CallOrbEntityMode = activeMedia ? activeMedia.kind : 'orb';

  // Direct CORS-free R2 / CDN audio loader
  useEffect(() => {
    const audio = audioElRef.current;
    if (!audio) return undefined;

    if (activeMedia?.kind !== 'audio') {
      audio.pause();
      setIsAudioPlaying(false);
      setFullListenMode(false);
      return undefined;
    }

    if (audio.src !== activeMedia.url) {
      audio.src = activeMedia.url;
      audio.load();
    }

    if (activeMedia.autoplay !== false) {
      void audio
        .play()
        .then(() => setIsAudioPlaying(true))
        .catch(() => setIsAudioPlaying(false));
    }

    return undefined;
  }, [activeMedia]);

  // Smooth AI-speech Auto-Ducking loop when playing audio in Musical Note mode
  useEffect(() => {
    if (entityMode !== 'audio') return undefined;
    let rafId = 0;
    let last = performance.now();

    const stepDuck = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const audio = audioElRef.current;
      if (audio) {
        audioCurrentTimeRef.current = audio.currentTime || 0;
        const shouldDuck = !fullListenMode && phase === 'speaking';
        const targetVol = shouldDuck ? 0.16 : 1.0;
        audioVolumeRef.current += (targetVol - audioVolumeRef.current) * (1 - Math.exp(-5.5 * dt));
        audio.volume = Math.min(1, Math.max(0.02, audioVolumeRef.current));
      }
      rafId = requestAnimationFrame(stepDuck);
    };

    rafId = requestAnimationFrame(stepDuck);
    return () => cancelAnimationFrame(rafId);
  }, [entityMode, fullListenMode, phase]);

  const handleToggleAudioPlay = useCallback(() => {
    const audio = audioElRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio
        .play()
        .then(() => setIsAudioPlaying(true))
        .catch(() => {});
    } else {
      audio.pause();
      setIsAudioPlaying(false);
    }
  }, []);

  const handleToggleFullListen = useCallback(() => {
    setFullListenMode((prev) => {
      const next = !prev;
      if (next) {
        onEndCallForFullListen?.();
      }
      return next;
    });
  }, [onEndCallForFullListen]);

  const handleCloseMedia = useCallback(() => {
    audioElRef.current?.pause();
    setIsAudioPlaying(false);
    setFullListenMode(false);
    onCloseMedia?.();
  }, [onCloseMedia]);

  useOrbWebGL({
    canvasRef,
    entityFrameRef,
    triggerRef,
    noteHudRef,
    phase,
    entityMode,
    videoAspect,
    artAspect,
    isAudioPlaying,
    audioCurrentTimeRef,
    audioVolumeRef,
    getMeterSnapshot,
  });

  const isFrameMode =
    entityMode === 'video' || entityMode === 'poetry' || entityMode === 'art';

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-screen h-dvh block z-[2] pointer-events-none"
      />

      <button
        ref={triggerRef}
        type="button"
        aria-label={entityMode === 'audio' ? 'تشغيل أو إيقاف الأغنية' : ariaLabel}
        onClick={() => {
          if (entityMode === 'audio') {
            handleToggleAudioPlay();
          } else {
            onActivate?.();
          }
        }}
        className={`fixed left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 w-[260px] h-[260px] rounded-full border-0 bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60 cursor-pointer z-[6] ${
          isFrameMode ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      />

      <CallOrbMediaOverlay
        activeMedia={activeMedia}
        phase={phase}
        entityFrameRef={entityFrameRef}
        noteHudRef={noteHudRef}
        audioElRef={audioElRef}
        isAudioPlaying={isAudioPlaying}
        fullListenMode={fullListenMode}
        onToggleAudioPlay={handleToggleAudioPlay}
        onToggleFullListen={handleToggleFullListen}
        onVideoAspectChange={setVideoAspect}
        onArtAspectChange={setArtAspect}
        onCloseMedia={handleCloseMedia}
      />

      {/* Direct CORS-free audio element for R2 & CDN music */}
      <audio
        ref={audioElRef}
        preload="auto"
        onPlay={() => setIsAudioPlaying(true)}
        onPause={() => setIsAudioPlaying(false)}
        onEnded={() => setIsAudioPlaying(false)}
      />
    </>
  );
}
