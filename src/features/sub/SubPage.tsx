/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * SubPage — NL Subtitles, Forced-Alignment & Cinematic Lyrics Studio (`/NL/sub`)
 * - Bilingual Arabic / English / code-switching word-level forced alignment.
 * - Multi-tier engine selector (`fast`, `accurate`, `alt`) with zero provider branding.
 * - Embedded 18-mode «الكلمات السينمائية» studio (`editorial-studio.html`) with one-click postMessage handoff.
 * - Zero server persistence: audio is decoded & chunked in-browser and proxied
 *   strictly in-memory through the Cloudflare Worker.
 * - Browser-only text draft & recent text-only history cache (never audio blobs).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Captions,
  CheckCircle2,
  Clapperboard,
  Clock,
  Cpu,
  FileAudio,
  FileText,
  Languages,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import {
  alignLinesWithWhisperWords,
  applyTimingOffsetToLines,
} from './alignmentEngine';
import {
  fetchWhisperStatus,
  transcribeAudioFileInChunks,
} from './audioChunker';
import {
  buildAllSubtitleExports,
  exportTimedWordsJson,
  sanitizeStem,
} from './subtitleExporters';
import { consumePendingSubHandoff } from './subHandoffStore';
import {
  clearAllSubLocalCache,
  loadSubDraft,
  loadSubHistory,
  pushSubHistoryEntry,
  saveSubDraft,
} from './subLocalCache';
import {
  DEFAULT_KARAOKE_SETTINGS,
  type AlignedLine,
  type AlignedResult,
  type KaraokeExportSettings,
  type SubEngineTier,
  type SubHistoryEntry,
  type SubInputMode,
  type SubLanguage,
  type SubStudioTab,
  type WhisperStatusResponse,
} from './types';
import { SubKaraokeSettingsAccordion } from './components/SubKaraokeSettingsAccordion';
import { SubDownloadsPanel } from './components/SubDownloadsPanel';
import { SubTimingInspector } from './components/SubTimingInspector';

export interface SubPageProps {
  onClose: () => void;
}

const PROGRESS_STEPS = [
  { id: 1, label: 'فك وتجهيز الصوت' },
  { id: 2, label: 'التحليل الصوتي للكلمات' },
  { id: 3, label: 'المحاذاة الدقيقة (DP)' },
  { id: 4, label: 'تجهيز الحزمة والمحرر المتزامن' },
] as const;

const ENGINE_TIERS: ReadonlyArray<{
  id: SubEngineTier;
  label: string;
  description: string;
}> = [
  {
    id: 'fast',
    label: 'الوضع السريع',
    description: 'معالجة سريعة فورية للمقاطع الصوتية والحوارات اليومية',
  },
  {
    id: 'accurate',
    label: 'الوضع الأدق (للغناء والنصوص الصعبة)',
    description: 'أعلى دقة لاستخراج الكلمات المغنّاة والقصائد والتداخل اللغوي',
  },
  {
    id: 'alt',
    label: 'المحرك البديل',
    description: 'محرك احتياطي مستقل يعمل تلقائياً عند ضغط الشبكة',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function SubPage({ onClose }: SubPageProps) {
  const initialDraft = useMemo(() => loadSubDraft(), []);

  const [activeTab, setActiveTab] = useState<SubStudioTab>('align');
  const [hasOpenedEditorial, setHasOpenedEditorial] = useState<boolean>(false);
  const [editorialLoaded, setEditorialLoaded] = useState<boolean>(false);

  const [lyrics, setLyrics] = useState<string>(() => initialDraft?.lyrics ?? '');
  const [mode, setMode] = useState<SubInputMode>(() => initialDraft?.mode ?? 'align');
  const [language, setLanguage] = useState<SubLanguage>(() => initialDraft?.language ?? 'auto');
  const [tier, setTier] = useState<SubEngineTier>(() => initialDraft?.tier ?? 'fast');
  const [settings, setSettings] = useState<KaraokeExportSettings>(
    () => initialDraft?.settings ?? DEFAULT_KARAOKE_SETTINGS,
  );
  const [stem, setStem] = useState<string>(() => initialDraft?.stem ?? 'subtitles');
  const [result, setResult] = useState<AlignedResult | null>(
    () => initialDraft?.lastResult ?? null,
  );
  const [exportedResult, setExportedResult] = useState<AlignedResult | null>(
    () => initialDraft?.lastResult ?? null,
  );
  const [exportedSettings, setExportedSettings] = useState<KaraokeExportSettings>(
    () => initialDraft?.settings ?? DEFAULT_KARAOKE_SETTINGS,
  );
  const [isExportsDirty, setIsExportsDirty] = useState<boolean>(false);
  const [history, setHistory] = useState<SubHistoryEntry[]>(() => loadSubHistory());

  // Transient in-memory audio session state (NEVER persisted)
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [audioReleased, setAudioReleased] = useState<boolean>(false);

  // Worker status & execution state
  const [workerStatus, setWorkerStatus] = useState<WhisperStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeStep, setActiveStep] = useState<number>(0);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressMessage, setProgressMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textImportRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const editorialIframeRef = useRef<HTMLIFrameElement | null>(null);
  const pendingEditorialPayloadRef = useRef<{
    type: 'NL_SUB_LOAD_PROJECT';
    audioBlob: File | null;
    audioName: string;
    timedWordsJson: Record<string, unknown>;
  } | null>(null);

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Sub — استوديو المحاذاة والترجمة | NL';
    syncCleanUrl({ page: 'sub' }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Quiet studio mode: suppress ambient background music while working on user audio
  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('sub_mode');
    } catch {
      /* ignore */
    }
    return () => {
      try {
        audioManager.releaseBg('sub_mode');
      } catch {
        /* ignore */
      }
    };
  }, []);

  // Check Cloudflare Worker studio readiness
  useEffect(() => {
    const controller = new AbortController();
    setStatusLoading(true);
    fetchWhisperStatus(controller.signal)
      .then((status) => {
        if (!controller.signal.aborted) {
          setWorkerStatus(status);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setWorkerStatus(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setStatusLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  // Revoke any active audio ObjectURL on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  // Save lightweight text-only draft to browser localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSubDraft({
        lyrics,
        mode,
        language,
        tier,
        settings,
        stem,
        lastResult: result,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [lyrics, mode, language, tier, settings, stem, result]);

  const revokeActiveAudio = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.removeAttribute('src');
      audioElRef.current.load();
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setAudioPreviewUrl(null);
    setAudioFile(null);
    setAudioDuration(0);
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  const handleSelectAudioFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      revokeActiveAudio();
      setErrorMessage(null);
      setAudioReleased(false);

      const url = URL.createObjectURL(file);
      previewUrlRef.current = url;
      setAudioFile(file);
      setAudioPreviewUrl(url);
      setStem(sanitizeStem(file.name));
    },
    [revokeActiveAudio],
  );

  // Consume optional in-memory handoff from Txt to Audio Studio on mount
  useEffect(() => {
    const handoff = consumePendingSubHandoff();
    if (!handoff) return;
    handleSelectAudioFile(handoff.file);
    if (handoff.lyrics.trim()) {
      setLyrics(handoff.lyrics);
      setMode('align');
    }
    if (handoff.stem.trim()) {
      setStem(sanitizeStem(handoff.stem));
    }
    setNoticeMessage('تم استلام الصوت والنص النظيف من استوديو Txt to Audio — اضغط بدء المحاذاة.');
    window.setTimeout(() => setNoticeMessage(null), 3800);
  }, [handleSelectAudioFile]);

  const handleImportTextFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        setLyrics(text);
        setMode('align');
        if (!audioFile) {
          setStem(sanitizeStem(file.name));
        }
        setNoticeMessage(`تم استيراد النص من ${file.name}`);
        window.setTimeout(() => setNoticeMessage(null), 2600);
      } catch {
        setErrorMessage('تعذّر قراءة الملف النصي.');
      }
    },
    [audioFile],
  );

  const handleClearSession = useCallback(() => {
    abortControllerRef.current?.abort();
    revokeActiveAudio();
    setIsRunning(false);
    setActiveStep(0);
    setProgressPercent(0);
    setProgressMessage('');
    setErrorMessage(null);
    setAudioReleased(true);
    setNoticeMessage('تم تنظيف الجلسة وحذف الصوت المؤقت من الذاكرة.');
    window.setTimeout(() => setNoticeMessage(null), 2800);
  }, [revokeActiveAudio]);

  const handleClearLocalCache = useCallback(() => {
    clearAllSubLocalCache();
    setHistory([]);
    setLyrics('');
    setResult(null);
    setExportedResult(null);
    setIsExportsDirty(false);
    setSettings(DEFAULT_KARAOKE_SETTINGS);
    setExportedSettings(DEFAULT_KARAOKE_SETTINGS);
    setStem('subtitles');
    setNoticeMessage('تم مسح الكاش المحلي ومسودات النصوص من المتصفح.');
    window.setTimeout(() => setNoticeMessage(null), 2800);
  }, []);

  const togglePlayPause = useCallback(() => {
    const el = audioElRef.current;
    if (!el || !audioPreviewUrl) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [audioPreviewUrl]);

  const handleRunAlignment = useCallback(async () => {
    if (!audioFile) {
      setErrorMessage('يرجى رفع ملف صوتي أو فيديو أولاً للبدء.');
      return;
    }
    if (mode === 'align' && !lyrics.trim()) {
      setErrorMessage(
        'وضع المحاذاة يتطلب لصق النص أو استيراد ملف نصي، أو بدّل إلى وضع "تفريغ تلقائي بدون نص".',
      );
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsRunning(true);
    setErrorMessage(null);
    setAudioReleased(false);
    setActiveStep(1);
    setProgressPercent(8);
    setProgressMessage('1. جاري تجهيز الملف الصوتي للتحليل...');

    try {
      const transcription = await transcribeAudioFileInChunks({
        file: audioFile,
        language,
        lyricsHint: mode === 'align' ? lyrics : '',
        tier,
        statusHint: workerStatus,
        knownDuration: audioDuration,
        signal: controller.signal,
        onProgress: (ev) => {
          if (ev.stage === 'decode') {
            setActiveStep(1);
          } else if (ev.stage === 'whisper') {
            setActiveStep(2);
          }
          setProgressPercent(ev.percent);
          setProgressMessage(ev.message);
        },
      });

      if (controller.signal.aborted) return;

      setActiveStep(3);
      setProgressPercent(92);
      setProgressMessage('3. جاري تشغيل المحاذاة الدقيقة (Banded DP) ومعالجة التداخل...');

      const aligned = alignLinesWithWhisperWords({
        lyricsText: mode === 'align' ? lyrics : '',
        whisperWords: transcription.words,
        audioDuration: transcription.duration || audioDuration,
        provider: transcription.provider,
      });

      setActiveStep(4);
      setProgressPercent(100);
      setProgressMessage(
        '4. تم تجهيز جميع ملفات الترجمة — يمكنك الآن الاستماع وتعديل التوقيت فوراً من المحرر أو الإرسال إلى الكلمات السينمائية.',
      );

      setResult(aligned);
      setExportedResult(aligned);
      setExportedSettings(settings);
      setIsExportsDirty(false);
      const currentStem = sanitizeStem(audioFile.name || stem);
      setStem(currentStem);

      const previewLine = aligned.lines
        .slice(0, 2)
        .map((l) => l.text)
        .join(' · ')
        .slice(0, 120);

      const updatedHistory = pushSubHistoryEntry({
        stem: currentStem,
        mode,
        language,
        stats: aligned.stats,
        previewText: previewLine || currentStem,
        result: aligned,
      });
      setHistory(updatedHistory);
      setAudioReleased(false);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'حدث خطأ غير متوقع أثناء تحليل الصوت أو المحاذاة.',
      );
    } finally {
      setIsRunning(false);
    }
  }, [audioFile, mode, lyrics, language, tier, workerStatus, audioDuration, stem, settings]);

  const handleUpdateLines = useCallback((nextLines: AlignedLine[]) => {
    setResult((prev) => {
      if (!prev) return prev;
      const totalWords = nextLines.reduce((sum, l) => sum + l.words.length, 0);
      const matchedWords = nextLines.reduce(
        (sum, l) => sum + l.words.filter((w) => w.matched).length,
        0,
      );
      return {
        lines: nextLines,
        stats: {
          ...prev.stats,
          totalLines: nextLines.length,
          totalWords,
          matchedWords,
          interpolatedWords: Math.max(0, totalWords - matchedWords),
          matchRatePct:
            totalWords > 0 ? Math.round((matchedWords / totalWords) * 1000) / 10 : 0,
        },
      };
    });
    setIsExportsDirty(true);
  }, []);

  const handleChangeKaraokeSettings = useCallback((next: KaraokeExportSettings) => {
    setSettings(next);
    if (result && result.lines.length > 0) {
      setIsExportsDirty(true);
    }
  }, [result]);

  const handleRebuildExports = useCallback(() => {
    if (!result || result.lines.length === 0) return;
    setExportedResult(result);
    setExportedSettings(settings);
    setIsExportsDirty(false);
    setNoticeMessage('تمت إعادة توليد جميع الـ 13 ملفاً وحزمة ZIP من تعديلاتك محلياً بنجاح.');
    window.setTimeout(() => setNoticeMessage(null), 2800);
  }, [result, settings]);

  const activeExportSource = exportedResult ?? result;
  const exportsList = useMemo(() => {
    if (!activeExportSource || activeExportSource.lines.length === 0) return [];
    return buildAllSubtitleExports(
      activeExportSource,
      stem,
      exportedSettings,
      language,
      audioFile?.name || `${sanitizeStem(stem)}.wav`,
    );
  }, [activeExportSource, stem, exportedSettings, language, audioFile]);

  const postPayloadToEditorialIframe = useCallback(
    (payload: {
      type: 'NL_SUB_LOAD_PROJECT';
      audioBlob: File | null;
      audioName: string;
      timedWordsJson: Record<string, unknown>;
    }) => {
      const win = editorialIframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(payload, window.location.origin);
    },
    [],
  );

  const handleSwitchTab = useCallback((nextTab: SubStudioTab) => {
    if (nextTab === 'editorial') {
      setHasOpenedEditorial(true);
      if (audioElRef.current && !audioElRef.current.paused) {
        audioElRef.current.pause();
      }
    }
    setActiveTab(nextTab);
  }, []);

  const handleSendToEditorialStudio = useCallback(() => {
    const source = result ?? exportedResult;
    if (!source || source.lines.length === 0) return;

    const cleanStem = sanitizeStem(stem);
    const activeAudioName = audioFile?.name || `${cleanStem}.mp3`;
    const effectiveLines = applyTimingOffsetToLines(
      source.lines,
      settings.offsetMs,
      source.stats.audioDuration || audioDuration,
    );
    const rawManifestStr = exportTimedWordsJson(
      source,
      effectiveLines,
      activeAudioName,
      language,
    );
    let builtTimedWordsManifest: Record<string, unknown> = {};
    try {
      builtTimedWordsManifest = JSON.parse(rawManifestStr) as Record<string, unknown>;
    } catch {
      builtTimedWordsManifest = { lines: effectiveLines };
    }

    const payload = {
      type: 'NL_SUB_LOAD_PROJECT' as const,
      audioBlob: audioFile,
      audioName: activeAudioName,
      timedWordsJson: builtTimedWordsManifest,
    };

    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.pause();
    }

    setHasOpenedEditorial(true);
    setActiveTab('editorial');

    if (editorialLoaded && editorialIframeRef.current?.contentWindow) {
      postPayloadToEditorialIframe(payload);
    } else {
      pendingEditorialPayloadRef.current = payload;
    }

    setNoticeMessage('تم إرسال الصوت والتوقيت الدقيق إلى استوديو الكلمات السينمائية (18 نمطاً).');
    window.setTimeout(() => setNoticeMessage(null), 3200);
  }, [
    result,
    exportedResult,
    stem,
    audioFile,
    settings.offsetMs,
    audioDuration,
    language,
    editorialLoaded,
    postPayloadToEditorialIframe,
  ]);

  const handleEditorialIframeLoad = useCallback(() => {
    setEditorialLoaded(true);
    if (pendingEditorialPayloadRef.current) {
      const pending = pendingEditorialPayloadRef.current;
      pendingEditorialPayloadRef.current = null;
      window.setTimeout(() => {
        postPayloadToEditorialIframe(pending);
      }, 120);
    }
  }, [postPayloadToEditorialIframe]);

  const engineStatusLabel = statusLoading
    ? 'جاري فحص المحرك...'
    : tier === 'accurate'
      ? 'الوضع الأدق نشط'
      : tier === 'alt'
        ? 'المحرك البديل نشط'
        : 'الوضع السريع نشط';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[8500] overflow-y-auto bg-[#070b14] text-slate-100 selection:bg-sky-500/30 selection:text-white"
      style={{ fontFamily: "'Cairo', 'Readex Pro', system-ui, sans-serif" }}
    >
      {/* Subtle atmospheric dark liquid-glass backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 right-1/4 w-[520px] h-[520px] rounded-full bg-sky-500/[0.08] blur-[120px]" />
        <div className="absolute bottom-0 left-1/5 w-[460px] h-[460px] rounded-full bg-indigo-500/[0.07] blur-[130px]" />
      </div>

      {/* Top Studio Header */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#070b14]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>الرئيسية</span>
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <Captions className="w-5 h-5 text-sky-400 shrink-0" />
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                Sub — استوديو المحاذاة والترجمة
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>معالجة مؤقتة فقط — لا يُحفظ أي صوت على السيرفر</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-sky-300">
                {engineStatusLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={handleClearSession}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
              title="حذف الصوت المؤقت من الذاكرة وإعادة ضبط الجلسة"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">تنظيف الجلسة</span>
            </button>

            <button
              type="button"
              onClick={handleClearLocalCache}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-rose-400/20 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-200 transition-colors whitespace-nowrap cursor-pointer"
              title="مسح مسودات النصوص والسجل المحلي من المتصفح"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">مسح الكاش المحلي</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 flex flex-col gap-5">
        {/* Top 2-Tab Studio Switcher: Alignment Workspace vs 18-Mode Cinematic Lyrics Studio */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="أقسام استوديو Sub"
            className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/80 border border-white/10 backdrop-blur-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'align'}
              onClick={() => handleSwitchTab('align')}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                activeTab === 'align'
                  ? 'bg-sky-400 text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.28)]'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <Captions className="w-4 h-4 shrink-0" />
              <span>المحاذاة والترجمات</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'editorial'}
              onClick={() => handleSwitchTab('editorial')}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                activeTab === 'editorial'
                  ? 'bg-violet-400 text-slate-950 shadow-[0_0_20px_rgba(167,139,250,0.3)]'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <Clapperboard className="w-4 h-4 shrink-0" />
              <span>الكلمات السينمائية (18 نمطاً)</span>
            </button>
          </div>

          {result && result.lines.length > 0 && activeTab === 'align' && (
            <button
              type="button"
              onClick={handleSendToEditorialStudio}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/45 text-violet-100 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <Clapperboard className="w-4 h-4 text-violet-300" />
              <span>إرسال الصوت والتوقيت إلى الكلمات السينمائية</span>
            </button>
          )}
        </div>

        {/* Mobile Privacy + Engine Status strip */}
        <div className="lg:hidden flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>معالجة مؤقتة فقط — لا يُحفظ أي صوت على السيرفر</span>
          </span>
          <span className="font-semibold text-sky-300">
            {engineStatusLabel}
          </span>
        </div>

        {/* Transient Notice / Error */}
        {noticeMessage && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-4 py-3 text-sm text-rose-100 flex items-center justify-between gap-3"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs text-rose-200 hover:text-white underline shrink-0 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}

        {/* TAB 2: Embedded 18-Mode «الكلمات السينمائية» Studio (kept mounted once opened) */}
        {(hasOpenedEditorial || activeTab === 'editorial') && (
          <section
            aria-label="استوديو الكلمات السينمائية"
            className={activeTab === 'editorial' ? 'block' : 'hidden'}
          >
            <iframe
              ref={editorialIframeRef}
              src={`${import.meta.env.BASE_URL}editorial-studio.html`}
              onLoad={handleEditorialIframeLoad}
              title="استوديو الكلمات السينمائية"
              className="w-full min-h-[86vh] rounded-2xl border border-white/10 bg-black"
              allow="autoplay; fullscreen"
            />
          </section>
        )}

        {/* TAB 1: Alignment Workspace, Synchronized Editor & 13-Format Export Bundle */}
        <div className={activeTab === 'align' ? 'flex flex-col gap-6' : 'hidden'}>
          {/* Input Panel: 2-Column Responsive Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Column 1: Audio Dropzone & Local Preview */}
            <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <FileAudio className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>ملف الصوت أو الفيديو</span>
                </div>
                <span className="text-xs text-slate-400 font-mono">
                  MP3 · WAV · M4A · OGG · FLAC · MP4
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.opus,.flac,.webm,.mp4"
                onChange={(e) => {
                  handleSelectAudioFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  handleSelectAudioFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex-1 min-h-[180px] rounded-xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center gap-3 transition-colors cursor-pointer ${
                  isDraggingFile
                    ? 'border-sky-400 bg-sky-500/15'
                    : audioFile
                      ? 'border-emerald-400/35 bg-emerald-500/[0.06]'
                      : 'border-white/15 bg-slate-950/50 hover:border-sky-400/50 hover:bg-slate-950/80'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300">
                  <Upload className="w-5 h-5" />
                </div>

                {audioFile ? (
                  <div className="flex flex-col items-center gap-1 max-w-full">
                    <span className="text-sm font-semibold text-white truncate max-w-[280px]" dir="auto">
                      {audioFile.name}
                    </span>
                    <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                      <span>{formatBytes(audioFile.size)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{audioFile.type || 'audio/media'}</span>
                      {audioDuration > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{formatDuration(audioDuration)}</span>
                        </>
                      )}
                    </div>
                    <span className="text-[11px] text-sky-300 mt-1">
                      اضغط أو اسحب ملفاً آخر للاستبدال
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1">
                    <span className="text-sm font-semibold text-slate-100">
                      اسحب الملف الصوتي هنا أو اضغط للاختيار
                    </span>
                    <span className="text-xs text-slate-400 leading-relaxed max-w-xs">
                      يرسل ملفات MP3 / M4A / OGG / FLAC (حتى 18MB) بجودتها الأصلية مباشرة، ويحول الملفات الضخمة محلياً إلى 128kbps MP3
                    </span>
                  </div>
                )}
              </div>

              {/* Compact Local Audio Preview Player */}
              {audioPreviewUrl && (
                <div className="rounded-xl border border-white/10 bg-slate-950/75 px-3.5 py-2.5 flex items-center gap-3">
                  <audio
                    ref={audioElRef}
                    src={audioPreviewUrl}
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration;
                      if (Number.isFinite(dur) && dur > 0) setAudioDuration(dur);
                    }}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                  />
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="w-9 h-9 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل المعاينة'}
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <div className="flex-1 flex flex-col gap-1 min-w-0">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, audioDuration)}
                      step={0.1}
                      value={currentTime}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setCurrentTime(next);
                        if (audioElRef.current) audioElRef.current.currentTime = next;
                      }}
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                    <div
                      className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400"
                      dir="ltr"
                    >
                      <span>{formatDuration(currentTime)}</span>
                      <span>{formatDuration(audioDuration)}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Column 2: Lyrics Editor + Mode + Language + 3-Tier Engine Selector */}
            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>النص / الكلمات المرجعية</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={textImportRef}
                    type="file"
                    accept=".txt,.lrc,.srt,.vtt,text/plain"
                    onChange={handleImportTextFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => textImportRef.current?.click()}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-400" />
                    <span>استيراد ملف نصي (.txt / .lrc / .srt)</span>
                  </button>
                </div>
              </div>

              {/* Mode Toggle & Language Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950/80 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setMode('align')}
                    className={`h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'align'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    محاذاة مع نصك
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('transcribe')}
                    className={`h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'transcribe'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    تفريغ تلقائي بدون نص
                  </button>
                </div>

                <label className="flex items-center gap-2 rounded-xl bg-slate-950/80 border border-white/10 px-3 h-11 text-xs text-slate-300">
                  <Languages className="w-4 h-4 text-sky-400 shrink-0" />
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as SubLanguage)}
                    className="flex-1 bg-transparent text-xs sm:text-sm text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="auto" className="bg-slate-950">
                      تلقائي / ثنائي عربي-إنجليزي
                    </option>
                    <option value="ar" className="bg-slate-950">
                      العربية
                    </option>
                    <option value="en" className="bg-slate-950">
                      English
                    </option>
                    <option value="fr" className="bg-slate-950">
                      Français
                    </option>
                  </select>
                </label>
              </div>

              {/* Clean 3-Tier Engine Quality Selector */}
              <div className="rounded-xl border border-white/10 bg-slate-950/65 p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>دقة محرك التحليل الصوتي:</span>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {ENGINE_TIERS.find((t) => t.id === tier)?.description}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {ENGINE_TIERS.map((item) => {
                    const isSelected = tier === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTier(item.id)}
                        title={item.description}
                        className={`h-9 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                            : 'border-white/10 bg-slate-900/80 hover:border-sky-400/40 text-slate-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <textarea
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                disabled={mode === 'transcribe'}
                dir="auto"
                rows={7}
                placeholder={
                  mode === 'transcribe'
                    ? 'وضع التفريغ التلقائي مفعّل — سيقوم المحرك الصوتي باستخراج الكلمات وتقسيم الأسطر تلقائياً.'
                    : 'الصق كلمات الأغنية أو النص هنا (سطر لكل جملة). يدعم العربية والإنجليزية والتداخل اللغوي، ويقبل أيضاً لصق ملفات .lrc أو .srt...'
                }
                className={`w-full flex-1 min-h-[168px] rounded-xl border border-white/10 bg-slate-950/75 p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/70 resize-y ${
                  mode === 'transcribe' ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              />

              {/* Recent Browser-Only History Strip (text-only) */}
              {history.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pt-1 text-xs">
                  <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    <span>السجل المحلي:</span>
                  </span>
                  {history.slice(0, 5).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setStem(item.stem);
                        setResult(item.result);
                        setExportedResult(item.result);
                        setExportedSettings(settings);
                        setIsExportsDirty(false);
                        setLanguage(item.language);
                        setMode(item.mode);
                        setNoticeMessage(`تم تحميل النتيجة النصية المحفوظة محلياً: ${item.stem}`);
                        window.setTimeout(() => setNoticeMessage(null), 2400);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {item.stem} ({item.stats.totalWords} كلمة)
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Minimal Karaoke Settings Accordion */}
          <SubKaraokeSettingsAccordion settings={settings} onChange={handleChangeKaraokeSettings} />

          {/* Action & 4-Step Progress Bar */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/70 backdrop-blur-xl p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-white">
                  توليد التوقيت الدقيق وحزمة الترجمات
                </span>
                <span className="text-xs text-slate-400">
                  ينتج 13 ملفاً قياسياً (Style 134 · Style 109 YouTube Roll-Up · Classic \kf · SRV3 · SRT · VTT · LRC · JSON) + ملف ZIP شامل
                </span>
              </div>
              <button
                type="button"
                disabled={isRunning || !audioFile}
                onClick={() => void handleRunAlignment()}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {isRunning
                    ? 'جاري المعالجة والمحاذاة...'
                    : 'بدء المحاذاة وتوليد الترجمات'}
                </span>
              </button>
            </div>

            {(isRunning || activeStep > 0) && (
              <div className="flex flex-col gap-3 pt-3 border-t border-white/10">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-sky-200 font-medium">{progressMessage}</span>
                  <span className="font-mono tabular-nums text-slate-400" dir="ltr">
                    {progressPercent}%
                  </span>
                </div>

                <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, progressPercent))}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                  {PROGRESS_STEPS.map((step) => {
                    const isDone = activeStep > step.id || (!isRunning && activeStep === 4);
                    const isCurrent = isRunning && activeStep === step.id;
                    return (
                      <div
                        key={step.id}
                        className={`rounded-xl border px-3 py-2 text-xs flex items-center gap-2 ${
                          isDone
                            ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                            : isCurrent
                              ? 'border-sky-400/40 bg-sky-500/15 text-sky-100'
                              : 'border-white/5 bg-slate-950/50 text-slate-500'
                        }`}
                      >
                        <span className="font-mono tabular-nums font-bold">{step.id}.</span>
                        <span className="truncate">{step.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Timing Inspector & Organized Downloads */}
          {result && result.lines.length > 0 && (
            <>
              <SubTimingInspector
                lines={result.lines}
                audioDuration={audioDuration || result.stats.audioDuration}
                audioElRef={audioElRef}
                hasAudioPreview={Boolean(audioPreviewUrl)}
                isPlaying={isPlaying}
                isDirty={isExportsDirty}
                onUpdateLines={handleUpdateLines}
                onRebuildExports={handleRebuildExports}
              />
              <SubDownloadsPanel
                result={activeExportSource ?? result}
                stem={stem}
                exportsList={exportsList}
                audioReleased={audioReleased}
                isDirty={isExportsDirty}
                onRebuildExports={handleRebuildExports}
                onSendToEditorialStudio={handleSendToEditorialStudio}
              />
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default SubPage;
