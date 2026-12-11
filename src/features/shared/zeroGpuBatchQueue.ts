/**
 * Strict Per-Model Multi-Model Concurrency Queue for ZeroGPU Studios (AI Images, AI Music, AI Video).
 *
 * Guarantees:
 * - Bounded concurrency (default maxConcurrent = 2, configurable 1..3) so parallel models
 *   never saturate HF ZeroGPU token/IP quotas simultaneously.
 * - Strict per-job parameter isolation via deep cloning (File/Blob references preserved safely).
 * - Dedicated AbortController per job for independent cancellation of queued or running jobs.
 * - Strict fault isolation: failure, timeout, or cancellation of one job frees its slot
 *   immediately and dispatches the next waiting job without affecting other models.
 */

export const DEFAULT_ZEROGPU_MAX_CONCURRENT = 2;
export const MAX_ZEROGPU_CONCURRENT_LIMIT = 3;

export interface ZeroGpuHeartbeatInfo {
  elapsedMs: number;
  stage: string;
  tokenSlot?: number;
  space?: string;
}

export interface ZeroGpuQueueRunContext<TParams> {
  id: string;
  modelId: string;
  params: TParams;
  signal: AbortSignal;
  emitHeartbeat: (info: ZeroGpuHeartbeatInfo) => void;
}

export interface ZeroGpuBatchJobConfig<TParams, TResult> {
  id: string;
  modelId: string;
  params: TParams;
  run: (ctx: ZeroGpuQueueRunContext<TParams>) => Promise<TResult>;
  onQueued?: (position: number) => void;
  onStart?: () => void;
  onHeartbeat?: (elapsedMs: number, stage: string, tokenSlot?: number, space?: string) => void;
  onComplete?: (result: TResult) => void;
  onError?: (err: unknown) => void;
  onCancel?: () => void;
}

export interface ZeroGpuBatchQueueSnapshot {
  runningIds: string[];
  queuedIds: string[];
  activeCount: number;
  queuedCount: number;
  maxConcurrent: number;
}

export type ZeroGpuBatchQueueListener = (snapshot: ZeroGpuBatchQueueSnapshot) => void;

export function cloneIsolatedJobParams<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T;
  }
  if (value instanceof ArrayBuffer) {
    return value.slice(0) as unknown as T;
  }
  if (ArrayBuffer.isView(value)) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneIsolatedJobParams(item)) as unknown as T;
  }
  const copy: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (typeof val === 'function') continue;
    copy[key] = cloneIsolatedJobParams(val);
  }
  return copy as T;
}

export function formatZeroGpuStageAr(
  stage: string,
  elapsedMs = 0,
  tokenSlot?: number,
  queuePosition?: number,
): string {
  const sec = Math.max(0, Math.round(elapsedMs / 1000));
  switch (stage) {
    case 'queued':
      return queuePosition ? `في الطابور (#${queuePosition})...` : 'في الطابور...';
    case 'connecting':
      return 'توصيل المساحة السحابية...';
    case 'submitting':
      return 'إرسال طلب التوليد...';
    case 'retrying_token':
      return tokenSlot && tokenSlot > 0
        ? `تدوير المسار #${tokenSlot}...`
        : 'إعادة المحاولة عبر مسار بديل...';
    case 'retrying_positional':
      return 'إعادة ضبط توافق المحرك...';
    case 'switching_space':
      return 'التحويل إلى مسار بديل...';
    case 'finalizing':
      return 'تجهيز الملف النهائي...';
    case 'completed':
      return 'اكتمل';
    case 'generating':
    default:
      return sec > 0 ? `جاري التوليد... ${sec}s` : 'جاري التوليد...';
  }
}

interface InternalQueuedJob<TParams = unknown, TResult = unknown> {
  id: string;
  modelId: string;
  params: TParams;
  run: (ctx: ZeroGpuQueueRunContext<TParams>) => Promise<TResult>;
  onQueued?: (position: number) => void;
  onStart?: () => void;
  onHeartbeat?: (elapsedMs: number, stage: string, tokenSlot?: number, space?: string) => void;
  onComplete?: (result: TResult) => void;
  onError?: (err: unknown) => void;
  onCancel?: () => void;
  resolve: (value: TResult) => void;
  reject: (reason?: unknown) => void;
}

interface InternalRunningJob extends InternalQueuedJob {
  controller: AbortController;
  cancelled: boolean;
}

function createAbortError(message = 'Job cancelled'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

export class ZeroGpuBatchQueue {
  private maxConcurrent: number;
  private readonly running = new Map<string, InternalRunningJob>();
  private readonly waiting: InternalQueuedJob[] = [];
  private readonly listeners = new Set<ZeroGpuBatchQueueListener>();

  constructor(options?: { maxConcurrent?: number }) {
    this.maxConcurrent = this.clampConcurrency(
      options?.maxConcurrent ?? DEFAULT_ZEROGPU_MAX_CONCURRENT,
    );
  }

  private clampConcurrency(value: number): number {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n) || n < 1) return DEFAULT_ZEROGPU_MAX_CONCURRENT;
    return Math.min(MAX_ZEROGPU_CONCURRENT_LIMIT, Math.max(1, n));
  }

  getMaxConcurrent(): number {
    return this.maxConcurrent;
  }

  setMaxConcurrent(limit: number): void {
    this.maxConcurrent = this.clampConcurrency(limit);
    this.pump();
    this.emitSnapshot();
  }

  enqueue<TParams, TResult>(
    config: ZeroGpuBatchJobConfig<TParams, TResult>,
  ): { jobId: string; cancel: () => boolean; promise: Promise<TResult> } {
    const isolatedParams = cloneIsolatedJobParams(config.params);

    let resolveFn!: (value: TResult) => void;
    let rejectFn!: (reason?: unknown) => void;
    const promise = new Promise<TResult>((resolve, reject) => {
      resolveFn = resolve;
      rejectFn = reject;
    });

    const entry: InternalQueuedJob<TParams, TResult> = {
      id: config.id,
      modelId: config.modelId,
      params: isolatedParams,
      run: config.run,
      onQueued: config.onQueued,
      onStart: config.onStart,
      onHeartbeat: config.onHeartbeat,
      onComplete: config.onComplete,
      onError: config.onError,
      onCancel: config.onCancel,
      resolve: resolveFn,
      reject: rejectFn,
    };

    this.waiting.push(entry as unknown as InternalQueuedJob);
    this.pump();
    this.notifyWaitingPositions();
    this.emitSnapshot();

    return {
      jobId: config.id,
      cancel: () => this.cancel(config.id),
      promise,
    };
  }

  cancel(jobId: string): boolean {
    const waitIdx = this.waiting.findIndex((item) => item.id === jobId);
    if (waitIdx >= 0) {
      const [removed] = this.waiting.splice(waitIdx, 1);
      try {
        removed.onCancel?.();
      } catch {
        /* isolate listener error */
      }
      removed.reject(createAbortError('Queued job cancelled'));
      this.notifyWaitingPositions();
      this.emitSnapshot();
      return true;
    }

    const active = this.running.get(jobId);
    if (active) {
      active.cancelled = true;
      this.running.delete(jobId);
      try {
        active.controller.abort();
      } catch {
        /* ignore abort errors */
      }
      try {
        active.onCancel?.();
      } catch {
        /* isolate listener error */
      }
      active.reject(createAbortError('Running job cancelled'));
      this.pump();
      this.notifyWaitingPositions();
      this.emitSnapshot();
      return true;
    }

    return false;
  }

  cancelAll(): void {
    const queuedCopy = this.waiting.splice(0, this.waiting.length);
    for (const item of queuedCopy) {
      try {
        item.onCancel?.();
      } catch {
        /* ignore */
      }
      item.reject(createAbortError('Batch queue cleared'));
    }

    const activeEntries = Array.from(this.running.values());
    this.running.clear();
    for (const active of activeEntries) {
      active.cancelled = true;
      try {
        active.controller.abort();
      } catch {
        /* ignore */
      }
      try {
        active.onCancel?.();
      } catch {
        /* ignore */
      }
      active.reject(createAbortError('Batch queue cleared'));
    }
    this.emitSnapshot();
  }

  getSnapshot(): ZeroGpuBatchQueueSnapshot {
    return {
      runningIds: Array.from(this.running.keys()),
      queuedIds: this.waiting.map((item) => item.id),
      activeCount: this.running.size,
      queuedCount: this.waiting.length,
      maxConcurrent: this.maxConcurrent,
    };
  }

  subscribe(listener: ZeroGpuBatchQueueListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private pump(): void {
    while (this.running.size < this.maxConcurrent && this.waiting.length > 0) {
      const next = this.waiting.shift();
      if (!next) break;
      this.startJob(next);
    }
  }

  private startJob(entry: InternalQueuedJob): void {
    const controller = new AbortController();
    const active: InternalRunningJob = {
      ...entry,
      controller,
      cancelled: false,
    };
    this.running.set(active.id, active);

    try {
      active.onStart?.();
    } catch {
      /* isolate callback errors */
    }

    const emitHeartbeat = (info: ZeroGpuHeartbeatInfo) => {
      if (active.cancelled || controller.signal.aborted) return;
      try {
        active.onHeartbeat?.(info.elapsedMs, info.stage, info.tokenSlot, info.space);
      } catch {
        /* isolate callback errors */
      }
    };

    Promise.resolve()
      .then(() =>
        active.run({
          id: active.id,
          modelId: active.modelId,
          params: active.params,
          signal: controller.signal,
          emitHeartbeat,
        }),
      )
      .then((result) => {
        if (active.cancelled) return;
        this.running.delete(active.id);
        try {
          active.onComplete?.(result);
        } catch {
          /* isolate callback errors */
        }
        active.resolve(result);
      })
      .catch((err) => {
        if (active.cancelled) return;
        this.running.delete(active.id);
        try {
          active.onError?.(err);
        } catch {
          /* isolate callback errors */
        }
        active.reject(err);
      })
      .finally(() => {
        if (this.running.get(active.id) === active) {
          this.running.delete(active.id);
        }
        this.pump();
        this.notifyWaitingPositions();
        this.emitSnapshot();
      });
  }

  private notifyWaitingPositions(): void {
    const activeCount = this.running.size;
    for (let idx = 0; idx < this.waiting.length; idx += 1) {
      const item = this.waiting[idx];
      try {
        item.onQueued?.(activeCount + idx + 1);
      } catch {
        /* isolate callback errors */
      }
    }
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        /* ignore subscriber error */
      }
    }
  }
}

export function createZeroGpuBatchQueue(options?: {
  maxConcurrent?: number;
}): ZeroGpuBatchQueue {
  return new ZeroGpuBatchQueue(options);
}
