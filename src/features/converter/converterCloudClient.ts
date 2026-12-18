/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stealth Cloud Converter Client (`/api/converter-cloud/*`).
 * Never leaks infrastructure provider names or internal runner paths to end users.
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import { getReadyWarmId, clearWarmSession } from '../../utils/cloudRunnerWarmClient';

export type ConverterCloudRemoteState =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ConverterCloudStatusResult {
  ok: boolean;
  jobId: string;
  state: ConverterCloudRemoteState;
  progress: number;
  stage?: string;
  fps?: number | null;
  speedX?: number | null;
  frame?: number | null;
  totalFrames?: number | null;
  githubRunId?: string | null;
  updatedAt?: string | null;
  downloadUrl?: string;
  filename?: string;
  mimeType?: string;
  sizeMb?: number;
  error?: string;
}

export interface ConverterCloudUploadResult {
  ok: boolean;
  url: string;
  filename: string;
  sizeBytes: number;
}

export interface ConverterCloudDispatchResult {
  ok: boolean;
  jobId: string;
  state: 'queued';
  handoff?: 'warm' | 'cold';
}

export function createConverterCloudJobId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `conv_${ts}_${rand}`;
}

export async function uploadConverterCloudAsset(
  jobId: string,
  file: File,
  signal?: AbortSignal,
): Promise<ConverterCloudUploadResult> {
  const form = new FormData();
  form.append('jobId', jobId);
  form.append('file', file, file.name);

  const res = await fetch(`${WORKER_STUDIO_BASE}/api/converter-cloud/upload-asset`, {
    method: 'POST',
    body: form,
    signal,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    if (res.status === 413) {
      throw new Error('حجم الملف يتجاوز الحد المسموح به للرفع السحابي (250 MB).');
    }
    throw new Error(
      errBody?.error === 'hf_token_missing'
        ? 'المعالجة السحابية غير مفعّلة حالياً على الخادم.'
        : `تعذر رفع الملف للمعالج السحابي (رمز ${res.status}).`,
    );
  }

  const data = (await res.json()) as ConverterCloudUploadResult;
  if (!data?.ok || !data.url) {
    throw new Error('استجابة غير مكتملة أثناء رفع الملف السحابي.');
  }
  return data;
}

export async function dispatchConverterCloudJob(
  jobId: string,
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<ConverterCloudDispatchResult> {
  const warmId = getReadyWarmId();
  const res = await fetch(`${WORKER_STUDIO_BASE}/api/converter-cloud/dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      jobId,
      payload,
      ...(warmId ? { warmId } : {}),
    }),
    signal,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new Error(
      errBody?.error === 'cloud_converter_not_configured'
        ? 'خدمة التحويل السحابي غير مفعّلة حالياً.'
        : `تعذر بدء التحويل السحابي (رمز ${res.status}).`,
    );
  }

  const data = (await res.json()) as ConverterCloudDispatchResult;
  if (data.handoff === 'warm') {
    clearWarmSession();
  }
  return data;
}

export async function fetchConverterCloudStatus(
  jobId: string,
  signal?: AbortSignal,
): Promise<ConverterCloudStatusResult> {
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/api/converter-cloud/status/${encodeURIComponent(jobId)}?t=${Date.now()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    },
  );

  if (!res.ok) {
    throw new Error(`تعذر متابعة حالة التحويل السحابي (رمز ${res.status}).`);
  }

  const data = (await res.json()) as ConverterCloudStatusResult;
  return {
    ok: Boolean(data.ok),
    jobId: data.jobId || jobId,
    state: data.state || 'queued',
    progress: Math.max(0, Math.min(100, Number(data.progress) || 0)),
    stage: typeof data.stage === 'string' ? data.stage : undefined,
    fps: typeof data.fps === 'number' && Number.isFinite(data.fps) ? data.fps : null,
    speedX: typeof data.speedX === 'number' && Number.isFinite(data.speedX) ? data.speedX : null,
    frame: typeof data.frame === 'number' && Number.isFinite(data.frame) ? data.frame : null,
    totalFrames:
      typeof data.totalFrames === 'number' && Number.isFinite(data.totalFrames)
        ? data.totalFrames
        : null,
    githubRunId: typeof data.githubRunId === 'string' ? data.githubRunId : null,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
    downloadUrl:
      typeof data.downloadUrl === 'string'
        ? data.downloadUrl.startsWith('http')
          ? data.downloadUrl
          : `${WORKER_STUDIO_BASE}${data.downloadUrl}`
        : `${WORKER_STUDIO_BASE}/api/converter-cloud/download/${encodeURIComponent(jobId)}`,
    filename: typeof data.filename === 'string' ? data.filename : undefined,
    mimeType: typeof data.mimeType === 'string' ? data.mimeType : undefined,
    sizeMb: typeof data.sizeMb === 'number' ? data.sizeMb : undefined,
    error: typeof data.error === 'string' ? data.error : undefined,
  };
}

export async function cancelConverterCloudJob(
  jobId: string,
): Promise<{ ok: boolean; jobId: string; state: 'cancelled' }> {
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/api/converter-cloud/cancel/${encodeURIComponent(jobId)}`,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
    },
  );
  if (!res.ok) {
    throw new Error(`تعذر إلغاء المهمة السحابية (رمز ${res.status}).`);
  }
  const data = await res.json().catch(() => ({}));
  return {
    ok: Boolean(data?.ok ?? true),
    jobId: String(data?.jobId || jobId),
    state: 'cancelled',
  };
}

export async function downloadConverterCloudBlob(
  jobId: string,
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename?: string }> {
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/api/converter-cloud/download/${encodeURIComponent(jobId)}`,
    {
      method: 'GET',
      signal,
    },
  );
  if (!res.ok) {
    throw new Error(`تعذر تنزيل الملف الناتج من السحابة (رمز ${res.status}).`);
  }
  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const fnMatch = /filename="([^"]+)"/.exec(disp);
  return {
    blob,
    filename: fnMatch ? fnMatch[1] : undefined,
  };
}
