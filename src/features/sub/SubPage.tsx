/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * SubPage — NL Subtitles, Forced-Alignment & Cinematic Lyrics Studio (`/NL/sub`)
 * - Bilingual Arabic / English / code-switching word-level forced alignment.
 * - Multi-tier engine selector (`fast`, `accurate`, `alt`) with zero provider branding.
 * - Optional Bypass Audio Compression toggle (raw original file <= 24 MB, or lossless 16-bit WAV chunks <= 23 MB).
 * - Pure pitch-black & crisp-white monochrome noir studio theme.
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
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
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
  const auth = useAuthOptional();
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
    setProgressPercent(8);
    setProgressMessage('1. جاري تجهيز الملف الصوتي للتحليل...');

    try {
      const transcription = await transcribeAudioFileInChunks({
        file: audioFile,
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
      className={`fixed inset-0 z-[8500] overflow-y-auto text-white selection:bg-white/25 selection:text-white ${
        activeWorkspaceTab === 'editorial' ? 'bg-black' : 'bg-transparent'
      }`}
      style={{ fontFamily: "'Cairo', 'Readex Pro', system-ui, sans-serif" }}
    >
      {/* FULLSCREEN EDGE-TO-EDGE «الكلمات السينمائية (18 نمطاً)» NATIVE REACT STUDIO (kept mounted once opened; pure black canvas) */}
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
              onBackToAlignment={() => setActiveWorkspaceTab('align')}
            />
          </React.Suspense>
        </div>
      )}

      {/* ALIGNMENT WORKSPACE (wrapped in Liquid Glass DNA; hidden while pure-black fullscreen «الكلمات السينمائية» is active) */}
      <StudioGlassShell
        dimmerOpacity={0.62}
        showBackdrop={activeWorkspaceTab === 'align'}
        layoutMode="embedded"
        studioTone="sub"
        className={activeWorkspaceTab === 'align' ? 'min-h-dvh' : 'hidden'}
      >
        {/* Top Studio Header */}
        <header className="nl-studio-glass-header sticky top-0 z-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                <span>الرئيسية</span>
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                <Captions className="w-5 h-5 text-white shrink-0" />
                <h1 className="text-sm sm:text-base font-bold text-white truncate">
                  Sub — استوديو المحاذاة والترجمة
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden lg:flex items-center gap-2 text-xs text-neutral-300">
                <ShieldCheck className="w-3.5 h-3.5 text-white shrink-0" />
                <span>استوديو محاذاة وترجمة فوري</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-white">
                  {engineStatusLabel}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setVaultHistoryOpen(true)}
                className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                title="السجل"
              >
                <History className="w-3.5 h-3.5 text-white" />
                <span>السجل</span>
              </button>

              <AdminArchiveDrawerButton toolScope="sub" />

              <button
                type="button"
                onClick={handleClearSession}
                className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                title="حذف الصوت المؤقت من الذاكرة وإعادة ضبط الجلسة"
              >
                <RefreshCw className="w-3.5 h-3.5 text-white" />
                <span className="hidden sm:inline">تنظيف الجلسة</span>
              </button>

              <button
                type="button"
                onClick={handleClearLocalCache}
                className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-neutral-200 hover:text-white whitespace-nowrap cursor-pointer"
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
              className="nl-studio-glass-panel inline-flex items-center gap-1.5 p-1.5 rounded-2xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeWorkspaceTab === 'align'}
                onClick={() => handleSwitchTab('align')}
                className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  activeWorkspaceTab === 'align'
                    ? 'nl-studio-glass-btn-primary'
                    : 'nl-studio-glass-btn text-white'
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
                className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  activeWorkspaceTab === 'editorial'
                    ? 'nl-studio-glass-btn-primary'
                    : 'nl-studio-glass-btn text-white'
                }`}
              >
                <Clapperboard className="w-4 h-4 shrink-0" />
                <span>الكلمات السينمائية (18 نمطاً)</span>
              </button>
            </div>

            {result && result.lines.length > 0 && (
              <button
                type="button"
                onClick={handleSendToEditorialStudio}
                className="nl-studio-glass-btn-primary inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Clapperboard className="w-4 h-4" />
                <span>إرسال الصوت والتوقيت إلى الكلمات السينمائية</span>
              </button>
            )}
          </div>

          {/* Mobile Privacy + Engine Status strip */}
          <div className="lg:hidden flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400 px-1">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-white shrink-0" />
              <span>معالجة مؤقتة فقط — لا يُحفظ أي صوت على السيرفر</span>
            </span>
            <span className="font-semibold text-white">
              {engineStatusLabel}
            </span>
          </div>

          {/* Transient Notice / Error */}
          {noticeMessage && (
            <div className="rounded-xl border border-white/20 bg-[#0c0c0e] shadow-[0_14px_40px_rgba(0,0,0,0.95)] px-4 py-3 text-xs text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
              <span>{noticeMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/60 bg-red-950/90 shadow-[0_14px_40px_rgba(0,0,0,0.95)] px-4 py-3 text-sm text-red-100 flex items-center justify-between gap-3"
            >
              <span className="leading-relaxed break-words">{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-xs text-red-200 hover:text-white underline shrink-0 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* Alignment Workspace, Synchronized Editor & 13-Format Export Bundle */}
          <div className="flex flex-col gap-6">
            {/* Input Panel: 2-Column Responsive Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Column 1: Audio Dropzone, Bypass Compression Toggle & Local Preview */}
              <div className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#09090b] shadow-[0_14px_40px_rgba(0,0,0,0.95)] p-5 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <FileAudio className="w-4 h-4 text-white shrink-0" />
                    <span>ملف الصوت أو الفيديو</span>
                  </div>
                  <span className="text-xs text-neutral-400 font-mono">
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
                      ? 'border-white bg-white/10'
                      : audioFile
                        ? 'border-white/35 bg-[#0c0c0e]'
                        : 'border-white/15 bg-[#050507] hover:border-white/40 hover:bg-[#0c0c0e]'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
                    <Upload className="w-5 h-5" />
                  </div>

                  {audioFile ? (
                    <div className="flex flex-col items-center gap-1 max-w-full">
                      <span className="text-sm font-semibold text-white truncate max-w-[280px]" dir="auto">
                        {audioFile.name}
                      </span>
                      <div className="flex items-center gap-2 text-xs text-neutral-400 font-mono tabular-nums">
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
                      <span className="text-[11px] text-neutral-300 mt-1">
                        اضغط أو اسحب ملفاً آخر للاستبدال
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-sm font-semibold text-white">
                        اسحب الملف الصوتي هنا أو اضغط للاختيار
                      </span>
                      <span className="text-xs text-neutral-400 leading-relaxed max-w-xs">
                        يرسل ملفات MP3 / M4A / OGG / FLAC (حتى 18MB) بجودتها الأصلية مباشرة، ويحول الملفات الضخمة محلياً إلى 128kbps MP3
                      </span>
                    </div>
                  )}
                </div>

                {/* Bypass Audio Compression (Full Original Quality) Toggle */}
                <div className="rounded-xl border border-white/12 bg-[#050507] px-3.5 py-2.5 flex flex-col gap-1.5">
                  <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                    <span className="text-xs font-semibold text-white">
                      إرسال الملف بجودته وصيغته الكاملة (إلغاء الضغط)
                    </span>
                    <input
                      type="checkbox"
                      checked={bypassCompression}
                      onChange={(e) => setBypassCompression(e.target.checked)}
                      className="w-4 h-4 rounded border-white/25 bg-[#050507] accent-white cursor-pointer shrink-0"
                    />
                  </label>
                  {bypassCompression && (
                    <span className="text-[11px] text-neutral-400 leading-relaxed">
                      سيُرسل الملف الأصلي كما هو دون تحويل أو ضغط (الحد الأقصى للقطعة الواحدة 24 MB)
                    </span>
                  )}
                </div>

                {/* Compact Local Audio Preview Player */}
                {audioPreviewUrl && (
                  <div className="rounded-xl border border-white/12 bg-[#050507] px-3.5 py-2.5 flex items-center gap-3">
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
                      className="w-9 h-9 rounded-lg bg-white hover:bg-neutral-200 text-black flex items-center justify-center shrink-0 cursor-pointer shadow-[0_6px_24px_rgba(0,0,0,0.9)]"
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
                        className="w-full accent-white cursor-pointer"
                      />
                      <div
                        className="flex items-center justify-between text-[11px] font-mono tabular-nums text-neutral-400"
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
              <div className="lg:col-span-7 rounded-2xl border border-white/12 bg-[#09090b] shadow-[0_14px_40px_rgba(0,0,0,0.95)] p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <FileText className="w-4 h-4 text-white shrink-0" />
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
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#111113] hover:bg-white/10 border border-white/15 hover:border-white/30 text-xs font-medium text-white transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-white" />
                      <span>استيراد ملف نصي (.txt / .lrc / .srt)</span>
                    </button>

                    <button
                      type="button"
                      disabled={isOcrBusy}
                      onClick={() => ocrImportRef.current?.click()}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#111113] hover:bg-white/10 border border-white/15 hover:border-white/30 text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
                      title="استخراج الكلمات أو القصيدة من صورة أو لقطة شاشة"
                    >
                      {isOcrBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                      ) : (
                        <ScanText className="w-3.5 h-3.5 text-white" />
                      )}
                      <span>استخراج نص من صورة</span>
                    </button>
                  </div>
                </div>

                {/* Mode Toggle & Language Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#050507] border border-white/12">
                    <button
                      type="button"
                      onClick={() => setMode('align')}
                      className={`h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        mode === 'align'
                          ? 'bg-white text-black shadow-[0_6px_24px_rgba(0,0,0,0.9)]'
                          : 'bg-[#111113] text-neutral-300 border border-white/15 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      محاذاة مع نصك
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('transcribe')}
                      className={`h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        mode === 'transcribe'
                          ? 'bg-white text-black shadow-[0_6px_24px_rgba(0,0,0,0.9)]'
                          : 'bg-[#111113] text-neutral-300 border border-white/15 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      تفريغ تلقائي بدون نص
                    </button>
                  </div>

                  <label className="flex items-center gap-2 rounded-xl bg-[#050507] border border-white/15 px-3 h-11 text-xs text-neutral-300 shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
                    <Languages className="w-4 h-4 text-white shrink-0" />
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as SubLanguage)}
                      className="flex-1 bg-transparent text-xs sm:text-sm text-white focus:outline-none cursor-pointer"
                    >
                      <option value="auto" className="bg-[#050507] text-white">
                        تلقائي / ثنائي عربي-إنجليزي
                      </option>
                      <option value="ar" className="bg-[#050507] text-white">
                        العربية
                      </option>
                      <option value="en" className="bg-[#050507] text-white">
                        English
                      </option>
                      <option value="fr" className="bg-[#050507] text-white">
                        Français
                      </option>
                    </select>
                  </label>
                </div>

                {/* Clean 3-Tier Engine Quality Selector */}
                <div className="rounded-xl border border-white/12 bg-[#0c0c0e] p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Cpu className="w-3.5 h-3.5 text-white shrink-0" />
                      <span>دقة محرك التحليل الصوتي:</span>
                    </span>
                    <span className="text-[11px] text-neutral-400">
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
                              ? 'bg-white text-black border-white shadow-[0_6px_24px_rgba(0,0,0,0.9)]'
                              : 'bg-[#111113] text-white border-white/15 hover:bg-white/10 hover:border-white/30'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Smart Lyrics Diacritization & Line-by-Line Translation Bar */}
                <div className="rounded-xl border border-white/12 bg-[#0c0c0e] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={mode === 'transcribe' || Boolean(lyricsAssistBusy) || !lyrics.trim()}
                      onClick={() => void handleRunLyricsAssist('diacritize')}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-white/15 bg-[#111113] hover:bg-white hover:text-black disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      {lyricsAssistBusy === 'diacritize' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      <span>تشكيل النص</span>
                    </button>

                    <div className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#111113] p-0.5">
                      <select
                        value={translateTargetLang}
                        onChange={(e) =>
                          setTranslateTargetLang(e.target.value as LyricsTranslateLang)
                        }
                        aria-label="لغة ترجمة الأسطر"
                        className="h-7 rounded-md bg-[#050507] px-2 text-xs text-white focus:outline-none cursor-pointer"
                      >
                        <option value="ar">إلى العربية</option>
                        <option value="en">إلى English</option>
                        <option value="fr">إلى Français</option>
                      </select>
                      <button
                        type="button"
                        disabled={mode === 'transcribe' || Boolean(lyricsAssistBusy) || !lyrics.trim()}
                        onClick={() => void handleRunLyricsAssist('translate_lyrics')}
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-white/10 hover:bg-white hover:text-black disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer"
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
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-white/15 bg-[#111113] hover:bg-white/10 text-xs font-semibold text-neutral-200 transition-colors cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>تراجع</span>
                    </button>
                  )}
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
                  className={`w-full flex-1 min-h-[168px] rounded-xl border border-white/15 bg-[#050507] p-4 text-sm leading-relaxed text-white placeholder:text-neutral-500 shadow-[0_8px_24px_rgba(0,0,0,0.9)] focus:outline-none focus:border-white/50 resize-y ${
                    mode === 'transcribe' ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                />

                {/* Recent Browser-Only History Strip (text-only) */}
                {history.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pt-1 text-xs">
                    <span className="inline-flex items-center gap-1 text-neutral-400 shrink-0">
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
                        className="px-2.5 py-1 rounded-lg bg-[#111113] hover:bg-white/10 border border-white/15 hover:border-white/30 text-neutral-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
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
            <div className="rounded-2xl border border-white/12 bg-[#09090b] shadow-[0_14px_40px_rgba(0,0,0,0.95)] p-5 flex flex-col gap-4">
              {errorMessage && (
                <div
                  ref={errorAlertRef}
                  role="alert"
                  className="rounded-xl border border-red-500/60 bg-red-950/90 px-4 py-3 text-xs sm:text-sm text-red-100 flex items-center justify-between gap-3"
                >
                  <span className="leading-relaxed break-words">{errorMessage}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMessage(null)}
                    className="text-xs text-red-200 hover:text-white underline shrink-0 cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-bold text-white">
                    توليد التوقيت الدقيق وحزمة الترجمات
                  </span>
                  <span className="text-xs text-neutral-400">
                    ينتج 13 ملفاً قياسياً (Style 134 · Style 109 YouTube Roll-Up · Classic \kf · SRV3 · SRT · VTT · LRC · JSON) + ملف ZIP شامل
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isRunning && (
                    <button
                      type="button"
                      onClick={handleCancelAlignment}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-xl border border-red-500/60 bg-red-950/90 hover:bg-red-900 text-red-100 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>إيقاف</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isRunning || !audioFile}
                    onClick={() => void handleRunAlignment()}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-neutral-200 disabled:bg-[#111113] disabled:text-neutral-500 disabled:border disabled:border-white/10 text-black font-semibold text-sm shadow-[0_6px_24px_rgba(0,0,0,0.9)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {isRunning
                        ? 'جاري المعالجة والمحاذاة...'
                        : 'بدء المحاذاة وتوليد الترجمات'}
                    </span>
                  </button>
                </div>
              </div>

              {(isRunning || activeStep > 0) && (
                <div className="flex flex-col gap-3 pt-3 border-t border-white/12">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white font-medium">{progressMessage}</span>
                    <span className="font-mono tabular-nums text-neutral-400" dir="ltr">
                      {progressPercent}%
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-[#050507] border border-white/10 overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-300"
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
                              ? 'border-white/30 bg-white/10 text-white'
                              : isCurrent
                                ? 'border-white bg-white text-black font-semibold'
                                : 'border-white/10 bg-[#050507] text-neutral-500'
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
