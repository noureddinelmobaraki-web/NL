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

  const enqueueMusicJob = useCallback(
    async (params: StartAiMusicJobParams) => {
      setErrorBanner(null);
      const spec = getAiMusicModelById(params.modelId);
      const localId = `aimusic_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const adminEmail = isAdmin(user?.email) ? user?.email : null;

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
      };

      setJobs((prev) => [newJob, ...prev]);
      setActiveJobId(localId);

      const controller = new AbortController();
      abortControllersRef.current.set(localId, controller);

      try {
        const startRes = await startAiMusicJob({
          ...params,
          adminEmail,
          signal: controller.signal,
        });

        setJobs((prev) =>
          prev.map((j) =>
            j.id === localId
              ? {
                  ...j,
                  jobToken: startRes.jobToken,
                  status: 'polling',
                  statusMessageAr: statusMsgByMode,
                  diagnostics: startRes.diagnostics || startRes.adminDiagnostics,
                }
              : j,
          ),
        );

        const startedAt = Date.now();
        const maxWaitMs = 190_000;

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
                        'انتهت مهلة الانتظار، يرجى تجربة محرك أسرع مثل DiffRhythm أو تقليل مدة الأغنية.',
                      finishedAt: Date.now(),
                    }
                  : j,
              ),
            );
            return;
          }

          try {
            const pollRes = await pollAiMusicJob(
              startRes.jobToken,
              controller.signal,
              adminEmail,
            );

            if (
              (pollRes.status === 'completed' || (pollRes.status as string) === 'complete') &&
              pollRes.audioUrl
            ) {
              const completedJob: AiMusicJob = {
                ...newJob,
                jobToken: startRes.jobToken,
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
              void archiveAiMusicJobToVault(completedJob, user);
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

            const timerId = window.setTimeout(pollOnce, 2500);
            pollTimersRef.current.set(localId, timerId);
          } catch (err: any) {
            if (controller.signal.aborted) return;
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
            setErrorBanner(msg);
          }
        };

        const firstTimer = window.setTimeout(pollOnce, 2000);
        pollTimersRef.current.set(localId, firstTimer);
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
                  diagnostics:
                    err?.diagnostics || err?.adminDiagnostics || j.diagnostics,
                }
              : j,
          ),
        );
        setErrorBanner(msg);
      }
    },
    [user],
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
    removeJob,
  };
}
