/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Floating left-side Entity Telemetry Card for NL Earth («عين الإله»).
 * Appears ONLY when an entity or searched location is selected.
 * Supports:
 * - Aircraft enrichment (ADSBDB metadata + Planespotters real photo)
 * - Live SGP4 Satellite telemetry & follow
 * - USGS Earthquake & NASA/USGS Disaster details
 * - Submarine Cables & Strategic Chokepoints
 * - Space Launches (Launch Library v2.3)
 * - Public Live Webcams (with manual refresh)
 * - 24/7 Live News HLS Player (lazy hls.js)
 * - World Radio Tuner (wired directly into NL useRadioPlayer + NotchIsland)
 * - Wikipedia AR/EN Place Summary
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Anchor,
  Cable,
  Camera,
  Crosshair,
  ExternalLink,
  Flame,
  Loader2,
  MapPin,
  Navigation,
  Orbit,
  Pause,
  Plane,
  Play,
  Radio,
  RefreshCw,
  Rocket,
  Square,
  Tv,
  X,
} from 'lucide-react';
import { useRadioPlayer } from '../../radio/hooks/useRadioPlayer';
import { fetchAircraftEnrichment } from '../layers/aviationLayer';
import {
  buildLegacyWorkerStreamProxyUrl,
  buildWorkerStreamProxyUrl,
  toNlRadioStation,
} from '../layers/mediaLayers';
import { isSafeHttpUrl } from '../services/earthApiService';
import { useEarthStore } from '../store/useEarthStore';
import type {
  EarthAircraftEnrichment,
  EarthLayerDataBundle,
  EarthLiveNewsChannel,
} from '../types/earth.types';

interface EntityTelemetryCardProps {
  data: EarthLayerDataBundle;
}

const HLS_ATTEMPT_TIMEOUT_MS = 10_000;

const HlsLivePlayer: React.FC<{ channel: EarthLiveNewsChannel }> = ({ channel }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'playing' | 'fallback' | 'error'>('loading');
  const [reloadNonce, setReloadNonce] = useState(0);

  const hasYoutubeFallback = Boolean(channel.fallbackUrl && isSafeHttpUrl(channel.fallbackUrl));
  const externalWatchUrl =
    (channel.watchUrl && isSafeHttpUrl(channel.watchUrl) && channel.watchUrl) ||
    (channel.fallbackUrl && isSafeHttpUrl(channel.fallbackUrl) && channel.fallbackUrl) ||
    (isSafeHttpUrl(channel.streamUrl) ? channel.streamUrl : '');

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isSafeHttpUrl(channel.streamUrl)) {
      setStatus(hasYoutubeFallback ? 'fallback' : 'error');
      return;
    }

    let destroyed = false;
    let hlsCleanup: (() => void) | null = null;
    let removeNativeListeners: (() => void) | null = null;
    let attemptTimerId: number | null = null;
    setStatus('loading');

    const proxiedUrl = buildWorkerStreamProxyUrl(channel.streamUrl);
    const legacyProxiedUrl = buildLegacyWorkerStreamProxyUrl(channel.streamUrl);
    const candidates = Array.from(
      new Set([proxiedUrl, legacyProxiedUrl, channel.streamUrl].filter(Boolean)),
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
  }, [channel.streamUrl, hasYoutubeFallback, reloadNonce]);

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
        {status === 'fallback' && hasYoutubeFallback && channel.fallbackUrl ? (
          <iframe
            src={channel.fallbackUrl}
            title={channel.name}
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
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/92 p-3 text-center">
            <p className="text-xs text-slate-300">
              تعذّر تشغيل البث المباشر حالياً (مهلة الاتصال أو تقييد المصدر).
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-white/20"
              >
                <RefreshCw className="h-3 w-3" />
                <span>إعادة المحاولة</span>
              </button>
              {externalWatchUrl && (
                <a
                  href={externalWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-500/25"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>فتح في نافذة جديدة</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        {status === 'fallback' ? (
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="flex items-center gap-1 text-slate-300 transition-colors hover:text-white"
          >
            <RefreshCw className="h-3 w-3" />
            <span>تجربة بث HLS الأصلي</span>
          </button>
        ) : (
          <span className="text-slate-400">بث مباشر 24/7</span>
        )}

        {externalWatchUrl && (
          <a
            href={externalWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-cyan-300 transition-colors hover:text-cyan-200"
          >
            <ExternalLink className="h-3 w-3" />
            <span>فتح في نافذة جديدة</span>
          </a>
        )}
      </div>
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

  const [aircraftExtra, setAircraftExtra] = useState<EarthAircraftEnrichment | null>(null);
  const [aircraftLoading, setAircraftLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [camRefreshKey, setCamRefreshKey] = useState(0);

  // Reset per-entity transient UI state whenever selection changes
  const selectionKey = selectedEntity
    ? `${selectedEntity.kind}:${
        selectedEntity.kind === 'flight'
          ? selectedEntity.data.hex
          : selectedEntity.kind === 'satellite'
            ? selectedEntity.data.noradId
            : selectedEntity.data.id
      }`
    : '';

  useEffect(() => {
    setImgFailed(false);
    setCamRefreshKey(0);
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

  // Keep live satellite coordinates fresh while selected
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

  return (
    <section
      dir="rtl"
      aria-label="بطاقة بيانات الهدف المحدد"
      className="pointer-events-auto fixed left-3 bottom-20 z-20 flex max-h-[65vh] w-[22rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/85 text-slate-100 shadow-2xl shadow-black/70 backdrop-blur-md sm:top-[6.6rem] sm:bottom-auto sm:max-h-[calc(100vh-11rem)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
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
          {selectedEntity.kind === 'live_news' && <Tv className="h-4 w-4 shrink-0 text-red-300" />}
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
            {selectedEntity.kind === 'live_news' && selectedEntity.data.name}
            {selectedEntity.kind === 'radio_live' && selectedEntity.data.name}
            {selectedEntity.kind === 'place' && selectedEntity.data.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setSelectedEntity(null)}
          aria-label="إغلاق البطاقة"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3 text-xs">
        {/* FLIGHT */}
        {selectedEntity.kind === 'flight' && liveFlight && (
          <>
            {aircraftExtra?.photoUrl && !imgFailed ? (
              <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900">
                <img
                  src={aircraftExtra.photoUrl}
                  alt={liveFlight.flight}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-36 w-full object-cover"
                />
                {aircraftExtra.photographer && (
                  <div className="px-2 py-1 text-[10px] text-slate-400">
                    © {aircraftExtra.photographer} · Planespotters
                  </div>
                )}
              </div>
            ) : aircraftLoading ? (
              <div className="flex h-20 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-400">
                <Loader2 className="ml-2 h-4 w-4 animate-spin text-sky-300" />
                <span>جاري جلب بيانات وصورة الطائرة...</span>
              </div>
            ) : null}

            <div className="text-[11px] text-slate-300">
              <span>HEX {liveFlight.hex.toUpperCase()}</span>
              {(aircraftExtra?.registration || liveFlight.registration) && (
                <span> · {aircraftExtra?.registration || liveFlight.registration}</span>
              )}
              {liveFlight.mil && <span className="text-amber-300"> · طيران عسكري</span>}
            </div>

            {(aircraftExtra?.manufacturer || aircraftExtra?.model || liveFlight.desc) && (
              <p className="text-slate-200">
                {[aircraftExtra?.manufacturer, aircraftExtra?.model || liveFlight.desc]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            )}
            {aircraftExtra?.owner && (
              <p className="text-[11px] text-slate-400">
                المشغّل: {aircraftExtra.owner}
                {aircraftExtra.country ? ` (${aircraftExtra.country})` : ''}
              </p>
            )}

            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 font-mono text-[11px] tabular-nums">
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
                        : 'border-cyan-400/40 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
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
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-500/10 py-1.5 text-[11px] font-medium text-sky-200 transition-colors hover:bg-sky-500/20"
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
            <div className="font-mono text-[11px] text-slate-400 tabular-nums">
              NORAD #{liveSat.noradId}
              {liveSat.isIss && <span className="text-emerald-300"> · محطة الفضاء الدولية</span>}
            </div>

            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 font-mono text-[11px] tabular-nums">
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
                        : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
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
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/10"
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
            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 font-mono text-[11px] tabular-nums">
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
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] py-2 text-xs text-slate-200 hover:bg-white/10"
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
            <div className="text-[11px] text-slate-400">
              {selectedEntity.data.category} · {selectedEntity.data.source}
              {selectedEntity.data.alertLevel && (
                <span className="text-rose-300"> · {selectedEntity.data.alertLevel}</span>
              )}
            </div>
            {selectedEntity.data.date && (
              <p className="font-mono text-[11px] text-slate-300 tabular-nums">
                {new Date(selectedEntity.data.date).toLocaleString('ar-MA')}
              </p>
            )}
            {isSafeHttpUrl(selectedEntity.data.link) && (
              <a
                href={selectedEntity.data.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] py-2 text-xs text-slate-200 hover:bg-white/10"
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
            <p className="text-slate-300">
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
            <p className="leading-relaxed text-slate-200">{selectedEntity.data.significance}</p>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-300">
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
                className="h-36 w-full rounded-xl border border-white/10 object-cover"
              />
            )}
            <div className="text-[11px] text-violet-300">
              {selectedEntity.data.provider} · {selectedEntity.data.status}
            </div>
            <dl className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-[11px]">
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
              <p className="leading-relaxed text-slate-300">{selectedEntity.data.missionDesc}</p>
            )}
          </>
        )}

        {/* PUBLIC WEBCAM */}
        {selectedEntity.kind === 'webcam' && (
          <>
            <div className="text-[11px] text-slate-400">
              {selectedEntity.data.city}
              {selectedEntity.data.country ? ` · ${selectedEntity.data.country}` : ''} ·{' '}
              {selectedEntity.data.source}
            </div>
            {isSafeHttpUrl(selectedEntity.data.imageUrl) && !imgFailed ? (
              <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
                <img
                  src={
                    camRefreshKey > 0
                      ? `${selectedEntity.data.imageUrl}${selectedEntity.data.imageUrl.includes('?') ? '&' : '?'}t=${camRefreshKey}`
                      : selectedEntity.data.imageUrl
                  }
                  alt={selectedEntity.data.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="aspect-video w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-400">
                تعذر تحميل لقطة الكاميرا حالياً
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setImgFailed(false);
                  setCamRefreshKey(Date.now());
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal-400/30 bg-teal-500/15 py-2 text-xs font-medium text-teal-200 hover:bg-teal-500/25"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>تحديث اللقطة</span>
              </button>
              {isSafeHttpUrl(selectedEntity.data.playerUrl) && (
                <a
                  href={selectedEntity.data.playerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs text-slate-200 hover:bg-white/10"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </>
        )}

        {/* LIVE NEWS 24/7 */}
        {selectedEntity.kind === 'live_news' && (
          <>
            <div className="text-[11px] text-slate-400">
              {selectedEntity.data.city} · {selectedEntity.data.country} ·{' '}
              {selectedEntity.data.language}
            </div>
            <HlsLivePlayer channel={selectedEntity.data} />
          </>
        )}

        {/* WORLD RADIO LIVE */}
        {selectedEntity.kind === 'radio_live' && (() => {
          const pin = selectedEntity.data;
          const isThisStation = radio.currentStation?.stationuuid === pin.id;
          const isPlayingThis = isThisStation && radio.isPlaying;
          const isBufferingThis = isThisStation && radio.isBuffering;

          return (
            <>
              <div className="text-[11px] text-slate-400">
                {pin.country || 'World'} · {pin.codec || 'MP3'}
                {pin.bitrate ? ` · ${pin.bitrate} kbps` : ''}
              </div>
              {pin.tags && <p className="text-[11px] text-slate-300">{pin.tags}</p>}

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
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-fuchsia-400/35 bg-fuchsia-500/20 py-2.5 text-xs font-medium text-fuchsia-100 transition-colors hover:bg-fuchsia-500/30"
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
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 hover:bg-white/10"
                  >
                    <Square className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {isThisStation && radio.error && (
                <p className="rounded-lg border border-rose-400/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
                  {radio.error}
                </p>
              )}

              <p className="text-[10px] text-slate-400">
                يستمر البث تلقائياً في شريط Dynamic Island حتى بعد إغلاق الخريطة.
              </p>
            </>
          );
        })()}

        {/* SEARCHED PLACE + WIKIPEDIA */}
        {selectedEntity.kind === 'place' && (
          <>
            {selectedEntity.data.thumbnail && !imgFailed && (
              <img
                src={selectedEntity.data.thumbnail}
                alt={selectedEntity.data.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-36 w-full rounded-xl border border-white/10 object-cover"
              />
            )}
            <p className="text-[11px] text-slate-400">{selectedEntity.data.displayName}</p>
            {selectedEntity.data.summary ? (
              <p className="leading-relaxed text-slate-200">{selectedEntity.data.summary}</p>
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
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] py-2 text-xs text-slate-200 hover:bg-white/10"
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
