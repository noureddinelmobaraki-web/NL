import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdmin } from '../../../config/admin';
import { getAiVideoModelById } from '../constants/aiVideoModels';
import {
  pollAiVideoJob,
  startAiVideoJob,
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

  const pollTimersRef = useRef<Map<string, number>>(new Map());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    const timers = pollTimersRef.current;
    const controllers = abortControllersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
      for (const ctrl of controllers.values()) {
        ctrl.abort();
      }
      controllers.clear();
    };
  }, []);

  const runSingleVideoJob = useCallback(
    async (
      localId: string,
      params: StartAiVideoJobParams,
      newJob: AiVideoJobItem,
      suppressGlobalBanner = false,
    ) => {
      const adminEmail = isAdmin(user?.email) ? user?.email : null;
      const adminTempHfKey = isAdmin(user?.email) ? params.adminTempHfKey ?? null : null;

      const controller = new AbortController();
      abortControllersRef.current.set(localId, controller);

      try {
        const startRes = await startAiVideoJob({
          ...params,
          adminEmail,
          adminTempHfKey,
          signal: controller.signal,
        });

        const resolvedRouteKey = startRes.routeKey ?? newJob.routeKey ?? null;
        const resolvedRouteLabel = startRes.routeLabel ?? newJob.routeLabel ?? null;
        const resolvedSpaceId =
          startRes.spaceId ?? startRes.diagnostics?.spaceId ?? newJob.spaceId ?? null;

        setJobs((prev) =>
          prev.map((j) =>
            j.id === localId
              ? {
                  ...j,
                  jobToken: startRes.jobToken,
                  status: 'polling',
                  statusMessageAr:
                    'جاري رندرة إطارات الفيديو السينمائية والمزامنة الصوتية...',
                  routeKey: resolvedRouteKey,
                  routeLabel: resolvedRouteLabel,
                  spaceId: resolvedSpaceId,
                  diagnostics: startRes.diagnostics || startRes.adminDiagnostics,
                }
              : j,
          ),
        );

        const startedAt = Date.now();
        const maxWaitMs = 240_000;
        let activeJobToken = startRes.jobToken;

        await new Promise<void>((resolveJob) => {
          const pollOnce = async () => {
            if (controller.signal.aborted) {
              resolveJob();
              return;
            }
            if (Date.now() - startedAt > maxWaitMs) {
              setJobs((prev) =>
                prev.map((j) =>
                  j.id === localId
                    ? {
                        ...j,
                        status: 'failed',
                        statusMessageAr:
                          'استغرقت الرندرة وقتاً أطول من المعتاد، جرب محركاً أسرع مثل MiniMax H3 Turbo أو pi-H3.',
                        finishedAt: Date.now(),
                      }
                    : j,
                ),
              );
              resolveJob();
              return;
            }

            try {
              const pollRes = await pollAiVideoJob(
                activeJobToken,
                controller.signal,
                adminEmail,
                null,
                adminTempHfKey,
              );

              if (pollRes.jobToken && pollRes.jobToken !== activeJobToken) {
                activeJobToken = pollRes.jobToken;
                setJobs((prev) =>
                  prev.map((j) =>
                    j.id === localId
                      ? {
                          ...j,
                          jobToken: activeJobToken,
                          diagnostics:
                            pollRes.diagnostics ||
                            pollRes.adminDiagnostics ||
                            j.diagnostics,
                        }
                      : j,
                  ),
                );
              }

              if (
                (pollRes.status === 'completed' || (pollRes.status as string) === 'complete') &&
                pollRes.videoUrl
              ) {
                const completedJob: AiVideoJobItem = {
                  ...newJob,
                  jobToken: activeJobToken,
                  status: 'completed',
                  statusMessageAr: 'اكتمل توليد الفيديو بنجاح',
                  videoUrl: pollRes.videoUrl,
                  finishedAt: Date.now(),
                  routeKey: pollRes.routeKey ?? resolvedRouteKey,
                  routeLabel: pollRes.routeLabel ?? resolvedRouteLabel,
                  spaceId:
                    pollRes.spaceId ??
                    pollRes.diagnostics?.spaceId ??
                    resolvedSpaceId,
                  diagnostics:
                    pollRes.diagnostics ||
                    pollRes.adminDiagnostics ||
                    startRes.diagnostics ||
                    startRes.adminDiagnostics,
                };

                setJobs((prev) =>
                  prev.map((j) => (j.id === localId ? completedJob : j)),
                );
                if (!suppressGlobalBanner) {
                  setActiveJobId(localId);
                }
                void archiveAiVideoJobToVault(completedJob, user);
                resolveJob();
                return;
              }

              if (pollRes.status === 'failed') {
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
                          diagnostics:
                            pollRes.diagnostics ||
                            pollRes.adminDiagnostics ||
                            j.diagnostics,
                        }
                      : j,
                  ),
                );
                if (!suppressGlobalBanner) {
                  setErrorBanner(msg);
                }
                resolveJob();
                return;
              }

              const timerId = window.setTimeout(pollOnce, 2800);
              pollTimersRef.current.set(localId, timerId);
            } catch (err: any) {
              if (controller.signal.aborted) {
                resolveJob();
                return;
              }
              const msg = err?.message || 'حدث خطأ أثناء متابعة حالة توليد الفيديو.';
              setJobs((prev) =>
                prev.map((j) =>
                  j.id === localId
                    ? {
                        ...j,
                        status: 'failed',
                        statusMessageAr: msg,
                        finishedAt: Date.now(),
                        diagnostics:
                          err?.diagnostics || err?.adminDiagnostics || j.diagnostics,
                      }
                    : j,
                ),
              );
              if (!suppressGlobalBanner) {
                setErrorBanner(msg);
              }
              resolveJob();
            }
          };

          const firstTimer = window.setTimeout(pollOnce, 2200);
          pollTimersRef.current.set(localId, firstTimer);
        });
      } catch (err: any) {
        if (controller.signal.aborted) return;
        const msg =
          err?.message || 'تعذر بدء توليد الفيديو، يرجى اختيار محرك آخر والمحاولة مجدداً.';
        setJobs((prev) =>
          prev.map((j) =>
            j.id === localId
              ? {
                  ...j,
                  status: 'failed',
                  statusMessageAr: msg,
                  finishedAt: Date.now(),
                  routeKey: err?.routeKey ?? j.routeKey,
                  routeLabel: err?.routeLabel ?? j.routeLabel,
                  spaceId: err?.spaceId ?? err?.diagnostics?.spaceId ?? j.spaceId,
                  diagnostics:
                    err?.diagnostics || err?.adminDiagnostics || j.diagnostics,
                }
              : j,
          ),
        );
        if (!suppressGlobalBanner) {
          setErrorBanner(msg);
        }
      }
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
        statusMessageAr: 'جاري تهيئة المشهد وإرسال المهمة لمحرك الفيديو...',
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
      await runSingleVideoJob(localId, params, newJob, false);
    },
    [runSingleVideoJob],
  );

  const enqueueMultiVideoJobs = useCallback(
    async (requests: BatchAiVideoJobRequest[], maxConcurrency = 3) => {
      if (requests.length === 0) return;
      setErrorBanner(null);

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
          statusMessageAr: 'في طابور التشغيل المتوازي...',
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

      const concurrency = Math.max(1, Math.min(3, maxConcurrency));
      let cursor = 0;
      const runWorker = async () => {
        while (cursor < prepared.length) {
          const current = prepared[cursor];
          cursor += 1;
          await runSingleVideoJob(current.localId, current.params, current.newJob, true);
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, prepared.length) }, () => runWorker()),
      );
    },
    [runSingleVideoJob],
  );

  const cancelJob = useCallback((jobId: string) => {
    const timer = pollTimersRef.current.get(jobId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      pollTimersRef.current.delete(jobId);
    }
    const ctrl = abortControllersRef.current.get(jobId);
    if (ctrl) {
      ctrl.abort();
      abortControllersRef.current.delete(jobId);
    }
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'failed',
              statusMessageAr: 'تم إلغاء المهمة.',
              finishedAt: Date.now(),
            }
          : j,
      ),
    );
  }, []);

  const removeJob = useCallback(
    (jobId: string) => {
      cancelJob(jobId);
      setJobs((prev) => {
        const next = prev.filter((j) => j.id !== jobId);
        if (activeJobId === jobId) {
          setActiveJobId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeJobId, cancelJob],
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
