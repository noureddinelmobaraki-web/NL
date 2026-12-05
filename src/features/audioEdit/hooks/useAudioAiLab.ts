import { useCallback, useEffect, useRef, useState } from 'react';
import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';

export type AudioAiTaskId =
  | 'bs_roformer_sep'
  | 'audio_sr'
  | 'seed_vc'
  | 'ace_step_1_5'
  | 'diffrhythm';

export interface AudioAiTaskResult {
  taskId: AudioAiTaskId;
  audioUrl: string;
  secondaryAudioUrl?: string | null;
  allAudioUrls: string[];
  diagnostics?: {
    spaceId?: string;
    spaceBaseUrl?: string;
    apiName?: string;
    elapsedMs?: number;
  };
}

export function useAudioAiLab() {
  const [activeTask, setActiveTask] = useState<AudioAiTaskId>('bs_roformer_sep');
  const [status, setStatus] = useState<'idle' | 'starting' | 'polling' | 'completed' | 'failed'>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<AudioAiTaskResult | null>(null);

  // Inputs for Seed-VC & Music Gen
  const [customSourceFile, setCustomSourceFile] = useState<File | null>(null);
  const [referenceVoiceFile, setReferenceVoiceFile] = useState<File | null>(null);
  const [musicEngine, setMusicEngine] = useState<'ace_step_1_5' | 'diffrhythm'>('ace_step_1_5');
  const [musicPrompt, setMusicPrompt] = useState<string>(
    'Cinematic orchestral acoustic melody, warm ambient pads, emotional strings, high fidelity studio mix',
  );
  const [musicLyrics, setMusicLyrics] = useState<string>('[instrumental]');
  const [musicDurationSec, setMusicDurationSec] = useState<number>(30);
  const [pitchShiftSemitones, setPitchShiftSemitones] = useState<number>(0);

  const pollTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const clearTimers = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const resetLab = useCallback(() => {
    clearTimers();
    setStatus('idle');
    setStatusMessage(null);
    setErrorMessage(null);
    setResult(null);
  }, [clearTimers]);

  const runTask = useCallback(
    async (taskId: AudioAiTaskId, editorSourceFile?: File | null) => {
      clearTimers();
      setStatus('starting');
      setErrorMessage(null);
      setResult(null);

      const effectiveTaskId: AudioAiTaskId =
        taskId === 'ace_step_1_5' || taskId === 'diffrhythm' ? musicEngine : taskId;

      const effectiveSource = customSourceFile || editorSourceFile || null;

      if (
        (effectiveTaskId === 'bs_roformer_sep' ||
          effectiveTaskId === 'audio_sr' ||
          effectiveTaskId === 'seed_vc') &&
        !effectiveSource
      ) {
        setStatus('failed');
        setErrorMessage('يرجى استيراد ملف صوتي في المحرر أو اختيار ملف صوتي للمعالجة أولاً.');
        return;
      }

      if (effectiveTaskId === 'seed_vc' && !referenceVoiceFile) {
        setStatus('failed');
        setErrorMessage('يرجى رفع عينة الصوت المرجعي المراد التحويل إلى خامته الصوتية.');
        return;
      }

      setStatusMessage('جاري إرسال المهمة لمحرك المعالجة الصوتية الذكية...');
      const controller = new AbortController();
      abortRef.current = controller;
      const workerBase = WORKER_STUDIO_BASE;

      try {
        const fd = new FormData();
        fd.append('task', effectiveTaskId);
        fd.append('modelId', effectiveTaskId);
        if (effectiveSource) {
          fd.append('sourceAudio', effectiveSource, effectiveSource.name || 'source.wav');
        }
        if (referenceVoiceFile) {
          fd.append('referenceAudio', referenceVoiceFile, referenceVoiceFile.name || 'ref.wav');
        }
        if (effectiveTaskId === 'ace_step_1_5' || effectiveTaskId === 'diffrhythm') {
          fd.append('prompt', musicPrompt.trim() || 'cinematic studio instrumental');
          fd.append('lyrics', musicLyrics.trim() || '[instrumental]');
          fd.append('durationSec', String(musicDurationSec));
        }
        if (effectiveTaskId === 'seed_vc') {
          fd.append('pitchShift', String(pitchShiftSemitones));
        }

        const startRes = await fetch(`${workerBase}/studio/audio-ai/start`, {
          method: 'POST',
          body: fd,
          signal: controller.signal,
        });

        const startData = await startRes.json().catch(() => null);
        if (!startRes.ok || !startData?.ok || !startData?.jobToken) {
          throw new Error(
            startData?.message || 'تعذر بدء المعالجة الصوتية الذكية حالياً، يرجى المحاولة بعد قليل.',
          );
        }

        const jobToken = String(startData.jobToken);
        setStatus('polling');
        setStatusMessage(
          effectiveTaskId === 'bs_roformer_sep'
            ? 'جاري فصل المسار الصوتي (الغناء عن الموسيقى) بدقة استوديو...'
            : effectiveTaskId === 'audio_sr'
              ? 'جاري رفع جودة الصوت إلى 48kHz واستعادة الترددات العليا...'
              : effectiveTaskId === 'seed_vc'
                ? 'جاري تحويل الخامة الصوتية والغنائية مع الحفاظ على الأداء...'
                : 'جاري تأليف وتوليد المقطوعة الموسيقية بالذكاء الاصطناعي...',
        );

        const startedAt = Date.now();
        const maxWaitMs = 180_000;

        const pollOnce = async () => {
          if (controller.signal.aborted) return;
          if (Date.now() - startedAt > maxWaitMs) {
            setStatus('failed');
            setErrorMessage('انتهت مهلة الانتظار، يرجى المحاولة بمقطع أقصر.');
            return;
          }

          try {
            const pollRes = await fetch(
              `${workerBase}/studio/audio-ai/poll?jobToken=${encodeURIComponent(jobToken)}`,
              { signal: controller.signal },
            );
            const pollData = await pollRes.json().catch(() => null);

            const isComplete =
              pollData?.status === 'completed' || pollData?.status === 'complete';
            const primaryAudioUrl = pollData?.audioUrl || pollData?.mediaUrl;

            if (isComplete && primaryAudioUrl) {
              const allUrls: string[] = Array.isArray(pollData.allAudioUrls)
                ? pollData.allAudioUrls
                : Array.isArray(pollData.mediaUrls)
                  ? pollData.mediaUrls
                  : [String(primaryAudioUrl)];
              setResult({
                taskId: effectiveTaskId,
                audioUrl: String(primaryAudioUrl),
                secondaryAudioUrl:
                  typeof pollData.secondaryAudioUrl === 'string'
                    ? pollData.secondaryAudioUrl
                    : allUrls[1] || null,
                allAudioUrls: allUrls,
                diagnostics: pollData.diagnostics || pollData.adminDiagnostics,
              });
              setStatus('completed');
              setStatusMessage('اكتملت المعالجة الصوتية بنجاح');
              return;
            }

            if (pollData?.status === 'failed' || (!pollRes.ok && pollRes.status >= 400)) {
              setStatus('failed');
              setErrorMessage(
                pollData?.message || 'تعذر إتمام المعالجة الصوتية حالياً، يرجى المحاولة مرة أخرى.',
              );
              return;
            }

            pollTimerRef.current = window.setTimeout(pollOnce, 2600);
          } catch (err: any) {
            if (controller.signal.aborted) return;
            setStatus('failed');
            setErrorMessage(err?.message || 'حدث خطأ أثناء متابعة حالة المعالجة الصوتية.');
          }
        };

        pollTimerRef.current = window.setTimeout(pollOnce, 2000);
      } catch (err: any) {
        if (controller.signal.aborted) return;
        setStatus('failed');
        setErrorMessage(err?.message || 'تعذر بدء المعالجة الصوتية.');
      }
    },
    [
      clearTimers,
      customSourceFile,
      musicDurationSec,
      musicEngine,
      musicLyrics,
      musicPrompt,
      pitchShiftSemitones,
      referenceVoiceFile,
    ],
  );

  return {
    activeTask,
    setActiveTask,
    status,
    statusMessage,
    errorMessage,
    result,
    customSourceFile,
    setCustomSourceFile,
    referenceVoiceFile,
    setReferenceVoiceFile,
    musicEngine,
    setMusicEngine,
    musicPrompt,
    setMusicPrompt,
    musicLyrics,
    setMusicLyrics,
    musicDurationSec,
    setMusicDurationSec,
    pitchShiftSemitones,
    setPitchShiftSemitones,
    runTask,
    resetLab,
  };
}
