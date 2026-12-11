import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdmin } from '../../../config/admin';
import {
  createZeroGpuBatchQueue,
  DEFAULT_ZEROGPU_MAX_CONCURRENT,
  formatZeroGpuStageAr,
} from '../../shared/zeroGpuBatchQueue';
import { getAiVideoModelById } from '../constants/aiVideoModels';
import {
  runAiVideoJobWithStream,
  type StartAiVideoJobParams,
} from '../services/aiVideoClient';
import { archiveAiVideoJobToVault } from '../services/aiVideoVaultClient';
import type { AiVideoJobItem } from '../types/aiVideo.types';

export interface BatchAiVideoJobRequest {
  params: StartAiVideoJobParams;
  thumbnailPreviewUrl?: string | null;
  initialRouteKey?: string | null;
  initialRouteLabel?: string | null;
  initialSpaceId?: string | null;
}

export function useAiVideoQueue(user?: { id?: string; email?: string | null } | null) {
  const [jobs, setJobs] = useState<AiVideoJobItem[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const batchQueueRef = useRef(
    createZeroGpuBatchQueue({ maxConcurrent: DEFAULT_ZEROGPU_MAX_CONCURRENT }),
  );

  useEffect(() => {
    const queue = batchQueueRef.current;
    return () => {
      queue.cancelAll();
    };
  }, []);

  const scheduleVideoJob = useCallback(
    (
      localId: string,
      params: StartAiVideoJobParams,
      newJob: AiVideoJobItem,
      suppressGlobalBanner = false,
    ): Promise<void> => {
      const adminEmail = isAdmin(user?.email) ? user?.email : null;
      const adminTempHfKey = isAdmin(user?.email) ? params.adminTempHfKey ?? null : null;

      const { promise } = batchQueueRef.current.enqueue({
        id: localId,
        modelId: params.modelId,
        params: {
          ...params,
          adminEmail,
          adminTempHfKey,
        },
        onQueued: (position) => {
          setJobs((prev) =>
            prev.map((j) =>
              j.id === localId && j.status === 'starting'
                ? {
                    ...j,
                    statusMessageAr: formatZeroGpuStageAr('queued', 0, undefined, position),
                  }
                : j,
            ),
          );
        },
        onStart: () => {
          setJobs((prev) =>
            prev.map((j) =>
              j.id === localId
                ? {
                    ...j,
                    status: 'polling',
                    statusMessageAr: formatZeroGpuStageAr('connecting', 0),
                  }
                : j,
            ),
          );
        },
        onHeartbeat: (elapsedMs, stage, tokenSlot) => {
          setJobs((prev) =>
            prev.map((j) =>
              j.id === localId && (j.status === 'starting' || j.status === 'polling')
                ? {
                    ...j,
                    status: 'polling',
                    statusMessageAr: formatZeroGpuStageAr(stage, elapsedMs, tokenSlot),
                  }
                : j,
            ),
          );
        },
        run: async ({ params: isolatedParams, signal, emitHeartbeat }) => {
          return await runAiVideoJobWithStream({
            ...isolatedParams,
            signal,
            onHeartbeat: emitHeartbeat,
          });
        },
        onComplete: (pollRes) => {
          if (pollRes.status === 'completed' && pollRes.videoUrl) {
            const clampSuffix = pollRes.appliedClamp
              ? ` (${pollRes.appliedClamp.width}×${pollRes.appliedClamp.height} · ${pollRes.appliedClamp.duration}s)`
              : '';
            const completedJob: AiVideoJobItem = {
              ...newJob,
              jobToken: pollRes.jobToken ?? newJob.jobToken,
              status: 'completed',
              statusMessageAr: `اكتمل توليد الفيديو بنجاح${clampSuffix}`,
              videoUrl: pollRes.videoUrl,
              finishedAt: Date.now(),
              routeKey: pollRes.routeKey ?? newJob.routeKey ?? null,
              routeLabel: pollRes.routeLabel ?? newJob.routeLabel ?? null,
              spaceId:
                pollRes.spaceId ??
                pollRes.diagnostics?.spaceId ??
                newJob.spaceId ??
                null,
              appliedClamp: pollRes.appliedClamp ?? null,
              diagnostics: pollRes.diagnostics || pollRes.adminDiagnostics,
            };

            setJobs((prev) =>
              prev.map((j) => (j.id === localId ? completedJob : j)),
            );
            if (!suppressGlobalBanner) {
              setActiveJobId(localId);
            }
            void archiveAiVideoJobToVault(completedJob, user);
            return;
          }

          const msg =
            pollRes.message ||
            'تعذر إتمام رندرة الفيديو بهذا المحرك حالياً، يرجى تجربة محرك بديل من القائمة.';
          setJobs((prev) =>
            prev.map((j) =>
              j.id === localId
                ? {
                    ...j,
                    status: 'failed',
                    statusMessageAr: msg,
                    finishedAt: Date.now(),
                    routeKey: pollRes.routeKey ?? j.routeKey,
                    routeLabel: pollRes.routeLabel ?? j.routeLabel,
                    spaceId: pollRes.spaceId ?? j.spaceId,
                    appliedClamp: pollRes.appliedClamp ?? j.appliedClamp,
                    diagnostics:
                      pollRes.diagnostics || pollRes.adminDiagnostics || j.diagnostics,
                  }
                : j,
            ),
          );
          if (!suppressGlobalBanner) {
            setErrorBanner(msg);
          }
        },
        onError: (err: unknown) => {
          const e = err as {
            name?: string;
            message?: string;
            routeKey?: string | null;
            routeLabel?: string | null;
            spaceId?: string | null;
            diagnostics?: AiVideoJobItem['diagnostics'];
            adminDiagnostics?: AiVideoJobItem['diagnostics'];
          };
          if (e?.name === 'AbortError') return;
          const msg =
            e?.message || 'تعذر بدء توليد الفيديو، يرجى اختيار محرك آخر والمحاولة مجدداً.';
          setJobs((prev) =>
            prev.map((j) =>
              j.id === localId
                ? {
                    ...j,
                    status: 'failed',
                    statusMessageAr: msg,
                    finishedAt: Date.now(),
                    routeKey: e?.routeKey ?? j.routeKey,
                    routeLabel: e?.routeLabel ?? j.routeLabel,
                    spaceId: e?.spaceId ?? e?.diagnostics?.spaceId ?? j.spaceId,
                    diagnostics:
                      e?.diagnostics || e?.adminDiagnostics || j.diagnostics,
                  }
                : j,
            ),
          );
          if (!suppressGlobalBanner) {
            setErrorBanner(msg);
          }
        },
        onCancel: () => {
          setJobs((prev) =>
            prev.map((j) =>
              j.id === localId && (j.status === 'starting' || j.status === 'polling')
                ? {
                    ...j,
                    status: 'failed',
                    statusMessageAr: 'تم إلغاء المهمة.',
                    finishedAt: Date.now(),
                  }
                : j,
            ),
          );
        },
      });

      return promise.then(
        () => undefined,
        () => undefined,
      );
    },
    [user],
  );

  const enqueueVideoJob = useCallback(
    async (
      params: StartAiVideoJobParams,
      thumbnailPreviewUrl?: string | null,
      routeHints?: {
        initialRouteKey?: string | null;
        initialRouteLabel?: string | null;
        initialSpaceId?: string | null;
      },
    ) => {
      setErrorBanner(null);
      const spec = getAiVideoModelById(params.modelId);
      const localId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const newJob: AiVideoJobItem = {
        id: localId,
        jobToken: null,
        modelId: params.modelId,
        modelTitleAr: spec.titleAr,
        mode: params.mode,
        prompt: params.prompt,
        negativePrompt: params.negativePrompt || '',
        aspectRatio: params.aspectRatio || '16:9',
        durationSec: params.durationSec ?? spec.defaultDurationSec,
        steps: params.steps ?? spec.defaultSteps,
        syncAudio: params.syncAudio ?? spec.syncAudio,
        status: 'starting',
        statusMessageAr: formatZeroGpuStageAr('connecting', 0),
        videoUrl: null,
        thumbnailUrl: thumbnailPreviewUrl || null,
        createdAt: Date.now(),
        finishedAt: null,
        routeKey: routeHints?.initialRouteKey ?? null,
        routeLabel: routeHints?.initialRouteLabel ?? null,
        spaceId: routeHints?.initialSpaceId ?? null,
      };

      setJobs((prev) => [newJob, ...prev]);
      setActiveJobId(localId);
      await scheduleVideoJob(localId, params, newJob, false);
    },
    [scheduleVideoJob],
  );

  const enqueueMultiVideoJobs = useCallback(
    async (
      requests: BatchAiVideoJobRequest[],
      maxConcurrency = DEFAULT_ZEROGPU_MAX_CONCURRENT,
    ) => {
      if (requests.length === 0) return;
      setErrorBanner(null);
      batchQueueRef.current.setMaxConcurrent(maxConcurrency);

      const prepared = requests.map((req, idx) => {
        const spec = getAiVideoModelById(req.params.modelId);
        const localId = `vid_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        const newJob: AiVideoJobItem = {
          id: localId,
          jobToken: null,
          modelId: req.params.modelId,
          modelTitleAr: spec.titleAr,
          mode: req.params.mode,
          prompt: req.params.prompt,
          negativePrompt: req.params.negativePrompt || '',
          aspectRatio: req.params.aspectRatio || '16:9',
          durationSec: req.params.durationSec ?? spec.defaultDurationSec,
          steps: req.params.steps ?? spec.defaultSteps,
          syncAudio: req.params.syncAudio ?? spec.syncAudio,
          status: 'starting',
          statusMessageAr: formatZeroGpuStageAr('queued', 0, undefined, idx + 1),
          videoUrl: null,
          thumbnailUrl: req.thumbnailPreviewUrl || null,
          createdAt: Date.now() + idx,
          finishedAt: null,
          routeKey: req.initialRouteKey ?? null,
          routeLabel: req.initialRouteLabel ?? null,
          spaceId: req.initialSpaceId ?? null,
        };
        return { localId, params: req.params, newJob };
      });

      setJobs((prev) => [...prepared.map((p) => p.newJob), ...prev]);
      setActiveJobId(prepared[0].localId);

      await Promise.allSettled(
        prepared.map((item) =>
          scheduleVideoJob(item.localId, item.params, item.newJob, true),
        ),
      );
    },
    [scheduleVideoJob],
  );

  const cancelJob = useCallback((jobId: string) => {
    batchQueueRef.current.cancel(jobId);
  }, []);

  const removeJob = useCallback(
    (jobId: string) => {
      batchQueueRef.current.cancel(jobId);
      setJobs((prev) => {
        const next = prev.filter((j) => j.id !== jobId);
        if (activeJobId === jobId) {
          setActiveJobId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeJobId],
  );

  const activeJob =
    jobs.find((j) => j.id === activeJobId) ??
    jobs.find((j) => j.status === 'completed') ??
    jobs[0] ??
    null;

  return {
    jobs,
    activeJob,
    activeJobId,
    setActiveJobId,
    errorBanner,
    setErrorBanner,
    enqueueVideoJob,
    enqueueMultiVideoJobs,
    cancelJob,
    removeJob,
  };
}
