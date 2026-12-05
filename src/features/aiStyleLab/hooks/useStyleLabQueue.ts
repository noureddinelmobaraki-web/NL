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
      };

      setJobs((prev) => [newJob, ...prev]);
      setActiveJobId(id);

      const ctrl = new AbortController();
      abortControllersRef.current.set(id, ctrl);

      try {
        const startRes = await startStyleLabJob({
          ...params,
          adminEmail: user?.email ?? params.adminEmail,
          signal: ctrl.signal,
        });

        if (!isMountedRef.current) return;

        setJobs((prev) =>
          prev.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: 'processing',
                  jobToken: startRes.jobToken,
                  adminDiagnostics: startRes.adminDiagnostics,
                }
              : j,
          ),
        );

        const startedAt = Date.now();
        while (Date.now() - startedAt < MAX_POLL_DURATION_MS) {
          await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
          if (ctrl.signal.aborted || !isMountedRef.current) return;

          const pollRes = await pollStyleLabJob(
            startRes.jobToken,
            ctrl.signal,
            user?.email ?? params.adminEmail,
            params.adminToken,
          );

          if (!isMountedRef.current) return;

          if (
            (pollRes.status === 'completed' || (pollRes.status as string) === 'complete') &&
            pollRes.mediaUrl
          ) {
            const completedJob: StyleLabJob = {
              ...newJob,
              status: 'completed',
              jobToken: startRes.jobToken,
              completedAt: Date.now(),
              outputUrl: pollRes.mediaUrl,
              adminDiagnostics: pollRes.adminDiagnostics || startRes.adminDiagnostics,
            };
            setJobs((prev) => prev.map((j) => (j.id === id ? completedJob : j)));
            void archiveStyleLabJobToVault(completedJob, user);
            return;
          }

          if (pollRes.status === 'failed') {
            throw Object.assign(
              new Error(pollRes.message || 'تعذر إتمام المعالجة، يرجى تجربة محرك بديل.'),
              { adminDiagnostics: pollRes.adminDiagnostics },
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
        const diag = (err as { adminDiagnostics?: StyleLabJob['adminDiagnostics'] })?.adminDiagnostics;

        setJobs((prev) =>
          prev.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: 'failed',
                  errorMessage: message,
                  adminDiagnostics: diag,
                }
              : j,
          ),
        );
        setErrorBanner(message);
      } finally {
        abortControllersRef.current.delete(id);
      }
    },
    [activeInFlightCount, user],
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
    cancelJob,
    removeJob,
  };
}
