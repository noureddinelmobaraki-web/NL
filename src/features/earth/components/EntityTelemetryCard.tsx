/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Phase 15 — Expandable & Fullscreen Light-Glass Entity & Media Window (`EntityTelemetryCard.tsx`).
 * - Ultra-light translucent glass shell (`bg-slate-950/45 backdrop-blur-sm border-white/15`) for 60 FPS WebGL.
 * - Larger default media footprint (`w-[min(560px,calc(100vw-24px))]`), Cinema Expand toggle (`920px`),
 *   and True Browser Fullscreen (`requestFullscreen` / `exitFullscreen`) on every video/webcam/TV stage.
 * - Supports: Country World TV (`/nl-tv` M3U + channel search + auto-play + next-channel skip),
 *   Multi-source & YouTube Live 24/7 Webcams (iframe / MP4 / HLS / auto-refreshing stills),
 *   World Radio (+ same-country stations list wired to `useRadioPlayer`), Aviation enrichment,
 *   Satellites, Quakes, Disasters, Cables, Chokepoints, Launches, and Wikipedia Places.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Anchor,
  Cable,
  Camera,
  Crosshair,
  Expand,
  ExternalLink,
  Flame,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Orbit,
  Pause,
  Plane,
  Play,
  Radio,
  RefreshCw,
  Rocket,
  Search,
  SkipForward,
  Square,
  Tv,
  Video,
  X,
} from 'lucide-react';
import type { TvChannel } from '../../../components/NlTv/iptvHelper';
import { useRadioPlayer } from '../../radio/hooks/useRadioPlayer';
import { fetchAircraftEnrichment } from '../layers/aviationLayer';
import {
  buildLegacyWorkerStreamProxyUrl,
  buildWorkerStreamProxyUrl,
  fetchCountryRadioStations,
  fetchCountryTvChannels,
  toNlRadioStation,
} from '../layers/mediaLayers';
import { isSafeHttpUrl } from '../services/earthApiService';
import { useEarthStore } from '../store/useEarthStore';
import type {
  EarthAircraftEnrichment,
  EarthCountryTvHub,
  EarthLayerDataBundle,
  EarthRadioPin,
  EarthWebcamPoint,
} from '../types/earth.types';

interface EntityTelemetryCardProps {
  data: EarthLayerDataBundle;
}

const HLS_ATTEMPT_TIMEOUT_MS = 10_000;
const STILL_REFRESH_INTERVAL_SEC = 10;

const GLASS_BTN =
  'border border-white/15 bg-white/[0.06] text-white/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:bg-white/[0.13]';

interface StreamStageProps {
  streamUrl: string;
  title: string;
  fallbackUrl?: string;
  watchUrl?: string;
  onNextChannel?: () => void;
  hasNextChannel?: boolean;
  onFallbackToSnapshot?: () => void;
  stageRef: React.RefObject<HTMLDivElement | null>;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

const HlsStreamStage: React.FC<StreamStageProps> = ({
  streamUrl,
  title,
  fallbackUrl,
  watchUrl,
  onNextChannel,
  hasNextChannel,
  onFallbackToSnapshot,
  stageRef,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'playing' | 'fallback' | 'error'>('loading');
  const [reloadNonce, setReloadNonce] = useState(0);

  const hasYoutubeFallback = Boolean(fallbackUrl && isSafeHttpUrl(fallbackUrl));
  const externalWatchUrl =
    (watchUrl && isSafeHttpUrl(watchUrl) && watchUrl) ||
    (fallbackUrl && isSafeHttpUrl(fallbackUrl) && fallbackUrl) ||
    (isSafeHttpUrl(streamUrl) ? streamUrl : '');

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isSafeHttpUrl(streamUrl)) {
      setStatus(hasYoutubeFallback ? 'fallback' : 'error');
      return;
    }

    let destroyed = false;
    let hlsCleanup: (() => void) | null = null;
    let removeNativeListeners: (() => void) | null = null;
    let attemptTimerId: number | null = null;
    setStatus('loading');

    const proxiedUrl = buildWorkerStreamProxyUrl(streamUrl);
    const legacyProxiedUrl = buildLegacyWorkerStreamProxyUrl(streamUrl);
    const candidates = Array.from(
      new Set([proxiedUrl, legacyProxiedUrl, streamUrl].filter(Boolean)),
    );

    const clearAttemptTimer = () => {
      if (attemptTimerId !== null) {
        window.clearTimeout(attemptTimerId);
        attemptTimerId = null;
      }
    };

    const cleanupCurrentAttempt = () => {
      clearAttemptTimer();
      hlsCleanup?.();
      hlsCleanup = null;
      removeNativeListeners?.();
      removeNativeListeners = null;
    };

    const startAttempt = async (attemptIdx: number) => {
      if (destroyed) return;
      const targetUrl = candidates[attemptIdx];
      if (!targetUrl) {
        setStatus(hasYoutubeFallback ? 'fallback' : 'error');
        return;
      }

      cleanupCurrentAttempt();

      let settled = false;
      const failAttempt = () => {
        if (destroyed || settled) return;
        settled = true;
        cleanupCurrentAttempt();
        if (attemptIdx + 1 < candidates.length) {
          void startAttempt(attemptIdx + 1);
        } else {
          setStatus(hasYoutubeFallback ? 'fallback' : 'error');
        }
      };

      const markPlaying = () => {
        if (destroyed || settled) return;
        settled = true;
        clearAttemptTimer();
        setStatus('playing');
      };

      attemptTimerId = window.setTimeout(() => {
        failAttempt();
      }, HLS_ATTEMPT_TIMEOUT_MS);

      try {
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
          const onPlaying = () => markPlaying();
          const onError = () => failAttempt();
          video.addEventListener('playing', onPlaying);
          video.addEventListener('canplay', onPlaying);
          video.addEventListener('loadedmetadata', onPlaying);
          video.addEventListener('error', onError);
          removeNativeListeners = () => {
            video.removeEventListener('playing', onPlaying);
            video.removeEventListener('canplay', onPlaying);
            video.removeEventListener('loadedmetadata', onPlaying);
            video.removeEventListener('error', onError);
          };

          video.src = targetUrl;
          video.load();
          await video.play().catch(() => {});
          return;
        }

        const mod = await import('hls.js');
        if (destroyed || settled) return;
        const HlsCtor = mod.default;
        if (!HlsCtor || !HlsCtor.isSupported()) {
          failAttempt();
          return;
        }

        const hls = new HlsCtor({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 30,
          manifestLoadingTimeOut: HLS_ATTEMPT_TIMEOUT_MS,
          levelLoadingTimeOut: HLS_ATTEMPT_TIMEOUT_MS,
          fragLoadingTimeOut: HLS_ATTEMPT_TIMEOUT_MS,
        });
        hlsCleanup = () => {
          try {
            hls.destroy();
          } catch {
            // ignore
          }
        };

        hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
          if (destroyed || settled) return;
          video.play().catch(() => {});
          markPlaying();
        });

        hls.on(HlsCtor.Events.ERROR, (_evt, errData) => {
          if (destroyed || settled) return;
          if (errData?.fatal) {
            failAttempt();
          }
        });

        hls.loadSource(targetUrl);
        hls.attachMedia(video);
      } catch {
        failAttempt();
      }
    };

    void startAttempt(0);

    return () => {
      destroyed = true;
      cleanupCurrentAttempt();
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore
      }
    };
  }, [streamUrl, hasYoutubeFallback, reloadNonce]);

  return (
    <div className="space-y-2">
      <div
        ref={stageRef}
        className="group relative overflow-hidden rounded-xl border border-white/15 bg-black shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
      >
        {status === 'fallback' && hasYoutubeFallback && fallbackUrl ? (
          <iframe
            src={fallbackUrl}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation"
            className="aspect-video w-full border-0 bg-black"
          />
        ) : (
          <video
            ref={videoRef}
            controls
            autoPlay
            muted
            playsInline
            className="aspect-video w-full bg-black object-contain"
          />
        )}

        {status === 'playing' && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-slate-950/60 px-2.5 py-1 font-mono text-[10px] font-semibold text-emerald-100 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            <span>LIVE · HLS</span>
          </div>
        )}

        {status === 'loading' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/75 text-xs text-slate-200">
            <Loader2 className="ml-2 h-4 w-4 animate-spin text-cyan-300" />
            <span>جاري الاتصال بالبث المباشر...</span>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/90 p-3 text-center">
            <p className="text-xs text-slate-300">
              تعذّر تشغيل هذا البث حالياً (مهلة الاتصال أو تقييد المصدر).
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onFallbackToSnapshot && (
                <button
                  type="button"
                  onClick={onFallbackToSnapshot}
                  className="flex items-center gap-1.5 rounded-xl border border-teal-400/40 bg-teal-500/20 px-3 py-1.5 text-[11px] font-semibold text-teal-100 hover:bg-teal-500/30"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>عرض اللقطة المتجددة</span>
                </button>
              )}
              {hasNextChannel && onNextChannel && (
                <button
                  type="button"
                  onClick={onNextChannel}
                  className="flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-3 py-1.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/30"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span>القناة التالية</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] ${GLASS_BTN}`}
              >
                <RefreshCw className="h-3 w-3" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          </div>
        )}

        {/* Floating Fullscreen Button inside stage */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
          className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 rounded-lg border border-white/20 bg-slate-950/60 px-2 py-1 text-[10px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm transition-colors hover:bg-slate-900/85"
        >
          <Expand className="h-3 w-3" />
          <span>{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          {hasNextChannel && onNextChannel && (
            <button
              type="button"
              onClick={onNextChannel}
              className="flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-colors hover:bg-cyan-500/25"
            >
              <SkipForward className="h-3 w-3" />
              <span>القناة التالية</span>
            </button>
          )}
          {onFallbackToSnapshot && (
            <button
              type="button"
              onClick={onFallbackToSnapshot}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ${GLASS_BTN}`}
            >
              <Camera className="h-3 w-3 text-teal-300" />
              <span>اللقطة المتجددة</span>
            </button>
          )}
          {status === 'fallback' && (
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="flex items-center gap-1 text-slate-300 transition-colors hover:text-white"
            >
              <RefreshCw className="h-3 w-3" />
              <span>تجربة بث HLS الأصلي</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex items-center gap-1 text-slate-200 transition-colors hover:text-cyan-200"
          >
            <Expand className="h-3 w-3" />
            <span>{isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}</span>
          </button>
          {externalWatchUrl && (
            <a
              href={externalWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-cyan-300 transition-colors hover:text-cyan-200"
            >
              <ExternalLink className="h-3 w-3" />
              <span>رابط خارجي</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

const CountryTvPanel: React.FC<{
  hub: EarthCountryTvHub;
  stageRef: React.RefObject<HTMLDivElement | null>;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}> = ({ hub, stageRef, isFullscreen, onToggleFullscreen }) => {
  const [channels, setChannels] = useState<TvChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setChannels([]);
    setActiveIndex(0);
    setSearchTerm('');

    fetchCountryTvChannels(hub.countryCode, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setChannels(list);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setChannels([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [hub.countryCode]);

  const filteredChannels = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return channels;
    return channels.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.group || '').toLowerCase().includes(q),
    );
  }, [channels, searchTerm]);

  const activeChannel = channels[activeIndex] ?? null;

  const handleNextChannel = useCallback(() => {
    if (channels.length <= 1) return;
    setActiveIndex((idx) => (idx + 1) % channels.length);
  }, [channels.length]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <div className="flex items-center gap-1.5">
          <img
            src={`https://flagcdn.com/w40/${hub.countryCode.toLowerCase()}.png`}
            alt={hub.countryCode}
            width={20}
            height={14}
            loading="lazy"
            className="h-3.5 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-white/20"
          />
          <span className="font-semibold text-white">{hub.countryNameAr}</span>
          <span className="text-slate-400">· {hub.countryNameEn}</span>
        </div>
        <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] text-cyan-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] tabular-nums">
          {loading ? '...' : `${channels.length} قناة مباشرة`}
        </span>
      </div>

      {loading ? (
        <div className="flex aspect-video items-center justify-center rounded-xl border border-white/15 bg-black/50 text-xs text-slate-200">
          <Loader2 className="ml-2 h-4 w-4 animate-spin text-cyan-300" />
          <span>جاري جلب قنوات {hub.countryNameAr} المباشرة...</span>
        </div>
      ) : activeChannel ? (
        <div key={activeChannel.id} className="space-y-2.5 transition-opacity duration-200">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.85)]" />
              <span className="truncate text-xs font-semibold text-white">
                {activeChannel.name}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[10px] text-slate-300 tabular-nums">
              {activeIndex + 1} / {channels.length}
            </span>
          </div>

          <HlsStreamStage
            streamUrl={activeChannel.url}
            title={activeChannel.name}
            onNextChannel={handleNextChannel}
            hasNextChannel={channels.length > 1}
            stageRef={stageRef}
            isFullscreen={isFullscreen}
            onToggleFullscreen={onToggleFullscreen}
          />
        </div>
      ) : (
        <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/40 p-4 text-center text-xs text-slate-300">
          <Tv className="h-6 w-6 text-slate-500" />
          <span>لم يتم العثور على قنوات متاحة حالياً لـ {hub.countryNameAr}.</span>
        </div>
      )}

      {/* Searchable Country Channel List */}
      {channels.length > 0 && (
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] focus-within:border-cyan-400/45 focus-within:bg-white/[0.1]">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`ابحث في قنوات ${hub.countryNameAr}...`}
              className="min-h-[44px] w-full min-w-0 bg-transparent text-base text-white placeholder-slate-400 outline-none sm:min-h-0 sm:text-xs"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
            {filteredChannels.slice(0, 80).map((ch) => {
              const realIdx = channels.findIndex((c) => c.id === ch.id);
              const isSelected = realIdx === activeIndex;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => realIdx >= 0 && setActiveIndex(realIdx)}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-right text-[11px] transition-all duration-150 ${
                    isSelected
                      ? 'border-cyan-400/55 bg-cyan-500/20 font-semibold text-white ring-1 ring-cyan-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                      : 'border-white/15 bg-white/[0.06] text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-white/[0.13]'
                  }`}
                >
                  {ch.logo && isSafeHttpUrl(ch.logo) ? (
                    <img
                      src={ch.logo}
                      alt=""
                      width={20}
                      height={20}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-5 w-5 shrink-0 rounded bg-black/40 object-contain"
                    />
                  ) : (
                    <Tv className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                  )}
                  <span className="truncate">{ch.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

function resolveWebcamYoutubeEmbed(cam: EarthWebcamPoint): string {
  if (cam.youtubeVideoId && /^[a-zA-Z0-9_-]{6,20}$/.test(cam.youtubeVideoId.trim())) {
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
      cam.youtubeVideoId.trim(),
    )}?autoplay=1&mute=1&rel=0&playsinline=1`;
  }
  if (cam.provider === 'youtube_live' && cam.embedUrl && isSafeHttpUrl(cam.embedUrl)) {
    return cam.embedUrl;
  }
  return '';
}

function findWebcamUrlByExt(cam: EarthWebcamPoint, ext: '.mp4' | '.m3u8'): string {
  const candidates = [cam.videoUrl, cam.playerUrl];
  for (const raw of candidates) {
    if (raw && isSafeHttpUrl(raw) && raw.toLowerCase().includes(ext)) {
      return raw;
    }
  }
  return '';
}

function resolveWindyEmbedUrl(cam: EarthWebcamPoint): string {
  const isWindy =
    cam.provider === 'windy' || (cam.source || '').toLowerCase().includes('windy');
  if (!isWindy) return '';
  const candidate = cam.embedUrl || cam.playerUrl || '';
  if (!candidate || !isSafeHttpUrl(candidate)) return '';
  const lower = candidate.toLowerCase();
  if (lower.includes('.mp4') || lower.includes('.m3u8')) return '';
  return candidate;
}

const WebcamMediaStage: React.FC<{
  cam: EarthWebcamPoint;
  stageRef: React.RefObject<HTMLDivElement | null>;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}> = ({ cam, stageRef, isFullscreen, onToggleFullscreen }) => {
  const baseImg = cam.imageUrl || cam.thumbnailUrl || '';
  const youtubeEmbedUrl = resolveWebcamYoutubeEmbed(cam);
  const mp4Url = findWebcamUrlByExt(cam, '.mp4');
  const hlsUrl = findWebcamUrlByExt(cam, '.m3u8');
  const windyEmbedUrl = resolveWindyEmbedUrl(cam);

  const [imgFailed, setImgFailed] = useState(false);
  const [useProxyImg, setUseProxyImg] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [mp4ReloadNonce, setMp4ReloadNonce] = useState(0);
  const [forceSnapshotFromHls, setForceSnapshotFromHls] = useState(false);
  const [useWindyEmbed, setUseWindyEmbed] = useState(false);
  const [displayedImgSrc, setDisplayedImgSrc] = useState(baseImg);
  const [refreshCountdown, setRefreshCountdown] = useState(STILL_REFRESH_INTERVAL_SEC);
  const [autoRefreshPaused, setAutoRefreshPaused] = useState(false);
  const [isRefreshingFrame, setIsRefreshingFrame] = useState(false);

  const preloadSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      preloadSeqRef.current += 1;
    };
  }, []);

  // Reset per-camera playback & preload state cleanly when switching entities
  useEffect(() => {
    preloadSeqRef.current += 1;
    setImgFailed(false);
    setUseProxyImg(false);
    setVideoFailed(false);
    setMp4ReloadNonce(0);
    setForceSnapshotFromHls(false);
    setUseWindyEmbed(false);
    setDisplayedImgSrc(baseImg);
    setRefreshCountdown(STILL_REFRESH_INTERVAL_SEC);
    setAutoRefreshPaused(false);
    setIsRefreshingFrame(false);
  }, [cam.id, baseImg]);

  const isYoutubeLive = Boolean(youtubeEmbedUrl);
  const isMp4Clip = !isYoutubeLive && !videoFailed && Boolean(mp4Url);
  const isHlsCam = !isYoutubeLive && !isMp4Clip && !forceSnapshotFromHls && Boolean(hlsUrl);
  const isWindyEmbedActive = !isYoutubeLive && !isMp4Clip && !isHlsCam && useWindyEmbed && Boolean(windyEmbedUrl);
  const isStillMode = !isYoutubeLive && !isMp4Clip && !isHlsCam && !isWindyEmbedActive;

  const buildStillCandidateUrl = useCallback(
    (proxied: boolean) => {
      if (!baseImg || !isSafeHttpUrl(baseImg)) return '';
      const sep = baseImg.includes('?') ? '&' : '?';
      const stamped = `${baseImg}${sep}_t=${Date.now()}`;
      return proxied ? buildWorkerStreamProxyUrl(stamped) : stamped;
    },
    [baseImg],
  );

  // Offscreen zero-flicker frame preloader: swaps displayed src ONLY inside img.onload
  const preloadFreshStillFrame = useCallback(
    (forceProxy?: boolean) => {
      if (!baseImg || !isSafeHttpUrl(baseImg)) return;
      const proxied = forceProxy ?? useProxyImg;
      const seq = ++preloadSeqRef.current;
      const nextUrl = buildStillCandidateUrl(proxied);
      if (!nextUrl) return;
      setIsRefreshingFrame(true);

      const offscreen = new Image();
      offscreen.referrerPolicy = 'no-referrer';
      offscreen.onload = () => {
        if (!mountedRef.current || preloadSeqRef.current !== seq) return;
        setDisplayedImgSrc(nextUrl);
        setImgFailed(false);
        setIsRefreshingFrame(false);
      };
      offscreen.onerror = () => {
        if (!mountedRef.current || preloadSeqRef.current !== seq) return;
        // If direct host blocked hotlinking/CORS, automatically fall back once to Worker proxy
        if (!proxied) {
          setUseProxyImg(true);
          const proxiedUrl = buildStillCandidateUrl(true);
          const proxyImg = new Image();
          proxyImg.referrerPolicy = 'no-referrer';
          proxyImg.onload = () => {
            if (!mountedRef.current || preloadSeqRef.current !== seq) return;
            setDisplayedImgSrc(proxiedUrl);
            setImgFailed(false);
            setIsRefreshingFrame(false);
          };
          proxyImg.onerror = () => {
            if (!mountedRef.current || preloadSeqRef.current !== seq) return;
            setIsRefreshingFrame(false);
          };
          proxyImg.src = proxiedUrl;
          return;
        }
        // Preserve last good image on transient hiccup (zero white flash)
        setIsRefreshingFrame(false);
      };
      offscreen.src = nextUrl;
    },
    [baseImg, useProxyImg, buildStillCandidateUrl],
  );

  // 10-second live countdown & automatic offscreen refresh for still-image webcams (pauses cleanly in hidden tabs)
  useEffect(() => {
    if (!isStillMode || autoRefreshPaused || !baseImg || !isSafeHttpUrl(baseImg)) {
      return;
    }

    const tickId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setRefreshCountdown((prev) => {
        if (prev <= 1) {
          preloadFreshStillFrame();
          return STILL_REFRESH_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setRefreshCountdown(STILL_REFRESH_INTERVAL_SEC);
        preloadFreshStillFrame();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(tickId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [cam.id, isStillMode, autoRefreshPaused, baseImg, preloadFreshStillFrame]);

  const handleManualRefresh = useCallback(() => {
    setImgFailed(false);
    setVideoFailed(false);
    setRefreshCountdown(STILL_REFRESH_INTERVAL_SEC);
    preloadFreshStillFrame();
  }, [preloadFreshStillFrame]);

  const handleStillImgError = useCallback(() => {
    if (!useProxyImg && baseImg && isSafeHttpUrl(baseImg)) {
      setUseProxyImg(true);
      setDisplayedImgSrc(buildWorkerStreamProxyUrl(baseImg));
      return;
    }
    setImgFailed(true);
  }, [useProxyImg, baseImg]);

  const activeMp4Src = useMemo(() => {
    if (!mp4Url) return '';
    if (mp4ReloadNonce === 0) return mp4Url;
    const sep = mp4Url.includes('?') ? '&' : '?';
    return `${mp4Url}${sep}_t=${mp4ReloadNonce}`;
  }, [mp4Url, mp4ReloadNonce]);

  if (isHlsCam && hlsUrl) {
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
          <span>
            {cam.city}
            {cam.country ? ` · ${cam.country}` : ''} · {cam.source}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-100">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            LIVE · HLS
          </span>
        </div>
        <HlsStreamStage
          streamUrl={hlsUrl}
          title={cam.title}
          watchUrl={cam.playerUrl || hlsUrl}
          onFallbackToSnapshot={
            isSafeHttpUrl(baseImg) ? () => setForceSnapshotFromHls(true) : undefined
          }
          stageRef={stageRef}
          isFullscreen={isFullscreen}
          onToggleFullscreen={onToggleFullscreen}
        />
      </div>
    );
  }

  const externalLinkUrl =
    (cam.playerUrl && isSafeHttpUrl(cam.playerUrl) && cam.playerUrl) ||
    (cam.videoUrl && isSafeHttpUrl(cam.videoUrl) && cam.videoUrl) ||
    '';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <span>
          {cam.city}
          {cam.country ? ` · ${cam.country}` : ''} · {cam.source}
        </span>

        {isYoutubeLive && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-500/25 px-2.5 py-0.5 font-mono text-[10px] font-bold text-rose-100 shadow-[0_0_12px_rgba(244,63,94,0.28)]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
            LIVE · YouTube
          </span>
        )}

        {isMp4Clip && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/45 bg-cyan-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-cyan-100">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
            LIVE · VIDEO
          </span>
        )}

        {isWindyEmbedActive && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-100">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
            WINDY · TIMELAPSE
          </span>
        )}
      </div>

      <div
        ref={stageRef}
        className="relative overflow-hidden rounded-xl border border-white/15 bg-black shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
      >
        {isYoutubeLive ? (
          <iframe
            src={youtubeEmbedUrl}
            title={cam.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation"
            className="aspect-video w-full border-0 bg-black"
          />
        ) : isMp4Clip ? (
          <video
            key={activeMp4Src}
            src={activeMp4Src}
            poster={isSafeHttpUrl(baseImg) ? baseImg : undefined}
            controls
            autoPlay
            muted
            loop
            playsInline
            onError={() => setVideoFailed(true)}
            className="aspect-video w-full bg-black object-cover"
          />
        ) : isWindyEmbedActive ? (
          <iframe
            src={windyEmbedUrl}
            title={`${cam.title} — Windy Player`}
            allow="autoplay; fullscreen"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation"
            className="aspect-video w-full border-0 bg-black"
          />
        ) : isSafeHttpUrl(displayedImgSrc) && !imgFailed ? (
          <img
            src={displayedImgSrc}
            alt={cam.title}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={handleStillImgError}
            className="aspect-video w-full bg-slate-900/60 object-cover"
          />
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2.5 bg-gradient-to-b from-slate-900/70 to-slate-950/90 px-4 text-center">
            <Camera className="h-6 w-6 text-slate-400/80" />
            <p className="text-xs font-medium text-slate-300">
              تعذر تحميل بث الكاميرا حالياً
            </p>
            <button
              type="button"
              onClick={() => {
                setImgFailed(false);
                setVideoFailed(false);
                preloadFreshStillFrame(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-medium text-cyan-100 transition-colors hover:bg-cyan-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              <RefreshCw className="h-3 w-3" />
              <span>إعادة المحاولة عبر الوسيط</span>
            </button>
          </div>
        )}

        {/* Top-Right Live Refresh Control for MP4 Rolling Clips (e.g. TfL JamCams) */}
        {isMp4Clip && (
          <button
            type="button"
            onClick={() => setMp4ReloadNonce(Date.now())}
            title="تحديث مقطع الفيديو المباشر"
            className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/60 px-2.5 py-1 text-[10px] font-medium text-cyan-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm transition-colors hover:bg-slate-900/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
          >
            <RefreshCw className="h-2.5 w-2.5" />
            <span>تحديث المقطع</span>
          </button>
        )}

        {/* Top-Right Live Auto-Refresh Glass Pill (Still-Image Mode) */}
        {isStillMode && isSafeHttpUrl(baseImg) && !imgFailed && (
          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/60 px-2.5 py-1 text-[10px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                autoRefreshPaused
                  ? 'bg-amber-400'
                  : 'animate-pulse bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
              }`}
            />
            <span className="tabular-nums">
              {autoRefreshPaused ? 'التحديث متوقف' : `تحديث مباشر: ${refreshCountdown}ث`}
            </span>
            <span className="mx-0.5 h-3 w-px bg-white/20" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setAutoRefreshPaused((p) => !p)}
              aria-label={autoRefreshPaused ? 'استئناف التحديث التلقائي' : 'إيقاف التحديث مؤقتاً'}
              title={autoRefreshPaused ? 'استئناف التحديث التلقائي' : 'إيقاف التحديث مؤقتاً'}
              className="flex h-4 w-4 items-center justify-center rounded-full text-slate-200 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
            >
              {autoRefreshPaused ? (
                <Play className="h-2.5 w-2.5" />
              ) : (
                <Pause className="h-2.5 w-2.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleManualRefresh}
              aria-label="تحديث فوري الآن"
              title="تحديث فوري الآن"
              className="flex h-4 w-4 items-center justify-center rounded-full text-cyan-200 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
            >
              <RefreshCw className={`h-2.5 w-2.5 ${isRefreshingFrame ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}

        {/* Top-Left Floating Fullscreen Button */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
          className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 rounded-lg border border-white/20 bg-slate-950/60 px-2 py-1 text-[10px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm transition-colors hover:bg-slate-900/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
        >
          <Expand className="h-3 w-3" />
          <span>{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
        </button>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Windy 1-click Live Snapshot <-> Embedded Timelapse/Live Player Toggle */}
        {Boolean(windyEmbedUrl) && !isYoutubeLive && !isMp4Clip && !isHlsCam && (
          <button
            type="button"
            onClick={() => setUseWindyEmbed((v) => !v)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 ${
              isWindyEmbedActive
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/30 hover:bg-amber-500/30'
                : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25'
            }`}
          >
            {isWindyEmbedActive ? (
              <>
                <Camera className="h-3.5 w-3.5" />
                <span>العودة للّقطة المباشرة</span>
              </>
            ) : (
              <>
                <Video className="h-3.5 w-3.5" />
                <span>مشغل Windy التفاعلي</span>
              </>
            )}
          </button>
        )}

        {/* Restore HLS button if user switched from Caltrans HLS to Snapshot */}
        {forceSnapshotFromHls && Boolean(hlsUrl) && (
          <button
            type="button"
            onClick={() => setForceSnapshotFromHls(false)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2 text-xs font-medium text-emerald-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors hover:bg-emerald-500/25"
          >
            <Video className="h-3.5 w-3.5" />
            <span>تشغيل البث المباشر HLS</span>
          </button>
        )}

        {isStillMode && (
          <button
            type="button"
            onClick={handleManualRefresh}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal-400/35 bg-teal-500/15 py-2 text-xs font-medium text-teal-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors hover:bg-teal-500/25"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingFrame ? 'animate-spin' : ''}`} />
            <span>تحديث اللقطة الآن</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleFullscreen}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium ${GLASS_BTN}`}
        >
          <Expand className="h-3.5 w-3.5" />
          <span>{isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}</span>
        </button>

        {externalLinkUrl && (
          <a
            href={externalLinkUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="فتح المصدر في نافذة جديدة"
            title="فتح المصدر في نافذة جديدة"
            className={`flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs ${GLASS_BTN}`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
};

const CountryRadioSection: React.FC<{
  pin: EarthRadioPin;
  radio: ReturnType<typeof useRadioPlayer>;
}> = ({ pin, radio }) => {
  const [countryStations, setCountryStations] = useState<EarthRadioPin[]>([]);
  const [loadingCountry, setLoadingCountry] = useState(false);

  useEffect(() => {
    if (!pin.countryCode) {
      setCountryStations([]);
      return;
    }
    let active = true;
    setLoadingCountry(true);
    fetchCountryRadioStations(pin.countryCode, pin.lat, pin.lon)
      .then((list) => {
        if (active) {
          setCountryStations(list.filter((s) => s.id !== pin.id).slice(0, 24));
        }
      })
      .catch(() => {
        if (active) setCountryStations([]);
      })
      .finally(() => {
        if (active) setLoadingCountry(false);
      });
    return () => {
      active = false;
    };
  }, [pin.id, pin.countryCode, pin.lat, pin.lon]);

  const isThisStation = radio.currentStation?.stationuuid === pin.id;
  const isPlayingThis = isThisStation && radio.isPlaying;
  const isBufferingThis = isThisStation && radio.isBuffering;

  return (
    <div className="space-y-3">
      <div className="text-[11px] text-slate-300">
        {pin.country || 'World'} · {pin.codec || 'MP3'}
        {pin.bitrate ? ` · ${pin.bitrate} kbps` : ''}
      </div>
      {pin.tags && <p className="text-[11px] text-slate-400">{pin.tags}</p>}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (isThisStation) {
              radio.togglePlay();
            } else {
              radio.playStation(toNlRadioStation(pin));
            }
          }}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-fuchsia-400/45 bg-fuchsia-500/20 py-2.5 text-xs font-medium text-fuchsia-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:bg-fuchsia-500/30"
        >
          {isBufferingThis ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isPlayingThis ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          <span>
            {isBufferingThis
              ? 'جاري الاتصال بالإذاعة...'
              : isPlayingThis
                ? 'إيقاف مؤقت'
                : 'تشغيل المحطة الآن'}
          </span>
        </button>

        {isThisStation && (
          <button
            type="button"
            onClick={() => radio.stop()}
            aria-label="إيقاف الراديو"
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${GLASS_BTN}`}
          >
            <Square className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {isThisStation && radio.error && (
        <p className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-2.5 py-1.5 text-[11px] text-rose-200">
          {radio.error}
        </p>
      )}

      {/* Same-country radio stations list */}
      {pin.countryCode && (
        <div className="space-y-1.5 border-t border-white/10 pt-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span>إذاعات أخرى من {pin.country || pin.countryCode}</span>
            {loadingCountry && <Loader2 className="h-3.5 w-3.5 animate-spin text-fuchsia-300" />}
          </div>
          {countryStations.length > 0 && (
            <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
              {countryStations.map((st) => {
                const playingThis =
                  radio.currentStation?.stationuuid === st.id && radio.isPlaying;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => radio.playStation(toNlRadioStation(st))}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-right text-[11px] transition-all duration-150 ${
                      playingThis
                        ? 'border-fuchsia-400/55 bg-fuchsia-500/20 font-semibold text-white ring-1 ring-fuchsia-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                        : 'border-white/15 bg-white/[0.06] text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-white/[0.13]'
                    }`}
                  >
                    <span className="truncate">{st.name}</span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-300">
                      {st.bitrate ? `${st.bitrate}k` : st.codec}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <p className="text-[10px] text-slate-400">
        يستمر البث تلقائياً في شريط Dynamic Island حتى بعد إغلاق الخريطة.
      </p>
    </div>
  );
};

function formatHeaderCoords(lat: number, lon: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return '';
  const latStr = `${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(3)}°${lon >= 0 ? 'E' : 'W'}`;
  return `${latStr} · ${lonStr}`;
}

export const EntityTelemetryCard: React.FC<EntityTelemetryCardProps> = ({ data }) => {
  const selectedEntity = useEarthStore((s) => s.selectedEntity);
  const setSelectedEntity = useEarthStore((s) => s.setSelectedEntity);
  const flyTo = useEarthStore((s) => s.flyTo);
  const cameraLock = useEarthStore((s) => s.cameraLock);
  const setCameraLock = useEarthStore((s) => s.setCameraLock);
  const clearCameraLock = useEarthStore((s) => s.clearCameraLock);

  const radio = useRadioPlayer();
  const cardContainerRef = useRef<HTMLElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const [aircraftExtra, setAircraftExtra] = useState<EarthAircraftEnrichment | null>(null);
  const [aircraftLoading, setAircraftLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const selectionKey = selectedEntity
    ? `${selectedEntity.kind}:${
        selectedEntity.kind === 'flight'
          ? selectedEntity.data.hex
          : selectedEntity.kind === 'satellite'
            ? selectedEntity.data.noradId
            : selectedEntity.data.id
      }`
    : '';

  // Sync browser fullscreen state & guarantee clean exit on unmount
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    const target = stageContainerRef.current || cardContainerRef.current;
    if (target && typeof target.requestFullscreen === 'function') {
      target.requestFullscreen().catch(() => {});
    }
  }, []);

  const handleClose = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setExpanded(false);
    setSelectedEntity(null);
  }, [setSelectedEntity]);

  useEffect(() => {
    setImgFailed(false);
    setAircraftExtra(null);
    setAircraftLoading(false);

    if (!selectedEntity || selectedEntity.kind !== 'flight') return;
    const controller = new AbortController();
    setAircraftLoading(true);
    fetchAircraftEnrichment(selectedEntity.data.hex, controller.signal)
      .then((info) => setAircraftExtra(info))
      .catch(() => {})
      .finally(() => setAircraftLoading(false));

    return () => controller.abort();
  }, [selectionKey, selectedEntity]);

  if (!selectedEntity) return null;

  const isMediaEntity =
    selectedEntity.kind === 'country_tv' ||
    selectedEntity.kind === 'live_news' ||
    selectedEntity.kind === 'webcam';

  const liveSat =
    selectedEntity.kind === 'satellite'
      ? data.satellites.find((s) => s.noradId === selectedEntity.data.noradId) ||
        selectedEntity.data
      : null;

  const liveFlight =
    selectedEntity.kind === 'flight'
      ? data.flights.find((f) => f.hex === selectedEntity.data.hex) || selectedEntity.data
      : null;

  const entityLat =
    selectedEntity.kind === 'flight'
      ? (liveFlight?.lat ?? selectedEntity.data.lat)
      : selectedEntity.kind === 'satellite'
        ? (liveSat?.lat ?? selectedEntity.data.lat)
        : selectedEntity.data.lat;

  const entityLon =
    selectedEntity.kind === 'flight'
      ? (liveFlight?.lon ?? selectedEntity.data.lon)
      : selectedEntity.kind === 'satellite'
        ? (liveSat?.lon ?? selectedEntity.data.lon)
        : selectedEntity.data.lon;

  const coordsSubtitle = formatHeaderCoords(entityLat, entityLon);

  const focusCoords = (lat: number, lon: number, zoom = 8.5, pitch = 42) => {
    flyTo({ lat, lon, zoom, pitch, bearing: 0 });
  };

  const positionAndSizeClass = expanded
    ? 'fixed top-1/2 left-1/2 z-40 max-h-[calc(100dvh-32px)] w-[min(920px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2'
    : isMediaEntity
      ? 'fixed left-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-30 max-h-[72dvh] w-[min(560px,calc(100vw-24px))] sm:top-[6.6rem] sm:bottom-auto sm:max-h-[calc(100dvh-9.5rem)]'
      : 'fixed left-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-20 max-h-[68dvh] w-[min(390px,calc(100vw-24px))] sm:top-[6.6rem] sm:bottom-auto sm:max-h-[calc(100dvh-10.5rem)]';

  return (
    <section
      ref={cardContainerRef}
      dir="rtl"
      aria-label="بطاقة بيانات الهدف المحدد"
      className={`pointer-events-auto flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/48 text-slate-100 shadow-[0_16px_48px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm transition-[width,max-height] duration-200 ${positionAndSizeClass}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/15 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
            {selectedEntity.kind === 'flight' && <Plane className="h-4 w-4 text-sky-300" />}
            {selectedEntity.kind === 'satellite' && <Orbit className="h-4 w-4 text-emerald-300" />}
            {selectedEntity.kind === 'earthquake' && (
              <Activity className="h-4 w-4 text-orange-300" />
            )}
            {selectedEntity.kind === 'disaster' && <Flame className="h-4 w-4 text-rose-300" />}
            {selectedEntity.kind === 'cable' && <Cable className="h-4 w-4 text-cyan-300" />}
            {selectedEntity.kind === 'chokepoint' && <Anchor className="h-4 w-4 text-amber-300" />}
            {selectedEntity.kind === 'launch' && <Rocket className="h-4 w-4 text-violet-300" />}
            {selectedEntity.kind === 'webcam' && <Camera className="h-4 w-4 text-teal-300" />}
            {(selectedEntity.kind === 'live_news' || selectedEntity.kind === 'country_tv') && (
              <Tv className="h-4 w-4 text-rose-300" />
            )}
            {selectedEntity.kind === 'radio_live' && <Radio className="h-4 w-4 text-fuchsia-300" />}
            {selectedEntity.kind === 'place' && <MapPin className="h-4 w-4 text-cyan-300" />}
          </span>

          <div className="min-w-0 leading-tight">
            <h2 className="truncate text-xs font-semibold text-white">
              {selectedEntity.kind === 'flight' &&
                (liveFlight?.flight || selectedEntity.data.hex.toUpperCase())}
              {selectedEntity.kind === 'satellite' && (liveSat?.name || selectedEntity.data.name)}
              {selectedEntity.kind === 'earthquake' &&
                `زلزال بقوة ${selectedEntity.data.mag.toFixed(1)}`}
              {selectedEntity.kind === 'disaster' && selectedEntity.data.title}
              {selectedEntity.kind === 'cable' && selectedEntity.data.name}
              {selectedEntity.kind === 'chokepoint' && selectedEntity.data.name}
              {selectedEntity.kind === 'launch' && selectedEntity.data.name}
              {selectedEntity.kind === 'webcam' && selectedEntity.data.title}
              {selectedEntity.kind === 'country_tv' && (
                <span className="inline-flex items-center gap-1.5">
                  <img
                    src={`https://flagcdn.com/w40/${selectedEntity.data.countryCode.toLowerCase()}.png`}
                    alt={selectedEntity.data.countryCode}
                    width={16}
                    height={12}
                    loading="lazy"
                    className="h-3 w-4 shrink-0 rounded-[2px] object-cover ring-1 ring-white/20"
                  />
                  <span>{`تلفزيون ${selectedEntity.data.countryNameAr}`}</span>
                </span>
              )}
              {selectedEntity.kind === 'live_news' && selectedEntity.data.name}
              {selectedEntity.kind === 'radio_live' && selectedEntity.data.name}
              {selectedEntity.kind === 'place' && selectedEntity.data.name}
            </h2>
            {coordsSubtitle && (
              <p className="truncate font-mono text-[10px] text-slate-300/80 tabular-nums">
                {coordsSubtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'تصغير النافذة' : 'تكبير النافذة (وضع السينما)'}
            title={expanded ? 'تصغير النافذة (560px)' : 'تكبير النافذة — وضع السينما (920px)'}
            className={`flex h-11 w-11 items-center justify-center rounded-lg sm:h-7 sm:w-7 ${
              expanded
                ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/30'
                : GLASS_BTN
            }`}
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة بالكامل'}
            title={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة بالكامل'}
            className={`flex h-11 w-11 items-center justify-center rounded-lg sm:h-7 sm:w-7 ${
              isFullscreen
                ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/30'
                : GLASS_BTN
            }`}
          >
            <Expand className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق البطاقة"
            title="إغلاق"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:border-rose-400/45 hover:bg-rose-500/20 hover:text-white sm:h-7 sm:w-7"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3 text-xs">
        {/* FLIGHT */}
        {selectedEntity.kind === 'flight' && liveFlight && (
          <>
            {aircraftExtra?.photoUrl && !imgFailed ? (
              <div className="overflow-hidden rounded-xl border border-white/15 bg-slate-900/60">
                <img
                  src={aircraftExtra.photoUrl}
                  alt={liveFlight.flight}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-40 w-full object-cover"
                />
                {aircraftExtra.photographer && (
                  <div className="px-2 py-1 text-[10px] text-slate-300">
                    © {aircraftExtra.photographer} · Planespotters
                  </div>
                )}
              </div>
            ) : aircraftLoading ? (
              <div className="flex h-40 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300">
                <Loader2 className="ml-2 h-4 w-4 animate-spin text-sky-300" />
                <span>جاري جلب بيانات وصورة الطائرة...</span>
              </div>
            ) : null}

            <div className="text-[11px] text-slate-200">
              <span>HEX {liveFlight.hex.toUpperCase()}</span>
              {(aircraftExtra?.registration || liveFlight.registration) && (
                <span> · {aircraftExtra?.registration || liveFlight.registration}</span>
              )}
              {liveFlight.mil && <span className="text-amber-300"> · طيران عسكري</span>}
            </div>

            {(aircraftExtra?.manufacturer || aircraftExtra?.model || liveFlight.desc) && (
              <p className="text-slate-100">
                {[aircraftExtra?.manufacturer, aircraftExtra?.model || liveFlight.desc]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            )}
            {aircraftExtra?.owner && (
              <p className="text-[11px] text-slate-300">
                المشغّل: {aircraftExtra.owner}
                {aircraftExtra.country ? ` (${aircraftExtra.country})` : ''}
              </p>
            )}

            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 font-mono text-[11px] tabular-nums">
              <div>
                <dt className="text-[10px] text-slate-400">الارتفاع</dt>
                <dd className="text-white">{liveFlight.altBaro.toLocaleString()} ft</dd>
              </div>
              <div>
                <dt className="text-[10px] text-slate-400">السرعة الأرضية</dt>
                <dd className="text-white">{Math.round(liveFlight.gs)} kts</dd>
              </div>
              <div>
                <dt className="text-[10px] text-slate-400">الاتجاه</dt>
                <dd className="text-white">{Math.round(liveFlight.track)}°</dd>
              </div>
              <div>
                <dt className="text-[10px] text-slate-400">Squawk</dt>
                <dd className="text-white">{liveFlight.squawk || '—'}</dd>
              </div>
            </dl>

            {(() => {
              const isCockpitLocked =
                cameraLock?.mode === 'cockpit' && cameraLock.hex === liveFlight.hex;
              return (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isCockpitLocked) {
                        clearCameraLock();
                      } else {
                        setCameraLock({
                          mode: 'cockpit',
                          hex: liveFlight.hex,
                          label: liveFlight.flight || liveFlight.hex.toUpperCase(),
                        });
                      }
                    }}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-colors ${
                      isCockpitLocked
                        ? 'border-rose-400/45 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30'
                        : 'border-cyan-400/45 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
                    }`}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>
                      {isCockpitLocked ? 'الخروج من قمرة القيادة' : 'منظور قمرة القيادة'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => focusCoords(liveFlight.lat, liveFlight.lon, 9.5, 45)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] py-1.5 text-[11px] font-medium text-sky-200 transition-colors hover:bg-white/[0.14]"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>توجيه الكاميرا نحو الطائرة</span>
                  </button>
                </div>
              );
            })()}
          </>
        )}

        {/* SATELLITE */}
        {selectedEntity.kind === 'satellite' && liveSat && (
          <>
            <div className="font-mono text-[11px] text-slate-300 tabular-nums">
              NORAD #{liveSat.noradId}
              {liveSat.isIss && <span className="text-emerald-300"> · محطة الفضاء الدولية</span>}
            </div>

            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 font-mono text-[11px] tabular-nums">
              <div>
                <dt className="text-[10px] text-slate-400">الارتفاع المداري</dt>
                <dd className="text-white">{liveSat.altitudeKm.toFixed(1)} km</dd>
              </div>
              <div>
                <dt className="text-[10px] text-slate-400">السرعة</dt>
                <dd className="text-white">{liveSat.velocityKmS.toFixed(2)} km/s</dd>
              </div>
              <div>
                <dt className="text-[10px] text-slate-400">الميل المداري</dt>
                <dd className="text-white">{liveSat.inclinationDeg}°</dd>
              </div>
              <div>
                <dt className="text-[10px] text-slate-400">الدورة المدارية</dt>
                <dd className="text-white">{liveSat.periodMin} min</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[10px] text-slate-400">الموقع اللحظي</dt>
                <dd className="text-emerald-300">
                  {liveSat.lat.toFixed(3)}° , {liveSat.lon.toFixed(3)}°
                </dd>
              </div>
            </dl>

            {(() => {
              const isOrbitLocked =
                cameraLock?.mode === 'orbit' && cameraLock.noradId === liveSat.noradId;
              return (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isOrbitLocked) {
                        clearCameraLock();
                      } else {
                        setCameraLock({
                          mode: 'orbit',
                          noradId: liveSat.noradId,
                          label: liveSat.name,
                        });
                      }
                    }}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-colors ${
                      isOrbitLocked
                        ? 'border-rose-400/45 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30'
                        : 'border-emerald-400/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                    }`}
                  >
                    <Orbit className="h-3.5 w-3.5" />
                    <span>
                      {isOrbitLocked ? 'إلغاء التتبع (Orbit Lock)' : 'تتبع المدار (Orbit Lock)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => focusCoords(liveSat.lat, liveSat.lon, 4.3, 28)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/[0.14]"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>توسيط سريع دون قفل</span>
                  </button>
                </div>
              );
            })()}
          </>
        )}

        {/* EARTHQUAKE */}
        {selectedEntity.kind === 'earthquake' && (
          <>
            <p className="text-sm font-medium text-white">{selectedEntity.data.place}</p>
            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 font-mono text-[11px] tabular-nums">
              <div>
                <dt className="text-[10px] text-slate-400">القوة (Magnitude)</dt>
                <dd className="text-orange-300">M {selectedEntity.data.mag.toFixed(1)}</dd>
              </div>
              <div>
                <dt className="text-[10px] text-slate-400">العمق</dt>
                <dd className="text-white">{selectedEntity.data.depthKm} km</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[10px] text-slate-400">التوقيت</dt>
                <dd className="text-slate-200">
                  {new Date(selectedEntity.data.timeMs).toLocaleString('ar-MA')}
                </dd>
              </div>
            </dl>
            {selectedEntity.data.tsunami && (
              <div className="rounded-lg border border-red-400/35 bg-red-500/15 px-2.5 py-1.5 text-[11px] text-red-200">
                تنبيه: تم تسجيل مؤشر تسونامي محتمل لهذا الزلزال.
              </div>
            )}
            {isSafeHttpUrl(selectedEntity.data.url) && (
              <a
                href={selectedEntity.data.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] py-2 text-xs text-slate-100 hover:bg-white/[0.14]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>تقرير USGS الرسمي</span>
              </a>
            )}
          </>
        )}

        {/* DISASTER / VOLCANO */}
        {selectedEntity.kind === 'disaster' && (
          <>
            <div className="text-[11px] text-slate-300">
              {selectedEntity.data.category} · {selectedEntity.data.source}
              {selectedEntity.data.alertLevel && (
                <span className="text-rose-300"> · {selectedEntity.data.alertLevel}</span>
              )}
            </div>
            {selectedEntity.data.date && (
              <p className="font-mono text-[11px] text-slate-200 tabular-nums">
                {new Date(selectedEntity.data.date).toLocaleString('ar-MA')}
              </p>
            )}
            {isSafeHttpUrl(selectedEntity.data.link) && (
              <a
                href={selectedEntity.data.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] py-2 text-xs text-slate-100 hover:bg-white/[0.14]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>فتح مصدر الحدث</span>
              </a>
            )}
          </>
        )}

        {/* SUBMARINE CABLE */}
        {selectedEntity.kind === 'cable' && (
          <div className="space-y-2">
            <p className="text-slate-200">
              كابل ألياف ضوئية بحري ضمن البنية التحتية العالمية للإنترنت (TeleGeography).
            </p>
            <div className="font-mono text-[11px] text-cyan-300 tabular-nums">
              {selectedEntity.data.lat.toFixed(3)}° , {selectedEntity.data.lon.toFixed(3)}°
            </div>
          </div>
        )}

        {/* MARITIME CHOKEPOINT */}
        {selectedEntity.kind === 'chokepoint' && (
          <>
            <div className="text-[11px] text-yellow-300">
              {selectedEntity.data.nameEn} · {selectedEntity.data.region}
            </div>
            <p className="leading-relaxed text-slate-100">{selectedEntity.data.significance}</p>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-slate-200">
              الكثافة الملاحية: <span className="text-white">{selectedEntity.data.dailyVessels}</span>
            </div>
          </>
        )}

        {/* UPCOMING SPACE LAUNCH */}
        {selectedEntity.kind === 'launch' && (
          <>
            {isSafeHttpUrl(selectedEntity.data.image) && !imgFailed && (
              <img
                src={selectedEntity.data.image}
                alt={selectedEntity.data.name}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-40 w-full rounded-xl border border-white/15 bg-slate-900/60 object-cover"
              />
            )}
            <div className="text-[11px] text-violet-300">
              {selectedEntity.data.provider} · {selectedEntity.data.status}
            </div>
            <dl className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-[11px]">
              <div>
                <dt className="text-[10px] text-slate-400">الصاروخ</dt>
                <dd className="text-white">{selectedEntity.data.rocket || '—'}</dd>
              </div>
              <div>
                <dt className="text-[10px] text-slate-400">منصة الإطلاق</dt>
                <dd className="text-white">
                  {selectedEntity.data.padName} · {selectedEntity.data.locationName}
                </dd>
              </div>
              {selectedEntity.data.net && (
                <div>
                  <dt className="text-[10px] text-slate-400">الموعد المخطط (NET)</dt>
                  <dd className="font-mono text-cyan-300 tabular-nums">
                    {new Date(selectedEntity.data.net).toLocaleString('ar-MA')}
                  </dd>
                </div>
              )}
            </dl>
            {selectedEntity.data.missionDesc && (
              <p className="leading-relaxed text-slate-200">{selectedEntity.data.missionDesc}</p>
            )}
          </>
        )}

        {/* MULTI-SOURCE & YOUTUBE LIVE WEBCAMS */}
        {selectedEntity.kind === 'webcam' && (
          <WebcamMediaStage
            cam={selectedEntity.data}
            stageRef={stageContainerRef}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
          />
        )}

        {/* WORLD TV BY COUNTRY (84+ Countries synced with /nl-tv) */}
        {selectedEntity.kind === 'country_tv' && (
          <CountryTvPanel
            hub={selectedEntity.data}
            stageRef={stageContainerRef}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
          />
        )}

        {/* LIVE NEWS 24/7 */}
        {selectedEntity.kind === 'live_news' && (
          <>
            <div className="text-[11px] text-slate-300">
              {selectedEntity.data.city} · {selectedEntity.data.country} ·{' '}
              {selectedEntity.data.language}
            </div>
            <HlsStreamStage
              streamUrl={selectedEntity.data.streamUrl}
              title={selectedEntity.data.name}
              fallbackUrl={selectedEntity.data.fallbackUrl}
              watchUrl={selectedEntity.data.watchUrl}
              stageRef={stageContainerRef}
              isFullscreen={isFullscreen}
              onToggleFullscreen={handleToggleFullscreen}
            />
          </>
        )}

        {/* WORLD RADIO LIVE (+ same-country stations) */}
        {selectedEntity.kind === 'radio_live' && (
          <CountryRadioSection pin={selectedEntity.data} radio={radio} />
        )}

        {/* SEARCHED PLACE + WIKIPEDIA */}
        {selectedEntity.kind === 'place' && (
          <>
            {selectedEntity.data.thumbnail && !imgFailed && (
              <img
                src={selectedEntity.data.thumbnail}
                alt={selectedEntity.data.name}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-40 w-full rounded-xl border border-white/15 bg-slate-900/60 object-cover"
              />
            )}
            <p className="text-[11px] text-slate-300">{selectedEntity.data.displayName}</p>
            {selectedEntity.data.summary ? (
              <p className="leading-relaxed text-slate-100">{selectedEntity.data.summary}</p>
            ) : (
              <p className="text-[11px] text-slate-400">جاري البحث عن نبذة ويكيبيديا للموقع...</p>
            )}
            <div className="font-mono text-[11px] text-cyan-300 tabular-nums">
              {selectedEntity.data.lat.toFixed(4)}° , {selectedEntity.data.lon.toFixed(4)}°
            </div>
            {isSafeHttpUrl(selectedEntity.data.wikiUrl) && (
              <a
                href={selectedEntity.data.wikiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] py-2 text-xs text-slate-100 hover:bg-white/[0.14]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>قراءة المزيد على ويكيبيديا</span>
              </a>
            )}
          </>
        )}
      </div>
    </section>
  );
};
