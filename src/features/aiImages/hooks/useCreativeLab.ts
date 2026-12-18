/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hook managing `/studio/creative-lab/start` + `/poll` inside `/ai-images` 8th tab.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdmin } from '../../../config/admin';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import { getCreativeLabModelById, type CreativeLabModelId } from '../constants/creativeLabsModels';

function resolveCreativeLabAdminHeaders(adminEmail?: string | null): Record<string, string> {
  const headers: Record<string, string> = {};
  const cleanEmail = adminEmail ? adminEmail.trim() : '';
  if (!isAdmin(cleanEmail)) return headers;
  headers['X-NL-Admin-Email'] = cleanEmail;
  let token =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_ADMIN_AUDIO_TOKEN?.trim() || '';
  if (!token && typeof window !== 'undefined') {
    try {
      token = (window.localStorage.getItem('nl_admin_token') || '').trim();
    } catch {
      // ignore storage errors
    }
  }
  if (token) {
    headers['X-NL-Admin-Token'] = token;
  }
  return headers;
}

export interface CreativeLabResult {
  id: string;
  modelId: CreativeLabModelId;
  modelName: string;
  prompt: string;
  mediaUrl: string;
  isSvg: boolean;
  isGlb?: boolean;
  isText?: boolean;
  textContent?: string;
  glbBlob?: Blob | null;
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
  pinnedRouteKey?: string;
  adminTestRouteKey?: string;
  adminTestSpaceId?: string;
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
      if (params.pinnedRouteKey) {
        fd.append('pinnedRouteKey', params.pinnedRouteKey);
      }

      const headers = resolveCreativeLabAdminHeaders(params.adminEmail);
      const isAdminRequest = Object.keys(headers).length > 0;
      if (isAdminRequest) {
        if (params.adminTestRouteKey) {
          fd.append('adminTestRouteKey', params.adminTestRouteKey);
        }
        if (params.adminTestSpaceId) {
          fd.append('adminTestSpaceId', params.adminTestSpaceId);
        }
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

      if (ctrl.signal.aborted) return;

      const jobToken = startData.jobToken;
      const startedAt = Date.now();
      let consecutivePollErrors = 0;
      setStatusMessage('جاري تنفيذ المعالجة البصرية الدقيقة في السحابة...');

      const pollOnce = async () => {
        pollTimerRef.current = null;
        if (ctrl.signal.aborted) return;
        if (Date.now() - startedAt > 180_000) {
          setIsRunning(false);
          setStatusMessage('');
          setErrorMessage('استغرقت المعالجة وقتاً أطول من المعتاد، يرجى المحاولة مرة أخرى.');
          return;
        }

        try {
          const pollRes = await fetch(
            `${WORKER_STUDIO_BASE}/studio/creative-lab/poll?jobToken=${encodeURIComponent(jobToken)}`,
            { method: 'GET', headers, signal: ctrl.signal },
          );
          if (ctrl.signal.aborted) return;
          if (!pollRes.ok) {
            throw new Error(`HTTP ${pollRes.status}`);
          }
          const pollData = (await pollRes.json().catch(() => null)) as {
            ok?: boolean;
            status?: string;
            mediaUrl?: string;
            textResult?: string;
            outputText?: string;
            content?: string;
            message?: string;
          } | null;
          if (ctrl.signal.aborted) return;

          consecutivePollErrors = 0;

          const statusStr = String(pollData?.status || '').toLowerCase();
          const inlineText =
            pollData?.textResult || pollData?.outputText || pollData?.content || '';
          if (
            (statusStr === 'completed' || statusStr === 'complete') &&
            (pollData?.mediaUrl || inlineText)
          ) {
            const mediaUrl = pollData?.mediaUrl || '';
            const isSvg = Boolean(spec.outputsSvg || /\.svg($|\?)/i.test(mediaUrl));
            const isGlb = Boolean(spec.outputsGlb || /\.(glb|gltf)($|\?)/i.test(mediaUrl));
            const isText = Boolean(
              spec.outputsText ||
                inlineText ||
                /\.(txt|md|json|html|tsx|jsx)($|\?)/i.test(mediaUrl),
            );

            let textContent = inlineText || undefined;
            let glbBlob: Blob | null = null;

            if (isText && !textContent && mediaUrl) {
              try {
                const txtRes = await fetch(mediaUrl, { signal: ctrl.signal });
                if (txtRes.ok) {
                  textContent = await txtRes.text();
                }
              } catch {
                // ignore text fetch failure; user can still download via mediaUrl
              }
            }
            if (ctrl.signal.aborted) return;

            if (isGlb && mediaUrl) {
              try {
                const glbRes = await fetch(mediaUrl, { signal: ctrl.signal });
                if (glbRes.ok) {
                  glbBlob = await glbRes.blob();
                }
              } catch {
                // ignore GLB fetch failure; user can still download via mediaUrl
              }
            }
            if (ctrl.signal.aborted) return;

            const item: CreativeLabResult = {
              id: `clab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              modelId: params.modelId,
              modelName: spec.name,
              prompt: params.prompt.trim(),
              mediaUrl,
              isSvg,
              isGlb,
              isText,
              textContent,
              glbBlob,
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

          if (!ctrl.signal.aborted) {
            pollTimerRef.current = window.setTimeout(() => {
              void pollOnce();
            }, 2500);
          }
        } catch (pollErr) {
          if (ctrl.signal.aborted) return;
          consecutivePollErrors += 1;
          if (consecutivePollErrors >= 5) {
            setIsRunning(false);
            setStatusMessage('');
            setErrorMessage(
              pollErr instanceof Error && pollErr.message
                ? `انقطع الاتصال أثناء متابعة المعالجة (${pollErr.message}). يرجى المحاولة مجدداً.`
                : 'انقطع الاتصال أثناء متابعة المعالجة، يرجى المحاولة مرة أخرى.',
            );
            return;
          }
          pollTimerRef.current = window.setTimeout(() => {
            void pollOnce();
          }, 2500);
        }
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
