/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hook managing `/studio/creative-lab/start` + `/poll` inside `/ai-images` 8th tab.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import { getCreativeLabModelById, type CreativeLabModelId } from '../constants/creativeLabsModels';

export interface CreativeLabResult {
  id: string;
  modelId: CreativeLabModelId;
  modelName: string;
  prompt: string;
  mediaUrl: string;
  isSvg: boolean;
  createdAt: number;
}

export interface RunCreativeLabParams {
  modelId: CreativeLabModelId;
  prompt: string;
  startImageFile: File | null;
  maskImageFile: File | null;
  azimuth: number;
  elevation: number;
  hardness: number;
  adminEmail?: string | null;
}

export function useCreativeLab() {
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [results, setResults] = useState<CreativeLabResult[]>([]);
  const [activeResultId, setActiveResultId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
    };
  }, []);

  const runCreativeLab = useCallback(async (params: RunCreativeLabParams) => {
    const spec = getCreativeLabModelById(params.modelId);
    if (spec.requiresStartImage && !params.startImageFile) {
      setErrorMessage('يرجى رفع الصورة الأساسية أولاً لتشغيل هذا المختبر.');
      return;
    }

    abortRef.current?.abort();
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setIsRunning(true);
    setErrorMessage(null);
    setStatusMessage('جاري إرسال الصورة والإعدادات إلى المختبر الإبداعي...');

    try {
      const fd = new FormData();
      fd.append('modelId', params.modelId);
      fd.append('prompt', params.prompt.trim() || 'studio high detail artistic enhancement');
      fd.append('azimuth', String(params.azimuth));
      fd.append('elevation', String(params.elevation));
      fd.append('hardness', String(params.hardness));
      if (params.startImageFile) {
        fd.append('startImage', params.startImageFile, params.startImageFile.name || 'input.png');
      }
      if (params.maskImageFile) {
        fd.append('maskImage', params.maskImageFile, params.maskImageFile.name || 'mask.png');
      }

      const headers: Record<string, string> = {};
      if (params.adminEmail) {
        headers['X-NL-Admin-Email'] = params.adminEmail;
      }

      const startRes = await fetch(`${WORKER_STUDIO_BASE}/studio/creative-lab/start`, {
        method: 'POST',
        headers,
        body: fd,
        signal: ctrl.signal,
      });

      const startData = (await startRes.json().catch(() => null)) as {
        ok?: boolean;
        jobToken?: string;
        message?: string;
      } | null;

      if (!startRes.ok || !startData?.ok || !startData.jobToken) {
        throw new Error(
          startData?.message || 'تعذر بدء المعالجة في المختبر الإبداعي حالياً، يرجى المحاولة بأداة أخرى.',
        );
      }

      const jobToken = startData.jobToken;
      const startedAt = Date.now();
      setStatusMessage('جاري تنفيذ المعالجة البصرية الدقيقة في السحابة...');

      const pollOnce = async () => {
        if (ctrl.signal.aborted) return;
        if (Date.now() - startedAt > 180_000) {
          setIsRunning(false);
          setStatusMessage('');
          setErrorMessage('استغرقت المعالجة وقتاً أطول من المعتاد، يرجى المحاولة مرة أخرى.');
          return;
        }

        const pollRes = await fetch(
          `${WORKER_STUDIO_BASE}/studio/creative-lab/poll?jobToken=${encodeURIComponent(jobToken)}`,
          { method: 'GET', headers, signal: ctrl.signal },
        );
        const pollData = (await pollRes.json().catch(() => null)) as {
          ok?: boolean;
          status?: string;
          mediaUrl?: string;
          message?: string;
        } | null;

        const statusStr = String(pollData?.status || '').toLowerCase();
        if ((statusStr === 'completed' || statusStr === 'complete') && pollData?.mediaUrl) {
          const item: CreativeLabResult = {
            id: `clab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            modelId: params.modelId,
            modelName: spec.name,
            prompt: params.prompt.trim(),
            mediaUrl: pollData.mediaUrl,
            isSvg: spec.outputsSvg || /\.svg($|\?)/i.test(pollData.mediaUrl),
            createdAt: Date.now(),
          };
          setResults((prev) => [item, ...prev]);
          setActiveResultId(item.id);
          setIsRunning(false);
          setStatusMessage('');
          return;
        }

        if (statusStr === 'failed') {
          setIsRunning(false);
          setStatusMessage('');
          setErrorMessage(
            pollData?.message || 'تعذر إتمام المعالجة بهذه الأداة حالياً، يرجى تجربة أداة بديلة.',
          );
          return;
        }

        pollTimerRef.current = window.setTimeout(() => {
          void pollOnce();
        }, 2500);
      };

      pollTimerRef.current = window.setTimeout(() => {
        void pollOnce();
      }, 2200);
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setIsRunning(false);
      setStatusMessage('');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء تشغيل المختبر الإبداعي.',
      );
    }
  }, []);

  const activeResult =
    results.find((r) => r.id === activeResultId) ?? results[0] ?? null;

  return {
    isRunning,
    statusMessage,
    errorMessage,
    setErrorMessage,
    results,
    activeResult,
    setActiveResultId,
    runCreativeLab,
  };
}
