import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdmin } from '../../../config/admin';
import { getAiMusicModelById } from '../constants/aiMusicModels';
import {
  pollAiMusicJob,
  startAiMusicJob,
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

  const runSingleJobWithId = useCallback(
    async (
      localId: string,
      params: StartAiMusicJobParams,
      newJob: AiMusicJob,
      suppressGlobalBanner = false,
    ) => {
      const spec = getAiMusicModelById(params.modelId);
      const adminEmail = isAdmin(user?.email) ? user?.email : null;
      const adminTempHfKey = isAdmin(user?.email) ? params.adminTempHfKey ?? null : null;

      const statusMsgByMode =
        spec.mode === 'stems_mastering'
          ? spec.id === 'bs_roformer_sep'
            ? 'جاري تحليل المسار الصوتي وعزل الغناء عن الموسيقى...'
            : 'جاري رفع جودة الصوت إلى 48kHz واستعادة الترددات العليا...'
          : spec.mode === 'singing_vc'
            ? 'جاري تحليل خامة الصوت المرجعي وتحويل الأداء الغنائي...'
            : spec.mode === 'instrumental'
              ? 'جاري تأليف وتوزيع المقطوعة الموسيقية بالذكاء الاصطناعي...'
              : 'جاري تلحين الكلمات وتوليد الأغنية الكاملة (غناء + توزيع)...';

      const controller = new AbortController();
      abortControllersRef.current.set(localId, controller);

      try {
        const startRes = await startAiMusicJob({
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
                  statusMessageAr: statusMsgByMode,
                  routeKey: resolvedRouteKey,
                  routeLabel: resolvedRouteLabel,
                  spaceId: resolvedSpaceId,
                  diagnostics: startRes.diagnostics || startRes.adminDiagnostics,
                }
              : j,
          ),
        );

        const startedAt = Date.now();
        const maxWaitMs = 190_000;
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
                          'انتهت مهلة الانتظار، يرجى تجربة محرك أسرع مثل DiffRhythm أو تقليل مدة الأغنية.',
                        finishedAt: Date.now(),
                      }
                    : j,
                ),
              );
              resolveJob();
              return;
            }

            try {
              const pollRes = await pollAiMusicJob(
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
                pollRes.audioUrl
              ) {
                const completedJob: AiMusicJob = {
                  ...newJob,
                  jobToken: activeJobToken,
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
                void archiveAiMusicJobToVault(completedJob, user);
                resolveJob();
                return;
              }

              if (pollRes.status === 'failed') {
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

              const timerId = window.setTimeout(pollOnce, 2500);
              pollTimersRef.current.set(localId, timerId);
            } catch (err: any) {
              if (controller.signal.aborted) {
                resolveJob();
                return;
              }
              const msg = err?.message || 'حدث خطأ أثناء متابعة حالة توليد الأغنية.';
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

          const firstTimer = window.setTimeout(pollOnce, 2000);
          pollTimersRef.current.set(localId, firstTimer);
        });
      } catch (err: any) {
        if (controller.signal.aborted) return;
        const msg =
          err?.message || 'تعذر بدء التوليد الموسيقي، يرجى اختيار محرك آخر والمحاولة مجدداً.';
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
        statusMessageAr: 'جاري إرسال المهمة لاستوديو التلحين والغناء الذكي...',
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
      await runSingleJobWithId(localId, params, newJob, false);
    },
    [runSingleJobWithId],
  );

  const enqueueMultiMusicJobs = useCallback(
    async (requests: BatchAiMusicJobRequest[], maxConcurrency = 3) => {
      if (requests.length === 0) return;
      setErrorBanner(null);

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
          statusMessageAr: 'في طابور التشغيل المتوازي...',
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

      const concurrency = Math.max(1, Math.min(3, maxConcurrency));
      let cursor = 0;
      const runWorker = async () => {
        while (cursor < prepared.length) {
          const current = prepared[cursor];
          cursor += 1;
          await runSingleJobWithId(current.localId, current.params, current.newJob, true);
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, prepared.length) }, () => runWorker()),
      );
    },
    [runSingleJobWithId],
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
    enqueueMusicJob,
    enqueueMultiMusicJobs,
    removeJob,
  };
}
