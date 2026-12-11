import { resolveBackupPreviewUrl } from '../services/battleCatalogOrchestrator';
import type { BattleCompetitor } from '../types/battleTypes';

export type AudioWarmPriority = 'immediate' | 'lookahead';
export type AudioWarmStatus = 'idle' | 'warming' | 'ready' | 'error';

interface PlaysInlineAudioElement extends HTMLAudioElement {
  playsInline?: boolean;
}

interface WarmAudioSlot {
  competitorId: string;
  element: PlaysInlineAudioElement;
  status: AudioWarmStatus;
  url: string;
  triedUrls: Set<string>;
  failoverCount: number;
  promise?: Promise<AudioWarmStatus>;
  cleanupListeners?: () => void;
}

const MAX_WARM_SLOTS = 8;
const MAX_FAILOVER_ATTEMPTS = 2;
const AUDIO_WARM_TIMEOUT_MS = 8000;

export class BattleAudioPrewarmer {
  private readonly pool = new Map<string, WarmAudioSlot>();
  private readonly statusListeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.statusListeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  private touchSlot(id: string, slot: WarmAudioSlot): void {
    this.pool.delete(id);
    this.pool.set(id, slot);
  }

  private disposeSlot(slot: WarmAudioSlot): void {
    slot.cleanupListeners?.();
    slot.cleanupListeners = undefined;
    try {
      slot.element.pause();
      slot.element.removeAttribute('src');
      slot.element.load();
    } catch {
      // Ignore HTMLMediaElement cleanup errors in jsdom
    }
  }

  private ensureCapacity(protectId?: string): void {
    while (this.pool.size >= MAX_WARM_SLOTS) {
      let evicted = false;
      for (const [id, slot] of this.pool) {
        if (id === protectId) continue;
        if (slot.element.paused) {
          this.disposeSlot(slot);
          this.pool.delete(id);
          evicted = true;
          break;
        }
      }
      if (!evicted) {
        const oldestKey = this.pool.keys().next().value;
        if (!oldestKey || oldestKey === protectId) break;
        const oldest = this.pool.get(oldestKey);
        if (oldest) this.disposeSlot(oldest);
        this.pool.delete(oldestKey);
      }
    }
  }

  private createSlot(
    competitor: BattleCompetitor,
    url: string,
    priority: AudioWarmPriority = 'immediate',
  ): WarmAudioSlot {
    this.ensureCapacity(competitor.id);
    const element = (
      typeof Audio !== 'undefined'
        ? new Audio()
        : document.createElement('audio')
    ) as PlaysInlineAudioElement;

    element.preload = priority === 'immediate' ? 'auto' : 'metadata';
    // Never set element.crossOrigin: Deezer & iTunes CDNs do not emit CORS headers.
    if ('playsInline' in element) {
      element.playsInline = true;
    } else {
      element.setAttribute('playsinline', 'true');
    }

    const slot: WarmAudioSlot = {
      competitorId: competitor.id,
      element,
      status: 'idle',
      url,
      triedUrls: new Set(url ? [url] : []),
      failoverCount: 0,
    };
    this.pool.set(competitor.id, slot);
    return slot;
  }

  getAudioWarmStatus(competitorId: string): AudioWarmStatus {
    const slot = this.pool.get(competitorId);
    if (!slot) return 'idle';
    if (slot.element.readyState >= 1 && slot.status !== 'error') {
      return 'ready';
    }
    return slot.status;
  }

  private attachWarmLifecycle(
    slot: WarmAudioSlot,
    competitor: BattleCompetitor,
  ): Promise<AudioWarmStatus> {
    slot.cleanupListeners?.();
    slot.status = 'warming';
    this.emit();

    const promise = new Promise<AudioWarmStatus>((resolve) => {
      let settled = false;

      const cleanup = (): void => {
        clearTimeout(timeoutId);
        slot.element.removeEventListener('canplay', onReady);
        slot.element.removeEventListener('loadeddata', onReady);
        slot.element.removeEventListener('loadedmetadata', onReady);
        slot.element.removeEventListener('error', onError);
        slot.cleanupListeners = undefined;
      };

      const finish = (nextStatus: AudioWarmStatus): void => {
        if (settled) return;
        settled = true;
        cleanup();
        slot.status = nextStatus;
        slot.promise = undefined;
        this.emit();
        resolve(nextStatus);
      };

      const onReady = (): void => {
        finish('ready');
      };

      const onError = (): void => {
        if (slot.failoverCount >= MAX_FAILOVER_ATTEMPTS) {
          finish('error');
          return;
        }
        slot.failoverCount += 1;
        const failedUrl = slot.url;
        slot.triedUrls.add(failedUrl);
        void resolveBackupPreviewUrl(competitor, failedUrl).then((backupUrl) => {
          if (settled) return;
          if (!backupUrl || slot.triedUrls.has(backupUrl)) {
            finish('error');
            return;
          }
          slot.triedUrls.add(backupUrl);
          slot.url = backupUrl;
          try {
            slot.element.preload = 'auto';
            slot.element.src = backupUrl;
            slot.element.load();
          } catch {
            finish('error');
          }
        });
      };

      const timeoutId = setTimeout(() => {
        finish(slot.element.readyState >= 1 ? 'ready' : 'error');
      }, AUDIO_WARM_TIMEOUT_MS);

      slot.cleanupListeners = cleanup;
      slot.element.addEventListener('canplay', onReady);
      slot.element.addEventListener('loadeddata', onReady);
      slot.element.addEventListener('loadedmetadata', onReady);
      slot.element.addEventListener('error', onError);

      try {
        if (slot.element.src !== slot.url) {
          slot.element.src = slot.url;
          slot.element.load();
        }
      } catch {
        finish('error');
        return;
      }

      if (slot.element.readyState >= 1) {
        finish('ready');
      }
    });

    slot.promise = promise;
    return promise;
  }

  prewarmCompetitor(
    competitor: BattleCompetitor,
    priority: AudioWarmPriority = 'lookahead',
  ): Promise<AudioWarmStatus> {
    const candidateUrl =
      competitor.previewUrl?.trim() ||
      competitor.backupSources.find((b) => b.previewUrl)?.previewUrl?.trim() ||
      '';

    if (!candidateUrl || typeof document === 'undefined') {
      return Promise.resolve('error');
    }

    const existing = this.pool.get(competitor.id);
    if (existing) {
      this.touchSlot(competitor.id, existing);
      if (priority === 'immediate' && existing.element.preload !== 'auto') {
        existing.element.preload = 'auto';
      }
      if (existing.status === 'ready' || existing.element.readyState >= 2) {
        existing.status = 'ready';
        return Promise.resolve('ready');
      }
      if (existing.status === 'warming' && existing.promise) {
        return existing.promise;
      }
      existing.url = candidateUrl;
      existing.triedUrls.add(candidateUrl);
      existing.failoverCount = 0;
      return this.attachWarmLifecycle(existing, competitor);
    }

    const slot = this.createSlot(competitor, candidateUrl, priority);
    return this.attachWarmLifecycle(slot, competitor);
  }

  acquireAudioElement(competitor: BattleCompetitor): HTMLAudioElement {
    const existing = this.pool.get(competitor.id);
    if (existing) {
      this.touchSlot(competitor.id, existing);
      existing.element.preload = 'auto';
      return existing.element;
    }

    const candidateUrl =
      competitor.previewUrl?.trim() ||
      competitor.backupSources.find((b) => b.previewUrl)?.previewUrl?.trim() ||
      '';
    const slot = this.createSlot(competitor, candidateUrl, 'immediate');
    if (candidateUrl) {
      void this.attachWarmLifecycle(slot, competitor);
    }
    return slot.element;
  }

  evictExcept(keepIds: ReadonlySet<string>): void {
    for (const [id, slot] of [...this.pool.entries()]) {
      if (keepIds.has(id)) continue;
      if (!slot.element.paused) continue;
      this.disposeSlot(slot);
      this.pool.delete(id);
    }
  }

  disposeAll(): void {
    for (const slot of this.pool.values()) {
      this.disposeSlot(slot);
    }
    this.pool.clear();
    this.emit();
  }
}

export const battleAudioPrewarmer = new BattleAudioPrewarmer();
