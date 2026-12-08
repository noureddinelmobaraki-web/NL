import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getStyleLabModelById } from '../constants/styleLabModels';
import {
  pollStyleLabJob,
  startStyleLabJob,
  type StartStyleLabJobParams,
} from '../services/aiStyleLabClient';
import { archiveStyleLabJobToVault } from '../services/aiStyleLabVaultClient';
import type { StyleLabJob } from '../types/aiStyleLab.types';

const MAX_CONCURRENT_JOBS = 2;
const POLL_INTERVAL_MS = 2800;
const MAX_POLL_DURATION_MS = 1000 * 60 * 6;

export interface BatchStyleLabJobRequest {
  params: StartStyleLabJobParams;
  beforePreviewUrl?: string | null;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
}

export function useStyleLabQueue(
  user?: { id?: string; email?: string | null } | null,
) {
  const [jobs, setJobs] = useState<StyleLabJob[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    const controllersMap = abortControllersRef.current;
    return () => {
      isMountedRef.current = false;
      controllersMap.forEach((ctrl) => ctrl.abort());
      controllersMap.clear();
    };
  }, []);

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === activeJobId) || jobs[0] || null,
    [jobs, activeJobId],
  );

  const activeInFlightCount = useMemo(
    () => jobs.filter((j) => j.status === 'queued' || j.status === 'processing').length,
    [jobs],
  );

  const runSingleStyleLabJob = useCallback(
    async (
      id: string,
      baseJob: StyleLabJob,
      params: StartStyleLabJobParams,
      ctrl: AbortController,
      suppressGlobalBanner = false,
    ) => {
      try {
        const startRes = await startStyleLabJob({
          ...params,
          adminEmail: user?.email ?? params.adminEmail,
          signal: ctrl.signal,
        });

        if (!isMountedRef.current) return;

        const resolvedRouteKey = startRes.routeKey ?? baseJob.routeKey ?? params.forceRouteKey ?? null;
        const resolvedRouteLabel = startRes.routeLabel ?? baseJob.routeLabel ?? null;
        const resolvedSpaceId =
          startRes.spaceId ?? startRes.adminDiagnostics?.spaceId ?? baseJob.spaceId ?? null;
        const directMediaUrl =
          startRes.mediaUrl || startRes.imageUrl || startRes.mediaUrls?.[0];

        if (
          (startRes.status === 'completed' || startRes.status === 'complete') &&
          directMediaUrl
        ) {
          const completedJob: StyleLabJob = {
            ...baseJob,
            status: 'completed',
            jobToken: startRes.jobToken,
            completedAt: Date.now(),
            outputUrl: directMediaUrl,
            routeKey: resolvedRouteKey,
            routeLabel: resolvedRouteLabel,
            spaceId: resolvedSpaceId,
            adminDiagnostics: startRes.adminDiagnostics,
          };
          setJobs((prev) => prev.map((j) => (j.id === id ? completedJob : j)));
          void archiveStyleLabJobToVault(completedJob, user);
          return;
        }

        setJobs((prev) =>
          prev.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: 'processing',
                  jobToken: startRes.jobToken,
                  routeKey: resolvedRouteKey,
                  routeLabel: resolvedRouteLabel,
                  spaceId: resolvedSpaceId,
                  adminDiagnostics: startRes.adminDiagnostics,
                }
              : j,
          ),
        );

        const startedAt = Date.now();
        let activeJobToken = startRes.jobToken;
        while (Date.now() - startedAt < MAX_POLL_DURATION_MS) {
          await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
          if (ctrl.signal.aborted || !isMountedRef.current) return;

          const pollRes = await pollStyleLabJob(
            activeJobToken,
            ctrl.signal,
            user?.email ?? params.adminEmail,
            params.adminToken,
            params.adminTempHfKey,
          );

          if (!isMountedRef.current) return;

          if (pollRes.jobToken && pollRes.jobToken !== activeJobToken) {
            activeJobToken = pollRes.jobToken;
            setJobs((prev) =>
              prev.map((j) =>
                j.id === id
                  ? {
                      ...j,
                      jobToken: activeJobToken,
                      adminDiagnostics: pollRes.adminDiagnostics || j.adminDiagnostics,
                    }
                  : j,
              ),
            );
          }

          const finalRouteKey = pollRes.routeKey ?? resolvedRouteKey;
          const finalRouteLabel = pollRes.routeLabel ?? resolvedRouteLabel;
          const finalSpaceId =
            pollRes.spaceId ?? pollRes.adminDiagnostics?.spaceId ?? resolvedSpaceId;
          const polledMediaUrl =
            pollRes.mediaUrl || pollRes.imageUrl || pollRes.mediaUrls?.[0];

          if (
            (pollRes.status === 'completed' || (pollRes.status as string) === 'complete') &&
            polledMediaUrl
          ) {
            const completedJob: StyleLabJob = {
              ...baseJob,
              status: 'completed',
              jobToken: activeJobToken,
              completedAt: Date.now(),
              outputUrl: polledMediaUrl,
              routeKey: finalRouteKey,
              routeLabel: finalRouteLabel,
              spaceId: finalSpaceId,
              adminDiagnostics: pollRes.adminDiagnostics || startRes.adminDiagnostics,
            };
            setJobs((prev) => prev.map((j) => (j.id === id ? completedJob : j)));
            void archiveStyleLabJobToVault(completedJob, user);
            return;
          }

          if (pollRes.status === 'failed') {
            throw Object.assign(
              new Error(pollRes.message || 'تعذر إتمام المعالجة، يرجى تجربة محرك بديل.'),
              {
                adminDiagnostics: pollRes.adminDiagnostics || startRes.adminDiagnostics,
                routeKey: finalRouteKey,
                routeLabel: finalRouteLabel,
                spaceId: finalSpaceId,
              },
            );
          }
        }

        throw new Error('استغرقت المعالجة وقتاً طويلاً، يرجى إعادة المحاولة.');
      } catch (err) {
        if (ctrl.signal.aborted || !isMountedRef.current) return;
        const message =
          err instanceof Error
            ? err.message
            : 'تعذر إتمام المعالجة حالياً، يرجى تجربة محرك بديل.';
        const errMeta = err as {
          adminDiagnostics?: StyleLabJob['adminDiagnostics'];
          routeKey?: string | null;
          routeLabel?: string | null;
          spaceId?: string | null;
        };

        setJobs((prev) =>
          prev.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: 'failed',
                  errorMessage: message,
                  routeKey: errMeta?.routeKey ?? j.routeKey,
                  routeLabel: errMeta?.routeLabel ?? j.routeLabel,
                  spaceId:
                    errMeta?.spaceId ??
                    errMeta?.adminDiagnostics?.spaceId ??
                    j.spaceId,
                  adminDiagnostics: errMeta?.adminDiagnostics ?? j.adminDiagnostics,
                }
              : j,
          ),
        );
        if (!suppressGlobalBanner) {
          setErrorBanner(message);
        }
      } finally {
        abortControllersRef.current.delete(id);
      }
    },
    [user],
  );

  const enqueueStyleLabJob = useCallback(
    async (
      params: StartStyleLabJobParams,
      beforePreviewUrl?: string | null,
    ) => {
      if (activeInFlightCount >= MAX_CONCURRENT_JOBS) {
        setErrorBanner(
          'هناك مهمتان قيد المعالجة حالياً. يرجى انتظار اكتمال إحداهما قبل إطلاق مهمة جديدة.',
        );
        return;
      }

      setErrorBanner(null);
      const spec = getStyleLabModelById(params.modelId);
      const id = `stylelab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const newJob: StyleLabJob = {
        id,
        modelId: spec.id,
        modelTitleAr: spec.titleAr,
        window: params.window,
        prompt: params.prompt || '',
        negativePrompt: params.negativePrompt,
        status: 'queued',
        createdAt: Date.now(),
        beforePreviewUrl: beforePreviewUrl || null,
        outputFormat: spec.outputs,
        routeKey: params.forceRouteKey || params.pinnedRouteKey || null,
      };

      setJobs((prev) => [newJob, ...prev]);
      setActiveJobId(id);

      const ctrl = new AbortController();
      abortControllersRef.current.set(id, ctrl);

      await runSingleStyleLabJob(id, newJob, params, ctrl, false);
    },
    [activeInFlightCount, runSingleStyleLabJob],
  );

  const enqueueMultiStyleLabJobs = useCallback(
    async (requests: readonly BatchStyleLabJobRequest[], maxConcurrency = 3) => {
      if (!requests.length) return;
      setErrorBanner(null);

      const now = Date.now();
      const prepared = requests.map((req, idx) => {
        const spec = getStyleLabModelById(req.params.modelId);
        const id = `stylelab_batch_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        const job: StyleLabJob = {
          id,
          modelId: spec.id,
          modelTitleAr: spec.titleAr,
          window: req.params.window,
          prompt: req.params.prompt || '',
          negativePrompt: req.params.negativePrompt,
          status: 'queued',
          createdAt: now + idx,
          beforePreviewUrl: req.beforePreviewUrl || null,
          outputFormat: spec.outputs,
          routeKey: req.routeKey ?? req.params.forceRouteKey ?? req.params.pinnedRouteKey ?? null,
          routeLabel: req.routeLabel ?? null,
          spaceId: req.spaceId ?? null,
        };
        const ctrl = new AbortController();
        abortControllersRef.current.set(id, ctrl);
        return { id, job, params: req.params, ctrl };
      });

      setJobs((prev) => [...prepared.map((p) => p.job), ...prev]);
      setActiveJobId(prepared[0].id);

      const safeLimit = Math.max(1, Math.min(3, maxConcurrency));
      let cursor = 0;

      const worker = async () => {
        while (cursor < prepared.length && isMountedRef.current) {
          const idx = cursor;
          cursor += 1;
          const item = prepared[idx];
          if (!item || item.ctrl.signal.aborted) continue;
          await runSingleStyleLabJob(item.id, item.job, item.params, item.ctrl, true);
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(safeLimit, prepared.length) }, () => worker()),
      );
    },
    [runSingleStyleLabJob],
  );

  const cancelJob = useCallback((id: string) => {
    const ctrl = abortControllersRef.current.get(id);
    if (ctrl) {
      ctrl.abort();
      abortControllersRef.current.delete(id);
    }
    setJobs((prev) =>
      prev.map((j) =>
        j.id === id && (j.status === 'queued' || j.status === 'processing')
          ? { ...j, status: 'failed', errorMessage: 'تم إلغاء المعالجة من قبل المستخدم.' }
          : j,
      ),
    );
  }, []);

  const removeJob = useCallback((id: string) => {
    const ctrl = abortControllersRef.current.get(id);
    if (ctrl) {
      ctrl.abort();
      abortControllersRef.current.delete(id);
    }
    setJobs((prev) => prev.filter((j) => j.id !== id));
  }, []);

  return {
    jobs,
    activeJob,
    activeJobId,
    setActiveJobId,
    activeInFlightCount,
    errorBanner,
    setErrorBanner,
    enqueueStyleLabJob,
    enqueueMultiStyleLabJobs,
    cancelJob,
    removeJob,
  };
}
