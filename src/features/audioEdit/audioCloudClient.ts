/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stealth On-Demand Cloud Audio DSP Client (`/api/audio-cloud/*`).
 * Strictly preserves Stealth Zero-Leakage (never exposes infrastructure/provider names to regular users).
 */

import { WORKER_STUDIO_BASE } from '../sub/audioChunker';
import { clearWarmSession, getReadyWarmId } from '../../utils/cloudRunnerWarmClient';
import type {
  AudioEditParams,
  AudioExportFormat,
  AudioExportOptions,
  AudioSelectionRange,
  AudioSourceMeta,
} from './audioEdit.types';

export const AUDIO_CLOUD_MAX_ASSET_BYTES = 95 * 1024 * 1024;
export const AUDIO_CLOUD_JOB_STORAGE_KEY = 'nl_audio_edit_cloud_job_v1';
const AUDIO_CLOUD_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const AUDIO_CLOUD_SAFE_JOB_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;

const UNSAFE_STAGE_TOKEN_RE =
  /(?:https?:\/\/|github|hugging|cloudflare|hf\.co|workers\.dev|nl-audio|workflow|actions\/runs|runner)/i;

export type AudioCloudRemoteState = 'queued' | 'rendering' | 'completed' | 'failed' | 'cancelled';

export interface AudioCloudStatusResult {
  ok: boolean;
  jobId: string;
  state: AudioCloudRemoteState;
  progress: number;
  stage?: string;
  githubRunId?: string | null;
  downloadUrl: string;
  streamUrl: string;
  filename: string;
  sizeMb: number;
  error?: string;
}

export interface StoredAudioCloudJobRef {
  jobId: string;
  startedAt: number;
  title?: string;
  completed?: boolean;
}

export class AudioCloudClientError extends Error {
  readonly userMessage: string;
  readonly adminDiagnostic: string;
  readonly statusCode?: number;

  constructor(userMessage: string, adminDiagnostic: string, statusCode?: number) {
    super(userMessage);
    this.name = 'AudioCloudClientError';
    this.userMessage = userMessage;
    this.adminDiagnostic = adminDiagnostic;
    this.statusCode = statusCode;
  }
}

export function generateAudioCloudJobId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `au_${ts}_${rand}`;
}

export function resolveAudioCloudUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${WORKER_STUDIO_BASE}${normalized}`;
}

export function buildAudioCloudStreamUrl(downloadUrl: string): string {
  const resolved = resolveAudioCloudUrl(downloadUrl);
  if (!resolved) return '';
  return resolved.includes('?') ? `${resolved}&inline=1` : `${resolved}?inline=1`;
}

export function sanitizeAudioCloudStage(rawStage?: string | null): string | null {
  if (!rawStage) return null;
  const cleaned = String(rawStage).replace(/\s+/g, ' ').trim();
  if (!cleaned || UNSAFE_STAGE_TOKEN_RE.test(cleaned)) {
    return null;
  }
  return cleaned.slice(0, 120);
}

export function getAudioCloudArabicLabel(state: string, progress: number): string {
  if (state === 'cancelled') return 'تم إلغاء المعالجة السحابية.';
  if (state === 'failed') return 'تعذّرت المعالجة السحابية، يمكنك المحاولة مجدداً أو التصدير محلياً.';
  if (state === 'completed' || progress >= 100) return 'الملف الصوتي جاهز للاستماع والتنزيل';
  if (state === 'uploading' || state === 'queued' || progress < 25) return 'تجهيز ورفع الملف الصوتي';
  if (progress >= 80) return 'الترميز والماسترينغ النهائي';
  return 'معالجة سلسلة التأثيرات والماسترينغ السحابي';
}

/**
 * Recommends Cloud Audio DSP when the file is large, long, a heavy video, or lossless FLAC.
 */
export function shouldSuggestCloudAudioDsp(
  meta: AudioSourceMeta | null,
  format: AudioExportFormat,
): { recommended: boolean; reason: string | null } {
  if (format === 'flac') {
    return {
      recommended: true,
      reason: 'صيغة FLAC غير المضغوطة تُعالَج بدقة الاستوديو عبر المعالجة السحابية.',
    };
  }
  if (!meta) return { recommended: false, reason: null };
  const mb = meta.sizeBytes / (1024 * 1024);
  if (meta.isVideoSource && mb >= 50) {
    return {
      recommended: true,
      reason: `حجم الفيديو (${mb.toFixed(0)} MB) كبير؛ المعالجة السحابية أسرع وأكثر استقراراً.`,
    };
  }
  if (mb >= 30) {
    return {
      recommended: true,
      reason: `حجم الملف (${mb.toFixed(0)} MB) يتجاوز 30 MB؛ يُنصح بالمعالجة السحابية الاحترافية.`,
    };
  }
  if (meta.originalDurationSec >= 900) {
    return {
      recommended: true,
      reason: 'مدة الصوت تتجاوز 15 دقيقة؛ المعالجة السحابية توفر ماسترينغ سريع دون إجهاد الجهاز.',
    };
  }
  return { recommended: false, reason: null };
}

export function readStoredAudioCloudJob(): StoredAudioCloudJobRef | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUDIO_CLOUD_JOB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAudioCloudJobRef>;
    if (
      !parsed?.jobId ||
      typeof parsed.jobId !== 'string' ||
      !AUDIO_CLOUD_SAFE_JOB_ID_RE.test(parsed.jobId) ||
      typeof parsed.startedAt !== 'number' ||
      !Number.isFinite(parsed.startedAt)
    ) {
      return null;
    }
    if (Date.now() - parsed.startedAt > AUDIO_CLOUD_MAX_AGE_MS) {
      localStorage.removeItem(AUDIO_CLOUD_JOB_STORAGE_KEY);
      return null;
    }
    return {
      jobId: parsed.jobId,
      startedAt: parsed.startedAt,
      title: typeof parsed.title === 'string' ? parsed.title : undefined,
      completed: Boolean(parsed.completed),
    };
  } catch {
    return null;
  }
}

export function persistStoredAudioCloudJob(ref: StoredAudioCloudJobRef | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!ref) {
      localStorage.removeItem(AUDIO_CLOUD_JOB_STORAGE_KEY);
    } else {
      localStorage.setItem(AUDIO_CLOUD_JOB_STORAGE_KEY, JSON.stringify(ref));
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function uploadAudioCloudAsset(jobId: string, file: File): Promise<string> {
  if (file.size > AUDIO_CLOUD_MAX_ASSET_BYTES) {
    throw new AudioCloudClientError(
      'حجم الملف يتجاوز الحد الأقصى المسموح به للرفع السحابي (95 MB).',
      `Audio asset (${file.name}) size=${file.size} exceeds 95MB cap.`,
      413,
    );
  }

  const form = new FormData();
  form.append('jobId', jobId);
  form.append('file', file, file.name);

  let res: Response;
  try {
    res = await fetch(`${WORKER_STUDIO_BASE}/api/audio-cloud/upload-asset`, {
      method: 'POST',
      body: form,
    });
  } catch (err) {
    throw new AudioCloudClientError(
      'تعذّر رفع الملف الصوتي إلى خادم المعالجة. تحقّق من الاتصال وأعد المحاولة.',
      `Audio cloud upload network error: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let data: { ok?: boolean; url?: string; error?: string; status?: number } | null = null;
  try {
    data = (await res.json()) as { ok?: boolean; url?: string; error?: string; status?: number };
  } catch {
    data = null;
  }

  if (!res.ok || !data?.ok || !data.url) {
    throw new AudioCloudClientError(
      res.status === 413
        ? 'حجم الملف يتجاوز الحد المسموح به للرفع السحابي (95 MB).'
        : 'تعذّر تجهيز الملف الصوتي للمعالجة السحابية.',
      `Audio upload HTTP ${res.status}: ${data?.error || 'unknown'}`,
      res.status,
    );
  }

  return data.url;
}

export interface AudioCloudDispatchPayload {
  jobId: string;
  audioUrl: string;
  params: AudioEditParams;
  selection: AudioSelectionRange | null;
  exportOptions: AudioExportOptions;
}

export async function dispatchAudioCloudJob(args: {
  jobId: string;
  payload: AudioCloudDispatchPayload;
  warmId?: string | null;
}): Promise<{ ok: boolean; jobId: string; state: 'queued'; handoff?: 'warm' | 'cold' }> {
  const activeWarmId = args.warmId ?? getReadyWarmId();
  let res: Response;
  try {
    res = await fetch(`${WORKER_STUDIO_BASE}/api/audio-cloud/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: args.jobId,
        payload: args.payload,
        ...(activeWarmId ? { warmId: activeWarmId } : {}),
      }),
    });
  } catch (err) {
    throw new AudioCloudClientError(
      'تعذّر بدء المعالجة الصوتية السحابية في الوقت الحالي.',
      `Audio cloud dispatch network error: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let data: {
    ok?: boolean;
    jobId?: string;
    state?: 'queued';
    handoff?: 'warm' | 'cold';
    error?: string;
    detail?: string;
  } | null = null;
  try {
    data = (await res.json()) as {
      ok?: boolean;
      jobId?: string;
      state?: 'queued';
      handoff?: 'warm' | 'cold';
      error?: string;
      detail?: string;
    };
  } catch {
    data = null;
  }

  if (!res.ok || !data?.ok) {
    throw new AudioCloudClientError(
      res.status === 503
        ? 'خدمة المعالجة السحابية غير متاحة مؤقتاً. يمكنك استخدام التصدير المحلي الفوري.'
        : 'تعذّر إرسال مهمة المعالجة الصوتية السحابية.',
      `Audio dispatch HTTP ${res.status}: ${data?.error || 'unknown'} ${data?.detail || ''}`.trim(),
      res.status,
    );
  }

  if (data.handoff === 'warm') {
    clearWarmSession();
  }

  return {
    ok: true,
    jobId: data.jobId || args.jobId,
    state: 'queued',
    handoff: data.handoff,
  };
}

export async function fetchAudioCloudStatus(
  jobId: string,
  signal?: AbortSignal,
): Promise<AudioCloudStatusResult> {
  let res: Response;
  try {
    res = await fetch(
      `${WORKER_STUDIO_BASE}/api/audio-cloud/status/${encodeURIComponent(jobId)}`,
      { method: 'GET', cache: 'no-store', signal },
    );
  } catch (err) {
    throw new AudioCloudClientError(
      'انقطع الاتصال أثناء متابعة المعالجة الصوتية السحابية.',
      `Audio cloud status network error: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  interface AudioCloudStatusResponse {
    ok?: boolean;
    jobId?: string;
    state?: AudioCloudRemoteState;
    progress?: number;
    stage?: string;
    githubRunId?: string | null;
    downloadUrl?: string;
    filename?: string;
    sizeMb?: number;
    error?: string;
  }

  let data: AudioCloudStatusResponse | null = null;
  try {
    data = (await res.json()) as AudioCloudStatusResponse;
  } catch {
    data = null;
  }

  if (!res.ok || !data?.ok) {
    throw new AudioCloudClientError(
      res.status === 404
        ? 'تعذّر العثور على جلسة المعالجة الصوتية المطلوبة.'
        : 'تعذّر تحديث حالة المعالجة الصوتية السحابية.',
      `Audio status HTTP ${res.status}: ${data?.error || 'unknown'}`,
      res.status,
    );
  }

  const state: AudioCloudRemoteState =
    data.state === 'completed' ||
    data.state === 'failed' ||
    data.state === 'rendering' ||
    data.state === 'cancelled'
      ? data.state
      : 'queued';
  const progress = Math.max(0, Math.min(100, Number(data.progress) || 0));
  const downloadUrl = resolveAudioCloudUrl(
    data.downloadUrl || `/api/audio-cloud/download/${encodeURIComponent(jobId)}`,
  );

  return {
    ok: true,
    jobId: data.jobId || jobId,
    state,
    progress,
    stage: typeof data.stage === 'string' ? data.stage : undefined,
    githubRunId:
      typeof data.githubRunId === 'string' && data.githubRunId.trim()
        ? data.githubRunId.trim()
        : null,
    downloadUrl,
    streamUrl: buildAudioCloudStreamUrl(downloadUrl),
    filename: data.filename || `NL_Audio_${jobId}.mp3`,
    sizeMb: Number(data.sizeMb) || 0,
    error: data.error ? String(data.error) : undefined,
  };
}

export async function cancelAudioCloudJob(
  jobId: string,
): Promise<{ ok: boolean; jobId: string; state: 'cancelled' }> {
  let res: Response;
  try {
    res = await fetch(
      `${WORKER_STUDIO_BASE}/api/audio-cloud/cancel/${encodeURIComponent(jobId)}`,
      { method: 'POST', cache: 'no-store' },
    );
  } catch (err) {
    throw new AudioCloudClientError(
      'تعذّر إرسال طلب إلغاء المعالجة الصوتية السحابية.',
      `Audio cancel network error: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let data: { ok?: boolean; jobId?: string; error?: string } | null = null;
  try {
    data = (await res.json()) as { ok?: boolean; jobId?: string; error?: string };
  } catch {
    data = null;
  }

  if (!res.ok || !data?.ok) {
    throw new AudioCloudClientError(
      'تعذّر إيقاف المعالجة السحابية حالياً.',
      `Audio cancel HTTP ${res.status}: ${data?.error || 'unknown'}`,
      res.status,
    );
  }

  return {
    ok: true,
    jobId: data.jobId || jobId,
    state: 'cancelled',
  };
}
