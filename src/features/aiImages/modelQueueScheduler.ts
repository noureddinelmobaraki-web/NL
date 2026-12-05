/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Smart Per-Model FIFO Queue & 30-Second Cooldown Scheduler for NL AI Images Studio.
 *
 * Scheduling Rules:
 * 1. Different models run in parallel up to MAX_GLOBAL_CONCURRENT_JOBS (4).
 * 2. Same-model strict serialization + 30s (PER_MODEL_COOLDOWN_MS) mandatory cool-off
 *    between consecutive tasks on the same model (whether the previous task succeeded or failed).
 * 3. Tasks for other models never wait for Model A's 30s cooldown — they dispatch immediately.
 * 4. Supports clean cancellation of queued/cooldown jobs and active jobs via AbortController.
 * 5. Reactive snapshot subscription with a 1s countdown ticker that runs ONLY while active
 *    cooldowns exist and stops automatically when idle.
 */

import type { AiImageModelId } from './aiImagesTypes';

export const MAX_GLOBAL_CONCURRENT_JOBS = 4;
export const PER_MODEL_COOLDOWN_MS = 30_000;

export type ScheduledJobStatus = 'queued' | 'cooldown' | 'running';

export interface ScheduledJobDescriptor {
  id: string;
  modelId: AiImageModelId;
  status: ScheduledJobStatus;
  enqueuedAt: number;
  startedAt?: number;
  cooldownUntil?: number;
  cooldownRemainingSec: number;
}

export interface ModelQueueSchedulerSnapshot {
  activeJobs: ScheduledJobDescriptor[];
  waitingJobs: ScheduledJobDescriptor[];
  cooldownRemainingByModel: Partial<Record<AiImageModelId, number>>;
  cooldownUntilByModel: Partial<Record<AiImageModelId, number>>;
}

export interface EnqueueModelJobOptions {
  id: string;
  modelId: AiImageModelId;
  run: (signal: AbortSignal) => Promise<void>;
  onStart?: () => void;
  onCancel?: () => void;
  onFinish?: () => void;
}

export interface ModelQueueSchedulerOptions {
  maxGlobalConcurrent?: number;
  perModelCooldownMs?: number;
}

interface PendingEntry {
  id: string;
  modelId: AiImageModelId;
  enqueuedAt: number;
  run: (signal: AbortSignal) => Promise<void>;
  onStart?: () => void;
  onCancel?: () => void;
  onFinish?: () => void;
}

interface ActiveEntry extends PendingEntry {
  controller: AbortController;
  startedAt: number;
  cancelled: boolean;
}

export type ModelQueueSnapshotListener = (snapshot: ModelQueueSchedulerSnapshot) => void;

export class ModelQueueScheduler {
  private readonly maxGlobalConcurrent: number;
  private readonly perModelCooldownMs: number;
  private readonly activeByModel = new Map<AiImageModelId, ActiveEntry>();
  private readonly pendingQueue: PendingEntry[] = [];
  private readonly cooldownUntilByModel = new Map<AiImageModelId, number>();
  private readonly listeners = new Set<ModelQueueSnapshotListener>();
  private dispatchTimer: ReturnType<typeof setTimeout> | null = null;
  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private cachedSnapshot: ModelQueueSchedulerSnapshot | null = null;

  constructor(options?: ModelQueueSchedulerOptions) {
    this.maxGlobalConcurrent = Math.max(
      1,
      Math.floor(options?.maxGlobalConcurrent ?? MAX_GLOBAL_CONCURRENT_JOBS),
    );
    this.perModelCooldownMs = Math.max(
      0,
      Math.floor(options?.perModelCooldownMs ?? PER_MODEL_COOLDOWN_MS),
    );
  }

  enqueue(options: EnqueueModelJobOptions): { jobId: string; cancel: () => boolean } {
    const entry: PendingEntry = {
      id: options.id,
      modelId: options.modelId,
      enqueuedAt: Date.now(),
      run: options.run,
      onStart: options.onStart,
      onCancel: options.onCancel,
      onFinish: options.onFinish,
    };

    this.pendingQueue.push(entry);
    this.pump();
    this.emit();

    return {
      jobId: entry.id,
      cancel: () => this.cancelJob(entry.id),
    };
  }

  cancelJob(jobId: string): boolean {
    const pendingIdx = this.pendingQueue.findIndex((item) => item.id === jobId);
    if (pendingIdx >= 0) {
      const [removed] = this.pendingQueue.splice(pendingIdx, 1);
      try {
        removed.onCancel?.();
      } catch {
        /* non-fatal listener error */
      }
      this.pump();
      this.emit();
      return true;
    }

    for (const [modelId, active] of this.activeByModel.entries()) {
      if (active.id === jobId) {
        active.cancelled = true;
        this.activeByModel.delete(modelId);
        try {
          active.controller.abort();
        } catch {
          /* ignore */
        }
        try {
          active.onCancel?.();
        } catch {
          /* non-fatal listener error */
        }
        this.pump();
        this.emit();
        return true;
      }
    }

    return false;
  }

  getCooldownRemainingSec(modelId: AiImageModelId): number {
    const until = this.cooldownUntilByModel.get(modelId);
    if (!until) return 0;
    const remainingMs = until - Date.now();
    if (remainingMs <= 0) {
      this.cooldownUntilByModel.delete(modelId);
      return 0;
    }
    return Math.ceil(remainingMs / 1000);
  }

  getSnapshot(): ModelQueueSchedulerSnapshot {
    if (this.cachedSnapshot) {
      return this.cachedSnapshot;
    }
    const now = Date.now();
    this.pruneExpiredCooldowns(now);

    const activeJobs: ScheduledJobDescriptor[] = [];
    for (const active of this.activeByModel.values()) {
      activeJobs.push({
        id: active.id,
        modelId: active.modelId,
        status: 'running',
        enqueuedAt: active.enqueuedAt,
        startedAt: active.startedAt,
        cooldownRemainingSec: 0,
      });
    }

    const cooldownRemainingByModel: Partial<Record<AiImageModelId, number>> = {};
    const cooldownUntilByModel: Partial<Record<AiImageModelId, number>> = {};
    for (const [modelId, until] of this.cooldownUntilByModel.entries()) {
      const remMs = until - now;
      if (remMs > 0) {
        cooldownRemainingByModel[modelId] = Math.ceil(remMs / 1000);
        cooldownUntilByModel[modelId] = until;
      }
    }

    const waitingJobs: ScheduledJobDescriptor[] = this.pendingQueue.map((entry) => {
      const modelActive = this.activeByModel.has(entry.modelId);
      const until = this.cooldownUntilByModel.get(entry.modelId);
      const remMs = until ? until - now : 0;
      const inCooldown = !modelActive && remMs > 0;
      return {
        id: entry.id,
        modelId: entry.modelId,
        status: inCooldown ? 'cooldown' : 'queued',
        enqueuedAt: entry.enqueuedAt,
        cooldownUntil: inCooldown ? until : undefined,
        cooldownRemainingSec: inCooldown ? Math.ceil(remMs / 1000) : 0,
      };
    });

    this.cachedSnapshot = {
      activeJobs,
      waitingJobs,
      cooldownRemainingByModel,
      cooldownUntilByModel,
    };
    return this.cachedSnapshot;
  }

  subscribe(listener: ModelQueueSnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    if (this.dispatchTimer !== null) {
      clearTimeout(this.dispatchTimer);
      this.dispatchTimer = null;
    }
    if (this.tickInterval !== null) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    for (const active of this.activeByModel.values()) {
      active.cancelled = true;
      try {
        active.controller.abort();
      } catch {
        /* ignore */
      }
    }
    this.activeByModel.clear();
    this.pendingQueue.length = 0;
    this.cooldownUntilByModel.clear();
    this.cachedSnapshot = null;
  }

  private pruneExpiredCooldowns(now: number): void {
    for (const [modelId, until] of this.cooldownUntilByModel.entries()) {
      if (until <= now) {
        this.cooldownUntilByModel.delete(modelId);
      }
    }
  }

  private pump(): void {
    const now = Date.now();
    this.pruneExpiredCooldowns(now);

    const blockedModelsInPass = new Set<AiImageModelId>();
    let idx = 0;

    while (
      idx < this.pendingQueue.length &&
      this.activeByModel.size < this.maxGlobalConcurrent
    ) {
      const entry = this.pendingQueue[idx];

      // Strict per-model FIFO: if an earlier job for this model is running or blocked, skip later jobs for this model.
      if (this.activeByModel.has(entry.modelId) || blockedModelsInPass.has(entry.modelId)) {
        blockedModelsInPass.add(entry.modelId);
        idx += 1;
        continue;
      }

      const cooldownUntil = this.cooldownUntilByModel.get(entry.modelId) ?? 0;
      if (cooldownUntil > now) {
        blockedModelsInPass.add(entry.modelId);
        idx += 1;
        continue;
      }

      // Eligible to dispatch immediately
      this.pendingQueue.splice(idx, 1);
      this.startEntry(entry, now);
    }

    this.syncTimers();
  }

  private startEntry(entry: PendingEntry, startedAt: number): void {
    const controller = new AbortController();
    const active: ActiveEntry = {
      ...entry,
      controller,
      startedAt,
      cancelled: false,
    };
    this.activeByModel.set(entry.modelId, active);
    this.cachedSnapshot = null;

    try {
      entry.onStart?.();
    } catch {
      /* non-fatal callback error */
    }

    Promise.resolve()
      .then(() => entry.run(controller.signal))
      .catch(() => {
        /* caller handles errors inside run; scheduler always advances cleanly */
      })
      .finally(() => {
        const currentActive = this.activeByModel.get(entry.modelId);
        const stillOwnsSlot = currentActive === active;
        if (stillOwnsSlot) {
          this.activeByModel.delete(entry.modelId);
        }

        if (!active.cancelled && this.perModelCooldownMs > 0) {
          this.cooldownUntilByModel.set(
            entry.modelId,
            Date.now() + this.perModelCooldownMs,
          );
        }

        try {
          entry.onFinish?.();
        } catch {
          /* non-fatal callback error */
        }

        this.pump();
        this.emit();
      });
  }

  private syncTimers(): void {
    const now = Date.now();
    this.pruneExpiredCooldowns(now);

    if (this.dispatchTimer !== null) {
      clearTimeout(this.dispatchTimer);
      this.dispatchTimer = null;
    }

    // Find soonest cooldown expiry among models that have waiting jobs
    let soonestWakeMs = Infinity;
    for (const entry of this.pendingQueue) {
      if (this.activeByModel.has(entry.modelId)) continue;
      const until = this.cooldownUntilByModel.get(entry.modelId);
      if (until && until > now) {
        const delay = until - now;
        if (delay < soonestWakeMs) {
          soonestWakeMs = delay;
        }
      }
    }

    if (Number.isFinite(soonestWakeMs) && soonestWakeMs < Infinity) {
      this.dispatchTimer = setTimeout(() => {
        this.dispatchTimer = null;
        this.pump();
        this.emit();
      }, Math.max(0, soonestWakeMs));
    }

    // 1-second reactive countdown ticker: active ONLY while at least one cooldown exists
    if (this.cooldownUntilByModel.size > 0) {
      if (this.tickInterval === null) {
        this.tickInterval = setInterval(() => {
          const tickNow = Date.now();
          this.pruneExpiredCooldowns(tickNow);
          this.pump();
          this.emit();
          if (this.cooldownUntilByModel.size === 0 && this.tickInterval !== null) {
            clearInterval(this.tickInterval);
            this.tickInterval = null;
          }
        }, 1000);
      }
    } else if (this.tickInterval !== null) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  private emit(): void {
    this.cachedSnapshot = null;
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        /* ignore subscriber failure */
      }
    }
  }
}

export function createModelQueueScheduler(
  options?: ModelQueueSchedulerOptions,
): ModelQueueScheduler {
  return new ModelQueueScheduler(options);
}

export const studioModelQueueScheduler = createModelQueueScheduler();
