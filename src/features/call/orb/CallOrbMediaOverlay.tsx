/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef, useState, type RefObject } from 'react';
import { X } from 'lucide-react';
import type Hls from 'hls.js';
import type { CallOrbMediaPayload, CallPhase } from '../callTypes';
import { computeOrbDuckTargetVolume, ORB_IDLE_VOLUME } from '../callOrbAudioController';
import { getCallMeterSnapshot, useCallSessionStore } from '../callSessionStore';

export interface CallOrbMediaOverlayProps {
  activeMedia: CallOrbMediaPayload | null;
  phase: CallPhase;
  entityFrameRef: RefObject<HTMLDivElement | null>;
  noteHudRef: RefObject<HTMLDivElement | null>;
  audioElRef: RefObject<HTMLAudioElement | null>;
  isAudioPlaying: boolean;
  fullListenMode: boolean;
  onToggleAudioPlay: () => void;
  onToggleFullListen: () => void;
  onVideoAspectChange: (ratio: number) => void;
  onArtAspectChange: (ratio: number) => void;
  onCloseMedia: () => void;
}

export function CallOrbMediaOverlay({
  activeMedia,
  phase,
  entityFrameRef,
  noteHudRef,
  audioElRef,
  isAudioPlaying,
  fullListenMode,
  onToggleAudioPlay,
  onToggleFullListen,
  onVideoAspectChange,
  onArtAspectChange,
  onCloseMedia,
}: CallOrbMediaOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [videoBuffering, setVideoBuffering] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);

  const isFrameMode =
    activeMedia?.kind === 'video' ||
    activeMedia?.kind === 'poetry' ||
    activeMedia?.kind === 'art';

  // Load HLS or MP4 video stream when activeMedia.kind === 'video'
  useEffect(() => {
    const destroyHls = () => {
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
    };

    if (activeMedia?.kind !== 'video') {
      destroyHls();
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.removeAttribute('src');
        videoRef.current.load();
      }
      setVideoBuffering(false);
      return undefined;
    }

    const video = videoRef.current;
    if (!video) return undefined;

    let cancelled = false;
    destroyHls();
    setVideoBuffering(true);
    if (activeMedia.aspectRatio) {
      onVideoAspectChange(activeMedia.aspectRatio);
    }

    const isHls =
      activeMedia.streamType === 'hls' || /\.m3u8(\?|$)/i.test(activeMedia.url);

    const startPlayback = () => {
      if (cancelled) return;
      void video.play().catch(() => {
        video.muted = true;
        void video.play().catch(() => {});
      });
    };

    if (isHls) {
      void import('hls.js')
        .then(({ default: HlsCtor }) => {
          if (cancelled) return;
          if (HlsCtor.isSupported()) {
            const hls = new HlsCtor({ enableWorker: true, lowLatencyMode: false });
            hlsRef.current = hls;
            hls.loadSource(activeMedia.url);
            hls.attachMedia(video);
            hls.on(HlsCtor.Events.MANIFEST_PARSED, startPlayback);
            hls.on(HlsCtor.Events.ERROR, (_, data) => {
              if (data.fatal) setVideoBuffering(false);
            });
          } else {
            video.src = activeMedia.url;
            video.load();
            startPlayback();
          }
        })
        .catch(() => {
          if (!cancelled) setVideoBuffering(false);
        });
    } else {
      video.src = activeMedia.url;
      video.load();
      startPlayback();
    }

    return () => {
      cancelled = true;
      destroyHls();
    };
  }, [activeMedia, onVideoAspectChange]);

  // Smooth automatic audio ducking for active orb videos (0.15 speaking/mic, 0.55 listening/idle)
  useEffect(() => {
    if (activeMedia?.kind !== 'video') return undefined;
    let rafId = 0;
    let last = performance.now();
    let curVol = ORB_IDLE_VOLUME;

    const stepVideoDuck = (now: number) => {
      const video = videoRef.current;
      if (!video || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const store = useCallSessionStore.getState();
      const targetVol = computeOrbDuckTargetVolume({
        phase: store.phase,
        fullListenMode: false,
        inputLevel: store.muted ? 0 : getCallMeterSnapshot().inputLevel,
      });
      curVol += (targetVol - curVol) * (1 - Math.exp(-12 * dt));
      video.volume = Math.min(1, Math.max(0.02, curVol));
      if (!document.hidden) {
        rafId = requestAnimationFrame(stepVideoDuck);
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
        last = performance.now();
        rafId = requestAnimationFrame(stepVideoDuck);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (!document.hidden) {
      rafId = requestAnimationFrame(stepVideoDuck);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [activeMedia]);

  // Track audio progress cleanly
  useEffect(() => {
    const audio = audioElRef.current;
    if (!audio) return undefined;
    const onTimeUpdate = () => {
      const dur = audio.duration || 0;
      setAudioProgress(dur > 0 ? Math.min(100, ((audio.currentTime || 0) / dur) * 100) : 0);
    };
    onTimeUpdate();
    audio.addEventListener('timeupdate', onTimeUpdate);
    return () => audio.removeEventListener('timeupdate', onTimeUpdate);
  }, [audioElRef, activeMedia]);

  const isDucking = !fullListenMode && phase === 'speaking';

  return (
    <>
      {/* Synchronized Morphing Glass Frame (Video / Poetry / Art) */}
      <div
        ref={entityFrameRef}
        aria-live="polite"
        className={`fixed left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 overflow-hidden z-10 opacity-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),inset_0_-1px_1px_rgba(0,0,0,0.26)] ${
          isFrameMode ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {/* Subtle smoked-glass surface glint */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 rounded-[inherit]"
          style={{
            background:
              'radial-gradient(120% 70% at 18% 8%, rgba(255,255,255,0.11) 0%, rgba(255,255,255,0.02) 38%, transparent 62%), linear-gradient(165deg, rgba(255,255,255,0.06) 0%, transparent 28%, transparent 80%, rgba(0,0,0,0.10) 100%)',
          }}
        />

        {/* Minimal corner × close button — smoothly morphs back to Voice Orb */}
        {isFrameMode && (
          <button
            type="button"
            onClick={onCloseMedia}
            aria-label="إغلاق والعودة للكرة الصوتية"
            className="absolute top-3 left-3 z-30 w-8 h-8 rounded-full border border-white/25 bg-neutral-950/50 sm:backdrop-blur-md text-white/95 inline-flex items-center justify-center hover:bg-neutral-900/80 hover:scale-105 active:scale-95 transition cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {/* STATE 2: ADAPTIVE VIDEO FRAME (NO CONTROLS EXCEPT ×) */}
        {activeMedia?.kind === 'video' && (
          <div className="relative w-full h-full bg-neutral-950/85 flex items-center justify-center">
            <video
              ref={videoRef}
              data-nl-call-media="true"
              playsInline
              loop
              preload="auto"
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                if (v.paused) {
                  v.muted = false;
                  void v.play().catch(() => {});
                } else {
                  v.pause();
                }
              }}
              onLoadedMetadata={() => {
                const v = videoRef.current;
                if (v && v.videoWidth > 0 && v.videoHeight > 0 && !activeMedia.aspectRatio) {
                  onVideoAspectChange(v.videoWidth / v.videoHeight);
                }
                setVideoBuffering(false);
              }}
              onPlaying={() => setVideoBuffering(false)}
              onWaiting={() => setVideoBuffering(true)}
              className="w-full h-full object-cover block cursor-pointer bg-black"
            />
            {videoBuffering && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/30">
                <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-white/90 animate-spin" />
              </div>
            )}
          </div>
        )}

        {/* STATE 4A: ULTRA-TRANSPARENT EDITORIAL POETRY SHOWCASE */}
        {activeMedia?.kind === 'poetry' && (
          <div className="relative w-full h-full flex flex-col items-center justify-center px-8 py-9 text-center bg-[rgba(10,8,14,0.08)]">
            <div className="mb-3 inline-flex items-center gap-1.5 text-[11px] tracking-wider text-amber-50/80 drop-shadow">
              <span className="w-1.5 h-1.5 rounded-full bg-pink-400 shadow-[0_0_10px_rgba(244,114,182,0.9)]" />
              <span>{phase === 'speaking' ? 'النموذج يُلقي الأبيات...' : 'إلقاء وقراءة حيّة'}</span>
            </div>
            <p
              className="max-w-[92%] whitespace-pre-line text-white leading-[2.05] text-[clamp(20px,3vw,30px)] drop-shadow-[0_2px_16px_rgba(0,0,0,0.78)]"
              style={{ fontFamily: "'Amiri', 'Noto Naskh Arabic', Georgia, serif" }}
            >
              {activeMedia.verses}
            </p>
            <div className="w-14 h-px my-4 bg-gradient-to-r from-transparent via-amber-100/55 to-transparent" />
            <div className="text-sm font-bold text-amber-100 drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)]">
              — {activeMedia.poet}
            </div>
          </div>
        )}

        {/* STATE 4B: ADAPTIVE ART & PAINTINGS SHOWCASE */}
        {activeMedia?.kind === 'art' && (
          <div className="relative w-full h-full bg-neutral-950/75 flex items-center justify-center">
            <img
              src={activeMedia.url}
              alt={activeMedia.title}
              onLoad={(ev) => {
                const img = ev.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0 && !activeMedia.aspectRatio) {
                  onArtAspectChange(img.naturalWidth / img.naturalHeight);
                }
              }}
              className="w-full h-full object-cover block"
            />
            {phase === 'speaking' && (
              <div className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-950/55 sm:backdrop-blur-md border border-white/15 text-[11px] text-white/90">
                <span className="w-1.5 h-1.5 rounded-full bg-pink-400 shadow-[0_0_10px_rgba(244,114,182,0.9)]" />
                <span>النموذج يتحدث عن اللوحة...</span>
              </div>
            )}
            <div className="absolute bottom-3.5 inset-x-3.5 z-20 px-3.5 py-2.5 rounded-2xl bg-neutral-950/55 sm:backdrop-blur-md border border-white/15 text-right">
              <div className="text-sm font-bold text-white truncate">{activeMedia.title}</div>
              {activeMedia.artist && (
                <div className="text-xs text-neutral-200/80 truncate">{activeMedia.artist}</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* STATE 3: MINIMAL FLOATING HUD BENEATH 3D GLASS MUSICAL NOTE (NO COVER ART) */}
      <div
        ref={noteHudRef}
        aria-live="polite"
        className={`fixed left-1/2 -translate-x-1/2 z-10 w-[min(320px,84vw)] flex flex-col items-center gap-2 transition-opacity duration-300 ${
          activeMedia?.kind === 'audio'
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        {activeMedia?.kind === 'audio' && (
          <>
            <div className="text-center max-w-full">
              <div className="text-[15px] font-bold text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] truncate">
                {activeMedia.title}
              </div>
              {activeMedia.artist && (
                <div className="text-xs text-amber-50/80 drop-shadow truncate">
                  {activeMedia.artist}
                </div>
              )}
            </div>

            <div
              role="slider"
              aria-label="تقدم الأغنية"
              aria-valuenow={Math.round(audioProgress)}
              aria-valuemin={0}
              aria-valuemax={100}
              onClick={(ev) => {
                const audio = audioElRef.current;
                if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
                const rect = ev.currentTarget.getBoundingClientRect();
                const pct = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
                audio.currentTime = pct * audio.duration;
              }}
              className="w-full h-1 rounded-full bg-white/20 overflow-hidden cursor-pointer"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-purple-400 via-rose-500 to-pink-400 transition-[width] duration-100"
                style={{ width: `${audioProgress}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={onToggleAudioPlay}
                className="min-h-[40px] px-3 py-1 rounded-full border border-white/20 bg-neutral-950/50 sm:backdrop-blur-md text-[11px] font-medium text-white hover:bg-neutral-900/75 transition cursor-pointer"
              >
                {isAudioPlaying ? '❚❚ إيقاف' : '▶ تشغيل'}
              </button>
              <button
                type="button"
                onClick={onToggleFullListen}
                className={`min-h-[40px] px-3 py-1 rounded-full border sm:backdrop-blur-md text-[11px] font-medium transition cursor-pointer ${
                  fullListenMode
                    ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100'
                    : isDucking
                      ? 'border-fuchsia-300/50 bg-fuchsia-600/35 text-fuchsia-100'
                      : 'border-white/20 bg-neutral-950/50 text-white hover:bg-neutral-900/75'
                }`}
              >
                {fullListenMode
                  ? 'استماع كامل ✓'
                  : isDucking
                    ? 'خفض تلقائي · استماع كامل'
                    : 'استماع كامل'}
              </button>
              <button
                type="button"
                onClick={onCloseMedia}
                aria-label="إغلاق المشغّل والعودة للكرة الصوتية"
                className="min-w-[40px] min-h-[40px] rounded-full border border-white/20 bg-neutral-950/50 sm:backdrop-blur-md text-white inline-flex items-center justify-center hover:bg-neutral-900/75 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
