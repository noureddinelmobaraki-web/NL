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

  const enqueueCloneJob = useCallback(
    async (
      params: StartVoiceCloneJobParams,
      profileName: string | null = null,
      activeProfileId: string | null = null,
    ) => {
      setErrorBanner(null);
      const spec = getVoiceCloningModelById(params.modelId);
      const localId = `vc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const adminEmail = isAdmin(user?.email) ? user?.email : null;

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
      };

      setJobs((prev) => [newJob, ...prev]);
      setActiveJobId(localId);

      const controller = new AbortController();
      abortControllersRef.current.set(localId, controller);

      try {
        const startRes = await startVoiceCloneJob({
          ...params,
          adminEmail,
          signal: controller.signal,
        });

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

        setJobs((prev) =>
          prev.map((j) =>
            j.id === localId
              ? {
                  ...j,
                  jobToken: startRes.jobToken,
                  status: 'polling',
                  statusMessageAr:
                    'جاري تركيب النص بالبصمة الصوتية المستنسخة وضبط التنغيم العاطفي...',
                  diagnostics: startRes.diagnostics || startRes.adminDiagnostics,
                }
              : j,
          ),
        );

        const startedAt = Date.now();
        const maxWaitMs = 150_000;

        const pollOnce = async () => {
          if (controller.signal.aborted) return;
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
            return;
          }

          try {
            const pollRes = await pollVoiceCloneJob(
              startRes.jobToken,
              controller.signal,
              adminEmail,
            );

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

            if (
              (pollRes.status === 'completed' || (pollRes.status as string) === 'complete') &&
              pollRes.audioUrl
            ) {
              const completedJob: VoiceCloneJobItem = {
                ...newJob,
                jobToken: startRes.jobToken,
                status: 'completed',
                statusMessageAr: 'اكتمل استنساخ الصوت وتوليد الأداء بنجاح',
                audioUrl: pollRes.audioUrl,
                finishedAt: Date.now(),
                diagnostics:
                  pollRes.diagnostics ||
                  pollRes.adminDiagnostics ||
                  startRes.diagnostics ||
                  startRes.adminDiagnostics,
              };

              setJobs((prev) =>
                prev.map((j) => (j.id === localId ? completedJob : j)),
              );
              setActiveJobId(localId);
              void archiveVoiceCloneJobToVault(completedJob, user);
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
                        diagnostics:
                          pollRes.diagnostics ||
                          pollRes.adminDiagnostics ||
                          j.diagnostics,
                      }
                    : j,
                ),
              );
              setErrorBanner(msg);
              return;
            }

            const timerId = window.setTimeout(pollOnce, 2400);
            pollTimersRef.current.set(localId, timerId);
          } catch (err: any) {
            if (controller.signal.aborted) return;
            const msg = err?.message || 'حدث خطأ أثناء متابعة حالة استنساخ الصوت.';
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
            setErrorBanner(msg);
          }
        };

        const firstTimer = window.setTimeout(pollOnce, 1800);
        pollTimersRef.current.set(localId, firstTimer);
      } catch (err: any) {
        if (controller.signal.aborted) return;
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
                  diagnostics:
                    err?.diagnostics || err?.adminDiagnostics || j.diagnostics,
                }
              : j,
          ),
        );
        setErrorBanner(msg);
      }
    },
    [onPersistProviderVoiceId, user],
  );

  const removeJob = useCallback(
    (jobId: string) => {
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
    removeJob,
  };
}
