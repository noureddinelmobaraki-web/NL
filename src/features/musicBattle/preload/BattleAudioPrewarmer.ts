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

function collectVerifiedTrackPreviewUrls(competitor: BattleCompetitor): string[] {
  const raw = [
    competitor.itunesPreviewUrl,
    competitor.deezerPreviewUrl,
    competitor.previewUrl,
    competitor.backupSources[0]?.itunesPreviewUrl,
    competitor.backupSources[0]?.deezerPreviewUrl,
    competitor.backupSources[0]?.previewUrl,
    ...competitor.backupSources.map((b) => b.previewUrl),
  ];
  const unique: string[] = [];
  for (const entry of raw) {
    const clean = entry?.trim();
    if (clean && clean.startsWith('https://') && !unique.includes(clean)) {
      unique.push(clean);
    }
  }
  return unique;
}

function createAudioElement(
  competitorId: string,
  priority: AudioWarmPriority,
): PlaysInlineAudioElement {
  const element = (
    typeof Audio !== 'undefined'
      ? new Audio()
      : document.createElement('audio')
  ) as PlaysInlineAudioElement;

  element.preload = priority === 'immediate' ? 'auto' : 'metadata';
  element.dataset.competitorId = competitorId;
  // Never set element.crossOrigin: Deezer & iTunes CDNs do not emit CORS headers.
  if ('playsInline' in element) {
    element.playsInline = true;
  } else {
    element.setAttribute('playsinline', 'true');
  }
  return element;
}

function teardownAudioElement(el: HTMLAudioElement): void {
  try {
    el.pause();
    el.removeAttribute('src');
    el.load();
  } catch {
    // Ignore HTMLMediaElement cleanup errors in jsdom
  }
}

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
    teardownAudioElement(slot.element);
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
    const element = createAudioElement(competitor.id, priority);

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

  /**
   * Races two verified preview URLs (iTunes .m4a + Deezer .mp3) for the exact same track.
   * Whichever hits `canplay` / `loadeddata` first keeps the slot; the slower probe is cancelled immediately.
   */
  private attachDualRaceLifecycle(
    slot: WarmAudioSlot,
    competitor: BattleCompetitor,
    primaryUrl: string,
    challengerUrl: string,
    priority: AudioWarmPriority,
  ): Promise<AudioWarmStatus> {
    slot.cleanupListeners?.();
    slot.status = 'warming';
    slot.triedUrls.add(primaryUrl);
    slot.triedUrls.add(challengerUrl);
    this.emit();

    const primaryEl = slot.element;
    const challengerEl = createAudioElement(competitor.id, priority);

    const promise = new Promise<AudioWarmStatus>((resolve) => {
      let settled = false;
      let primaryFailed = false;
      let challengerFailed = false;

      const detachAll = (): void => {
        clearTimeout(timeoutId);
        primaryEl.removeEventListener('canplay', onPrimaryReady);
        primaryEl.removeEventListener('loadeddata', onPrimaryReady);
        primaryEl.removeEventListener('error', onPrimaryError);
        challengerEl.removeEventListener('canplay', onChallengerReady);
        challengerEl.removeEventListener('loadeddata', onChallengerReady);
        challengerEl.removeEventListener('error', onChallengerError);
        slot.cleanupListeners = undefined;
      };

      const cancelBothAndCleanup = (): void => {
        detachAll();
        if (slot.element !== challengerEl) {
          teardownAudioElement(challengerEl);
        }
      };

      const finishWin = (winnerEl: PlaysInlineAudioElement, winnerUrl: string, loserEl: PlaysInlineAudioElement): void => {
        if (settled) return;
        settled = true;
        detachAll();
        teardownAudioElement(loserEl);
        winnerEl.dataset.competitorId = competitor.id;
        slot.element = winnerEl;
        slot.url = winnerUrl;
        competitor.previewUrl = winnerUrl;
        slot.status = 'ready';
        slot.promise = undefined;
        this.emit();
        resolve('ready');
      };

      const finishError = (): void => {
        if (settled) return;
        settled = true;
        detachAll();
        teardownAudioElement(challengerEl);
        slot.status = 'error';
        slot.promise = undefined;
        this.emit();
        resolve('error');
      };

      const onPrimaryReady = (): void => finishWin(primaryEl, primaryUrl, challengerEl);
      const onChallengerReady = (): void => finishWin(challengerEl, challengerUrl, primaryEl);

      const handleBothFailed = (): void => {
        if (!primaryFailed || !challengerFailed || settled) return;
        if (slot.failoverCount >= MAX_FAILOVER_ATTEMPTS) {
          finishError();
          return;
        }
        slot.failoverCount += 1;
        void resolveBackupPreviewUrl(competitor, primaryUrl).then((backupUrl) => {
          if (settled) return;
          if (!backupUrl || slot.triedUrls.has(backupUrl)) {
            finishError();
            return;
          }
          detachAll();
          teardownAudioElement(challengerEl);
          slot.triedUrls.add(backupUrl);
          slot.url = backupUrl;
          void this.attachWarmLifecycle(slot, competitor).then((st) => {
            if (!settled) {
              settled = true;
              resolve(st);
            }
          });
        });
      };

      const onPrimaryError = (): void => {
        primaryFailed = true;
        handleBothFailed();
      };
      const onChallengerError = (): void => {
        challengerFailed = true;
        handleBothFailed();
      };

      const timeoutId = setTimeout(() => {
        if (primaryEl.readyState >= 1) {
          finishWin(primaryEl, primaryUrl, challengerEl);
        } else if (challengerEl.readyState >= 1) {
          finishWin(challengerEl, challengerUrl, primaryEl);
        } else {
          finishError();
        }
      }, AUDIO_WARM_TIMEOUT_MS);

      slot.cleanupListeners = cancelBothAndCleanup;
      primaryEl.addEventListener('canplay', onPrimaryReady);
      primaryEl.addEventListener('loadeddata', onPrimaryReady);
      primaryEl.addEventListener('error', onPrimaryError);
      challengerEl.addEventListener('canplay', onChallengerReady);
      challengerEl.addEventListener('loadeddata', onChallengerReady);
      challengerEl.addEventListener('error', onChallengerError);

      try {
        primaryEl.dataset.competitorId = competitor.id;
        if (primaryEl.src !== primaryUrl) {
          primaryEl.src = primaryUrl;
          primaryEl.load();
        }
        challengerEl.src = challengerUrl;
        challengerEl.load();
      } catch {
        finishError();
        return;
      }

      if (primaryEl.readyState >= 2) {
        finishWin(primaryEl, primaryUrl, challengerEl);
      } else if (challengerEl.readyState >= 2) {
        finishWin(challengerEl, challengerUrl, primaryEl);
      }
    });

    slot.promise = promise;
    return promise;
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
          competitor.previewUrl = backupUrl;
          try {
            slot.element.preload = 'auto';
            slot.element.dataset.competitorId = competitor.id;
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
        slot.element.dataset.competitorId = competitor.id;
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
    const verifiedUrls = collectVerifiedTrackPreviewUrls(competitor);
    const candidateUrl = verifiedUrls[0] ?? '';

    if (!candidateUrl || typeof document === 'undefined') {
      return Promise.resolve('error');
    }

    const dualRaceUrls =
      competitor.itunesPreviewUrl?.startsWith('https://') &&
      competitor.deezerPreviewUrl?.startsWith('https://') &&
      competitor.itunesPreviewUrl !== competitor.deezerPreviewUrl
        ? ([competitor.itunesPreviewUrl, competitor.deezerPreviewUrl] as const)
        : null;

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
      if (dualRaceUrls) {
        return this.attachDualRaceLifecycle(
          existing,
          competitor,
          dualRaceUrls[0],
          dualRaceUrls[1],
          priority,
        );
      }
      return this.attachWarmLifecycle(existing, competitor);
    }

    const slot = this.createSlot(competitor, candidateUrl, priority);
    if (dualRaceUrls) {
      return this.attachDualRaceLifecycle(
        slot,
        competitor,
        dualRaceUrls[0],
        dualRaceUrls[1],
        priority,
      );
    }
    return this.attachWarmLifecycle(slot, competitor);
  }

  acquireAudioElement(competitor: BattleCompetitor): HTMLAudioElement {
    const existing = this.pool.get(competitor.id);
    if (existing) {
      this.touchSlot(competitor.id, existing);
      existing.element.preload = 'auto';
      existing.element.dataset.competitorId = competitor.id;
      return existing.element;
    }

    const verifiedUrls = collectVerifiedTrackPreviewUrls(competitor);
    const candidateUrl = verifiedUrls[0] ?? '';
    const slot = this.createSlot(competitor, candidateUrl, 'immediate');
    if (
      competitor.itunesPreviewUrl?.startsWith('https://') &&
      competitor.deezerPreviewUrl?.startsWith('https://') &&
      competitor.itunesPreviewUrl !== competitor.deezerPreviewUrl
    ) {
      void this.attachDualRaceLifecycle(
        slot,
        competitor,
        competitor.itunesPreviewUrl,
        competitor.deezerPreviewUrl,
        'immediate',
      );
    } else if (candidateUrl) {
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
