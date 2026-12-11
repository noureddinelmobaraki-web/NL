import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdmin } from '../../../config/admin';
import {
  createZeroGpuBatchQueue,
  DEFAULT_ZEROGPU_MAX_CONCURRENT,
  formatZeroGpuStageAr,
} from '../../shared/zeroGpuBatchQueue';
import { getAiMusicModelById } from '../constants/aiMusicModels';
import {
  runAiMusicJobWithStream,
  type StartAiMusicJobParams,
} from '../services/aiMusicClient';
import { archiveAiMusicJobToVault } from '../services/aiMusicVaultClient';
import type { AiMusicJob } from '../types/aiMusic.types';

export interface BatchAiMusicJobRequest {
  params: StartAiMusicJobParams;
  initialRouteKey?: string | null;
  initialRouteLabel?: string | null;
  initialSpaceId?: string | null;
}

export function useAiMusicQueue(
  user?: { id?: string; email?: string | null } | null,
) {
  const [jobs, setJobs] = useState<AiMusicJob[]>([]);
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

  const scheduleMusicJob = useCallback(
    (
      localId: string,
      params: StartAiMusicJobParams,
      newJob: AiMusicJob,
      suppressGlobalBanner = false,
    ): Promise<void> => {
      const spec = getAiMusicModelById(params.modelId);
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
          return await runAiMusicJobWithStream({
            ...isolatedParams,
            signal,
            onHeartbeat: emitHeartbeat,
          });
        },
        onComplete: (pollRes) => {
          if (pollRes.status === 'completed' && pollRes.audioUrl) {
            const completedJob: AiMusicJob = {
              ...newJob,
              jobToken: pollRes.jobToken ?? newJob.jobToken,
              status: 'completed',
              statusMessageAr:
                spec.id === 'bs_roformer_sep'
                  ? 'اكتمل فصل الغناء عن الموسيقى بدقة استوديو'
                  : 'اكتمل تأليف وتوليد الأغنية بنجاح',
              audioUrl: pollRes.audioUrl,
              secondaryAudioUrl: pollRes.secondaryAudioUrl || null,
              allAudioUrls:
                pollRes.allAudioUrls.length > 0
                  ? pollRes.allAudioUrls
                  : [pollRes.audioUrl],
              finishedAt: Date.now(),
              routeKey: pollRes.routeKey ?? newJob.routeKey ?? null,
              routeLabel: pollRes.routeLabel ?? newJob.routeLabel ?? null,
              spaceId:
                pollRes.spaceId ??
                pollRes.diagnostics?.spaceId ??
                newJob.spaceId ??
                null,
              diagnostics: pollRes.diagnostics || pollRes.adminDiagnostics,
            };

            setJobs((prev) =>
              prev.map((j) => (j.id === localId ? completedJob : j)),
            );
            if (!suppressGlobalBanner) {
              setActiveJobId(localId);
            }
            void archiveAiMusicJobToVault(completedJob, user);
            return;
          }

          const msg =
            pollRes.message ||
            'تعذر إتمام التوليد الموسيقي بهذا المحرك، جرب محركاً آخر من القائمة.';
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
            diagnostics?: AiMusicJob['diagnostics'];
            adminDiagnostics?: AiMusicJob['diagnostics'];
          };
          if (e?.name === 'AbortError') return;
          const msg =
            e?.message ||
            'تعذر بدء التوليد الموسيقي، يرجى اختيار محرك آخر والمحاولة مجدداً.';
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
      });

      return promise.then(
        () => undefined,
        () => undefined,
      );
    },
    [user],
  );

  const enqueueMusicJob = useCallback(
    async (
      params: StartAiMusicJobParams,
      routeHints?: {
        initialRouteKey?: string | null;
        initialRouteLabel?: string | null;
        initialSpaceId?: string | null;
      },
    ) => {
      setErrorBanner(null);
      const spec = getAiMusicModelById(params.modelId);
      const localId = `aimusic_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const newJob: AiMusicJob = {
        id: localId,
        jobToken: null,
        modelId: params.modelId,
        modelTitleAr: spec.titleAr,
        mode: spec.mode,
        stylePrompt: params.stylePrompt,
        lyrics: params.lyrics || '',
        durationSec: params.durationSec ?? spec.defaultDurationSec,
        bpm: params.bpm ?? 110,
        musicalKey: params.musicalKey || 'C Minor',
        status: 'starting',
        statusMessageAr: formatZeroGpuStageAr('connecting', 0),
        audioUrl: null,
        secondaryAudioUrl: null,
        allAudioUrls: [],
        createdAt: Date.now(),
        finishedAt: null,
        routeKey: routeHints?.initialRouteKey ?? null,
        routeLabel: routeHints?.initialRouteLabel ?? null,
        spaceId: routeHints?.initialSpaceId ?? null,
      };

      setJobs((prev) => [newJob, ...prev]);
      setActiveJobId(localId);
      await scheduleMusicJob(localId, params, newJob, false);
    },
    [scheduleMusicJob],
  );

  const enqueueMultiMusicJobs = useCallback(
    async (
      requests: BatchAiMusicJobRequest[],
      maxConcurrency = DEFAULT_ZEROGPU_MAX_CONCURRENT,
    ) => {
      if (requests.length === 0) return;
      setErrorBanner(null);
      batchQueueRef.current.setMaxConcurrent(maxConcurrency);

      const prepared = requests.map((req, idx) => {
        const spec = getAiMusicModelById(req.params.modelId);
        const localId = `aimusic_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        const newJob: AiMusicJob = {
          id: localId,
          jobToken: null,
          modelId: req.params.modelId,
          modelTitleAr: spec.titleAr,
          mode: spec.mode,
          stylePrompt: req.params.stylePrompt,
          lyrics: req.params.lyrics || '',
          durationSec: req.params.durationSec ?? spec.defaultDurationSec,
          bpm: req.params.bpm ?? 110,
          musicalKey: req.params.musicalKey || 'C Minor',
          status: 'starting',
          statusMessageAr: formatZeroGpuStageAr('queued', 0, undefined, idx + 1),
          audioUrl: null,
          secondaryAudioUrl: null,
          allAudioUrls: [],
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
          scheduleMusicJob(item.localId, item.params, item.newJob, true),
        ),
      );
    },
    [scheduleMusicJob],
  );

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
    enqueueMusicJob,
    enqueueMultiMusicJobs,
    removeJob,
  };
}
