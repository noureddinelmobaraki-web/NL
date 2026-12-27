/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoemAudioPlayer
 * - Museum-grade Arabic Poetry Audio Recitation studio bar (`dir="rtl"`).
 * - Streams & caches WAV recitations via Cloudflare Worker (`/poetry/poem-audio`),
 *   powered by Google Gemini 3.8 TTS with permanent Cloudflare R2 + Edge caching.
 * - Features 4 Arabic vocal personas (auto-selecting `poetess` for female poets),
 *   Play/Pause, Replay, accessible scrub slider, playback speed selector,
 *   one-click `.wav` download, and Admin-only regeneration & cache purge controls.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Volume2,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthSession } from '../../../context/AuthContext';
import {
  POETRY_API_BASE,
  PoemAudioError,
  deleteCachedPoemAudio,
  detectDefaultPoemAudioPreset,
  fetchPoemAudioRecitation,
  regeneratePoemAudio,
  type ResolvedPoemAudioPreset,
} from '../services/poetryApiClient';

const SPEED_OPTIONS = [0.85, 1, 1.15] as const;

interface PresetOption {
  id: ResolvedPoemAudioPreset;
  label: string;
}

const PRESET_OPTIONS: readonly PresetOption[] = [
  { id: 'majestic', label: 'فصيح مهيب' },
  { id: 'lyrical', label: 'شاعري هادئ' },
  { id: 'heroic', label: 'حماسي جهوري' },
  { id: 'poetess', label: 'صوت شاعرة' },
  { id: 'xd', label: 'XD' },
];

type PlayerPhase = 'idle' | 'loading' | 'ready' | 'error';

export interface PoemAudioPlayerProps {
  poemId: string;
  title: string;
  poetName?: string;
  eraName?: string;
  excerpt?: string;
  disabled?: boolean;
  cachedAudioPresets?: string[];
  onAudioPresetCached?: (preset: ResolvedPoemAudioPreset) => void;
  onAudioPresetDeleted?: (preset: ResolvedPoemAudioPreset) => void;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function sanitizeDownloadPart(value: string, fallback: string): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
  return cleaned || fallback;
}

function triggerWavDownload(blob: Blob, poetName: string | undefined, title: string, poemId: string): void {
  const safePoet = sanitizeDownloadPart(poetName || '', 'شاعر عربي');
  const safeTitle = sanitizeDownloadPart(title || '', `قصيدة-${poemId}`);
  const filename = `${safePoet} - ${safeTitle}.wav`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function describeAdminAudioDiagnostic(err: unknown): string {
  if (err instanceof PoemAudioError) {
    const base = `HTTP ${err.status} (${err.code})${err.detail ? ` — ${err.detail}` : ''}`;
    if (Array.isArray(err.attempts) && err.attempts.length > 0) {
      const summary = err.attempts
        .slice(0, 4)
        .map((a) => `${a.model} [${a.status}]${a.snippet ? `: ${a.snippet}` : ''}`)
        .join(' | ');
      return `${base} :: ${summary}`;
    }
    return base;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'audio_playback_or_generation_failed';
}

export function PoemAudioPlayer({
  poemId,
  title,
  poetName,
  eraName,
  excerpt,
  disabled = false,
  cachedAudioPresets = [],
  onAudioPresetCached,
  onAudioPresetDeleted,
}: PoemAudioPlayerProps) {
  const { user } = useAuthSession();
  const canAdmin = isAdmin(user?.email);

  const [knownCachedPresets, setKnownCachedPresets] = useState<string[]>(cachedAudioPresets);

  useEffect(() => {
    setKnownCachedPresets(cachedAudioPresets);
  }, [poemId, cachedAudioPresets]);

  const cachedPresetsSet = useMemo(
    () => new Set(knownCachedPresets.map((p) => p.toLowerCase())),
    [knownCachedPresets],
  );

  const recommendedPreset = useMemo(
    () => detectDefaultPoemAudioPreset(poetName, eraName),
    [poetName, eraName],
  );

  const [preset, setPreset] = useState<ResolvedPoemAudioPreset>(recommendedPreset);
  const userPickedPresetRef = useRef(false);

  const [phase, setPhase] = useState<PlayerPhase>('idle');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState<number>(1);
  const [truncated, setTruncated] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  // Admin-only governance state
  const [adminOpen, setAdminOpen] = useState(false);
  const [customStyle, setCustomStyle] = useState('');
  const [adminBusy, setAdminBusy] = useState<'idle' | 'regenerating' | 'deleting'>('idle');
  const [adminFeedback, setAdminFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const blobCacheRef = useRef<Map<ResolvedPoemAudioPreset, { blob: Blob; truncated: boolean }>>(
    new Map(),
  );
  const activePresetLoadedRef = useRef<ResolvedPoemAudioPreset | null>(null);

  const playbackRate = SPEED_OPTIONS[speedIdx] ?? 1;

  const stopAndReleaseAudio = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    activePresetLoadedRef.current = null;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  // Sync recommended preset when poetName/eraName finishes loading, unless user manually selected one
  useEffect(() => {
    if (!userPickedPresetRef.current && phase === 'idle') {
      setPreset(recommendedPreset);
    }
  }, [recommendedPreset, phase]);

  // Reset completely when switching to a different poem or unmounting
  useEffect(() => {
    userPickedPresetRef.current = false;
    setPreset(detectDefaultPoemAudioPreset(poetName, eraName));
    setPhase('idle');
    setErrorMessage(null);
    setTruncated(false);
    setAdminFeedback(null);
    setCustomStyle('');
    blobCacheRef.current.clear();
    stopAndReleaseAudio();

    return () => {
      stopAndReleaseAudio();
      blobCacheRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poemId]);

  // Keep playbackRate synced on the <audio> element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const attachBlobAndPlay = useCallback(
    async (blob: Blob, targetPreset: ResolvedPoemAudioPreset, isTruncated: boolean, autoPlay: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(blob);
      blobUrlRef.current = nextUrl;
      activePresetLoadedRef.current = targetPreset;

      audio.src = nextUrl;
      audio.playbackRate = playbackRate;
      audio.currentTime = 0;
      setCurrentTime(0);
      setDuration(0);
      setTruncated(isTruncated);
      setErrorMessage(null);
      setPhase('ready');

      if (autoPlay) {
        try {
          await audio.play();
          setIsPlaying(true);
        } catch {
          // Autoplay blocked by browser policy; remain in ready (paused) state cleanly
          setIsPlaying(false);
        }
      }
    },
    [playbackRate],
  );

  const loadAndPlayPreset = useCallback(
    async (targetPreset: ResolvedPoemAudioPreset, options?: { cacheBust?: number }) => {
      if (disabled) return;

      // Instant playback if this preset was already fetched in this modal session
      const cached = !options?.cacheBust ? blobCacheRef.current.get(targetPreset) : undefined;
      if (cached) {
        await attachBlobAndPlay(cached.blob, targetPreset, cached.truncated, true);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const audio = audioRef.current;
      // Fast-Path 1-Tap Streaming for known cached presets (preserves iOS Safari user gesture + avoids multi-MB RAM buffering)
      if (audio && !options?.cacheBust && cachedPresetsSet.has(targetPreset)) {
        try {
          if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
            blobUrlRef.current = null;
          }
          const streamUrl = `${POETRY_API_BASE}/poems/${encodeURIComponent(poemId)}/audio?preset=${encodeURIComponent(targetPreset)}`;
          activePresetLoadedRef.current = targetPreset;
          setErrorMessage(null);
          setTruncated(false);
          setCurrentTime(0);
          setDuration(0);
          setPhase('ready');
          audio.src = streamUrl;
          audio.playbackRate = playbackRate;
          audio.load();
          await audio.play();
          setIsPlaying(true);
          return;
        } catch {
          // Fall back cleanly to full fetch + blob path if direct streaming fails
        }
      }

      if (audio) {
        audio.pause();
        // Synchronously prime audio element inside user gesture for iOS Safari
        audio.load();
      }
      setIsPlaying(false);
      setErrorMessage(null);
      setPhase('loading');

      try {
        const result = await fetchPoemAudioRecitation({
          poemId,
          preset: targetPreset,
          poetName,
          eraName,
          title,
          excerpt,
          cacheBust: options?.cacheBust,
          adminEmail: canAdmin ? user?.email : undefined,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        blobCacheRef.current.set(targetPreset, {
          blob: result.blob,
          truncated: result.truncated,
        });
        setKnownCachedPresets((prev) =>
          prev.includes(targetPreset) ? prev : [...prev, targetPreset],
        );
        onAudioPresetCached?.(targetPreset);
        await attachBlobAndPlay(result.blob, targetPreset, result.truncated, true);
      } catch (err) {
        if (controller.signal.aborted) return;
        setPhase('error');
        setErrorMessage(
          canAdmin
            ? describeAdminAudioDiagnostic(err)
            : 'تعذر تشغيل الإلقاء الصوتي حالياً، يرجى المحاولة مرة أخرى.',
        );
      }
    },
    [disabled, poemId, poetName, eraName, title, excerpt, canAdmin, user?.email, attachBlobAndPlay, onAudioPresetCached, cachedPresetsSet, playbackRate],
  );

  const handlePresetClick = (nextPreset: ResolvedPoemAudioPreset) => {
    userPickedPresetRef.current = true;
    setPreset(nextPreset);
    setAdminFeedback(null);

    if (nextPreset === activePresetLoadedRef.current && phase === 'ready') {
      return;
    }

    if (phase === 'ready' || phase === 'loading') {
      void loadAndPlayPreset(nextPreset);
    } else if (phase === 'error') {
      setErrorMessage(null);
      setPhase('idle');
    }
  };

  const handleTogglePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio || phase !== 'ready') {
      await loadAndPlayPreset(preset);
      return;
    }

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    if (duration > 0 && currentTime >= duration - 0.15) {
      audio.currentTime = 0;
      setCurrentTime(0);
    }
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleReplay = async () => {
    const audio = audioRef.current;
    if (!audio || phase !== 'ready') return;
    audio.currentTime = 0;
    setCurrentTime(0);
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleScrub = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(nextTime)) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleCycleSpeed = () => {
    setSpeedIdx((idx) => (idx + 1) % SPEED_OPTIONS.length);
  };

  const handleCancelLoading = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase(activePresetLoadedRef.current ? 'ready' : 'idle');
  };

  const handleDownload = async () => {
    if (disabled || downloading) return;

    const cached = blobCacheRef.current.get(preset);
    if (cached) {
      triggerWavDownload(cached.blob, poetName, title, poemId);
      setDownloadedNotice(true);
      window.setTimeout(() => setDownloadedNotice(false), 2000);
      return;
    }

    setDownloading(true);
    setErrorMessage(null);
    try {
      const result = await fetchPoemAudioRecitation({
        poemId,
        preset,
        poetName,
        eraName,
        title,
        excerpt,
        download: true,
        adminEmail: canAdmin ? user?.email : undefined,
      });
      blobCacheRef.current.set(preset, {
        blob: result.blob,
        truncated: result.truncated,
      });
      triggerWavDownload(result.blob, poetName, title, poemId);
      setDownloadedNotice(true);
      window.setTimeout(() => setDownloadedNotice(false), 2000);
    } catch (err) {
      setErrorMessage(
        canAdmin
          ? describeAdminAudioDiagnostic(err)
          : 'تعذر تحميل الملف الصوتي حالياً، يرجى المحاولة مرة أخرى.',
      );
      if (phase === 'idle') setPhase('error');
    } finally {
      setDownloading(false);
    }
  };

  const handleAdminRegenerate = async () => {
    if (!canAdmin || !user?.email || adminBusy !== 'idle') return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setAdminBusy('regenerating');
    setAdminFeedback(null);
    setErrorMessage(null);
    setPhase('loading');

    try {
      const result = await regeneratePoemAudio({
        poemId,
        preset,
        poetName,
        eraName,
        title,
        excerpt,
        customStyle,
        adminEmail: user.email,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;

      blobCacheRef.current.set(preset, {
        blob: result.blob,
        truncated: result.truncated,
      });
      setKnownCachedPresets((prev) => (prev.includes(preset) ? prev : [...prev, preset]));
      onAudioPresetCached?.(preset);
      await attachBlobAndPlay(result.blob, preset, result.truncated, true);
      setAdminFeedback({
        kind: 'success',
        text: 'تمت إعادة توليد الإلقاء وتحديث الأرشيف الدائم بنجاح.',
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = describeAdminAudioDiagnostic(err);
      setPhase('error');
      setErrorMessage(msg);
      setAdminFeedback({ kind: 'error', text: msg });
    } finally {
      setAdminBusy('idle');
    }
  };

  const handleAdminDeleteCache = async () => {
    if (!canAdmin || !user?.email || adminBusy !== 'idle') return;

    setAdminBusy('deleting');
    setAdminFeedback(null);
    try {
      await deleteCachedPoemAudio({
        poemId,
        preset,
        poetName,
        eraName,
        adminEmail: user.email,
      });
      blobCacheRef.current.delete(preset);
      setKnownCachedPresets((prev) => prev.filter((p) => p !== preset));
      onAudioPresetDeleted?.(preset);
      if (activePresetLoadedRef.current === preset) {
        stopAndReleaseAudio();
        setPhase('idle');
      }
      setAdminFeedback({
        kind: 'success',
        text: 'تم حذف الإلقاء المخزن من الكاش لهذا النمط.',
      });
    } catch (err) {
      setAdminFeedback({
        kind: 'error',
        text: describeAdminAudioDiagnostic(err),
      });
    } finally {
      setAdminBusy('idle');
    }
  };

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <section
      dir="rtl"
      lang="ar"
      aria-label="الإلقاء الصوتي للقصيدة"
      className="wl-audio-panel w-full max-w-3xl mx-auto mt-5 mb-2 rounded-2xl bg-gradient-to-l from-amber-400/[0.07] via-[#1b1624]/85 to-amber-300/[0.05] border border-amber-200/20 shadow-[0_12px_36px_rgba(0,0,0,0.35)] backdrop-blur-xl px-4 py-3.5 sm:px-5 sm:py-4 space-y-3"
    >
      {/* Hidden native audio element */}
      <audio
        ref={audioRef}
        preload="metadata"
        playsInline
        crossOrigin="anonymous"
        className="hidden"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onDurationChange={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setCurrentTime(audioRef.current.duration);
          }
        }}
        onError={() => {
          if (phase === 'ready') {
            setIsPlaying(false);
            setPhase('error');
            setErrorMessage('browser_audio_decode_error');
          }
        }}
      />

      {/* Top row: Studio title + preset pills + Admin toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs sm:text-[13px] font-semibold text-amber-200/95">
          <span className="h-7 w-7 rounded-xl bg-amber-300/15 border border-amber-300/30 flex items-center justify-center text-amber-300 shrink-0">
            <Volume2 size={14} aria-hidden="true" />
          </span>
          <span>الإلقاء الصوتي للقصيدة</span>
          {truncated && phase === 'ready' && (
            <span className="text-[11px] font-normal text-amber-200/75 bg-amber-400/10 border border-amber-300/20 rounded-lg px-2 py-0.5">
              أول 26 بيتاً
            </span>
          )}
        </div>

        {canAdmin && (
          <button
            type="button"
            onClick={() => setAdminOpen((v) => !v)}
            aria-expanded={adminOpen}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
              adminOpen
                ? 'bg-amber-400/20 border-amber-300/45 text-amber-100'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-stone-300'
            }`}
          >
            <Shield size={12} aria-hidden="true" />
            <span>إدارة الإلقاء (Admin)</span>
            {adminOpen ? (
              <ChevronUp size={12} aria-hidden="true" />
            ) : (
              <ChevronDown size={12} aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Vocal Persona Selector */}
      <div
        role="radiogroup"
        aria-label="نمط الإلقاء الصوتي"
        className="flex flex-wrap items-center gap-1.5"
      >
        {PRESET_OPTIONS.map((opt) => {
          const active = preset === opt.id;
          const isCachedInR2 = cachedPresetsSet.has(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled || adminBusy !== 'idle'}
              title={isCachedInR2 ? 'جاهز للتشغيل الفوري' : undefined}
              onClick={() => handlePresetClick(opt.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] sm:text-xs font-semibold border transition cursor-pointer disabled:opacity-45 ${
                active
                  ? 'bg-amber-300/20 border-amber-300/50 text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.16)]'
                  : 'bg-white/[0.035] hover:bg-white/[0.08] border-white/10 text-stone-300'
              }`}
            >
              <span>{opt.label}</span>
              {isCachedInR2 && (
                <span
                  aria-label="جاهز للتشغيل الفوري"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)] shrink-0"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Main Controls Row */}
      {phase === 'idle' && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            data-nl-action="poetry.play-recitation"
            disabled={disabled}
            onClick={() => void loadAndPlayPreset(preset)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-l from-amber-300/90 to-amber-400/90 hover:from-amber-200 hover:to-amber-300 disabled:opacity-45 text-[#141019] text-xs sm:text-[13px] font-bold shadow-[0_6px_22px_rgba(251,191,36,0.22)] cursor-pointer transition"
          >
            <Play size={14} className="fill-current" aria-hidden="true" />
            <span>استمع للقصيدة</span>
          </button>

          <button
            type="button"
            disabled={disabled || downloading}
            onClick={() => void handleDownload()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] disabled:opacity-45 border border-white/10 text-xs font-semibold text-stone-200 cursor-pointer transition"
          >
            {downloading ? (
              <Loader2 size={13} className="animate-spin text-amber-300" aria-hidden="true" />
            ) : downloadedNotice ? (
              <Check size={13} className="text-emerald-300" aria-hidden="true" />
            ) : (
              <Download size={13} aria-hidden="true" />
            )}
            <span>
              {downloading ? 'جاري التحضير...' : downloadedNotice ? 'تم التحميل' : 'تحميل الصوت'}
            </span>
          </button>
        </div>
      )}

      {phase === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-400/[0.08] border border-amber-300/25 px-3.5 py-2.5"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2 size={16} className="animate-spin text-amber-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs sm:text-[13px] font-semibold text-amber-100">
                جاري تحضير الإلقاء الصوتي...
              </p>
              {canAdmin && (
                <p className="text-[11px] text-stone-400">
                  يُحفظ التسجيل تلقائياً في الأرشيف ليصبح فورياً في الزيارات القادمة
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCancelLoading}
            className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-semibold text-stone-300 cursor-pointer transition shrink-0"
          >
            إلغاء
          </button>
        </div>
      )}

      {phase === 'error' && (
        <div className="pt-0.5 flex flex-wrap items-center gap-2.5">
          <span className="text-xs text-stone-300">
            تعذر تشغيل الإلقاء حالياً، أعد المحاولة لاحقاً.
          </span>
          <button
            type="button"
            onClick={() => void loadAndPlayPreset(preset)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-amber-300/25 bg-amber-500/10 text-amber-200/90 hover:bg-amber-500/20 transition cursor-pointer"
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>أعد المحاولة</span>
          </button>
        </div>
      )}

      {phase === 'ready' && (
        <div className="space-y-2.5 pt-0.5">
          {/* Transport + Scrubber */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleTogglePlayPause()}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الإلقاء'}
              className="h-11 w-11 sm:h-9 sm:w-9 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-[#141019] flex items-center justify-center shadow-[0_4px_16px_rgba(251,191,36,0.28)] cursor-pointer transition shrink-0"
            >
              {isPlaying ? (
                <Pause size={15} className="fill-current" aria-hidden="true" />
              ) : (
                <Play size={15} className="fill-current translate-x-[0.5px]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleReplay()}
              aria-label="إعادة التشغيل من البداية"
              title="إعادة من البداية"
              className="h-11 w-11 sm:h-8 sm:w-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-stone-200 flex items-center justify-center cursor-pointer transition shrink-0"
            >
              <RotateCcw size={13} aria-hidden="true" />
            </button>

            {/* Scrubber bar in LTR so time flows left-to-right naturally */}
            <div dir="ltr" className="flex-1 flex items-center gap-2.5 min-w-0">
              <span className="text-[11px] font-medium text-amber-100/90 tabular-nums shrink-0">
                {formatDuration(currentTime)}
              </span>

              <div className="relative flex-1 flex items-center h-6">
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-amber-200 rounded-full transition-[width] duration-75"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration > 0 ? duration : 1}
                  step={0.1}
                  value={Math.min(currentTime, duration > 0 ? duration : 1)}
                  onChange={(e) => handleScrub(Number(e.target.value))}
                  aria-label="موضع التشغيل الصوتي"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>

              <span className="text-[11px] font-medium text-stone-400 tabular-nums shrink-0">
                {formatDuration(duration)}
              </span>
            </div>
          </div>

          {/* Secondary Utility Row: Speed + Download */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCycleSpeed}
                aria-label="تغيير سرعة الإلقاء"
                title="تغيير سرعة الإلقاء"
                className="px-2.5 py-1 min-h-[44px] sm:min-h-0 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11px] font-semibold text-amber-200 tabular-nums cursor-pointer transition"
              >
                {playbackRate}x
              </button>
              <span className="text-[11px] text-stone-400">سرعة الإلقاء</span>
            </div>

            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] disabled:opacity-45 border border-white/10 text-[11.5px] font-semibold text-stone-200 cursor-pointer transition"
            >
              {downloading ? (
                <Loader2 size={12} className="animate-spin text-amber-300" aria-hidden="true" />
              ) : downloadedNotice ? (
                <Check size={12} className="text-emerald-300" aria-hidden="true" />
              ) : (
                <Download size={12} aria-hidden="true" />
              )}
              <span>{downloadedNotice ? 'تم التحميل' : 'تحميل الصوت'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin-Only Governance Panel */}
      {canAdmin && adminOpen && (
        <div className="pt-3 mt-2 border-t border-amber-200/15 space-y-2.5">
          {errorMessage && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-300/25 px-3 py-2 flex items-start gap-2 text-[11.5px] text-rose-200">
              <AlertCircle size={13} className="text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span dir="ltr" className="break-all">
                {errorMessage}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`poem-audio-custom-style-${poemId}`}
                className="text-[11.5px] font-semibold text-amber-200/90"
              >
                توجيه صوتي مخصص لإعادة التوليد (اختياري)
              </label>
              <span className="text-[10.5px] text-stone-500 tabular-nums">
                {customStyle.length}/400
              </span>
            </div>
            <textarea
              id={`poem-audio-custom-style-${poemId}`}
              rows={2}
              maxLength={400}
              value={customStyle}
              onChange={(e) => setCustomStyle(e.target.value)}
              placeholder="مثال: Recite slowly with deep nostalgic sadness and longer pauses between hemistichs..."
              className="w-full rounded-xl bg-black/35 border border-white/10 focus:border-amber-300/45 focus:outline-none px-3 py-2 text-base sm:text-xs text-stone-100 placeholder:text-stone-500 resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || adminBusy !== 'idle'}
              onClick={() => void handleAdminRegenerate()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 disabled:opacity-45 border border-amber-300/40 text-xs font-semibold text-amber-100 cursor-pointer transition"
            >
              {adminBusy === 'regenerating' ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw size={13} aria-hidden="true" />
              )}
              <span>إعادة التوليد وتحديث الكاش</span>
            </button>

            <button
              type="button"
              disabled={adminBusy !== 'idle'}
              onClick={() => void handleAdminDeleteCache()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 border border-rose-400/35 text-xs font-semibold text-rose-200 cursor-pointer transition"
            >
              {adminBusy === 'deleting' ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 size={13} aria-hidden="true" />
              )}
              <span>حذف الصوت من الكاش</span>
            </button>
          </div>

          {adminFeedback && (
            <p
              className={`text-[11.5px] font-medium ${
                adminFeedback.kind === 'success' ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {adminFeedback.text}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
