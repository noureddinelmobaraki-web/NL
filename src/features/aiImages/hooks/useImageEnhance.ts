import { useCallback, useEffect, useRef, useState } from 'react';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';

export type ImageEnhanceModelId =
  | 'seedvr2_3b'
  | 'flux_controlnet_upscaler'
  | 'finegrain_enhancer'
  | 'codeformer';

export interface ImageEnhanceModelSpec {
  id: ImageEnhanceModelId;
  titleAr: string;
  titleEn: string;
  badgeAr: string;
  descAr: string;
  supportsScale: boolean;
  supportsPrompt: boolean;
  supportsFidelity: boolean;
}

export const IMAGE_ENHANCE_MODELS: ImageEnhanceModelSpec[] = [
  {
    id: 'seedvr2_3b',
    titleAr: 'SeedVR2 3B — تكبير فائق الدقة',
    titleEn: 'SeedVR2 3B Ultra Upscaler',
    badgeAr: 'الأقوى · تفاصيل واقعية',
    descAr: 'تكبير فائق الدقة مع استعادة الأنسجة الدقيقة والتفاصيل البصرية الواقعية',
    supportsScale: true,
    supportsPrompt: true,
    supportsFidelity: false,
  },
  {
    id: 'flux_controlnet_upscaler',
    titleAr: 'FLUX ControlNet — تكبير إبداعي عالي التباين',
    titleEn: 'FLUX.1 ControlNet Upscaler',
    badgeAr: 'إبداعي · 4K',
    descAr: 'إعادة بناء التفاصيل البصرية بدقة سينمائية مع الحفاظ على التكوين الأصلي',
    supportsScale: true,
    supportsPrompt: true,
    supportsFidelity: false,
  },
  {
    id: 'finegrain_enhancer',
    titleAr: 'Finegrain — تحسين التفاصيل والحدة الفوتوغرافية',
    titleEn: 'Finegrain Image Enhancer',
    badgeAr: 'فوتوغرافي · حواف نقية',
    descAr: 'تعزيز الحدة الفوتوغرافية وإزالة التشويش مع الحفاظ على الألوان الطبيعية',
    supportsScale: true,
    supportsPrompt: true,
    supportsFidelity: false,
  },
  {
    id: 'codeformer',
    titleAr: 'CodeFormer — ترميم الملامح والوجوه بالذكاء الاصطناعي',
    titleEn: 'CodeFormer Face Restoration',
    badgeAr: 'ترميم الوجوه · دقة الملامح',
    descAr: 'استعادة ملامح الوجه والعيون والبشرة بدقة عالية مع التحكم في درجة المطابقة للأصل',
    supportsScale: true,
    supportsPrompt: false,
    supportsFidelity: true,
  },
];

export interface ImageEnhanceJobResult {
  imageUrl: string;
  modelId: ImageEnhanceModelId;
  diagnostics?: {
    spaceId?: string;
    spaceBaseUrl?: string;
    apiName?: string;
    elapsedMs?: number;
  };
}

export function useImageEnhance() {
  const [selectedModel, setSelectedModel] = useState<ImageEnhanceModelId>('seedvr2_3b');
  const [scale, setScale] = useState<2 | 4>(2);
  const [fidelity, setFidelity] = useState<number>(0.7);
  const [prompt, setPrompt] = useState<string>('');
  const [status, setStatus] = useState<'idle' | 'starting' | 'polling' | 'completed' | 'failed'>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<ImageEnhanceJobResult | null>(null);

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

  const resetEnhance = useCallback(() => {
    clearTimers();
    setStatus('idle');
    setStatusMessage(null);
    setErrorMessage(null);
    setResult(null);
  }, [clearTimers]);

  const startEnhance = useCallback(
    async (sourceImageBlobOrUrl: Blob | string) => {
      clearTimers();
      setStatus('starting');
      setStatusMessage('جاري تجهيز الصورة وإرسالها لمحرك التحسين البصري...');
      setErrorMessage(null);
      setResult(null);

      const controller = new AbortController();
      abortRef.current = controller;
      const workerBase = WORKER_STUDIO_BASE;

      try {
        let imageBlob: Blob;
        if (typeof sourceImageBlobOrUrl === 'string') {
          const res = await fetch(sourceImageBlobOrUrl, { signal: controller.signal });
          if (!res.ok) throw new Error('تعذر قراءة الصورة المصدر');
          imageBlob = await res.blob();
        } else {
          imageBlob = sourceImageBlobOrUrl;
        }

        const fd = new FormData();
        fd.append('file', imageBlob, 'source.png');
        fd.append('modelId', selectedModel);
        fd.append('scale', String(scale));
        fd.append('fidelity', String(fidelity));
        if (prompt.trim()) {
          fd.append('prompt', prompt.trim());
        }

        const startRes = await fetch(`${workerBase}/studio/image-enhance/start`, {
          method: 'POST',
          body: fd,
          signal: controller.signal,
        });

        const startData = await startRes.json().catch(() => null);
        if (!startRes.ok || !startData?.ok || !startData?.jobToken) {
          throw new Error(startData?.message || 'تعذر بدء عملية التحسين حالياً، يرجى المحاولة بعد لحظات.');
        }

        const jobToken = String(startData.jobToken);
        setStatus('polling');
        setStatusMessage('جاري رفع الدقة واستعادة التفاصيل الدقيقة...');

        const startedAt = Date.now();
        const maxWaitMs = 150_000;

        const pollOnce = async () => {
          if (controller.signal.aborted) return;
          if (Date.now() - startedAt > maxWaitMs) {
            setStatus('failed');
            setErrorMessage('انتهت مهلة الانتظار، يرجى تجربة محرك تحسين آخر.');
            return;
          }

          try {
            const pollRes = await fetch(
              `${workerBase}/studio/image-enhance/poll?jobToken=${encodeURIComponent(jobToken)}`,
              { signal: controller.signal },
            );
            const pollData = await pollRes.json().catch(() => null);

            const isComplete =
              pollData?.status === 'completed' || pollData?.status === 'complete';
            const primaryImageUrl = pollData?.imageUrl || pollData?.mediaUrl;

            if (isComplete && primaryImageUrl) {
              setResult({
                imageUrl: String(primaryImageUrl),
                modelId: selectedModel,
                diagnostics: pollData.diagnostics || pollData.adminDiagnostics,
              });
              setStatus('completed');
              setStatusMessage('اكتمل تحسين الدقة وترميم التفاصيل بنجاح');
              return;
            }

            if (pollData?.status === 'failed' || (!pollRes.ok && pollRes.status >= 400)) {
              setStatus('failed');
              setErrorMessage(
                pollData?.message || 'تعذر إتمام عملية التحسين بهذا المحرك، جرب محركاً بديلاً.',
              );
              return;
            }

            pollTimerRef.current = window.setTimeout(pollOnce, 2500);
          } catch (err: any) {
            if (controller.signal.aborted) return;
            setStatus('failed');
            setErrorMessage(err?.message || 'حدث خطأ أثناء متابعة حالة التحسين.');
          }
        };

        pollTimerRef.current = window.setTimeout(pollOnce, 1800);
      } catch (err: any) {
        if (controller.signal.aborted) return;
        setStatus('failed');
        setErrorMessage(err?.message || 'تعذر بدء تحسين الصورة.');
      }
    },
    [clearTimers, fidelity, prompt, scale, selectedModel],
  );

  return {
    selectedModel,
    setSelectedModel,
    scale,
    setScale,
    fidelity,
    setFidelity,
    prompt,
    setPrompt,
    status,
    statusMessage,
    errorMessage,
    result,
    startEnhance,
    resetEnhance,
  };
}
