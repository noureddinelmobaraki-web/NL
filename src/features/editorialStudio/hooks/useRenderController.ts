import { useCallback, useEffect, useRef, useState } from 'react';
import { PlaybackLockedRenderEngine, type PlaybackBridge } from '../engine/renderEngine';
import type {
  EditorialStudioConfig,
  HardwareProfile,
  RenderStatus,
  StudioLogEntry,
  TimedLine,
} from '../types/editorial.types';
import { buildPythonEditorialPayload } from '../utils/cloudRenderMapper';
import {
  cancelEditorialCloudJob,
  CloudRenderClientError,
  dispatchEditorialCloudJob,
  fetchEditorialCloudStatus,
  generateCloudJobId,
  getCloudStageArabicLabel,
  sanitizeCloudStageText,
  uploadEditorialCloudAsset,
} from '../utils/cloudRenderClient';
import { recordUniversalVaultItem } from '../../universalVault/universalVaultClient';

const CLOUD_JOB_STORAGE_KEY = 'nl_editorial_cloud_job_v1';
const CLOUD_POLL_INTERVAL_MS = 6000;
const CLOUD_RETRY_BACKOFF_MS = [6000, 10000, 15000, 20000] as const;
const CLOUD_NOT_FOUND_GRACE_MS = 180_000;
const CLOUD_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const CLOUD_SAFE_JOB_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;

export type CloudRenderPhase =
  | 'idle'
  | 'uploading'
  | 'queued'
  | 'rendering'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface CloudRenderJobState {
  jobId: string | null;
  state: CloudRenderPhase;
  progress: number;
  stageLabel: string;
  liveStageDetail: string | null;
  frame: number | null;
  totalFrames: number | null;
  currentFps: number | null;
  slices: number | null;
  githubRunId: string | null;
  isCancelling: boolean;
  isReconnecting: boolean;
  elapsedSec: number;
  downloadUrl: string | null;
  previewUrl: string | null;
  filename: string | null;
  sizeMb: number;
  previewSizeMb: number;
  hasLightweightPreview: boolean;
  error: string | null;
  adminDiagnostic: string | null;
  trialMode: boolean;
}

export interface StartCloudRenderParams {
  config: EditorialStudioConfig;
  lines: TimedLine[];
  audioFile: File | null;
  coverFile: File | null;
  customBgFile: File | null;
  customFrameFile: File | null;
  trialMode: boolean;
  user?: {
    id?: string | null;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null;
  isAdminUser?: boolean;
}

interface StoredCloudJobRef {
  jobId: string;
  startedAt: number;
  trialMode: boolean;
  songTitle?: string;
  completed?: boolean;
}

const INITIAL_CLOUD_JOB: CloudRenderJobState = {
  jobId: null,
  state: 'idle',
  progress: 0,
  stageLabel: '',
  liveStageDetail: null,
  frame: null,
  totalFrames: null,
  currentFps: null,
  slices: null,
  githubRunId: null,
  isCancelling: false,
  isReconnecting: false,
  elapsedSec: 0,
  downloadUrl: null,
  previewUrl: null,
  filename: null,
  sizeMb: 0,
  previewSizeMb: 0,
  hasLightweightPreview: false,
  error: null,
  adminDiagnostic: null,
  trialMode: false,
};

const INITIAL_RENDER_STATUS: RenderStatus = {
  phase: 'idle',
  progress: 0,
  currentTimeSec: 0,
  totalDurationSec: 0,
  renderedFrames: 0,
  measuredFps: 0,
  etaSec: null,
  activeCodec: '',
  activeFormat: 'mp4',
  outputWidth: 1920,
  outputHeight: 1080,
  message: 'جاهز للرندرة والتصدير بالجودة الكاملة.',
};

function makeLogEntry(level: StudioLogEntry['level'], message: string): StudioLogEntry {
  const now = new Date();
  const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ts,
    level,
    message,
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function readStoredCloudJob(): StoredCloudJobRef | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CLOUD_JOB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCloudJobRef>;
    if (
      !parsed?.jobId ||
      typeof parsed.jobId !== 'string' ||
      !CLOUD_SAFE_JOB_ID_RE.test(parsed.jobId) ||
      typeof parsed.startedAt !== 'number' ||
      !Number.isFinite(parsed.startedAt)
    ) {
      return null;
    }
    if (Date.now() - parsed.startedAt > CLOUD_MAX_AGE_MS) {
      localStorage.removeItem(CLOUD_JOB_STORAGE_KEY);
      return null;
    }
    return {
      jobId: parsed.jobId,
      startedAt: parsed.startedAt,
      trialMode: Boolean(parsed.trialMode),
      songTitle: typeof parsed.songTitle === 'string' ? parsed.songTitle : undefined,
      completed: Boolean(parsed.completed),
    };
  } catch {
    return null;
  }
}

function persistStoredCloudJob(ref: StoredCloudJobRef | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!ref) {
      localStorage.removeItem(CLOUD_JOB_STORAGE_KEY);
    } else {
      localStorage.setItem(CLOUD_JOB_STORAGE_KEY, JSON.stringify(ref));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function useRenderController() {
  const engineRef = useRef<PlaybackLockedRenderEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new PlaybackLockedRenderEngine();
  }

  const [status, setStatus] = useState<RenderStatus>(INITIAL_RENDER_STATUS);
  const [logs, setLogs] = useState<StudioLogEntry[]>(() => [
    makeLogEntry('info', 'تمت تهيئة محرك الرندرة بنجاح.'),
  ]);
  const [lastExport, setLastExport] = useState<{ filename: string; sizeMb: number; url: string } | null>(
    null,
  );
  const [cloudJob, setCloudJob] = useState<CloudRenderJobState>(INITIAL_CLOUD_JOB);

  const pollTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const pollListenersCleanupRef = useRef<(() => void) | null>(null);
  const activeRunEpochRef = useRef<number>(0);
  const activeCloudJobIdRef = useRef<string | null>(null);

  const appendLog = useCallback((level: StudioLogEntry['level'], message: string) => {
    setLogs((prev) => [...prev.slice(-199), makeLogEntry(level, message)]);
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const stopCloudTimers = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (pollAbortRef.current) {
      pollAbortRef.current.abort();
      pollAbortRef.current = null;
    }
    if (pollListenersCleanupRef.current) {
      pollListenersCleanupRef.current();
      pollListenersCleanupRef.current = null;
    }
  }, []);

  const beginPollingJob = useCallback(
    (meta: {
      jobId: string;
      startedAt: number;
      trialMode: boolean;
      epoch: number;
      songTitle?: string;
      user?: StartCloudRenderParams['user'];
      isAdminUser?: boolean;
      restoredCompleted?: boolean;
    }) => {
      stopCloudTimers();
      let consecutiveErrors = 0;
      let isPollInFlight = false;

      const isTabHidden = (): boolean =>
        typeof document !== 'undefined' && document.hidden === true;

      const scheduleNextPoll = (delayMs: number) => {
        if (activeRunEpochRef.current !== meta.epoch) return;
        if (pollTimerRef.current !== null) {
          window.clearTimeout(pollTimerRef.current);
          pollTimerRef.current = null;
        }
        // Pause active timeout polling while tab is backgrounded so suspended OS sockets never accumulate fake errors
        if (isTabHidden()) return;
        pollTimerRef.current = window.setTimeout(() => {
          pollTimerRef.current = null;
          void pollOnce();
        }, delayMs);
      };

      elapsedTimerRef.current = window.setInterval(() => {
        if (activeRunEpochRef.current !== meta.epoch) return;
        const sec = Math.max(0, Math.floor((Date.now() - meta.startedAt) / 1000));
        setCloudJob((prev) => (prev.jobId === meta.jobId ? { ...prev, elapsedSec: sec } : prev));
      }, 1000);

      const pollOnce = async () => {
        if (activeRunEpochRef.current !== meta.epoch) return;
        if (isTabHidden() || isPollInFlight) return;
        isPollInFlight = true;

        const ac = new AbortController();
        pollAbortRef.current = ac;

        try {
          const remote = await fetchEditorialCloudStatus(meta.jobId, ac.signal);
          isPollInFlight = false;
          if (activeRunEpochRef.current !== meta.epoch) return;
          consecutiveErrors = 0;

          const safeLiveStage = sanitizeCloudStageText(remote.stage);
          const safeRunId = meta.isAdminUser ? (remote.githubRunId ?? null) : null;

          if (remote.state === 'completed') {
            stopCloudTimers();
            // Keep completed result persisted in localStorage (24h) until user dismisses or starts a new render
            persistStoredCloudJob({
              jobId: meta.jobId,
              startedAt: meta.startedAt,
              trialMode: meta.trialMode,
              songTitle: meta.songTitle,
              completed: true,
            });
            activeCloudJobIdRef.current = null;
            setCloudJob((prev) => ({
              ...prev,
              state: 'completed',
              progress: 100,
              stageLabel: getCloudStageArabicLabel('completed', 100),
              liveStageDetail: null,
              frame: remote.frame ?? prev.frame,
              totalFrames: remote.totalFrames ?? prev.totalFrames,
              currentFps: remote.currentFps ?? prev.currentFps,
              slices: remote.slices ?? prev.slices,
              githubRunId: safeRunId ?? prev.githubRunId,
              isCancelling: false,
              isReconnecting: false,
              downloadUrl: remote.downloadUrl,
              previewUrl: remote.previewUrl,
              filename: remote.filename,
              sizeMb: remote.sizeMb,
              previewSizeMb: remote.previewSizeMb,
              hasLightweightPreview: remote.hasLightweightPreview,
              error: null,
              adminDiagnostic: null,
            }));
            if (!meta.restoredCompleted) {
              appendLog('success', 'اكتملت المعالجة السحابية وأصبح الفيديو جاهزاً للمعاينة والتنزيل.');
              void recordUniversalVaultItem({
                user: meta.user,
                id: meta.jobId,
                category: 'tools',
                tool: 'sub',
                title: meta.songTitle || (meta.trialMode ? 'معاينة سحابية (30ث)' : 'رندرة استوديو سحابية'),
                summary: `${remote.filename} · ${remote.sizeMb ? `${remote.sizeMb.toFixed(1)} MB` : 'MP4'}`,
                payload: {
                  cloudJobId: meta.jobId,
                  trialMode: meta.trialMode,
                  filename: remote.filename,
                  sizeMb: remote.sizeMb,
                  downloadUrl: remote.downloadUrl,
                },
              });
            }
            return;
          }

          if (remote.state === 'cancelled') {
            stopCloudTimers();
            persistStoredCloudJob(null);
            activeCloudJobIdRef.current = null;
            setCloudJob((prev) => ({
              ...prev,
              state: 'cancelled',
              progress: 0,
              stageLabel: getCloudStageArabicLabel('cancelled', 0),
              liveStageDetail: safeLiveStage,
              githubRunId: safeRunId ?? prev.githubRunId,
              isCancelling: false,
              isReconnecting: false,
              error: null,
              adminDiagnostic: null,
            }));
            appendLog('warn', 'تم إيقاف المعالجة السحابية.');
            return;
          }

          if (remote.state === 'failed') {
            stopCloudTimers();
            persistStoredCloudJob(null);
            activeCloudJobIdRef.current = null;
            setCloudJob((prev) => ({
              ...prev,
              state: 'failed',
              progress: remote.progress,
              stageLabel: getCloudStageArabicLabel('failed', remote.progress),
              liveStageDetail: null,
              frame: remote.frame ?? prev.frame,
              totalFrames: remote.totalFrames ?? prev.totalFrames,
              currentFps: remote.currentFps ?? prev.currentFps,
              slices: remote.slices ?? prev.slices,
              githubRunId: safeRunId ?? prev.githubRunId,
              isCancelling: false,
              isReconnecting: false,
              error: 'تعذّر إتمام الرندرة السحابية. يمكنك تعديل الإعدادات أو المحاولة مجدداً.',
              adminDiagnostic: meta.isAdminUser ? remote.error || 'Remote job marked failed' : null,
            }));
            appendLog('error', 'تعذّر إتمام الرندرة السحابية.');
            return;
          }

          const effectiveProgress = Math.max(20, remote.progress);
          setCloudJob((prev) => ({
            ...prev,
            state: remote.state,
            progress: effectiveProgress,
            stageLabel: getCloudStageArabicLabel(remote.state, effectiveProgress),
            liveStageDetail: safeLiveStage ?? prev.liveStageDetail,
            frame: remote.frame ?? prev.frame,
            totalFrames: remote.totalFrames ?? prev.totalFrames,
            currentFps: remote.currentFps ?? prev.currentFps,
            slices: remote.slices ?? prev.slices,
            githubRunId: safeRunId ?? prev.githubRunId,
            isReconnecting: false,
          }));

          scheduleNextPoll(CLOUD_POLL_INTERVAL_MS);
        } catch (err) {
          isPollInFlight = false;
          if (ac.signal.aborted || activeRunEpochRef.current !== meta.epoch) return;

          const isNotFound = err instanceof CloudRenderClientError && err.statusCode === 404;
          const pastNotFoundGrace = Date.now() - meta.startedAt > CLOUD_NOT_FOUND_GRACE_MS;

          // Only fail and clear localStorage on explicit 404 after the 180s grace period.
          // Never fail or clear localStorage on transient network/offline/background-tab errors!
          if (isNotFound && pastNotFoundGrace) {
            stopCloudTimers();
            persistStoredCloudJob(null);
            activeCloudJobIdRef.current = null;
            const userMsg = err.userMessage;
            const diag = err.adminDiagnostic;

            setCloudJob((prev) => ({
              ...prev,
              state: 'failed',
              stageLabel: getCloudStageArabicLabel('failed', prev.progress),
              isReconnecting: false,
              error: userMsg,
              adminDiagnostic: meta.isAdminUser ? diag : null,
            }));
            appendLog('error', userMsg);
            return;
          }

          consecutiveErrors += 1;
          setCloudJob((prev) =>
            prev.jobId === meta.jobId &&
            (prev.state === 'queued' || prev.state === 'rendering' || prev.state === 'uploading')
              ? { ...prev, isReconnecting: true }
              : prev,
          );

          const backoffIdx = Math.min(consecutiveErrors - 1, CLOUD_RETRY_BACKOFF_MS.length - 1);
          scheduleNextPoll(CLOUD_RETRY_BACKOFF_MS[backoffIdx]);
        }
      };

      // Instant re-sync when returning to the tab, focusing the window, or regaining network connectivity
      const handleWakeOrVisibility = () => {
        if (activeRunEpochRef.current !== meta.epoch) return;
        if (isTabHidden()) {
          if (pollTimerRef.current !== null) {
            window.clearTimeout(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          return;
        }
        consecutiveErrors = 0;
        if (pollTimerRef.current !== null) {
          window.clearTimeout(pollTimerRef.current);
          pollTimerRef.current = null;
        }
        void pollOnce();
      };

      if (typeof document !== 'undefined' && typeof window !== 'undefined') {
        document.addEventListener('visibilitychange', handleWakeOrVisibility);
        window.addEventListener('focus', handleWakeOrVisibility);
        window.addEventListener('online', handleWakeOrVisibility);
        pollListenersCleanupRef.current = () => {
          document.removeEventListener('visibilitychange', handleWakeOrVisibility);
          window.removeEventListener('focus', handleWakeOrVisibility);
          window.removeEventListener('online', handleWakeOrVisibility);
        };
      }

      if (meta.restoredCompleted) {
        void pollOnce();
      } else {
        scheduleNextPoll(2500);
      }
    },
    [appendLog, stopCloudTimers],
  );

  // Resume active or recently completed (24h) cloud render job across page reloads
  useEffect(() => {
    const stored = readStoredCloudJob();
    if (!stored) return;
    const epoch = ++activeRunEpochRef.current;
    activeCloudJobIdRef.current = stored.completed ? null : stored.jobId;
    const elapsedSec = Math.max(0, Math.floor((Date.now() - stored.startedAt) / 1000));
    setCloudJob({
      ...INITIAL_CLOUD_JOB,
      jobId: stored.jobId,
      state: stored.completed ? 'rendering' : 'queued',
      progress: stored.completed ? 99 : 20,
      stageLabel: stored.completed
        ? 'جارٍ استعادة معاينة الفيديو الجاهز...'
        : getCloudStageArabicLabel('queued', 20),
      slices: stored.trialMode ? 1 : null,
      elapsedSec,
      trialMode: stored.trialMode,
    });
    beginPollingJob({
      jobId: stored.jobId,
      startedAt: stored.startedAt,
      trialMode: stored.trialMode,
      epoch,
      songTitle: stored.songTitle,
      restoredCompleted: stored.completed,
    });

    return () => {
      stopCloudTimers();
    };
  }, [beginPollingJob, stopCloudTimers]);

  const startCloudRender = useCallback(
    async (params: StartCloudRenderParams) => {
      if (!params.lines.length) {
        setCloudJob({
          ...INITIAL_CLOUD_JOB,
          state: 'failed',
          error: 'يرجى إضافة كلمات الأغنية أو مزامنة التوقيت أولاً قبل بدء الرندرة السحابية.',
        });
        return;
      }

      const epoch = ++activeRunEpochRef.current;
      stopCloudTimers();

      const jobId = generateCloudJobId();
      activeCloudJobIdRef.current = jobId;
      const startedAt = Date.now();
      const trialMode = Boolean(params.trialMode);
      const plannedSlices = trialMode ? 1 : null;
      const songTitle = params.config.cover.songTitleBelow?.trim() || undefined;

      setCloudJob({
        ...INITIAL_CLOUD_JOB,
        jobId,
        state: 'uploading',
        progress: 5,
        stageLabel: 'تجهيز الملفات',
        slices: plannedSlices,
        elapsedSec: 0,
        trialMode,
      });

      appendLog(
        'info',
        trialMode
          ? 'بدء تجهيز المعاينة السحابية السريعة (30 ثانية)...'
          : 'بدء تجهيز الرندرة السحابية بجودة الاستوديو...',
      );

      elapsedTimerRef.current = window.setInterval(() => {
        if (activeRunEpochRef.current !== epoch) return;
        setCloudJob((prev) =>
          prev.jobId === jobId
            ? { ...prev, elapsedSec: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) }
            : prev,
        );
      }, 1000);

      try {
        const uploadedUrls: {
          audioUrl?: string;
          coverUrl?: string;
          customBgUrl?: string;
          customFrameUrl?: string;
        } = {};

        const tasks: Array<{
          kind: 'audio' | 'cover' | 'bg' | 'frame';
          file: File;
          apply: (url: string) => void;
        }> = [];

        if (params.audioFile) {
          tasks.push({
            kind: 'audio',
            file: params.audioFile,
            apply: (url) => {
              uploadedUrls.audioUrl = url;
            },
          });
        }
        if (params.coverFile) {
          tasks.push({
            kind: 'cover',
            file: params.coverFile,
            apply: (url) => {
              uploadedUrls.coverUrl = url;
            },
          });
        }
        if (params.customBgFile) {
          tasks.push({
            kind: 'bg',
            file: params.customBgFile,
            apply: (url) => {
              uploadedUrls.customBgUrl = url;
            },
          });
        }
        if (params.customFrameFile && params.config.cover.frameId === 'custom_png') {
          tasks.push({
            kind: 'frame',
            file: params.customFrameFile,
            apply: (url) => {
              uploadedUrls.customFrameUrl = url;
            },
          });
        }

        for (let i = 0; i < tasks.length; i++) {
          if (activeRunEpochRef.current !== epoch) return;
          const item = tasks[i];
          const url = await uploadEditorialCloudAsset(jobId, item.kind, item.file);
          item.apply(url);
          const pct = Math.round(5 + ((i + 1) / Math.max(1, tasks.length)) * 13);
          setCloudJob((prev) =>
            prev.jobId === jobId ? { ...prev, progress: pct, stageLabel: 'تجهيز الملفات' } : prev,
          );
        }

        if (activeRunEpochRef.current !== epoch) return;

        const payload = buildPythonEditorialPayload(params.config, params.lines, uploadedUrls, {
          jobId,
          trialMode,
          trialDurationSec: trialMode ? params.config.exportConfig.trialDurationSec || 30 : 0,
        });

        const dispatchRes = await dispatchEditorialCloudJob({
          jobId,
          slices: trialMode ? 1 : 'auto',
          payload,
        });

        if (activeRunEpochRef.current !== epoch) return;

        persistStoredCloudJob({ jobId, startedAt, trialMode, songTitle });
        setCloudJob((prev) => ({
          ...prev,
          state: 'queued',
          progress: 20,
          stageLabel: 'تجهيز الملفات',
          slices: dispatchRes.slices ?? prev.slices,
        }));

        appendLog('success', 'تم إرسال المشروع إلى محرك المعالجة السحابية بنجاح.');

        beginPollingJob({
          jobId,
          startedAt,
          trialMode,
          epoch,
          songTitle,
          user: params.user,
          isAdminUser: params.isAdminUser,
        });
      } catch (err) {
        if (activeRunEpochRef.current !== epoch) return;
        stopCloudTimers();
        persistStoredCloudJob(null);

        const userMsg =
          err instanceof CloudRenderClientError
            ? err.userMessage
            : 'تعذّر بدء المعالجة السحابية. يرجى المحاولة مجدداً.';
        const diag =
          err instanceof CloudRenderClientError
            ? err.adminDiagnostic
            : err instanceof Error
              ? err.message
              : String(err);

        setCloudJob((prev) => ({
          ...prev,
          state: 'failed',
          stageLabel: getCloudStageArabicLabel('failed', prev.progress),
          error: userMsg,
          adminDiagnostic: params.isAdminUser ? diag : null,
        }));
        appendLog('error', userMsg);
      }
    },
    [appendLog, beginPollingJob, stopCloudTimers],
  );

  const resetCloudJob = useCallback(() => {
    activeRunEpochRef.current += 1;
    activeCloudJobIdRef.current = null;
    stopCloudTimers();
    persistStoredCloudJob(null);
    setCloudJob(INITIAL_CLOUD_JOB);
  }, [stopCloudTimers]);

  const cancelCloudRender = useCallback(async () => {
    const targetJobId = activeCloudJobIdRef.current;
    activeRunEpochRef.current += 1;
    stopCloudTimers();

    setCloudJob((prev) => ({
      ...prev,
      isCancelling: true,
    }));

    if (targetJobId) {
      try {
        await cancelEditorialCloudJob(targetJobId);
      } catch {
        // Even if the remote cancel call failed transiently, proceed to clean local state
      }
    }

    stopCloudTimers();
    persistStoredCloudJob(null);
    activeCloudJobIdRef.current = null;
    setCloudJob((prev) => ({
      ...prev,
      state: 'cancelled',
      progress: 0,
      stageLabel: getCloudStageArabicLabel('cancelled', 0),
      liveStageDetail: null,
      isCancelling: false,
      error: null,
    }));
    appendLog('warn', 'تم إيقاف المعالجة السحابية بنجاح.');
  }, [appendLog, stopCloudTimers]);

  const startRender = useCallback(
    async (
      config: EditorialStudioConfig,
      hw: HardwareProfile | null,
      playback: PlaybackBridge,
      renderFrameAt: (
        ctx: CanvasRenderingContext2D,
        canvas: HTMLCanvasElement,
        timeSec: number,
        width: number,
        height: number,
      ) => void,
      overrideTrialMode?: boolean,
    ) => {
      const engine = engineRef.current;
      if (!engine || engine.isActive()) return;

      const effectiveHw: HardwareProfile = hw ?? {
        cpuCores: 4,
        deviceMemoryGb: null,
        gpuVendor: 'Browser',
        gpuRenderer: 'Default',
        hasWebGL2: false,
        hasWebGL1: true,
        maxTextureSize: 4096,
        hasWebCodecsVideo: false,
        hasWebCodecsAudio: false,
        supportsHardwareH264: false,
        supportedMp4Mime: null,
        supportedWebmMime: 'video/webm;codecs=vp9,opus',
        recommendedPipeline: 'mediarecorder-webm',
        tier: 'medium',
        maxSafeResolution: { width: 1920, height: 1080 },
        browserSummary: 'Browser',
      };

      const effectiveConfig: EditorialStudioConfig =
        overrideTrialMode === undefined
          ? config
          : {
              ...config,
              exportConfig: {
                ...config.exportConfig,
                trialMode: overrideTrialMode,
              },
            };

      try {
        const result = await engine.startRender(effectiveConfig, effectiveHw, playback, {
          renderFrameAt,
          onStatus: (next) => setStatus(next),
          onLog: appendLog,
        });
        if (result) {
          triggerBlobDownload(result.blob, result.filename);
          const url = URL.createObjectURL(result.blob);
          setLastExport((prev) => {
            if (prev?.url) URL.revokeObjectURL(prev.url);
            return {
              filename: result.filename,
              sizeMb: Number((result.blob.size / (1024 * 1024)).toFixed(2)),
              url,
            };
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendLog('error', `تعذّرت الرندرة: ${msg}`);
        setStatus((prev) => ({
          ...prev,
          phase: msg.includes('المرجو تشغيل الفيديو') ? 'paused_waiting_playback' : 'error',
          message: msg,
          errorDetail: msg,
        }));
      }
    },
    [appendLog],
  );

  const resumeRender = useCallback(
    async (playback: PlaybackBridge) => {
      const engine = engineRef.current;
      if (!engine) return;
      try {
        await engine.resumePlaybackAndRender(playback);
      } catch (err) {
        appendLog('error', `تعذّر استئناف التشغيل: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [appendLog],
  );

  const cancelRender = useCallback(() => {
    engineRef.current?.cancel();
    appendLog('warn', 'تم طلب إيقاف الرندرة.');
  }, [appendLog]);

  return {
    status,
    logs,
    lastExport,
    appendLog,
    clearLogs,
    startRender,
    resumeRender,
    cancelRender,
    isRendering:
      status.phase === 'preparing' ||
      status.phase === 'recording' ||
      status.phase === 'paused_waiting_playback' ||
      status.phase === 'finalizing',
    cloudJob,
    isCloudBusy:
      cloudJob.state === 'uploading' ||
      cloudJob.state === 'queued' ||
      cloudJob.state === 'rendering',
    startCloudRender,
    cancelCloudRender,
    resetCloudJob,
  };
}
