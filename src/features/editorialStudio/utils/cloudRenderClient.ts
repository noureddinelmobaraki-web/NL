import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import { clearWarmSession, getReadyWarmId } from '../../../utils/cloudRunnerWarmClient';
import type { PythonEditorialPayload } from './cloudRenderMapper';

export type CloudAssetKind = 'audio' | 'cover' | 'bg' | 'overlay' | 'frame';
export type CloudJobRemoteState = 'queued' | 'rendering' | 'completed' | 'failed' | 'cancelled';

export const EDITORIAL_CLOUD_MAX_ASSET_BYTES = 95 * 1024 * 1024;

export interface CloudRenderStatusResult {
  ok: boolean;
  jobId: string;
  state: CloudJobRemoteState;
  progress: number;
  stage?: string;
  frame?: number | null;
  totalFrames?: number | null;
  currentFps?: number | null;
  slices?: number | null;
  githubRunId?: string | null;
  updatedAt?: string | null;
  downloadUrl: string;
  previewUrl: string;
  filename: string;
  sizeMb: number;
  previewSizeMb: number;
  hasLightweightPreview: boolean;
  error?: string;
}

export class CloudRenderClientError extends Error {
  readonly userMessage: string;
  readonly adminDiagnostic: string;
  readonly statusCode?: number;

  constructor(userMessage: string, adminDiagnostic: string, statusCode?: number) {
    super(userMessage);
    this.name = 'CloudRenderClientError';
    this.userMessage = userMessage;
    this.adminDiagnostic = adminDiagnostic;
    this.statusCode = statusCode;
  }
}

export function generateCloudJobId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `ed_${ts}_${rand}`;
}

export function resolveCloudMediaUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${WORKER_STUDIO_BASE}${normalized}`;
}

export function buildCloudPreviewUrl(downloadUrl: string): string {
  const resolved = resolveCloudMediaUrl(downloadUrl);
  if (!resolved) return '';
  return resolved.includes('?') ? `${resolved}&inline=1&preview=1` : `${resolved}?inline=1&preview=1`;
}

export function getCloudStageArabicLabel(state: string, progress: number): string {
  if (state === 'cancelled') return 'تم إلغاء المعالجة السحابية.';
  if (state === 'failed') return 'تعذّرت المعالجة السحابية، يمكنك المحاولة مجدداً.';
  if (state === 'completed' || progress >= 100) return 'الفيديو جاهز للتنزيل';
  if (state === 'uploading' || state === 'queued' || progress < 25) return 'تجهيز الملفات';
  if (progress >= 82) return 'دمج الصوت عالي الجودة';
  return 'رندرة الإطارات المتوازية';
}

const UNSAFE_STAGE_TOKEN_RE =
  /(?:https?:\/\/|github|hugging|cloudflare|hf\.co|workers\.dev|nl-audio|workflow|actions\/runs|runner)/i;

export function sanitizeCloudStageText(rawStage?: string | null): string | null {
  if (!rawStage) return null;
  const cleaned = String(rawStage).replace(/\s+/g, ' ').trim();
  if (!cleaned || UNSAFE_STAGE_TOKEN_RE.test(cleaned)) {
    return null;
  }
  return cleaned.slice(0, 120);
}

export async function uploadEditorialCloudAsset(
  jobId: string,
  kind: CloudAssetKind,
  file: File,
): Promise<string> {
  if (file.size > EDITORIAL_CLOUD_MAX_ASSET_BYTES) {
    throw new CloudRenderClientError(
      'حجم أحد الملفات المرفقة يتجاوز الحد الأقصى المسموح به للرندرة السحابية (95 MB).',
      `Asset ${kind} (${file.name}) size=${file.size} exceeds 95MB cap.`,
      413,
    );
  }

  const form = new FormData();
  form.append('jobId', jobId);
  form.append('kind', kind);
  form.append('file', file, file.name);

  let res: Response;
  try {
    res = await fetch(`${WORKER_STUDIO_BASE}/api/editorial-cloud/upload-asset`, {
      method: 'POST',
      body: form,
    });
  } catch (err) {
    throw new CloudRenderClientError(
      'تعذّر رفع ملفات المشروع إلى خادم المعالجة. تحقّق من الاتصال وأعد المحاولة.',
      `Network error uploading ${kind}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let data: { ok?: boolean; url?: string; error?: string; status?: number } | null = null;
  try {
    data = (await res.json()) as { ok?: boolean; url?: string; error?: string; status?: number };
  } catch {
    data = null;
  }

  if (!res.ok || !data?.ok || !data.url) {
    const userMsg =
      res.status === 413
        ? 'حجم الملف المرفق يتجاوز الحد المسموح به للرفع السحابي (95 MB).'
        : 'تعذّر تجهيز ملفات المشروع للرندرة السحابية. يرجى المحاولة مجدداً.';
    const diag = `Upload ${kind} HTTP ${res.status}: ${data?.error || 'unknown'} (upstream=${data?.status ?? '-'})`;
    throw new CloudRenderClientError(userMsg, diag, res.status);
  }

  return data.url;
}

export async function dispatchEditorialCloudJob(params: {
  jobId: string;
  slices?: number | 'auto';
  payload: PythonEditorialPayload;
  warmId?: string | null;
}): Promise<{
  ok: boolean;
  jobId: string;
  state: 'queued';
  slices?: number;
  handoff?: 'warm' | 'cold';
}> {
  const activeWarmId = params.warmId ?? getReadyWarmId();
  let res: Response;
  try {
    res = await fetch(`${WORKER_STUDIO_BASE}/api/editorial-cloud/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: params.jobId,
        slices: params.slices ?? 'auto',
        payload: params.payload,
        ...(activeWarmId ? { warmId: activeWarmId } : {}),
      }),
    });
  } catch (err) {
    throw new CloudRenderClientError(
      'تعذّر بدء المعالجة السحابية في الوقت الحالي. يرجى المحاولة بعد قليل.',
      `Network error dispatching ${params.jobId}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let data: {
    ok?: boolean;
    jobId?: string;
    state?: 'queued';
    slices?: number;
    handoff?: 'warm' | 'cold';
    error?: string;
    status?: number;
    detail?: string;
  } | null = null;
  try {
    data = (await res.json()) as {
      ok?: boolean;
      jobId?: string;
      state?: 'queued';
      slices?: number;
      handoff?: 'warm' | 'cold';
      error?: string;
      status?: number;
      detail?: string;
    };
  } catch {
    data = null;
  }

  if (!res.ok || !data?.ok) {
    const userMsg =
      res.status === 503
        ? 'خدمة المعالجة السحابية غير متاحة مؤقتاً. يمكنك استخدام التصدير المحلي مؤقتاً.'
        : 'تعذّر إرسال مهمة الرندرة السحابية. يرجى المحاولة مجدداً.';
    const diag = `Dispatch HTTP ${res.status}: ${data?.error || 'unknown'} status=${data?.status ?? '-'} ${data?.detail || ''}`.trim();
    throw new CloudRenderClientError(userMsg, diag, res.status);
  }

  if (data.handoff === 'warm') {
    clearWarmSession();
  }

  const resolvedSlices =
    typeof data.slices === 'number' && Number.isFinite(data.slices) && data.slices >= 1
      ? Math.round(data.slices)
      : typeof params.slices === 'number' && Number.isFinite(params.slices)
        ? Math.round(params.slices)
        : undefined;

  return {
    ok: true,
    jobId: data.jobId || params.jobId,
    state: 'queued',
    slices: resolvedSlices,
    handoff: data.handoff,
  };
}

function toFiniteNumberOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

export async function fetchEditorialCloudStatus(
  jobId: string,
  signal?: AbortSignal,
): Promise<CloudRenderStatusResult> {
  let res: Response;
  try {
    res = await fetch(
      `${WORKER_STUDIO_BASE}/api/editorial-cloud/status/${encodeURIComponent(jobId)}`,
      {
        method: 'GET',
        cache: 'no-store',
        signal,
      },
    );
  } catch (err) {
    throw new CloudRenderClientError(
      'انقطع الاتصال أثناء متابعة تقدم الرندرة السحابية.',
      `Status poll network error for ${jobId}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let data: {
    ok?: boolean;
    jobId?: string;
    state?: CloudJobRemoteState;
    progress?: number;
    stage?: string;
    frame?: number | null;
    totalFrames?: number | null;
    currentFps?: number | null;
    slices?: number | null;
    githubRunId?: string | null;
    updatedAt?: string | null;
    downloadUrl?: string;
    filename?: string;
    sizeMb?: number;
    previewSizeMb?: number;
    hasLightweightPreview?: boolean;
    error?: string;
  } | null = null;

  try {
    data = (await res.json()) as {
      ok?: boolean;
      jobId?: string;
      state?: CloudJobRemoteState;
      progress?: number;
      stage?: string;
      frame?: number | null;
      totalFrames?: number | null;
      currentFps?: number | null;
      slices?: number | null;
      githubRunId?: string | null;
      updatedAt?: string | null;
      downloadUrl?: string;
      filename?: string;
      sizeMb?: number;
      previewSizeMb?: number;
      hasLightweightPreview?: boolean;
      error?: string;
    };
  } catch {
    data = null;
  }

  if (!res.ok || !data?.ok) {
    throw new CloudRenderClientError(
      res.status === 404
        ? 'تعذّر العثور على جلسة المعالجة السحابية المطلوبة.'
        : 'تعذّر تحديث حالة المعالجة السحابية.',
      `Status HTTP ${res.status} for ${jobId}: ${data?.error || 'unknown'}`,
      res.status,
    );
  }

  const state: CloudJobRemoteState =
    data.state === 'completed' ||
    data.state === 'failed' ||
    data.state === 'rendering' ||
    data.state === 'cancelled'
      ? data.state
      : 'queued';
  const progress = Math.max(0, Math.min(100, Number(data.progress) || 0));
  const fullDownloadUrl = resolveCloudMediaUrl(
    data.downloadUrl || `/api/editorial-cloud/download/${encodeURIComponent(jobId)}`,
  );

  return {
    ok: true,
    jobId: data.jobId || jobId,
    state,
    progress,
    stage: typeof data.stage === 'string' ? data.stage : undefined,
    frame: toFiniteNumberOrNull(data.frame),
    totalFrames: toFiniteNumberOrNull(data.totalFrames),
    currentFps: toFiniteNumberOrNull(data.currentFps),
    slices: toFiniteNumberOrNull(data.slices),
    githubRunId:
      typeof data.githubRunId === 'string' && data.githubRunId.trim()
        ? data.githubRunId.trim()
        : null,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
    downloadUrl: fullDownloadUrl,
    previewUrl: buildCloudPreviewUrl(fullDownloadUrl),
    filename: data.filename || `NL_Editorial_${jobId}.mp4`,
    sizeMb: Number(data.sizeMb) || 0,
    previewSizeMb: Number(data.previewSizeMb) || 0,
    hasLightweightPreview: Boolean(data.hasLightweightPreview),
    error: data.error ? String(data.error) : undefined,
  };
}

export async function cancelEditorialCloudJob(
  jobId: string,
): Promise<{ ok: boolean; jobId: string; state: 'cancelled' }> {
  let res: Response;
  try {
    res = await fetch(
      `${WORKER_STUDIO_BASE}/api/editorial-cloud/cancel/${encodeURIComponent(jobId)}`,
      {
        method: 'POST',
        cache: 'no-store',
      },
    );
  } catch (err) {
    throw new CloudRenderClientError(
      'تعذّر إرسال طلب إلغاء المعالجة السحابية حالياً.',
      `Cancel network error for ${jobId}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let data: { ok?: boolean; jobId?: string; state?: string; error?: string } | null = null;
  try {
    data = (await res.json()) as { ok?: boolean; jobId?: string; state?: string; error?: string };
  } catch {
    data = null;
  }

  if (!res.ok || !data?.ok) {
    throw new CloudRenderClientError(
      'تعذّر إيقاف المعالجة السحابية حالياً.',
      `Cancel HTTP ${res.status} for ${jobId}: ${data?.error || 'unknown'}`,
      res.status,
    );
  }

  return {
    ok: true,
    jobId: data.jobId || jobId,
    state: 'cancelled',
  };
}
