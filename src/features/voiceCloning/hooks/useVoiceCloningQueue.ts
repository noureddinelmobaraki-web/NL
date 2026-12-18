import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdmin } from '../../../config/admin';
import { getVoiceCloningModelById } from '../constants/voiceCloningModels';
import {
  pollVoiceCloneJob,
  startVoiceCloneJob,
  type StartVoiceCloneJobParams,
} from '../services/voiceCloningClient';
import { archiveVoiceCloneJobToVault } from '../services/voiceCloningVaultClient';
import type {
  ExternalVoiceProviderKey,
  VoiceCloneJobItem,
} from '../types/voiceCloning.types';

export interface BatchVoiceCloneJobRequest {
  params: StartVoiceCloneJobParams;
  profileName?: string | null;
  activeProfileId?: string | null;
  initialRouteKey?: string | null;
  initialRouteLabel?: string | null;
  initialSpaceId?: string | null;
}

const MULTI_JOB_CONCURRENCY_LIMIT = 3;

export function useVoiceCloningQueue(
  user?: { id?: string; email?: string | null } | null,
  onPersistProviderVoiceId?: (
    profileId: string,
    providerKey: ExternalVoiceProviderKey,
    voiceId: string,
  ) => void,
) {
  const [jobs, setJobs] = useState<VoiceCloneJobItem[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const pollTimersRef = useRef<Map<string, number>>(new Map());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const removedJobIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const timers = pollTimersRef.current;
    const controllers = abortControllersRef.current;
    return () => {
      for (const t of timers.values()) window.clearTimeout(t);
      timers.clear();
      for (const c of controllers.values()) c.abort();
      controllers.clear();
    };
  }, []);

  const executeJobLifecycle = useCallback(
    async (
      localId: string,
      baseJob: VoiceCloneJobItem,
      params: StartVoiceCloneJobParams,
      activeProfileId: string | null = null,
      options?: { focusActiveOnStart?: boolean; focusActiveOnComplete?: boolean },
    ) => {
      if (removedJobIdsRef.current.has(localId)) return;

      const adminEmail = isAdmin(user?.email) ? user?.email : null;
      const controller = new AbortController();
      abortControllersRef.current.set(localId, controller);

      if (options?.focusActiveOnStart) {
        setActiveJobId(localId);
      }

      setJobs((prev) =>
        prev.map((j) =>
          j.id === localId
            ? {
                ...j,
                status: 'starting',
                statusMessageAr: 'جاري تحليل البصمة الصوتية للعينة المرجعية...',
              }
            : j,
        ),
      );

      try {
        const startRes = await startVoiceCloneJob({
          ...params,
          adminEmail,
          signal: controller.signal,
        });

        if (controller.signal.aborted || removedJobIdsRef.current.has(localId)) return;

        if (
          activeProfileId &&
          startRes.providerKey &&
          startRes.providerVoiceId &&
          onPersistProviderVoiceId
        ) {
          onPersistProviderVoiceId(
            activeProfileId,
            startRes.providerKey,
            startRes.providerVoiceId,
          );
        }

        const resolvedRouteKey = startRes.routeKey ?? baseJob.routeKey ?? null;
        const resolvedRouteLabel = startRes.routeLabel ?? baseJob.routeLabel ?? null;
        const resolvedSpaceId =
          startRes.spaceId ??
          startRes.diagnostics?.spaceId ??
          baseJob.spaceId ??
          null;

        setJobs((prev) =>
          prev.map((j) =>
            j.id === localId
              ? {
                  ...j,
                  jobToken: startRes.jobToken,
                  status: 'polling',
                  statusMessageAr:
                    'جاري تركيب النص بالبصمة الصوتية المستنسخة وضبط التنغيم العاطفي...',
                  routeKey: resolvedRouteKey,
                  routeLabel: resolvedRouteLabel,
                  spaceId: resolvedSpaceId,
                  diagnostics: startRes.diagnostics || startRes.adminDiagnostics,
                }
              : j,
          ),
        );

        const startedAt = Date.now();
        const maxWaitMs = 150_000;
        let activeJobToken = startRes.jobToken;

        await new Promise<void>((resolveJob) => {
          let settled = false;
          const finishJob = () => {
            if (settled) return;
            settled = true;
            controller.signal.removeEventListener('abort', onAbort);
            resolveJob();
          };
          const onAbort = () => {
            const pendingTimer = pollTimersRef.current.get(localId);
            if (pendingTimer !== undefined) {
              window.clearTimeout(pendingTimer);
              pollTimersRef.current.delete(localId);
            }
            finishJob();
          };
          controller.signal.addEventListener('abort', onAbort, { once: true });

          const pollOnce = async () => {
            pollTimersRef.current.delete(localId);
            if (controller.signal.aborted || removedJobIdsRef.current.has(localId)) {
              finishJob();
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
                          'انتهت مهلة الانتظار، يرجى تجربة محرك أسرع مثل Chatterbox أو Kokoro.',
                        finishedAt: Date.now(),
                      }
                    : j,
                ),
              );
              finishJob();
              return;
            }

            try {
              const pollRes = await pollVoiceCloneJob(
                activeJobToken,
                controller.signal,
                adminEmail,
                params.adminToken,
                params.adminTempHfKey,
              );

              if (controller.signal.aborted || removedJobIdsRef.current.has(localId)) {
                finishJob();
                return;
              }

              if (pollRes.jobToken && pollRes.jobToken !== activeJobToken) {
                activeJobToken = pollRes.jobToken;
              }

              if (
                activeProfileId &&
                pollRes.providerKey &&
                pollRes.providerVoiceId &&
                onPersistProviderVoiceId
              ) {
                onPersistProviderVoiceId(
                  activeProfileId,
                  pollRes.providerKey,
                  pollRes.providerVoiceId,
                );
              }

              const nextRouteKey = pollRes.routeKey ?? resolvedRouteKey ?? null;
              const nextRouteLabel = pollRes.routeLabel ?? resolvedRouteLabel ?? null;
              const nextSpaceId =
                pollRes.spaceId ??
                pollRes.diagnostics?.spaceId ??
                resolvedSpaceId ??
                null;

              if (
                (pollRes.status === 'completed' || (pollRes.status as string) === 'complete') &&
                pollRes.audioUrl
              ) {
                const completedJob: VoiceCloneJobItem = {
                  ...baseJob,
                  jobToken: activeJobToken,
                  status: 'completed',
                  statusMessageAr: 'اكتمل استنساخ الصوت وتوليد الأداء بنجاح',
                  audioUrl: pollRes.audioUrl,
                  finishedAt: Date.now(),
                  routeKey: nextRouteKey,
                  routeLabel: nextRouteLabel,
                  spaceId: nextSpaceId,
                  diagnostics:
                    pollRes.diagnostics ||
                    pollRes.adminDiagnostics ||
                    startRes.diagnostics ||
                    startRes.adminDiagnostics,
                };

                setJobs((prev) =>
                  prev.map((j) => (j.id === localId ? completedJob : j)),
                );
                if (options?.focusActiveOnComplete !== false) {
                  setActiveJobId((prevActive) => prevActive || localId);
                }
                void archiveVoiceCloneJobToVault(completedJob, user);
                finishJob();
                return;
              }

              if (pollRes.status === 'failed') {
                const msg =
                  pollRes.message ||
                  'تعذر إتمام استنساخ الصوت بهذا المحرك، جرب محركاً آخر من القائمة.';
                setJobs((prev) =>
                  prev.map((j) =>
                    j.id === localId
                      ? {
                          ...j,
                          status: 'failed',
                          statusMessageAr: msg,
                          finishedAt: Date.now(),
                          routeKey: nextRouteKey,
                          routeLabel: nextRouteLabel,
                          spaceId: nextSpaceId,
                          diagnostics:
                            pollRes.diagnostics ||
                            pollRes.adminDiagnostics ||
                            j.diagnostics,
                        }
                      : j,
                  ),
                );
                if (options?.focusActiveOnComplete !== false) {
                  setErrorBanner(msg);
                }
                finishJob();
                return;
              }

              setJobs((prev) =>
                prev.map((j) =>
                  j.id === localId
                    ? {
                        ...j,
                        jobToken: activeJobToken,
                        routeKey: nextRouteKey,
                        routeLabel: nextRouteLabel,
                        spaceId: nextSpaceId,
                        diagnostics:
                          pollRes.diagnostics ||
                          pollRes.adminDiagnostics ||
                          j.diagnostics,
                      }
                    : j,
                ),
              );

              if (!controller.signal.aborted && !removedJobIdsRef.current.has(localId)) {
                const timerId = window.setTimeout(pollOnce, 2400);
                pollTimersRef.current.set(localId, timerId);
              } else {
                finishJob();
              }
            } catch (err: any) {
              if (controller.signal.aborted || removedJobIdsRef.current.has(localId)) {
                finishJob();
                return;
              }
              const msg = err?.message || 'حدث خطأ أثناء متابعة حالة استنساخ الصوت.';
              setJobs((prev) =>
                prev.map((j) =>
                  j.id === localId
                    ? {
                        ...j,
                        status: 'failed',
                        statusMessageAr: msg,
                        finishedAt: Date.now(),
                        routeKey: err?.routeKey ?? j.routeKey ?? null,
                        routeLabel: err?.routeLabel ?? j.routeLabel ?? null,
                        spaceId:
                          err?.spaceId ?? err?.diagnostics?.spaceId ?? j.spaceId ?? null,
                        diagnostics:
                          err?.diagnostics || err?.adminDiagnostics || j.diagnostics,
                      }
                    : j,
                ),
              );
              if (options?.focusActiveOnComplete !== false) {
                setErrorBanner(msg);
              }
              finishJob();
            }
          };

          if (controller.signal.aborted || removedJobIdsRef.current.has(localId)) {
            finishJob();
            return;
          }
          const firstTimer = window.setTimeout(pollOnce, 1800);
          pollTimersRef.current.set(localId, firstTimer);
        });
      } catch (err: any) {
        if (controller.signal.aborted || removedJobIdsRef.current.has(localId)) return;
        const msg =
          err?.message || 'تعذر بدء استنساخ الصوت، يرجى اختيار محرك آخر والمحاولة مجدداً.';
        setJobs((prev) =>
          prev.map((j) =>
            j.id === localId
              ? {
                  ...j,
                  status: 'failed',
                  statusMessageAr: msg,
                  finishedAt: Date.now(),
                  routeKey: err?.routeKey ?? j.routeKey ?? null,
                  routeLabel: err?.routeLabel ?? j.routeLabel ?? null,
                  spaceId:
                    err?.spaceId ?? err?.diagnostics?.spaceId ?? j.spaceId ?? null,
                  diagnostics:
                    err?.diagnostics || err?.adminDiagnostics || j.diagnostics,
                }
              : j,
          ),
        );
        if (options?.focusActiveOnComplete !== false) {
          setErrorBanner(msg);
        }
      } finally {
        const pendingTimer = pollTimersRef.current.get(localId);
        if (pendingTimer !== undefined) {
          window.clearTimeout(pendingTimer);
          pollTimersRef.current.delete(localId);
        }
        if (abortControllersRef.current.get(localId) === controller) {
          abortControllersRef.current.delete(localId);
        }
      }
    },
    [onPersistProviderVoiceId, user],
  );

  const enqueueCloneJob = useCallback(
    async (
      params: StartVoiceCloneJobParams,
      profileName: string | null = null,
      activeProfileId: string | null = null,
    ) => {
      setErrorBanner(null);
      const spec = getVoiceCloningModelById(params.modelId);
      const localId = `vc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const newJob: VoiceCloneJobItem = {
        id: localId,
        jobToken: null,
        modelId: params.modelId,
        modelTitleAr: spec.titleAr,
        profileName,
        script: params.text,
        language: params.language || 'ar',
        status: 'starting',
        statusMessageAr: 'جاري تحليل البصمة الصوتية للعينة المرجعية...',
        audioUrl: null,
        createdAt: Date.now(),
        finishedAt: null,
        routeKey: params.forceRouteKey || params.adminTestRouteKey || params.pinnedRouteKey || null,
        routeLabel: params.adminTestSpaceId ? `اختبار خاص · ${params.adminTestSpaceId}` : null,
        spaceId: params.adminTestSpaceId || null,
      };

      setJobs((prev) => [newJob, ...prev]);
      setActiveJobId(localId);

      await executeJobLifecycle(localId, newJob, params, activeProfileId, {
        focusActiveOnStart: true,
        focusActiveOnComplete: true,
      });
    },
    [executeJobLifecycle],
  );

  const enqueueMultiJobs = useCallback(
    async (jobsList: BatchVoiceCloneJobRequest[]) => {
      if (!Array.isArray(jobsList) || jobsList.length === 0) return;
      setErrorBanner(null);

      const prepared = jobsList.map((entry, idx) => {
        const spec = getVoiceCloningModelById(entry.params.modelId);
        const localId = `vc_batch_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        const job: VoiceCloneJobItem = {
          id: localId,
          jobToken: null,
          modelId: entry.params.modelId,
          modelTitleAr: spec.titleAr,
          profileName: entry.profileName ?? null,
          script: entry.params.text,
          language: entry.params.language || 'ar',
          status: 'starting',
          statusMessageAr: 'في طابور الاختبار المتوازي...',
          audioUrl: null,
          createdAt: Date.now() + idx,
          finishedAt: null,
          routeKey:
            entry.initialRouteKey ??
            entry.params.forceRouteKey ??
            entry.params.adminTestRouteKey ??
            null,
          routeLabel: entry.initialRouteLabel ?? null,
          spaceId: entry.initialSpaceId ?? entry.params.adminTestSpaceId ?? null,
        };
        return {
          localId,
          job,
          params: entry.params,
          activeProfileId: entry.activeProfileId ?? null,
        };
      });

      setJobs((prev) => [...prepared.map((p) => p.job).reverse(), ...prev]);
      if (prepared[0]) {
        setActiveJobId(prepared[0].localId);
      }

      let cursor = 0;
      const workerCount = Math.min(MULTI_JOB_CONCURRENCY_LIMIT, prepared.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (cursor < prepared.length) {
          const item = prepared[cursor++];
          if (!item || removedJobIdsRef.current.has(item.localId)) continue;
          await executeJobLifecycle(
            item.localId,
            item.job,
            item.params,
            item.activeProfileId,
            {
              focusActiveOnStart: false,
              focusActiveOnComplete: false,
            },
          );
        }
      });

      await Promise.all(workers);
    },
    [executeJobLifecycle],
  );

  const updateJobDuration = useCallback((jobId: string, durationSec: number) => {
    if (!Number.isFinite(durationSec) || durationSec <= 0) return;
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId && j.audioDurationSec !== durationSec
          ? { ...j, audioDurationSec: durationSec }
          : j,
      ),
    );
  }, []);

  const removeJob = useCallback(
    (jobId: string) => {
      removedJobIdsRef.current.add(jobId);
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
    enqueueCloneJob,
    enqueueMultiJobs,
    updateJobDuration,
    removeJob,
  };
}
