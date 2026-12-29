/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Concurrency-limited off-thread image preloader with LRU memory cap and
 * windowed DOM section calculator for NL Hallucination Mode v3.0.
 */

export interface RetroAssetCacheOptions {
  readonly maxConcurrent?: number;
  readonly maxWarmImages?: number;
}

export function computeSectionWindow(
  allIds: readonly string[],
  activeIds: readonly string[],
  lookahead = 2,
): string[] {
  const maxMounted = Math.min(5, Math.max(activeIds.length + lookahead, 1));
  const out: string[] = [];
  const seen = new Set<string>();

  for (const id of activeIds) {
    if (!seen.has(id) && out.length < maxMounted) {
      seen.add(id);
      out.push(id);
    }
  }
  if (allIds.length === 0 || out.length >= maxMounted) return out;

  const lastActive = activeIds[activeIds.length - 1];
  const baseIdx = lastActive ? Math.max(0, allIds.indexOf(lastActive) + 1) : 0;
  let added = 0;
  for (let i = 0; i < allIds.length && added < lookahead && out.length < maxMounted; i += 1) {
    const candidate = allIds[(baseIdx + i) % allIds.length];
    if (!seen.has(candidate)) {
      seen.add(candidate);
      out.push(candidate);
      added += 1;
    }
  }
  return out;
}

export class RetroAssetCache {
  private readonly maxConcurrent: number;
  private readonly maxWarmImages: number;
  private readonly queue: string[] = [];
  private readonly queuedSet = new Set<string>();
  private readonly inFlight = new Set<string>();
  private readonly warm = new Map<string, HTMLImageElement>();
  private disposed = false;

  constructor(options?: RetroAssetCacheOptions) {
    this.maxConcurrent = Math.max(1, options?.maxConcurrent ?? 6);
    this.maxWarmImages = Math.max(16, options?.maxWarmImages ?? 140);
  }

  enqueue(urls: readonly string[], priority: 'high' | 'low' = 'low'): void {
    if (this.disposed) return;
    for (const url of urls) {
      if (!url) continue;
      const existing = this.warm.get(url);
      if (existing) {
        this.warm.delete(url);
        this.warm.set(url, existing);
        continue;
      }
      if (this.inFlight.has(url)) continue;
      if (this.queuedSet.has(url)) {
        if (priority === 'high') {
          const idx = this.queue.indexOf(url);
          if (idx > 0) {
            this.queue.splice(idx, 1);
            this.queue.unshift(url);
          }
        }
        continue;
      }
      this.queuedSet.add(url);
      if (priority === 'high') this.queue.unshift(url);
      else this.queue.push(url);
    }
    this.pump();
  }

  isWarm(url: string): boolean {
    return this.warm.has(url);
  }

  getWarmCount(): number {
    return this.warm.size;
  }

  private touchAndStore(url: string, img: HTMLImageElement): void {
    if (this.disposed) {
      img.src = '';
      return;
    }
    if (this.warm.has(url)) this.warm.delete(url);
    this.warm.set(url, img);
    while (this.warm.size > this.maxWarmImages) {
      const oldestKey = this.warm.keys().next().value;
      if (oldestKey === undefined) break;
      const oldestImg = this.warm.get(oldestKey);
      this.warm.delete(oldestKey);
      if (oldestImg) oldestImg.src = '';
    }
  }

  private pump(): void {
    while (!this.disposed && this.inFlight.size < this.maxConcurrent && this.queue.length > 0) {
      const url = this.queue.shift();
      if (!url) continue;
      this.queuedSet.delete(url);
      if (this.warm.has(url) || this.inFlight.has(url)) continue;
      this.inFlight.add(url);
      this.warmImageUrl(url);
    }
  }

  private warmImageUrl(url: string): void {
    if (typeof Image === 'undefined') {
      this.inFlight.delete(url);
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      img.onload = img.onerror = null;
      this.inFlight.delete(url);
      if (ok && !this.disposed) this.touchAndStore(url, img);
      else img.src = '';
      this.pump();
    };

    const decodeAndFinish = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true)).catch(() => finish(img.complete && img.naturalWidth > 0));
      } else {
        finish(true);
      }
    };

    img.onload = decodeAndFinish;
    img.onerror = () => finish(false);
    img.src = url;
    if (img.complete && img.naturalWidth > 0) decodeAndFinish();
  }

  clear(): void {
    this.disposed = true;
    this.queue.length = 0;
    this.queuedSet.clear();
    this.inFlight.clear();
    for (const img of this.warm.values()) {
      img.onload = img.onerror = null;
      img.src = '';
    }
    this.warm.clear();
  }
}
