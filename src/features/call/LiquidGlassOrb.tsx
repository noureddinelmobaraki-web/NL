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
import {
  getOrbAudioCurrentTime,
  getOrbAudioCurrentVolume,
  getOrbAudioElement,
  isOrbAudioCurrentlyPlaying,
  stopOrbAudioPlayback,
  subscribeOrbAudioPlaying,
  syncOrbAudioWithPayload,
  toggleOrbAudioPlayback,
} from './callOrbAudioController';
import { useCallSessionStore } from './callSessionStore';
import { getSfxPulseLevel } from './sfxPlayer';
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
  ariaLabel = 'التفاعل مع المساعد الصوتي',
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
  const [isAudioPlaying, setIsAudioPlaying] = useState(() => isOrbAudioCurrentlyPlaying());

  const fullListenMode = useCallSessionStore((s) => s.fullListenMode);
  const setFullListenMode = useCallSessionStore((s) => s.setFullListenMode);

  const entityMode: CallOrbEntityMode = activeMedia ? activeMedia.kind : 'orb';

  // Bind shared persistent audio element ref & playing state listener
  useEffect(() => {
    audioElRef.current = getOrbAudioElement();
    setIsAudioPlaying(isOrbAudioCurrentlyPlaying());
    return subscribeOrbAudioPlaying(setIsAudioPlaying);
  }, []);

  // Sync audio media payload (HLS .m3u8 & direct audio) to persistent orb audio controller
  useEffect(() => {
    if (activeMedia?.kind === 'audio') {
      audioElRef.current = getOrbAudioElement();
      syncOrbAudioWithPayload(activeMedia);
    } else {
      syncOrbAudioWithPayload(null);
    }
  }, [activeMedia]);

  // Mirror persistent audio time & smoothed ducked volume into refs for the 3D Note shader
  useEffect(() => {
    if (entityMode !== 'audio') return undefined;
    let rafId = 0;
    const syncRefs = () => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      audioCurrentTimeRef.current = getOrbAudioCurrentTime();
      audioVolumeRef.current = getOrbAudioCurrentVolume();
      if (!document.hidden) {
        rafId = requestAnimationFrame(syncRefs);
      } else {
        rafId = 0;
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        rafId = requestAnimationFrame(syncRefs);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (!document.hidden) {
      rafId = requestAnimationFrame(syncRefs);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [entityMode]);

  const handleToggleAudioPlay = useCallback(() => {
    toggleOrbAudioPlayback();
  }, []);

  const handleToggleFullListen = useCallback(() => {
    const next = !fullListenMode;
    setFullListenMode(next);
    if (next) {
      onEndCallForFullListen?.();
    }
  }, [fullListenMode, onEndCallForFullListen, setFullListenMode]);

  const handleCloseMedia = useCallback(() => {
    stopOrbAudioPlayback();
    setIsAudioPlaying(false);
    setFullListenMode(false);
    onCloseMedia?.();
  }, [onCloseMedia, setFullListenMode]);

  const getAugmentedMeterSnapshot = useCallback((): AudioMeterSnapshot => {
    const base = getMeterSnapshot();
    const sfxPulse = getSfxPulseLevel();
    if (sfxPulse <= 0.001) return base;
    return {
      inputLevel: base.inputLevel,
      outputLevel: Math.min(1, Math.max(base.outputLevel, sfxPulse * 0.85)),
      bass: Math.min(1, Math.max(base.bass, sfxPulse * 0.9)),
      mid: Math.min(1, Math.max(base.mid, sfxPulse * 0.72)),
      treble: Math.min(1, Math.max(base.treble, sfxPulse * 0.65)),
    };
  }, [getMeterSnapshot]);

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
    getMeterSnapshot: getAugmentedMeterSnapshot,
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
    </>
  );
}
