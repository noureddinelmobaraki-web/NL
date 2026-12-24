/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * SubPage — NL Subtitles, Forced-Alignment & Cinematic Lyrics Studio (`/NL/sub`)
 * - Bilingual Arabic / English / code-switching word-level forced alignment.
 * - Multi-tier engine selector (`fast`, `accurate`, `alt`) with zero provider branding.
 * - Optional Bypass Audio Compression toggle (raw original file <= 24 MB, or lossless 16-bit WAV chunks <= 23 MB).
 * - Page-scoped Synthwave Studio skin (`[data-nl-skin="sub-synthwave-studio"]`) with isolated pure-black Editorial Studio sibling.
 * - Fullscreen edge-to-edge 18-mode «الكلمات السينمائية» native React studio with one-click direct prop handoff.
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
  History,
  Languages,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ScanText,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';
import { useDualPreUpload } from '../universalVault/useDualPreUpload';
import {
  compressImageFileForOcr,
  runStudioOcrExtract,
  runStudioTextAssist,
  type LyricsTranslateLang,
} from '../studioAssist/textAssistClient';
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
import {
  consumePendingEditorialCoverHandoff,
  consumePendingSubHandoff,
} from './subHandoffStore';
import {
  isolateVocalsWithCache,
  type VocalIsolationCacheEntry,
} from './vocalIsolationClient';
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
import './styles/subSynthwaveStudio.css';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

const EditorialStudioRoot = React.lazy(
  () => import('../editorialStudio/EditorialStudioRoot'),
);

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
  useEffect(() => {
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.synthwave.id, GOOGLE_FONT_PRESETS.synthwave.href);
  }, []);

  const auth = useAuthSessionOptional();
  const { preUploadSilently } = useDualPreUpload('sub');
  const [vaultHistoryOpen, setVaultHistoryOpen] = useState(false);
  const initialDraft = useMemo(() => loadSubDraft(), []);

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<SubStudioTab>('align');
  const [hasOpenedEditorial, setHasOpenedEditorial] = useState<boolean>(false);
  const [editorialHandoff, setEditorialHandoff] = useState<{
    timedJson?: string;
    audioFile?: File | null;
    coverFile?: File | null;
    songTitle?: string;
    version: number;
  }>({ version: 0 });

  const [lyrics, setLyrics] = useState<string>(() => initialDraft?.lyrics ?? '');
  const [mode, setMode] = useState<SubInputMode>(() => initialDraft?.mode ?? 'align');
  const [language, setLanguage] = useState<SubLanguage>(() => initialDraft?.language ?? 'auto');
  const [tier, setTier] = useState<SubEngineTier>(() => initialDraft?.tier ?? 'fast');
  const [bypassCompression, setBypassCompression] = useState<boolean>(
    () => initialDraft?.bypassCompression ?? false,
  );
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
  const [isolateVocals, setIsolateVocals] = useState<boolean>(false);

  // Worker status & execution state
  const [workerStatus, setWorkerStatus] = useState<WhisperStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeStep, setActiveStep] = useState<number>(0);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressMessage, setProgressMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lyricsAssistBusy, setLyricsAssistBusy] = useState<'diacritize' | 'translate_lyrics' | null>(null);
  const [isOcrBusy, setIsOcrBusy] = useState(false);
  const [translateTargetLang, setTranslateTargetLang] = useState<LyricsTranslateLang>('ar');
  const [lyricsUndoSnapshot, setLyricsUndoSnapshot] = useState<string | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textImportRef = useRef<HTMLInputElement | null>(null);
  const ocrImportRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const vocalCacheRef = useRef<VocalIsolationCacheEntry | null>(null);

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Sub — استوديو المحاذاة والترجمة | NL';
    syncCleanUrl({ page: 'sub' }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Keep Dynamic Island (NotchIsland) suppressed while fullscreen «الكلمات السينمائية» mode is active
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const root = document.documentElement;
    if (activeWorkspaceTab === 'editorial') {
      root.classList.add('nl-modal-open');
    } else {
      root.classList.remove('nl-modal-open');
    }
    return () => {
      root.classList.remove('nl-modal-open');
    };
  }, [activeWorkspaceTab]);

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

  // Revoke any active audio ObjectURL & clear isolated vocal cache on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      vocalCacheRef.current = null;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  // Save lightweight text-only draft + bypassCompression preference to browser localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSubDraft({
        lyrics,
        mode,
        language,
        tier,
        bypassCompression,
        settings,
        stem,
        lastResult: result,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [lyrics, mode, language, tier, bypassCompression, settings, stem, result]);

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
    vocalCacheRef.current = null;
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
      void preUploadSilently(file, `Sub audio (${Math.max(1, Math.round(file.size / 1024))} KB)`);
    },
    [preUploadSilently, revokeActiveAudio],
  );

  // Consume optional in-memory handoff from Txt to Audio Studio or AI Images Cover on mount
  useEffect(() => {
    const handoff = consumePendingSubHandoff();
    if (handoff) {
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
    }

    const coverHandoff = consumePendingEditorialCoverHandoff();
    if (coverHandoff) {
      setHasOpenedEditorial(true);
      setActiveWorkspaceTab('editorial');
      setEditorialHandoff((prev) => ({
        ...prev,
        coverFile: coverHandoff.file,
        version: prev.version + 1,
      }));
      setNoticeMessage('تم إرسال الغلاف المولد إلى استوديو الكلمات السينمائية.');
      window.setTimeout(() => setNoticeMessage(null), 3200);
    }
  }, [handleSelectAudioFile]);

  const handleRunLyricsAssist = useCallback(
    async (action: 'diacritize' | 'translate_lyrics') => {
      const cleanLyrics = lyrics.trim();
      if (!cleanLyrics) {
        setErrorMessage('يرجى لصق أو كتابة الكلمات أولاً.');
        return;
      }
      if (lyricsAssistBusy) return;

      setErrorMessage(null);
      setNoticeMessage(null);
      setLyricsAssistBusy(action);
      const snapshot = lyrics;

      try {
        const res = await runStudioTextAssist({
          action,
          text: cleanLyrics,
          ...(action === 'translate_lyrics' ? { targetLang: translateTargetLang } : {}),
        });
        if (res.text) {
          setLyricsUndoSnapshot(snapshot);
          setLyrics(res.text);
          setMode('align');
          setNoticeMessage(
            action === 'diacritize'
              ? 'تم تشكيل النص العربي بالكامل مع الحفاظ على ترتيب الأسطر.'
              : 'تمت ترجمة الأسطر بنجاح مع الحفاظ على تطابق عدد الأسطر.',
          );
          window.setTimeout(() => setNoticeMessage(null), 3200);
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'تعذّر إتمام المعالجة الذكية للنص حالياً.',
        );
      } finally {
        setLyricsAssistBusy(null);
      }
    },
    [lyrics, lyricsAssistBusy, translateTargetLang],
  );

  const handleUndoLyricsAssist = useCallback(() => {
    if (lyricsUndoSnapshot === null) return;
    setLyrics(lyricsUndoSnapshot);
    setLyricsUndoSnapshot(null);
    setNoticeMessage('تم التراجع واستعادة النص السابق.');
    window.setTimeout(() => setNoticeMessage(null), 2400);
  }, [lyricsUndoSnapshot]);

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

  const handleImportOcrLyricsImage = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || isOcrBusy) return;

      setErrorMessage(null);
      setNoticeMessage(null);
      setIsOcrBusy(true);
      const snapshot = lyrics;

      try {
        const compressed = await compressImageFileForOcr(file, 1600);
        const res = await runStudioOcrExtract({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          mode: 'clean_text',
        });

        setLyricsUndoSnapshot(snapshot);
        setLyrics(res.text);
        setMode('align');
        if (!audioFile) {
          setStem(sanitizeStem(file.name));
        }
        setNoticeMessage('تم استخراج الكلمات من الصورة وإدراجها بنجاح.');
        window.setTimeout(() => setNoticeMessage(null), 3200);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'تعذّر استخراج الكلمات من الصورة حالياً، يرجى المحاولة مرة أخرى.',
        );
      } finally {
        setIsOcrBusy(false);
      }
    },
    [audioFile, isOcrBusy, lyrics],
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
    setBypassCompression(false);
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

  const userCancelledRef = useRef(false);
  const errorAlertRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (errorMessage && errorAlertRef.current) {
      errorAlertRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMessage]);

  const handleCancelAlignment = useCallback(() => {
    userCancelledRef.current = true;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsRunning(false);
    setProgressMessage('تم إيقاف التحليل والمحاذاة بناءً على طلبك.');
  }, []);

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

    userCancelledRef.current = false;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsRunning(true);
    setErrorMessage(null);
    setAudioReleased(false);
    setActiveStep(1);
    setProgressPercent(isolateVocals ? 6 : 8);
    setProgressMessage(
      isolateVocals
        ? '1. جاري عزل صوت المغني بالذكاء الاصطناعي قبل التفريغ...'
        : '1. جاري تجهيز الملف الصوتي للتحليل...',
    );

    try {
      let fileForTranscription: File = audioFile;

      if (isolateVocals) {
        fileForTranscription = await isolateVocalsWithCache({
          file: audioFile,
          cacheRef: vocalCacheRef,
          signal: controller.signal,
          onProgress: (pct, msg) => {
            setActiveStep(1);
            setProgressPercent(pct);
            setProgressMessage(msg);
          },
        });
        if (controller.signal.aborted) return;
      }

      const transcription = await transcribeAudioFileInChunks({
        file: fileForTranscription,
        language,
        lyricsHint: mode === 'align' ? lyrics : '',
        tier,
        bypassCompression,
        statusHint: workerStatus,
        knownDuration: audioDuration,
        signal: controller.signal,
        onProgress: (ev) => {
          if (ev.stage === 'decode') {
            setActiveStep(1);
          } else if (ev.stage === 'whisper') {
            setActiveStep(2);
          }
          const mappedPercent = isolateVocals
            ? Math.max(36, Math.min(90, Math.round(36 + (ev.percent / 100) * 54)))
            : ev.percent;
          setProgressPercent(mappedPercent);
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

      // Silently record completed alignment in universal archive
      void recordUniversalVaultItem({
        user: auth?.user,
        category: 'tools',
        tool: 'sub',
        title: currentStem || audioFile.name,
        summary: previewLine || `${aligned.lines.length} سطر متزامن`,
        payload: {
          mode,
          language,
          linesCount: aligned.lines.length,
          durationSec: aligned.stats.audioDuration,
          previewText: previewLine,
        },
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        if (userCancelledRef.current) {
          userCancelledRef.current = false;
          return;
        }
        setErrorMessage(
          'انقطع الاتصال بخادم التحليل الصوتي أو انتهت مهلة الطلب — يرجى المحاولة مرة أخرى.',
        );
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'حدث خطأ غير متوقع أثناء تحليل الصوت أو المحاذاة.',
      );
    } finally {
      setIsRunning(false);
    }
  }, [
    audioFile,
    mode,
    lyrics,
    language,
    tier,
    bypassCompression,
    isolateVocals,
    workerStatus,
    audioDuration,
    stem,
    settings,
  ]);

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
    setNoticeMessage('تمت إعادة توليد جميع الـ 15 ملفاً وحزمة ZIP من تعديلاتك محلياً بنجاح.');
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

  const handleSwitchTab = useCallback((nextTab: SubStudioTab) => {
    if (nextTab === 'editorial') {
      setHasOpenedEditorial(true);
      if (audioElRef.current && !audioElRef.current.paused) {
        audioElRef.current.pause();
      }
    }
    setActiveWorkspaceTab(nextTab);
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

    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.pause();
    }

    setEditorialHandoff((prev) => ({
      ...prev,
      timedJson: rawManifestStr,
      audioFile,
      songTitle: cleanStem,
      version: prev.version + 1,
    }));
    setHasOpenedEditorial(true);
    setActiveWorkspaceTab('editorial');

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
  ]);

  const subRef = useRef({
    activeWorkspaceTab,
    mode,
    language,
    tier,
    bypassCompression,
    isolateVocals,
    audioFile,
    isRunning,
    result,
    lyrics,
    handleSwitchTab,
    handleSendToEditorialStudio,
    handleRunAlignment,
    handleRunLyricsAssist,
  });
  subRef.current = {
    activeWorkspaceTab,
    mode,
    language,
    tier,
    bypassCompression,
    isolateVocals,
    audioFile,
    isRunning,
    result,
    lyrics,
    handleSwitchTab,
    handleSendToEditorialStudio,
    handleRunAlignment,
    handleRunLyricsAssist,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('sub', () => {
      const s = subRef.current;
      return {
        workspace: s.activeWorkspaceTab,
        inputMode: s.mode,
        language: s.language,
        engine: s.tier,
        bypassCompression: s.bypassCompression,
        isolateVocals: s.isolateVocals,
        hasAudioFile: Boolean(s.audioFile),
        isRunning: s.isRunning,
        hasResult: Boolean(s.result),
        linesCount: s.result?.lines.length ?? 0,
        lyricsLength: s.lyrics.length,
      };
    });

    const unregisterHandler = registerPageCommandHandler('sub', (command, params = {}) => {
      const s = subRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Subtitles Studio state read.',
            data: {
              workspace: s.activeWorkspaceTab,
              inputMode: s.mode,
              language: s.language,
              engine: s.tier,
              hasAudioFile: Boolean(s.audioFile),
              isRunning: s.isRunning,
              hasResult: Boolean(s.result),
            },
          };
        case 'set_workspace': {
          const tab = params.tab === 'editorial' ? 'editorial' : params.tab === 'align' ? 'align' : null;
          if (!tab) return { ok: false, message: 'tab must be align or editorial.' };
          if (tab === 'editorial' && s.result) s.handleSendToEditorialStudio();
          else s.handleSwitchTab(tab);
          return { ok: true, message: `Switched Subtitles Studio workspace to ${tab}.` };
        }
        case 'align_configure': {
          if (params.inputMode === 'align' || params.inputMode === 'transcribe') {
            setMode(params.inputMode);
          }
          if (params.language === 'auto' || params.language === 'ar' || params.language === 'en' || params.language === 'fr') {
            setLanguage(params.language);
          }
          if (params.engine === 'fast' || params.engine === 'accurate' || params.engine === 'alt') {
            setTier(params.engine);
          }
          if (typeof params.isolateVocals === 'boolean') setIsolateVocals(params.isolateVocals);
          if (typeof params.bypassCompression === 'boolean') setBypassCompression(params.bypassCompression);
          return { ok: true, message: 'Subtitles alignment settings updated.' };
        }
        case 'align_ai_assist': {
          const action = String(params.action || '');
          if (action === 'diacritize' || action === 'translate_lyrics') {
            void s.handleRunLyricsAssist(action);
            return { ok: true, message: `Running lyrics assist: ${action}.` };
          }
          if (action === 'undo' && lyricsUndoSnapshot !== null) {
            setLyrics(lyricsUndoSnapshot);
            setLyricsUndoSnapshot(null);
            return { ok: true, message: 'Undid last lyrics edit.' };
          }
          return { ok: false, message: `Unsupported align_ai_assist action: ${action}` };
        }
        case 'start': {
          if (!s.audioFile) {
            return { ok: false, message: 'Please upload an audio file first.' };
          }
          void s.handleRunAlignment();
          return { ok: true, message: 'Subtitles alignment started.' };
        }
        default:
          return { ok: false, message: `Unknown sub command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, [lyricsUndoSnapshot]);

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
      className={`relative w-full h-full overflow-y-auto text-white selection:bg-[#FF6B35]/35 selection:text-white ${
        activeWorkspaceTab === 'editorial' ? 'bg-black' : 'bg-[#0A0A2E]'
      }`}
      style={{ fontFamily: "'Cairo', 'Readex Pro', system-ui, sans-serif" }}
    >
      {/* FULLSCREEN EDGE-TO-EDGE «الكلمات السينمائية (18 نمطاً)» NATIVE REACT STUDIO (kept mounted once opened; pure black canvas, outside Synthwave skin) */}
      {(hasOpenedEditorial || activeWorkspaceTab === 'editorial') && (
        <div
          className={
            activeWorkspaceTab === 'editorial'
              ? 'fixed inset-0 z-50 w-screen h-dvh bg-black overflow-hidden'
              : 'hidden'
          }
        >
          <React.Suspense
            fallback={
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-black text-white">
                <Loader2 className="w-7 h-7 animate-spin text-white" />
                <span className="text-xs text-neutral-300">
                  جاري تحميل استوديو الكلمات السينمائية (18 نمطاً)...
                </span>
              </div>
            }
          >
            <EditorialStudioRoot
              initialTimedJson={editorialHandoff.timedJson}
              initialAudioFile={editorialHandoff.audioFile}
              initialCoverFile={editorialHandoff.coverFile}
              initialSongTitle={editorialHandoff.songTitle}
              handoffVersion={editorialHandoff.version}
              isVisible={activeWorkspaceTab === 'editorial'}
              onBackToAlignment={() => setActiveWorkspaceTab('align')}
            />
          </React.Suspense>
        </div>
      )}

      {/* ALIGNMENT WORKSPACE (Page-scoped Synthwave Studio skin; hidden while pure-black fullscreen «الكلمات السينمائية» is active) */}
      <div
        data-nl-skin="sub-synthwave-studio"
        dir="rtl"
        className={
          activeWorkspaceTab === 'align'
            ? 'relative min-h-[100dvh] overflow-x-clip'
            : 'hidden'
        }
      >
        <PageSkinBackdrop
          pageId="sub"
          variant="sub-synthwave-studio"
          paused={activeWorkspaceTab !== 'align'}
        />

        <StudioGlassShell
          dimmerOpacity={0.62}
          showBackdrop={false}
          layoutMode="embedded"
          studioTone="sub"
          className="relative z-10 min-h-[100dvh]"
        >
          {/* Header Command Deck: 3-track desktop grid leaving a 168px center dead-zone for the NL Dynamic Island */}
          <header className="sw-header sticky top-0 z-30 border-b border-[#00F0FF]/25 bg-[#0A0A2E]/82 backdrop-blur-xl">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-2 lg:py-0 lg:h-16 flex items-center justify-between gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_168px_minmax(0,1fr)] lg:items-center lg:gap-4">
              {/* Track 1 (Start): Back button + Studio Title */}
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="sw-btn-ghost inline-flex items-center justify-center gap-1.5 min-h-[44px] lg:min-h-[38px] px-3 rounded-xl border border-[#00F0FF]/25 bg-[#121242]/80 hover:border-[#00F0FF]/60 hover:bg-[#19195A] text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4 text-[#00F0FF]" />
                  <span>الرئيسية</span>
                </button>
                <div className="flex items-center gap-2 min-w-0">
                  <Captions className="w-5 h-5 text-[#00F0FF] shrink-0" />
                  <h1 className="text-sm sm:text-base font-bold text-white truncate">
                    Sub — استوديو المحاذاة والترجمة
                  </h1>
                </div>
              </div>

              {/* Track 2 (Center Dead-Zone on Desktop): Empty 168px spacer for NL Dynamic Island */}
              <div
                className="hidden lg:block w-[168px] shrink-0 pointer-events-none"
                aria-hidden="true"
              />

              {/* Track 3 (End): Vault History, Admin Archive, Clear Session, Clear Cache */}
              <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 shrink-0">
                <button
                  type="button"
                  onClick={() => setVaultHistoryOpen(true)}
                  className="sw-btn-ghost inline-flex items-center justify-center gap-1.5 min-h-[44px] lg:min-h-[38px] px-2.5 sm:px-3 rounded-xl border border-[#00F0FF]/25 bg-[#121242]/80 hover:border-[#00F0FF]/60 hover:bg-[#19195A] text-xs font-medium text-white whitespace-nowrap transition-colors cursor-pointer"
                  title="السجل"
                >
                  <History className="w-3.5 h-3.5 text-[#00F0FF]" />
                  <span>السجل</span>
                </button>

                <AdminArchiveDrawerButton toolScope="sub" />

                <button
                  type="button"
                  onClick={handleClearSession}
                  className="sw-btn-ghost inline-flex items-center justify-center gap-1.5 min-h-[44px] lg:min-h-[38px] px-2.5 sm:px-3 rounded-xl border border-[#00F0FF]/25 bg-[#121242]/80 hover:border-[#00F0FF]/60 hover:bg-[#19195A] text-xs font-medium text-white whitespace-nowrap transition-colors cursor-pointer"
                  title="حذف الصوت المؤقت من الذاكرة وإعادة ضبط الجلسة"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#00F0FF]" />
                  <span className="hidden sm:inline">تنظيف الجلسة</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearLocalCache}
                  className="sw-btn-ghost inline-flex items-center justify-center gap-1.5 min-h-[44px] lg:min-h-[38px] px-2.5 sm:px-3 rounded-xl border border-[#FF2A85]/30 bg-[#1A103D]/80 hover:border-[#FF2A85]/70 hover:bg-[#29134F] text-xs font-medium text-[#FFD0E6] hover:text-white whitespace-nowrap transition-colors cursor-pointer"
                  title="مسح مسودات النصوص والسجل المحلي من المتصفح"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#FF2A85]" />
                  <span className="hidden sm:inline">مسح الكاش المحلي</span>
                </button>
              </div>
            </div>
          </header>

          <main className="relative z-10 max-w-7xl mx-auto px-3 sm:px-6 py-5 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-24 flex flex-col gap-5">
            {/* Mode / Tab Switcher Strip: Segmented Tabs + Engine Telemetry Badge + Contextual Editorial CTA */}
            <div className="sw-mode-strip flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div
                role="tablist"
                aria-label="أقسام استوديو Sub"
                className="sw-tablist inline-flex items-center gap-1.5 p-1.5 rounded-2xl border border-[#00F0FF]/25 bg-[#0D0D38]/85 backdrop-blur-md w-full sm:w-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeWorkspaceTab === 'align'}
                  onClick={() => handleSwitchTab('align')}
                  className={`inline-flex items-center justify-center gap-2 min-h-[44px] flex-1 sm:flex-initial px-3.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    activeWorkspaceTab === 'align'
                      ? 'bg-[#FF6B35] text-[#0A0A2E] shadow-[0_0_20px_rgba(255,107,53,0.35)]'
                      : 'bg-transparent text-[#D6DDFC] hover:bg-[#181852] hover:text-white'
                  }`}
                >
                  <Captions className="w-4 h-4 shrink-0" />
                  <span>المحاذاة والترجمات</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeWorkspaceTab === 'editorial'}
                  onClick={() => handleSwitchTab('editorial')}
                  className={`inline-flex items-center justify-center gap-2 min-h-[44px] flex-1 sm:flex-initial px-3.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    activeWorkspaceTab === 'editorial'
                      ? 'bg-[#FF6B35] text-[#0A0A2E] shadow-[0_0_20px_rgba(255,107,53,0.35)]'
                      : 'bg-transparent text-[#D6DDFC] hover:bg-[#181852] hover:text-white'
                  }`}
                >
                  <Clapperboard className="w-4 h-4 shrink-0" />
                  <span>الكلمات السينمائية (18 نمطاً)</span>
                </button>
              </div>

              {/* Compact Engine & Privacy Telemetry Badge */}
              <div className="sw-telemetry-pill inline-flex flex-wrap items-center justify-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#00F0FF]/25 bg-[#0D0D38]/78 backdrop-blur-md text-xs text-[#D6DDFC]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#00F0FF] shrink-0" />
                <span className="font-bold text-[#00F0FF]">{engineStatusLabel}</span>
                <span aria-hidden="true" className="text-[#00F0FF]/50">·</span>
                <span>صفر تخزين على السيرفر</span>
              </div>

              {result && result.lines.length > 0 && (
                <button
                  type="button"
                  onClick={handleSendToEditorialStudio}
                  className="sw-btn-secondary inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#FF2A85]/55 bg-[#24104A]/90 hover:bg-[#341668] hover:border-[#FF2A85] text-xs sm:text-sm font-bold text-white shadow-[0_0_20px_rgba(255,42,133,0.22)] transition-all cursor-pointer"
                >
                  <Clapperboard className="w-4 h-4 text-[#00F0FF] shrink-0" />
                  <span>إرسال الصوت والتوقيت إلى الكلمات السينمائية</span>
                </button>
              )}
            </div>

            {/* Transient Notice Banner */}
            {noticeMessage && (
              <div className="sw-notice-banner rounded-xl border border-[#00F0FF]/40 bg-[#0E1346]/90 backdrop-blur-md shadow-[0_12px_32px_rgba(4,4,24,0.75)] px-4 py-3 text-xs sm:text-sm text-white flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#00F0FF] shrink-0" />
                <span className="leading-relaxed">{noticeMessage}</span>
              </div>
            )}

            {/* Single Unified High-Contrast Synthwave Error Alert Banner */}
            {errorMessage && (
              <div
                ref={errorAlertRef}
                role="alert"
                className="sw-alert-error rounded-xl border border-[#FF2A85]/75 bg-[#330B29]/92 backdrop-blur-md shadow-[0_14px_36px_rgba(255,42,133,0.22)] px-4 py-3 text-xs sm:text-sm text-[#FFE4F0] flex items-center justify-between gap-3"
              >
                <span className="leading-relaxed break-words font-medium">{errorMessage}</span>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[34px] px-3 rounded-lg border border-[#FF2A85]/50 bg-[#4A103A]/80 hover:bg-[#FF2A85] hover:text-[#0A0A2E] text-xs font-bold text-white shrink-0 transition-colors cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            )}

            {/* Alignment Workspace, Synchronized Editor & 15-Format Export Bundle */}
            <div className="flex flex-col gap-6">
              {/* Asymmetric Main Studio Workspace (1.22fr Lyrics Console / 0.78fr Audio Deck on desktop, 1fr mobile) */}
              <div className="sw-workspace-grid grid grid-cols-1 lg:grid-cols-[1.22fr_0.78fr] gap-5 items-stretch">
                {/* Column 1 (1.22fr): Reference Text & Lyrics Console */}
                <div className="sw-card rounded-2xl border border-[#00F0FF]/25 bg-[#0E0E3B]/84 backdrop-blur-md shadow-[0_18px_48px_rgba(4,4,24,0.72)] p-4 sm:p-5 flex flex-col gap-4 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <FileText className="w-4 h-4 text-[#00F0FF] shrink-0" />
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
                      <input
                        ref={ocrImportRef}
                        type="file"
                        accept="image/*"
                        onChange={handleImportOcrLyricsImage}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => textImportRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3 rounded-xl bg-[#13134A]/85 hover:bg-[#1D1D66] border border-[#00F0FF]/25 hover:border-[#00F0FF]/60 text-xs font-medium text-white transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#00F0FF]" />
                        <span>استيراد ملف نصي (.txt / .lrc / .srt)</span>
                      </button>

                      <button
                        type="button"
                        disabled={isOcrBusy}
                        onClick={() => ocrImportRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3 rounded-xl bg-[#13134A]/85 hover:bg-[#1D1D66] border border-[#00F0FF]/25 hover:border-[#00F0FF]/60 text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
                        title="استخراج الكلمات أو القصيدة من صورة أو لقطة شاشة"
                      >
                        {isOcrBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00F0FF]" />
                        ) : (
                          <ScanText className="w-3.5 h-3.5 text-[#00F0FF]" />
                        )}
                        <span>استخراج نص من صورة</span>
                      </button>
                    </div>
                  </div>

                  {/* Mode Toggle & Language Selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070724]/90 border border-[#00F0FF]/20">
                      <button
                        type="button"
                        onClick={() => setMode('align')}
                        className={`min-h-[44px] sm:min-h-[40px] px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          mode === 'align'
                            ? 'bg-[#FF6B35] text-[#0A0A2E] shadow-[0_0_16px_rgba(255,107,53,0.32)]'
                            : 'bg-transparent text-[#C9D2F8] hover:bg-[#171752] hover:text-white'
                        }`}
                      >
                        محاذاة مع نصك
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('transcribe')}
                        className={`min-h-[44px] sm:min-h-[40px] px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          mode === 'transcribe'
                            ? 'bg-[#FF6B35] text-[#0A0A2E] shadow-[0_0_16px_rgba(255,107,53,0.32)]'
                            : 'bg-transparent text-[#C9D2F8] hover:bg-[#171752] hover:text-white'
                        }`}
                      >
                        تفريغ تلقائي بدون نص
                      </button>
                    </div>

                    <label className="flex items-center gap-2 rounded-xl bg-[#070724]/90 border border-[#00F0FF]/25 px-3 min-h-[44px] text-xs text-[#D6DDFC]">
                      <Languages className="w-4 h-4 text-[#00F0FF] shrink-0" />
                      <select
                        value={language}
                        onChange={(e) => setLanguage(e.target.value as SubLanguage)}
                        className="flex-1 min-h-[44px] lg:min-h-[40px] bg-transparent text-base lg:text-sm text-white focus:outline-none cursor-pointer"
                      >
                        <option value="auto" className="bg-[#0A0A2E] text-white">
                          تلقائي / ثنائي عربي-إنجليزي
                        </option>
                        <option value="ar" className="bg-[#0A0A2E] text-white">
                          العربية
                        </option>
                        <option value="en" className="bg-[#0A0A2E] text-white">
                          English
                        </option>
                        <option value="fr" className="bg-[#0A0A2E] text-white">
                          Français
                        </option>
                      </select>
                    </label>
                  </div>

                  {/* Asymmetric 3-Tier Engine Quality Selector (0.9fr / 1.45fr / 0.85fr) */}
                  <div className="rounded-xl border border-[#00F0FF]/20 bg-[#080828]/88 p-2.5 sm:p-3 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                        <Cpu className="w-3.5 h-3.5 text-[#00F0FF] shrink-0" />
                        <span>دقة محرك التحليل الصوتي:</span>
                      </span>
                      <span className="text-[11px] text-[#AEB8E6]">
                        {ENGINE_TIERS.find((t) => t.id === tier)?.description}
                      </span>
                    </div>

                    <div className="sw-tier-grid grid grid-cols-1 sm:grid-cols-[0.9fr_1.45fr_0.85fr] gap-2">
                      {ENGINE_TIERS.map((item) => {
                        const isSelected = tier === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setTier(item.id)}
                            title={item.description}
                            className={`min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border text-xs font-bold transition-all sm:whitespace-nowrap cursor-pointer ${
                              isSelected
                                ? 'bg-[#00F0FF] text-[#0A0A2E] border-[#00F0FF] shadow-[0_0_18px_rgba(0,240,255,0.35)]'
                                : 'bg-[#121245]/85 text-[#E4E9FF] border-[#00F0FF]/20 hover:bg-[#1B1B5E] hover:border-[#00F0FF]/55'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Smart Lyrics Diacritization & Line-by-Line Translation Bar */}
                  <div className="rounded-xl border border-[#00F0FF]/20 bg-[#080828]/88 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={mode === 'transcribe' || Boolean(lyricsAssistBusy) || !lyrics.trim()}
                        onClick={() => void handleRunLyricsAssist('diacritize')}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border border-[#00F0FF]/25 bg-[#13134A]/85 hover:bg-[#00F0FF] hover:text-[#0A0A2E] disabled:opacity-40 text-xs font-bold text-white transition-colors cursor-pointer"
                      >
                        {lyricsAssistBusy === 'diacritize' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5" />
                        )}
                        <span>تشكيل النص</span>
                      </button>

                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#00F0FF]/25 bg-[#13134A]/85 p-1">
                        <select
                          value={translateTargetLang}
                          onChange={(e) =>
                            setTranslateTargetLang(e.target.value as LyricsTranslateLang)
                          }
                          aria-label="لغة ترجمة الأسطر"
                          className="min-h-[44px] lg:min-h-[30px] rounded-md bg-[#070724] px-2 text-base lg:text-xs text-white focus:outline-none cursor-pointer"
                        >
                          <option value="ar" className="bg-[#0A0A2E] text-white">إلى العربية</option>
                          <option value="en" className="bg-[#0A0A2E] text-white">إلى English</option>
                          <option value="fr" className="bg-[#0A0A2E] text-white">إلى Français</option>
                        </select>
                        <button
                          type="button"
                          disabled={mode === 'transcribe' || Boolean(lyricsAssistBusy) || !lyrics.trim()}
                          onClick={() => void handleRunLyricsAssist('translate_lyrics')}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] lg:min-h-[30px] px-2.5 rounded-md bg-[#00F0FF]/15 hover:bg-[#00F0FF] hover:text-[#0A0A2E] disabled:opacity-40 text-xs font-bold text-white transition-colors cursor-pointer"
                        >
                          {lyricsAssistBusy === 'translate_lyrics' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Languages className="w-3.5 h-3.5" />
                          )}
                          <span>ترجمة الأسطر</span>
                        </button>
                      </div>
                    </div>

                    {lyricsUndoSnapshot !== null && (
                      <button
                        type="button"
                        onClick={handleUndoLyricsAssist}
                        className="inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border border-[#FF2A85]/40 bg-[#24104A]/80 hover:bg-[#381870] text-xs font-bold text-[#FFD6E8] transition-colors cursor-pointer"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>تراجع</span>
                      </button>
                    )}
                  </div>

                  {/* Dark Navy Lyrics Textarea */}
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
                    className={`w-full flex-1 min-h-[172px] rounded-xl border border-[#00F0FF]/25 bg-[#070724]/92 p-4 text-base lg:text-sm leading-relaxed text-white placeholder:text-[#8E99C7] shadow-[inset_0_2px_16px_rgba(0,0,0,0.45)] focus:outline-none focus:border-[#00F0FF] focus:ring-2 focus:ring-[#00F0FF]/20 resize-y ${
                      mode === 'transcribe' ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  />

                  {/* Scrollable Local History Rail (text-only) */}
                  {history.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-0.5 text-xs">
                      <span className="inline-flex items-center gap-1 text-[#AEB8E6] shrink-0">
                        <Clock className="w-3.5 h-3.5 text-[#00F0FF]" />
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
                          className="inline-flex items-center min-h-[44px] sm:min-h-[34px] px-3 py-1 rounded-lg bg-[#13134A]/85 hover:bg-[#1E1E6B] border border-[#00F0FF]/25 hover:border-[#00F0FF]/60 text-[#D6DDFC] hover:text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                        >
                          {item.stem} ({item.stats.totalWords} كلمة)
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Column 2 (0.78fr): Audio Dropzone & Engine Deck */}
                <div className="sw-card rounded-2xl border border-[#00F0FF]/25 bg-[#0E0E3B]/84 backdrop-blur-md shadow-[0_18px_48px_rgba(4,4,24,0.72)] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <FileAudio className="w-4 h-4 text-[#FF6B35] shrink-0" />
                      <span>ملف الصوت أو الفيديو</span>
                    </div>
                    <span className="text-[11px] text-[#AEB8E6] font-mono">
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
                    className={`sw-dropzone flex-1 min-h-[196px] rounded-xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center gap-3 transition-all cursor-pointer ${
                      isDraggingFile
                        ? 'border-[#FF6B35] bg-[#FF6B35]/12 shadow-[0_0_28px_rgba(255,107,53,0.28)]'
                        : audioFile
                          ? 'border-[#00F0FF]/55 bg-[#0A0D36]/90'
                          : 'border-[#00F0FF]/30 bg-[#070724]/82 hover:border-[#FF6B35]/70 hover:bg-[#111145]/85'
                    }`}
                  >
                    <div className="w-14 h-14 rounded-2xl bg-[#13134A]/90 border border-[#00F0FF]/35 shadow-[0_0_24px_rgba(0,240,255,0.2)] flex items-center justify-center">
                      <svg
                        viewBox="0 0 36 28"
                        className="w-8 h-6"
                        fill="none"
                        aria-hidden="true"
                      >
                        <rect x="2" y="11" width="3" height="6" rx="1.5" fill="#00F0FF" />
                        <rect x="8" y="6" width="3" height="16" rx="1.5" fill="#00F0FF" />
                        <rect x="14" y="2" width="3" height="24" rx="1.5" fill="#FF2A85" />
                        <rect x="20" y="7" width="3" height="14" rx="1.5" fill="#FF6B35" />
                        <rect x="26" y="4" width="3" height="20" rx="1.5" fill="#FF2A85" />
                        <rect x="32" y="10" width="3" height="8" rx="1.5" fill="#00F0FF" />
                      </svg>
                    </div>

                    {audioFile ? (
                      <div className="flex flex-col items-center gap-1 max-w-full">
                        <span className="text-sm font-bold text-white truncate max-w-[260px]" dir="auto">
                          {audioFile.name}
                        </span>
                        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#AEB8E6] font-mono tabular-nums">
                          <span>{formatBytes(audioFile.size)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{audioFile.type || 'audio/media'}</span>
                          {audioDuration > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#00F0FF]">{formatDuration(audioDuration)}</span>
                            </>
                          )}
                        </div>
                        <span className="text-[11px] text-[#FFD3C2] mt-1">
                          اضغط أو اسحب ملفاً آخر للاستبدال
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5">
                        <span className="text-sm font-bold text-white">
                          اسحب الملف الصوتي هنا أو اضغط للاختيار
                        </span>
                        <span className="text-xs text-[#AEB8E6] leading-relaxed max-w-xs">
                          يرسل ملفات MP3 / M4A / OGG / FLAC (حتى 18MB) بجودتها الأصلية مباشرة، ويحول الملفات الضخمة محلياً إلى 128kbps MP3
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Bypass Audio Compression (Full Original Quality) Toggle — full-row min-h-[44px] */}
                  <div className="rounded-xl border border-[#00F0FF]/20 bg-[#070724]/88 px-3.5 py-1.5 flex flex-col gap-1">
                    <label className="flex items-center justify-between gap-3 min-h-[44px] cursor-pointer select-none">
                      <span className="text-xs font-semibold text-white leading-snug">
                        إرسال الملف بجودته وصيغته الكاملة (إلغاء الضغط)
                      </span>
                      <input
                        type="checkbox"
                        checked={bypassCompression}
                        onChange={(e) => setBypassCompression(e.target.checked)}
                        className="w-4 h-4 rounded border-[#00F0FF]/40 bg-[#0A0A2E] accent-[#FF6B35] cursor-pointer shrink-0"
                      />
                    </label>
                    {bypassCompression && (
                      <span className="text-[11px] text-[#AEB8E6] leading-relaxed pb-1.5">
                        سيُرسل الملف الأصلي كما هو دون تحويل أو ضغط (الحد الأقصى للقطعة الواحدة 24 MB)
                      </span>
                    )}
                  </div>

                  {/* Pre-Transcription AI Vocal Isolation Toggle — full-row min-h-[44px] */}
                  <div className="rounded-xl border border-[#00F0FF]/20 bg-[#070724]/88 px-3.5 py-1.5 flex flex-col gap-1">
                    <label className="flex items-center justify-between gap-3 min-h-[44px] cursor-pointer select-none">
                      <span className="text-xs font-semibold text-white leading-snug">
                        تنقية وفصل الصوت عن الموسيقى قبل التفريغ
                      </span>
                      <input
                        type="checkbox"
                        checked={isolateVocals}
                        onChange={(e) => setIsolateVocals(e.target.checked)}
                        className="w-4 h-4 rounded border-[#00F0FF]/40 bg-[#0A0A2E] accent-[#FF6B35] cursor-pointer shrink-0"
                      />
                    </label>
                    <span className="text-[11px] text-[#AEB8E6] leading-relaxed pb-1.5">
                      يعزل صوت الغناء أو الكلام عن اللحن والضوضاء لرفع دقة التفريغ والمحاذاة مع بقاء الملف الأصلي في المشغّل.
                    </span>
                  </div>

                  {/* Compact Synthwave Local Audio Preview Bar */}
                  {audioPreviewUrl && (
                    <div className="rounded-xl border border-[#00F0FF]/25 bg-[#070724]/92 px-3.5 py-2.5 flex items-center gap-3">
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
                        className="min-w-[44px] min-h-[44px] sm:w-10 sm:h-10 rounded-xl bg-[#FF6B35] hover:bg-[#ff7f4d] text-[#0A0A2E] flex items-center justify-center shrink-0 cursor-pointer shadow-[0_0_18px_rgba(255,107,53,0.35)] transition-colors"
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
                          className="w-full accent-[#FF6B35] cursor-pointer"
                        />
                        <div
                          className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#AEB8E6]"
                          dir="ltr"
                        >
                          <span className="text-[#00F0FF]">{formatDuration(currentTime)}</span>
                          <span>{formatDuration(audioDuration)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Minimal Karaoke Settings Accordion */}
              <SubKaraokeSettingsAccordion settings={settings} onChange={handleChangeKaraokeSettings} />

              {/* Primary Generate Action Strip & 4-Step Progress Bar */}
              <div className="sw-card rounded-2xl border border-[#00F0FF]/25 bg-[#0E0E3B]/84 backdrop-blur-md shadow-[0_18px_48px_rgba(4,4,24,0.72)] p-4 sm:p-5 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                  <div className="flex flex-col gap-1 min-w-0">
                    <span className="text-sm sm:text-base font-bold text-white">
                      توليد التوقيت الدقيق وحزمة الترجمات
                    </span>
                    <span className="text-xs text-[#AEB8E6] leading-relaxed">
                      ينتج 15 ملفاً قياسياً (Style 134 · Style 109 YouTube Roll-Up · Classic \kf · SRV3 · SRT · VTT · LRC · JSON · Clean TXT · MD) + ملف ZIP شامل
                    </span>
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    {isRunning && (
                      <button
                        type="button"
                        onClick={handleCancelAlignment}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 py-3 rounded-xl border border-[#FF2A85]/70 bg-[#3B0C2E]/90 hover:bg-[#FF2A85] text-[#FFE4F0] hover:text-[#0A0A2E] font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                      >
                        <span>إيقاف</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isRunning || !audioFile}
                      onClick={() => void handleRunAlignment()}
                      className="sw-btn-primary inline-flex items-center justify-center gap-2 w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-[#FF6B35] hover:bg-[#ff7f4d] disabled:bg-[#171746] disabled:text-[#7B85B5] disabled:border disabled:border-[#00F0FF]/15 text-[#0A0A2E] font-bold text-sm shadow-[0_0_24px_rgba(255,107,53,0.38)] transition-all text-center cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>
                        {isRunning
                          ? 'جاري المعالجة والمحاذاة...'
                          : 'بدء المحاذاة وتوليد الترجمات'}
                      </span>
                    </button>
                  </div>
                </div>

                {(isRunning || activeStep > 0) && (
                  <div className="flex flex-col gap-3 pt-3 border-t border-[#00F0FF]/20">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-white font-medium">{progressMessage}</span>
                      <span className="font-mono tabular-nums text-[#00F0FF] shrink-0" dir="ltr">
                        {progressPercent}%
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[#070724] border border-[#00F0FF]/20 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-l from-[#FF6B35] via-[#FF2A85] to-[#00F0FF] transition-all duration-300"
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
                                ? 'border-[#00F0FF]/45 bg-[#00F0FF]/12 text-white'
                                : isCurrent
                                  ? 'border-[#FF6B35] bg-[#FF6B35] text-[#0A0A2E] font-bold'
                                  : 'border-[#00F0FF]/15 bg-[#070724]/85 text-[#8E99C7]'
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
        </StudioGlassShell>
      </div>

      <UserHistoryDrawer
        open={vaultHistoryOpen}
        onClose={() => setVaultHistoryOpen(false)}
        category="tools"
        tool="sub"
        title="سجل الترجمة والمحاذاة"
      />
    </div>
  );
}

export default SubPage;
