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

interface StreamStageProps {
  streamUrl: string;
  title: string;
  fallbackUrl?: string;
  watchUrl?: string;
  onNextChannel?: () => void;
  hasNextChannel?: boolean;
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
        className="group relative overflow-hidden rounded-xl border border-white/15 bg-black"
      >
        {status === 'fallback' && hasYoutubeFallback && fallbackUrl ? (
          <iframe
            src={fallbackUrl}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="aspect-video w-full border-0 bg-black"
          />
        ) : (
          <video
            ref={videoRef}
            controls
            playsInline
            className="aspect-video w-full bg-black object-contain"
          />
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
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-2.5 py-1.5 text-[11px] text-white hover:bg-white/[0.15]"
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
          className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 rounded-lg border border-white/20 bg-slate-950/65 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm transition-opacity hover:bg-slate-900/90"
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
              className="flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-100 hover:bg-cyan-500/25"
            >
              <SkipForward className="h-3 w-3" />
              <span>القناة التالية</span>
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
          <span className="text-base leading-none">{hub.flag}</span>
          <span className="font-semibold text-white">{hub.countryNameAr}</span>
          <span className="text-slate-400">· {hub.countryNameEn}</span>
        </div>
        <span className="rounded-lg border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-cyan-200 tabular-nums">
          {loading ? '...' : `${channels.length} قناة مباشرة`}
        </span>
      </div>

      {loading ? (
        <div className="flex aspect-video items-center justify-center rounded-xl border border-white/15 bg-black/50 text-xs text-slate-200">
          <Loader2 className="ml-2 h-4 w-4 animate-spin text-cyan-300" />
          <span>جاري جلب قنوات {hub.countryNameAr} المباشرة...</span>
        </div>
      ) : activeChannel ? (
        <>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500" />
              <span className="truncate text-xs font-semibold text-white">
                {activeChannel.name}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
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
        </>
      ) : (
        <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/40 p-4 text-center text-xs text-slate-300">
          <Tv className="h-6 w-6 text-slate-500" />
          <span>لم يتم العثور على قنوات متاحة حالياً لـ {hub.countryNameAr}.</span>
        </div>
      )}

      {/* Searchable Country Channel List */}
      {channels.length > 0 && (
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`ابحث في قنوات ${hub.countryNameAr}...`}
              className="w-full min-w-0 bg-transparent text-xs text-white placeholder-slate-400 outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="grid max-h-44 grid-cols-1 gap-1 overflow-y-auto pr-0.5 sm:grid-cols-2">
            {filteredChannels.slice(0, 80).map((ch) => {
              const realIdx = channels.findIndex((c) => c.id === ch.id);
              const isSelected = realIdx === activeIndex;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => realIdx >= 0 && setActiveIndex(realIdx)}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-right text-[11px] transition-colors ${
                    isSelected
                      ? 'border-cyan-400/50 bg-cyan-500/20 font-semibold text-white'
                      : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/20 hover:bg-white/[0.1]'
                  }`}
                >
                  {ch.logo && isSafeHttpUrl(ch.logo) ? (
                    <img
                      src={ch.logo}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-5 w-5 shrink-0 rounded object-contain bg-black/40"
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

const WebcamMediaStage: React.FC<{
  cam: EarthWebcamPoint;
  stageRef: React.RefObject<HTMLDivElement | null>;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}> = ({ cam, stageRef, isFullscreen, onToggleFullscreen }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const isYoutubeLive =
    cam.provider === 'youtube_live' && Boolean(cam.embedUrl && isSafeHttpUrl(cam.embedUrl));
  const isMp4Clip =
    !isYoutubeLive &&
    !videoFailed &&
    Boolean(
      cam.playerUrl &&
        isSafeHttpUrl(cam.playerUrl) &&
        cam.playerUrl.toLowerCase().includes('.mp4'),
    );
  const isHlsCam =
    !isYoutubeLive &&
    !isMp4Clip &&
    Boolean(
      cam.playerUrl &&
        isSafeHttpUrl(cam.playerUrl) &&
        cam.playerUrl.toLowerCase().includes('.m3u8'),
    );

  // Auto-refresh static traffic/weather camera stills every 20 seconds
  useEffect(() => {
    setImgFailed(false);
    setVideoFailed(false);
    setRefreshNonce(0);
    if (isYoutubeLive || isMp4Clip || isHlsCam) return;
    const id = window.setInterval(() => {
      setRefreshNonce(Date.now());
    }, 20_000);
    return () => window.clearInterval(id);
  }, [cam.id, isYoutubeLive, isMp4Clip, isHlsCam]);

  if (isHlsCam && cam.playerUrl) {
    return (
      <div className="space-y-2">
        <div className="text-[11px] text-slate-300">
          {cam.city}
          {cam.country ? ` · ${cam.country}` : ''} · {cam.source}
        </div>
        <HlsStreamStage
          streamUrl={cam.playerUrl}
          title={cam.title}
          watchUrl={cam.playerUrl}
          stageRef={stageRef}
          isFullscreen={isFullscreen}
          onToggleFullscreen={onToggleFullscreen}
        />
      </div>
    );
  }

  const baseImg = cam.imageUrl || cam.thumbnailUrl || '';
  const refreshedImg =
    baseImg && refreshNonce > 0
      ? `${baseImg}${baseImg.includes('?') ? '&' : '?'}t=${refreshNonce}`
      : baseImg;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <span>
          {cam.city}
          {cam.country ? ` · ${cam.country}` : ''} · {cam.source}
        </span>
        {isYoutubeLive && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-rose-100">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
            LIVE · YouTube
          </span>
        )}
      </div>

      <div
        ref={stageRef}
        className="relative overflow-hidden rounded-xl border border-white/15 bg-black"
      >
        {isYoutubeLive && cam.embedUrl ? (
          <iframe
            src={cam.embedUrl}
            title={cam.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="aspect-video w-full border-0 bg-black"
          />
        ) : isMp4Clip && cam.playerUrl ? (
          <video
            src={cam.playerUrl}
            poster={isSafeHttpUrl(baseImg) ? baseImg : undefined}
            controls
            autoPlay
            muted
            loop
            playsInline
            onError={() => setVideoFailed(true)}
            className="aspect-video w-full bg-black object-cover"
          />
        ) : isSafeHttpUrl(refreshedImg) && !imgFailed ? (
          <img
            src={refreshedImg}
            alt={cam.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="aspect-video w-full object-cover"
          />
        ) : (
          <div className="flex aspect-video items-center justify-center bg-white/[0.03] text-xs text-slate-400">
            تعذر تحميل بث الكاميرا حالياً
          </div>
        )}

        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
          className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 rounded-lg border border-white/20 bg-slate-950/65 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm hover:bg-slate-900/90"
        >
          <Expand className="h-3 w-3" />
          <span>{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!isYoutubeLive && (
          <button
            type="button"
            onClick={() => {
              setImgFailed(false);
              setVideoFailed(false);
              setRefreshNonce(Date.now());
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal-400/35 bg-teal-500/15 py-2 text-xs font-medium text-teal-100 hover:bg-teal-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>تحديث اللقطة</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] py-2 text-xs font-medium text-slate-100 hover:bg-white/[0.14]"
        >
          <Expand className="h-3.5 w-3.5" />
          <span>{isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}</span>
        </button>
        {isSafeHttpUrl(cam.playerUrl) && (
          <a
            href={cam.playerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-slate-100 hover:bg-white/[0.14]"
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
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/20 py-2.5 text-xs font-medium text-fuchsia-100 transition-colors hover:bg-fuchsia-500/30"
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
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.14]"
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
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-right text-[11px] transition-colors ${
                      playingThis
                        ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-white'
                        : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/[0.1]'
                    }`}
                  >
                    <span className="truncate">{st.name}</span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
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

export const EntityTelemetryCard: React.FC<EntityTelemetryCardProps> = ({ data }) => {
  const selectedEntity = useEarthStore((s) => s.selectedEntity);
  const setSelectedEntity = useEarthStore((s) => s.setSelectedEntity);
  const flyTo = useEarthStore((s) => s.flyTo);
  const cameraLock = useEarthStore((s) => s.cameraLock);
  const setCameraLock = useEarthStore((s) => s.setCameraLock);
  const clearCameraLock = useEarthStore((s) => s.clearCameraLock);

  const radio = useRadioPlayer();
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
    const target = stageContainerRef.current;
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

  const focusCoords = (lat: number, lon: number, zoom = 8.5, pitch = 42) => {
    flyTo({ lat, lon, zoom, pitch, bearing: 0 });
  };

  const positionAndSizeClass = expanded
    ? 'fixed top-1/2 left-1/2 z-40 max-h-[calc(100vh-32px)] w-[min(920px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2'
    : isMediaEntity
      ? 'fixed left-3 bottom-20 z-30 max-h-[75vh] w-[min(560px,calc(100vw-24px))] sm:top-[6.6rem] sm:bottom-auto sm:max-h-[calc(100vh-9.5rem)]'
      : 'fixed left-3 bottom-20 z-20 max-h-[68vh] w-[min(390px,calc(100vw-24px))] sm:top-[6.6rem] sm:bottom-auto sm:max-h-[calc(100vh-10.5rem)]';

  return (
    <section
      dir="rtl"
      aria-label="بطاقة بيانات الهدف المحدد"
      className={`pointer-events-auto flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/45 text-slate-100 shadow-[0_14px_44px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm transition-[width,max-height] duration-200 ${positionAndSizeClass}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/15 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {selectedEntity.kind === 'flight' && <Plane className="h-4 w-4 shrink-0 text-sky-300" />}
          {selectedEntity.kind === 'satellite' && (
            <Orbit className="h-4 w-4 shrink-0 text-emerald-300" />
          )}
          {selectedEntity.kind === 'earthquake' && (
            <Activity className="h-4 w-4 shrink-0 text-orange-300" />
          )}
          {selectedEntity.kind === 'disaster' && (
            <Flame className="h-4 w-4 shrink-0 text-rose-300" />
          )}
          {selectedEntity.kind === 'cable' && <Cable className="h-4 w-4 shrink-0 text-cyan-300" />}
          {selectedEntity.kind === 'chokepoint' && (
            <Anchor className="h-4 w-4 shrink-0 text-yellow-300" />
          )}
          {selectedEntity.kind === 'launch' && (
            <Rocket className="h-4 w-4 shrink-0 text-violet-300" />
          )}
          {selectedEntity.kind === 'webcam' && (
            <Camera className="h-4 w-4 shrink-0 text-teal-300" />
          )}
          {(selectedEntity.kind === 'live_news' || selectedEntity.kind === 'country_tv') && (
            <Tv className="h-4 w-4 shrink-0 text-rose-300" />
          )}
          {selectedEntity.kind === 'radio_live' && (
            <Radio className="h-4 w-4 shrink-0 text-fuchsia-300" />
          )}
          {selectedEntity.kind === 'place' && (
            <MapPin className="h-4 w-4 shrink-0 text-cyan-300" />
          )}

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
            {selectedEntity.kind === 'country_tv' &&
              `${selectedEntity.data.flag} تلفزيون ${selectedEntity.data.countryNameAr}`}
            {selectedEntity.kind === 'live_news' && selectedEntity.data.name}
            {selectedEntity.kind === 'radio_live' && selectedEntity.data.name}
            {selectedEntity.kind === 'place' && selectedEntity.data.name}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'تصغير النافذة' : 'تكبير النافذة (وضع السينما)'}
            title={expanded ? 'تصغير النافذة' : 'تكبير النافذة (وضع السينما)'}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-slate-200 transition-colors hover:bg-white/[0.15] hover:text-white"
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق البطاقة"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-slate-300 transition-colors hover:border-rose-400/40 hover:bg-rose-500/20 hover:text-white"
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
              <div className="flex h-20 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300">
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
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-40 w-full rounded-xl border border-white/15 object-cover"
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
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-40 w-full rounded-xl border border-white/15 object-cover"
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
