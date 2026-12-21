/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * VoiceLibraryPicker — Full Extended Voice Library for `Txt to Audio` Studio (`/NL/txt-to-audio`).
 * - Pure Black & White Noir Studio Theme (`#000000` / `#09090b` panels, crisp white buttons/text, zero Unicode emojis)
 * - 3 Voice Tabs:
 *   1. `الأصوات المميزة (30)` — instant zero-latency grid of the curated studio voices + Gulf Arabic voice.
 *   2. `المكتبة الموسّعة` — full catalog fetched from `GET /studio/tts/voices` with live filters & pagination (`nextPageToken`).
 *   3. `المفضلة` — user's pinned favorite voices saved locally in `localStorage` (`nl_tts_favorite_voices_v1`).
 * - Supports both Single-Speaker and Multi-Speaker target assignment ("اختيار صوت للمتحدث 1" / "اختيار صوت للمتحدث 2").
 * - STRICT RULE: Zero provider/model brand names anywhere in UI labels or descriptions.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Library,
  Loader2,
  Mic2,
  Play,
  Search,
  Sparkles,
  Square,
  Star,
  Users,
} from 'lucide-react';
import {
  EXTENDED_VOICE_ID_RE,
  OFFICIAL_TTS_VOICES,
  featuredVoiceToCatalogEntry,
  isDeepgramVoiceId,
  loadFavoriteVoices,
  saveFavoriteVoices,
  type ExtendedVoiceCatalogEntry,
  type TtsMode,
  type TtsSpeakerConfig,
  type TtsVoiceGender,
  type TtsVoicePitch,
  type TtsVoiceTone,
} from './ttsConstants';
import {
  fetchExtendedVoiceCatalog,
  fetchVoicePreviewSampleBlob,
} from './ttsClient';

export type VoiceLibraryTabId = 'featured' | 'extended' | 'favorites';

export interface VoiceLibraryPickerProps {
  mode?: TtsMode;
  selectedVoice: string;
  customVoiceId: string;
  onSelectVoice: (voiceName: string) => void;
  onChangeCustomVoiceId: (val: string) => void;
  speakers?: TtsSpeakerConfig[];
  activeTargetSpeakerId?: string;
  onChangeActiveTargetSpeakerId?: (speakerId: string) => void;
  onAssignSpeakerVoice?: (speakerId: string, voiceName: string) => void;
  preferredProvider?: 'all' | 'speechify' | 'deepgram';
  onAvailabilityChange?: (flags: { speechify: boolean; deepgram: boolean }) => void;
}

const FEATURED_TONE_FILTERS: ReadonlyArray<{ id: TtsVoiceTone; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'deep', label: 'عميق' },
  { id: 'warm', label: 'دافئ' },
  { id: 'calm', label: 'هادئ' },
  { id: 'bright', label: 'مشرق' },
  { id: 'dramatic', label: 'درامي' },
];

const LANGUAGE_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'all', label: 'اللغة: الكل' },
  { value: 'ar-EG,ar-XA', label: 'العربية' },
  { value: 'en-US', label: 'الإنجليزية (أمريكي)' },
  { value: 'en-GB', label: 'الإنجليزية (بريطاني)' },
  { value: 'fr-FR', label: 'الفرنسية' },
  { value: 'es-ES', label: 'الإسبانية' },
  { value: 'de-DE', label: 'الألمانية' },
  { value: 'ja-JP', label: 'اليابانية' },
];

const GENDER_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'all', label: 'الجنس: الكل' },
  { value: 'male', label: 'ذكر' },
  { value: 'female', label: 'أنثى' },
  { value: 'neutral', label: 'محايد' },
];

const PITCH_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'all', label: 'طبقة الصوت: الكل' },
  { value: 'low', label: 'عميق / منخفض' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'مرتفع' },
];

const CONTEXT_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'all', label: 'الأسلوب: الكل' },
  { value: 'Audiobook', label: 'كتب صوتية' },
  { value: 'Conversational', label: 'محادثة' },
  { value: 'News', label: 'أخبار' },
];

function formatGenderAr(gender: TtsVoiceGender): string {
  if (gender === 'male') return 'ذكر';
  if (gender === 'female') return 'أنثى';
  return 'محايد';
}

function formatPitchAr(pitch: TtsVoicePitch): string {
  if (pitch === 'low') return 'طبقة عميقة';
  if (pitch === 'high') return 'طبقة مرتفعة';
  return 'طبقة متوسطة';
}

function formatContextAr(ctx: string): string {
  const lower = ctx.toLowerCase();
  if (lower.includes('audiobook')) return 'كتب صوتية';
  if (lower.includes('conversational')) return 'محادثة';
  if (lower.includes('news')) return 'أخبار';
  return ctx;
}

export function VoiceLibraryPicker({
  mode = 'single',
  selectedVoice,
  customVoiceId,
  onSelectVoice,
  onChangeCustomVoiceId,
  speakers = [],
  activeTargetSpeakerId,
  onChangeActiveTargetSpeakerId,
  onAssignSpeakerVoice,
  preferredProvider,
  onAvailabilityChange,
}: VoiceLibraryPickerProps) {
  const [activeTab, setActiveTab] = useState<VoiceLibraryTabId>('featured');

  // Featured tab local search & tone filter
  const [featuredQuery, setFeaturedQuery] = useState('');
  const [featuredTone, setFeaturedTone] = useState<TtsVoiceTone>('all');

  // Extended Library filters & pagination
  const [extSearchInput, setExtSearchInput] = useState('');
  const [debouncedExtSearch, setDebouncedExtSearch] = useState('');
  const [extLanguage, setExtLanguage] = useState('all');
  const [extGender, setExtGender] = useState('all');
  const [extPitch, setExtPitch] = useState('all');
  const [extContext, setExtContext] = useState('all');
  const [extProvider, setExtProvider] = useState<'all' | 'speechify' | 'deepgram'>('all');
  const [speechifyAvailable, setSpeechifyAvailable] = useState(false);
  const [deepgramAvailable, setDeepgramAvailable] = useState(false);
  const [extendedVoices, setExtendedVoices] = useState<ExtendedVoiceCatalogEntry[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [isLoadingExtended, setIsLoadingExtended] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [extendedError, setExtendedError] = useState<string | null>(null);

  // Favorites state persisted in localStorage (`nl_tts_favorite_voices_v1`)
  const [favorites, setFavorites] = useState<ExtendedVoiceCatalogEntry[]>(() =>
    loadFavoriteVoices(),
  );

  // Audio sample preview state
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const [loadingVoice, setLoadingVoice] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewObjectUrlRef = useRef<string | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const catalogAbortRef = useRef<AbortController | null>(null);

  // Resolve target speaker when in Multi-Speaker mode
  const resolvedTargetSpeaker = useMemo(() => {
    if (mode !== 'multi' || speakers.length === 0) return null;
    return (
      speakers.find((s) => s.id === activeTargetSpeakerId) || speakers[0]
    );
  }, [activeTargetSpeakerId, mode, speakers]);

  // Debounce extended search input (260ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedExtSearch(extSearchInput.trim());
    }, 260);
    return () => window.clearTimeout(timer);
  }, [extSearchInput]);

  // Sync active tab & provider filter when parent switches engine to Flux HD or Speechify
  useEffect(() => {
    if (preferredProvider === 'deepgram') {
      setActiveTab('extended');
      setExtProvider('deepgram');
    } else if (preferredProvider === 'speechify') {
      setActiveTab('extended');
      setExtProvider('speechify');
    }
  }, [preferredProvider]);

  // Lightweight mount probe so provider availability flags are known even on Featured tab
  useEffect(() => {
    const controller = new AbortController();
    fetchExtendedVoiceCatalog({ pageSize: 10, signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        const sp = Boolean(res.speechifyEnabled);
        const dg = Boolean(res.deepgramEnabled);
        if (sp) setSpeechifyAvailable(true);
        if (dg) setDeepgramAvailable(true);
        onAvailabilityChange?.({ speechify: sp, deepgram: dg });
      })
      .catch(() => {
        // Non-fatal probe failure
      });
    return () => controller.abort();
  }, [onAvailabilityChange]);

  // Fetch Extended Voice Library whenever Extended tab is active or filters change
  useEffect(() => {
    if (activeTab !== 'extended') return;

    catalogAbortRef.current?.abort();
    const controller = new AbortController();
    catalogAbortRef.current = controller;

    setIsLoadingExtended(true);
    setExtendedError(null);

    fetchExtendedVoiceCatalog({
      languageCode: extLanguage,
      gender: extGender,
      pitch: extPitch,
      context: extContext,
      provider: extProvider,
      search: debouncedExtSearch,
      pageSize: 60,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setExtendedVoices(res.voices);
        setNextPageToken(res.nextPageToken);
        const nextSpeechify = Boolean(res.speechifyEnabled) || speechifyAvailable;
        const nextDeepgram = Boolean(res.deepgramEnabled) || deepgramAvailable;
        if (res.speechifyEnabled) {
          setSpeechifyAvailable(true);
        }
        if (res.deepgramEnabled) {
          setDeepgramAvailable(true);
        }
        onAvailabilityChange?.({ speechify: nextSpeechify, deepgram: nextDeepgram });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setExtendedError(
          err instanceof Error
            ? err.message
            : 'تعذّر تحميل المكتبة الموسّعة حالياً.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingExtended(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    activeTab,
    debouncedExtSearch,
    deepgramAvailable,
    extContext,
    extGender,
    extLanguage,
    extPitch,
    extProvider,
    onAvailabilityChange,
    speechifyAvailable,
  ]);

  const handleLoadMoreExtended = async () => {
    if (!nextPageToken || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const res = await fetchExtendedVoiceCatalog({
        languageCode: extLanguage,
        gender: extGender,
        pitch: extPitch,
        context: extContext,
        provider: extProvider,
        search: debouncedExtSearch,
        pageSize: 60,
        pageToken: nextPageToken,
      });
      setExtendedVoices((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        const appended = res.voices.filter((v) => !seen.has(v.id));
        return [...prev, ...appended];
      });
      setNextPageToken(res.nextPageToken);
    } catch {
      setExtendedError('تعذّر تحميل المزيد من الأصوات.');
    } finally {
      setIsLoadingMore(false);
    }
  };

  const stopPreview = useCallback(() => {
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.removeAttribute('src');
      previewAudioRef.current.load();
    }
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }
    setPreviewingVoice(null);
    setLoadingVoice(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPreview();
      catalogAbortRef.current?.abort();
    };
  }, [stopPreview]);

  const handleTogglePreview = useCallback(
    async (e: React.MouseEvent, voiceId: string, languageCode?: string) => {
      e.stopPropagation();

      if (previewingVoice === voiceId || loadingVoice === voiceId) {
        stopPreview();
        return;
      }

      stopPreview();
      const controller = new AbortController();
      previewAbortRef.current = controller;
      setLoadingVoice(voiceId);

      try {
        const blob = await fetchVoicePreviewSampleBlob(
          voiceId,
          controller.signal,
          languageCode,
        );
        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        previewObjectUrlRef.current = url;
        const audio = new Audio(url);
        previewAudioRef.current = audio;

        audio.onended = () => {
          setPreviewingVoice((curr) => (curr === voiceId ? null : curr));
        };
        audio.onerror = () => {
          setPreviewingVoice((curr) => (curr === voiceId ? null : curr));
        };

        setLoadingVoice(null);
        setPreviewingVoice(voiceId);
        await audio.play();
      } catch {
        if (!controller.signal.aborted) {
          setLoadingVoice(null);
          setPreviewingVoice(null);
        }
      }
    },
    [loadingVoice, previewingVoice, stopPreview],
  );

  const favoriteIdsSet = useMemo(
    () => new Set(favorites.map((f) => f.id)),
    [favorites],
  );

  const handleToggleFavorite = useCallback(
    (e: React.MouseEvent, entry: ExtendedVoiceCatalogEntry) => {
      e.stopPropagation();
      setFavorites((prev) => {
        const exists = prev.some((item) => item.id === entry.id);
        const next = exists
          ? prev.filter((item) => item.id !== entry.id)
          : [entry, ...prev];
        saveFavoriteVoices(next);
        return next;
      });
    },
    [],
  );

  const handlePickVoiceId = useCallback(
    (voiceId: string) => {
      if (mode === 'multi' && resolvedTargetSpeaker && onAssignSpeakerVoice) {
        onAssignSpeakerVoice(resolvedTargetSpeaker.id, voiceId);
        return;
      }
      onSelectVoice(voiceId);
      if (customVoiceId) {
        onChangeCustomVoiceId('');
      }
    },
    [
      customVoiceId,
      mode,
      onAssignSpeakerVoice,
      onChangeCustomVoiceId,
      onSelectVoice,
      resolvedTargetSpeaker,
    ],
  );

  const filteredFeaturedEntries = useMemo(() => {
    const q = featuredQuery.trim().toLowerCase();
    return OFFICIAL_TTS_VOICES.filter((v) => {
      if (featuredTone !== 'all' && v.tone !== featuredTone) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        (v.displayLabel && v.displayLabel.toLowerCase().includes(q)) ||
        v.character.toLowerCase().includes(q) ||
        v.arNote.toLowerCase().includes(q) ||
        v.accent.toLowerCase().includes(q)
      );
    }).map(featuredVoiceToCatalogEntry);
  }, [featuredQuery, featuredTone]);

  const customValid =
    customVoiceId.trim().length > 0 &&
    EXTENDED_VOICE_ID_RE.test(customVoiceId.trim());

  const currentEffectiveSelectedId = useMemo(() => {
    if (mode === 'multi' && resolvedTargetSpeaker) {
      return resolvedTargetSpeaker.voice;
    }
    if (customValid) return customVoiceId.trim();
    return selectedVoice;
  }, [customValid, customVoiceId, mode, resolvedTargetSpeaker, selectedVoice]);

  const activeVoiceLabel = useMemo(() => {
    const id = currentEffectiveSelectedId;
    const foundOfficial = OFFICIAL_TTS_VOICES.find((v) => v.name === id);
    if (foundOfficial) return foundOfficial.displayLabel || foundOfficial.name;
    const foundFav = favorites.find((v) => v.id === id);
    if (foundFav) return foundFav.name;
    const foundExt = extendedVoices.find((v) => v.id === id);
    if (foundExt) return foundExt.name;
    return id;
  }, [currentEffectiveSelectedId, extendedVoices, favorites]);

  const renderVoiceCard = (entry: ExtendedVoiceCatalogEntry) => {
    const isActive = currentEffectiveSelectedId === entry.id;
    const isSampleLoading = loadingVoice === entry.id;
    const isSamplePlaying = previewingVoice === entry.id;
    const isFavorite = favoriteIdsSet.has(entry.id);

    return (
      <div
        key={entry.id}
        onClick={() => handlePickVoiceId(entry.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handlePickVoiceId(entry.id);
          }
        }}
        className={`group rounded-xl border p-2.5 text-right transition cursor-pointer flex flex-col justify-between gap-2 ${
          isActive
            ? 'border-white bg-white text-black shadow-[0_12px_30px_rgba(0,0,0,0.9)]'
            : 'border-white/10 bg-black hover:border-white/30 text-white'
        }`}
      >
        <div className="flex flex-col gap-1.5">
          {/* Top row: Preview Play/Stop + Voice Name + Star Favorite */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={(e) =>
                  void handleTogglePreview(e, entry.id, entry.languageCode)
                }
                aria-label={
                  isSamplePlaying
                    ? `إيقاف معاينة ${entry.name}`
                    : `استماع لنموذج صوت ${entry.name}`
                }
                title={
                  isSamplePlaying
                    ? `إيقاف معاينة ${entry.name}`
                    : `استماع لنموذج صوت ${entry.name}`
                }
                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition cursor-pointer ${
                  isSamplePlaying
                    ? isActive
                      ? 'border-black bg-black text-white'
                      : 'border-white bg-white text-black'
                    : isActive
                      ? 'border-black/20 bg-black/10 hover:bg-black/20 text-black'
                      : 'border-white/15 bg-white/[0.06] hover:border-white/40 hover:bg-white/15 text-white'
                }`}
              >
                {isSampleLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isSamplePlaying ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>

              <span
                className="text-xs font-bold font-mono truncate"
                dir="auto"
                title={entry.name}
              >
                {entry.name}
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => handleToggleFavorite(e, entry)}
              aria-label={
                isFavorite
                  ? `إزالة ${entry.name} من المفضلة`
                  : `إضافة ${entry.name} إلى المفضلة`
              }
              title={
                isFavorite
                  ? 'إزالة من الأصوات المفضلة'
                  : 'حفظ في الأصوات المفضلة'
              }
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition cursor-pointer ${
                isFavorite
                  ? isActive
                    ? 'text-black'
                    : 'text-white'
                  : isActive
                    ? 'text-black/45 hover:text-black'
                    : 'text-zinc-500 hover:text-white'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`}
              />
            </button>
          </div>

          {/* Voice Metadata Row */}
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            {(entry.provider === 'deepgram' || isDeepgramVoiceId(entry.id)) && (
              <span
                className={`font-bold tracking-tight ${
                  isActive ? 'text-sky-900' : 'text-sky-300'
                }`}
              >
                {entry.badge || 'Flux HD'} ·
              </span>
            )}
            {(entry.provider === 'speechify' || entry.id.startsWith('speechify_')) && (
              <span
                className={`font-bold tracking-tight ${
                  isActive ? 'text-emerald-900' : 'text-emerald-300'
                }`}
              >
                {entry.badge || 'Speechify HD'} ·
              </span>
            )}
            <span className={isActive ? 'font-semibold text-zinc-900' : 'font-semibold text-zinc-300'}>
              {formatGenderAr(entry.gender)}
            </span>
            <span className={isActive ? 'text-zinc-500' : 'text-zinc-600'}>·</span>
            <span className={isActive ? 'font-semibold text-zinc-900' : 'font-semibold text-zinc-300'}>
              {formatPitchAr(entry.pitch)}
            </span>
            <span className={isActive ? 'text-zinc-500' : 'text-zinc-600'}>·</span>
            <span
              className={`truncate max-w-[140px] ${
                isActive ? 'text-zinc-800' : 'text-zinc-400'
              }`}
            >
              {entry.accent || entry.languageCode}
            </span>
            {entry.contexts?.[0] && (
              <>
                <span className={isActive ? 'text-zinc-500' : 'text-zinc-600'}>·</span>
                <span className={isActive ? 'text-zinc-800' : 'text-zinc-400'}>
                  {formatContextAr(entry.contexts[0])}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Concise Description */}
        <p
          className={`text-[11px] leading-snug line-clamp-2 ${
            isActive ? 'text-zinc-800 font-medium' : 'text-zinc-400'
          }`}
        >
          {entry.description}
        </p>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Mic2 className="w-4 h-4 text-white shrink-0" />
          <span>مكتبة الأصوات الاحترافية</span>
        </div>
        <span
          className="rounded-lg border border-white/15 bg-black px-2.5 py-1 text-xs font-mono font-semibold text-white"
          dir="auto"
        >
          {activeVoiceLabel}
        </span>
      </div>

      {/* Multi-Speaker Target Selector Pill Bar (when in Multi-Speaker mode) */}
      {mode === 'multi' && speakers.length > 0 && (
        <div className="rounded-xl border border-white/15 bg-black p-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-300">
            <Users className="w-3.5 h-3.5 text-white" />
            <span>تعيين الصوت المختار إلى:</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {speakers.map((sp, idx) => {
              const isTarget = resolvedTargetSpeaker?.id === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onChangeActiveTargetSpeakerId?.(sp.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    isTarget
                      ? 'border-white bg-white text-black shadow-[0_6px_18px_rgba(0,0,0,0.85)]'
                      : 'border-white/15 bg-[#09090b] text-zinc-300 hover:border-white/35 hover:text-white'
                  }`}
                >
                  <span>
                    اختيار صوت لـ {sp.name || `المتحدث ${idx + 1}`} ({sp.voice})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3 Voice Tabs: الأصوات المميزة (30) | المكتبة الموسّعة | المفضلة */}
      <div
        role="tablist"
        aria-label="أقسام مكتبة الأصوات"
        className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-black p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'featured'}
          onClick={() => setActiveTab('featured')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition cursor-pointer ${
            activeTab === 'featured'
              ? 'bg-white text-black shadow-[0_8px_20px_rgba(0,0,0,0.85)]'
              : 'text-zinc-400 hover:bg-white/[0.04] hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>الأصوات المميزة (30)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'extended'}
          onClick={() => setActiveTab('extended')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition cursor-pointer ${
            activeTab === 'extended'
              ? 'bg-white text-black shadow-[0_8px_20px_rgba(0,0,0,0.85)]'
              : 'text-zinc-400 hover:bg-white/[0.04] hover:text-white'
          }`}
        >
          <Library className="w-3.5 h-3.5 shrink-0" />
          <span>المكتبة الموسّعة</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'favorites'}
          onClick={() => setActiveTab('favorites')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition cursor-pointer ${
            activeTab === 'favorites'
              ? 'bg-white text-black shadow-[0_8px_20px_rgba(0,0,0,0.85)]'
              : 'text-zinc-400 hover:bg-white/[0.04] hover:text-white'
          }`}
        >
          <Star className="w-3.5 h-3.5 shrink-0" />
          <span>المفضلة ({favorites.length})</span>
        </button>
      </div>

      {/* TAB 1: الأصوات المميزة (30) */}
      {activeTab === 'featured' && (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={featuredQuery}
                onChange={(e) => setFeaturedQuery(e.target.value)}
                placeholder="ابحث باسم الصوت أو الطابع (مثل خليجي، Charon، دافئ، وثائقي)..."
                className="w-full h-9 pr-9 pl-3 rounded-xl bg-black border border-white/15 text-base lg:text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {FEATURED_TONE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFeaturedTone(f.id)}
                  className={`h-9 px-2.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    featuredTone === f.id
                      ? 'bg-white text-black border border-white'
                      : 'bg-black border border-white/15 text-zinc-400 hover:border-white/35 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[280px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pl-1">
            {filteredFeaturedEntries.map(renderVoiceCard)}
          </div>
        </div>
      )}

      {/* TAB 2: المكتبة الموسّعة (Full Extended Voice Catalog with Smart Filter Bar & Pagination) */}
      {activeTab === 'extended' && (
        <div className="flex flex-col gap-3">
          {/* Smart Filter Bar */}
          <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/70 p-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={extSearchInput}
                onChange={(e) => setExtSearchInput(e.target.value)}
                placeholder="ابحث بالاسم أو الوصف أو اللهجة..."
                className="w-full h-9 pr-9 pl-3 rounded-xl bg-black border border-white/15 text-base lg:text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white"
              />
            </div>

            {(speechifyAvailable || deepgramAvailable || extProvider !== 'all') && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setExtProvider('all')}
                  className={`h-8 px-3 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    extProvider === 'all'
                      ? 'bg-white text-black border border-white'
                      : 'bg-black border border-white/15 text-zinc-400 hover:border-white/35 hover:text-white'
                  }`}
                >
                  كل الأصوات
                </button>
                {(deepgramAvailable || extProvider === 'deepgram') && (
                  <button
                    type="button"
                    onClick={() => setExtProvider('deepgram')}
                    className={`h-8 px-3 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      extProvider === 'deepgram'
                        ? 'bg-sky-400 text-black border border-sky-300'
                        : 'bg-black border border-sky-400/30 text-sky-300 hover:border-sky-300 hover:text-sky-200'
                    }`}
                  >
                    Flux HD (42 لغة)
                  </button>
                )}
                {(speechifyAvailable || extProvider === 'speechify') && (
                  <button
                    type="button"
                    onClick={() => setExtProvider('speechify')}
                    className={`h-8 px-3 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      extProvider === 'speechify'
                        ? 'bg-emerald-400 text-black border border-emerald-300'
                        : 'bg-black border border-emerald-400/30 text-emerald-300 hover:border-emerald-300 hover:text-emerald-200'
                    }`}
                  >
                    Speechify (500K HD)
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <select
                aria-label="تصفية حسب اللغة"
                value={extLanguage}
                onChange={(e) => setExtLanguage(e.target.value)}
                className="h-8 rounded-lg border border-white/15 bg-black px-2 text-base lg:text-[11px] font-semibold text-white focus:border-white focus:outline-none cursor-pointer"
              >
                {LANGUAGE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-black text-white">
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="تصفية حسب الجنس"
                value={extGender}
                onChange={(e) => setExtGender(e.target.value)}
                className="h-8 rounded-lg border border-white/15 bg-black px-2 text-base lg:text-[11px] font-semibold text-white focus:border-white focus:outline-none cursor-pointer"
              >
                {GENDER_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-black text-white">
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="تصفية حسب طبقة الصوت"
                value={extPitch}
                onChange={(e) => setExtPitch(e.target.value)}
                className="h-8 rounded-lg border border-white/15 bg-black px-2 text-base lg:text-[11px] font-semibold text-white focus:border-white focus:outline-none cursor-pointer"
              >
                {PITCH_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-black text-white">
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="تصفية حسب الأسلوب أو السياق"
                value={extContext}
                onChange={(e) => setExtContext(e.target.value)}
                className="h-8 rounded-lg border border-white/15 bg-black px-2 text-base lg:text-[11px] font-semibold text-white focus:border-white focus:outline-none cursor-pointer"
              >
                {CONTEXT_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-black text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {extendedError && (
            <div className="rounded-xl border border-white/20 bg-black px-3 py-2 text-xs text-zinc-300">
              {extendedError}
            </div>
          )}

          {isLoadingExtended ? (
            <div className="flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/60 p-6 text-center">
              <Loader2 className="mb-2 h-5 w-5 animate-spin text-white" />
              <span className="text-xs font-semibold text-zinc-300">
                جاري تحميل فهرس المكتبة الموسّعة للأصوات...
              </span>
            </div>
          ) : extendedVoices.length === 0 ? (
            <div className="flex min-h-[150px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/60 p-6 text-center">
              <span className="text-xs font-semibold text-zinc-300">
                لا توجد أصوات مطابقة لخيارات التصفية الحالية.
              </span>
            </div>
          ) : (
            <>
              <div className="max-h-[280px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pl-1">
                {extendedVoices.map(renderVoiceCard)}
              </div>

              {nextPageToken && (
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={() => void handleLoadMoreExtended()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-black py-2 px-4 text-xs font-bold text-white hover:border-white hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  {isLoadingMore ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>تحميل المزيد من الأصوات</span>
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: المفضلة (Pinned Favorite Voices in localStorage) */}
      {activeTab === 'favorites' && (
        <div className="flex flex-col gap-2.5">
          {favorites.length === 0 ? (
            <div className="flex min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/60 p-6 text-center">
              <Star className="mb-2 h-5 w-5 text-zinc-400" />
              <p className="text-xs font-bold text-white">
                لم تقم بحفظ أي أصوات في المفضلة بعد
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">
                اضغط على أيقونة النجمة بجانب أي صوت في «الأصوات المميزة» أو «المكتبة الموسّعة» لحفظه هنا للوصول السريع.
              </p>
            </div>
          ) : (
            <div className="max-h-[280px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pl-1">
              {favorites.map(renderVoiceCard)}
            </div>
          )}
        </div>
      )}

      {/* Optional Custom Voice ID */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-white/10">
        <label
          htmlFor="tts-custom-voice-id"
          className="text-[11px] text-zinc-400 shrink-0"
        >
          معرّف صوت مخصص (اختياري):
        </label>
        <input
          id="tts-custom-voice-id"
          type="text"
          dir="ltr"
          value={customVoiceId}
          onChange={(e) => onChangeCustomVoiceId(e.target.value)}
          placeholder="voice_... أو معرّف مباشر"
          className="flex-1 h-8 px-2.5 rounded-lg bg-black border border-white/15 text-base lg:text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-white"
        />
      </div>
    </div>
  );
}

export default VoiceLibraryPicker;
