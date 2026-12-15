import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioManager } from '../../../audio/audioManager';
import { nowPlayingBus } from '../../../audio/nowPlayingBus';
import { subscribeTimeFreeze } from '../../../utils/timeFreezeController';
import { validateListenGate, type ListenGateResult } from '../engine/ratingEngine';
import { battleAudioPrewarmer } from '../preload/BattleAudioPrewarmer';
import { resolveBackupPreviewUrl } from '../services/battleCatalogOrchestrator';
import {
  getCompetitorPairKey,
  hydrateBackupSourcePreview,
  hydratePairIdsViaWorker,
  resolveExactAudioViaWorker,
} from '../services/musicAtlasClient';
import type {
  BattleBackupSource,
  BattleCompetitor,
  BattleDurationTierSec,
  BattleMatchup,
} from '../types/battleTypes';
import { extractValidYoutubeId, YouTubeAudioFallback } from './YouTubeAudioFallback';

export type BattleSide = 'A' | 'B';

export interface DualDeckOptions {
  durationTierSec: BattleDurationTierSec;
  blindMode: boolean;
  autoHandoff?: boolean;
  fullPreview?: boolean;
}

export interface DualDeckSnapshot {
  matchId: string;
  activeSide: BattleSide | null;
  isPlaying: boolean;
  isBuffering: boolean;
  listenAMs: number;
  listenBMs: number;
  progressA: number;
  progressB: number;
  gateStatus: ListenGateResult;
  errorSide: BattleSide | null;
  needsGestureSide: BattleSide | null;
}

const EXCL_REASON = 'excl_musicBattle';
const TICK_INTERVAL_MS = 100;
export const STALL_WATCHDOG_MS = 6500;

function buildEmptySnapshot(durationTierSec: BattleDurationTierSec): DualDeckSnapshot {
  return {
    matchId: '', activeSide: null, isPlaying: false, isBuffering: false,
    listenAMs: 0, listenBMs: 0, progressA: 0, progressB: 0,
    gateStatus: validateListenGate(0, 0, durationTierSec), errorSide: null,
    needsGestureSide: null,
  };
}

function buildCompositeMatchupKey(matchup: BattleMatchup | null): string | null {
  if (!matchup) return null;
  return [
    matchup.matchId,
    matchup.competitorA.id,
    matchup.competitorB.id,
  ].join('::');
}

function resolveDesiredPreviewUrl(competitor: BattleCompetitor | null): string {
  if (!competitor) return '';
  const direct =
    competitor.previewUrl?.trim() ||
    competitor.itunesPreviewUrl?.trim() ||
    competitor.deezerPreviewUrl?.trim();
  if (direct && direct.startsWith('https://')) {
    return direct;
  }
  const primaryBackup = competitor.backupSources[0];
  const primaryUrl =
    primaryBackup?.previewUrl?.trim() ||
    primaryBackup?.itunesPreviewUrl?.trim() ||
    primaryBackup?.deezerPreviewUrl?.trim();
  if (primaryUrl && primaryUrl.startsWith('https://')) {
    return primaryUrl;
  }
  const anyBackup = competitor.backupSources.find((b) =>
    Boolean(b.previewUrl?.startsWith('https://')),
  );
  return anyBackup?.previewUrl?.trim() ?? '';
}

function resolveTrackTitleForAudio(competitor: BattleCompetitor): string {
  if (competitor.competitorType === 'track') {
    return competitor.title;
  }
  const sources = [
    ...(competitor.auditionTracks ?? []),
    ...(competitor.signatureTracks ?? []),
    ...competitor.backupSources,
  ];
  const active =
    sources.find((s) => s.externalId === competitor.externalId && s.title) ??
    sources.find((s) => Boolean(s.title));
  return active?.title?.trim() ?? '';
}

function findAlternateProviderUrl(
  competitor: BattleCompetitor,
  failedUrls: ReadonlySet<string>,
): string | null {
  const candidates = [
    competitor.deezerPreviewUrl,
    competitor.itunesPreviewUrl,
    competitor.previewUrl,
    ...competitor.backupSources.flatMap((b) => [
      b.deezerPreviewUrl,
      b.itunesPreviewUrl,
      b.previewUrl,
    ]),
  ];
  for (const raw of candidates) {
    const clean = raw?.trim();
    if (clean && clean.startsWith('https://') && !failedUrls.has(clean)) {
      return clean;
    }
  }
  return null;
}

function findYoutubeFallbackId(competitor: BattleCompetitor | null): string | null {
  if (!competitor) return null;
  if (competitor.provider === 'youtube') {
    const direct = extractValidYoutubeId(competitor.externalId || competitor.previewUrl || '');
    if (direct) return direct;
  }
  for (const source of competitor.backupSources) {
    if (source.provider !== 'youtube') continue;
    const candidate = extractValidYoutubeId(source.externalId || source.previewUrl || '');
    if (candidate) return candidate;
  }
  return null;
}

export class DualBattleAudioDeck {
  private matchup: BattleMatchup | null = null;
  private loadedMatchupKey: string | null = null;
  private loadGeneration = 0;
  private options: DualDeckOptions;
  private audioA: HTMLAudioElement | null = null;
  private audioB: HTMLAudioElement | null = null;
  private youtubeFallback = new YouTubeAudioFallback();
  private activeSide: BattleSide | null = null;
  private playing = false;
  private buffering = false;
  private listenAMs = 0;
  private listenBMs = 0;
  private lastTickAt = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  private cleanupMediaListeners: (() => void) | null = null;
  private failoverInFlightSide: BattleSide | null = null;
  private failedUrlsBySide: Record<BattleSide, Set<string>> = {
    A: new Set<string>(),
    B: new Set<string>(),
  };
  private errorSide: BattleSide | null = null;
  private needsGestureSide: BattleSide | null = null;
  private listeners = new Set<() => void>();
  private unsubExternal: (() => void) | null = null;
  private unsubMuted: (() => void) | null = null;
  private unsubTimeFreeze: (() => void) | null = null;
  private pausedByTimeFreezeSide: BattleSide | null = null;
  private disposed = false;

  constructor(options: DualDeckOptions) {
    this.options = { ...options };
    this.unsubExternal = audioManager.registerExternal('musicBattle', {
      pause: () => this.pause(),
      isPlaying: () => this.isPlaying(),
      resume: () => {
        if (this.activeSide) void this.playSide(this.activeSide);
      },
    });
    this.unsubMuted = audioManager.subscribeMuted(() => this.syncMutedToElements());
    this.unsubTimeFreeze = subscribeTimeFreeze((snap) => {
      if (this.disposed) return;
      if (snap.frozen) {
        if (this.playing && this.activeSide) {
          this.pausedByTimeFreezeSide = this.activeSide;
          this.pause();
        }
      } else if (this.pausedByTimeFreezeSide) {
        const sideToResume = this.pausedByTimeFreezeSide;
        this.pausedByTimeFreezeSide = null;
        if (!this.playing && this.activeSide === sideToResume) {
          void this.playSide(sideToResume);
        }
      }
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try { listener(); } catch { /* Ignore subscriber error */ }
    }
  }

  isPlaying(): boolean { return this.playing; }

  getSnapshot(): DualDeckSnapshot {
    const durationMs = this.options.durationTierSec * 1000;
    const progressA = durationMs > 0 ? Math.min(100, Math.round((this.listenAMs / durationMs) * 100)) : 0;
    const progressB = durationMs > 0 ? Math.min(100, Math.round((this.listenBMs / durationMs) * 100)) : 0;
    return {
      matchId: this.matchup?.matchId ?? '', activeSide: this.activeSide, isPlaying: this.playing,
      isBuffering: this.buffering, listenAMs: this.listenAMs, listenBMs: this.listenBMs,
      progressA, progressB, errorSide: this.errorSide, needsGestureSide: this.needsGestureSide,
      gateStatus: validateListenGate(this.listenAMs, this.listenBMs, this.options.durationTierSec),
    };
  }

  updateOptions(nextOptions: DualDeckOptions): void {
    const blindChanged = this.options.blindMode !== nextOptions.blindMode;
    this.options = { ...nextOptions };
    if (blindChanged && this.activeSide) this.publishNowPlaying();
    this.emit();
  }

  loadMatchup(matchup: BattleMatchup | null): void {
    if (this.disposed) return;
    const nextKey = buildCompositeMatchupKey(matchup);
    if (nextKey !== null && this.loadedMatchupKey === nextKey) {
      // Same matchup hydrated or re-rendered in place: preserve playback, timers, and generation.
      this.matchup = matchup;
      if (matchup) {
        if (this.activeSide !== 'A' && this.audioA && !this.audioA.src) {
          this.bindCompetitorToElement(this.audioA, matchup.competitorA);
        }
        if (this.activeSide !== 'B' && this.audioB && !this.audioB.src) {
          this.bindCompetitorToElement(this.audioB, matchup.competitorB);
        }
      }
      return;
    }

    this.loadGeneration += 1;
    this.clearStallWatchdog();
    this.stopTick();
    this.youtubeFallback.stop();
    this.pauseElement(this.audioA);
    this.pauseElement(this.audioB);
    this.matchup = matchup;
    this.loadedMatchupKey = nextKey;
    this.activeSide = null;
    this.playing = false;
    this.buffering = false;
    this.listenAMs = 0;
    this.listenBMs = 0;
    this.errorSide = null;
    this.needsGestureSide = null;
    this.failoverInFlightSide = null;
    this.failedUrlsBySide = { A: new Set<string>(), B: new Set<string>() };

    if (!matchup) {
      this.audioA = null;
      this.audioB = null;
      nowPlayingBus.clear('musicBattle');
      this.emit();
      return;
    }

    this.audioA = battleAudioPrewarmer.acquireAudioElement(matchup.competitorA);
    this.audioB = battleAudioPrewarmer.acquireAudioElement(matchup.competitorB);
    this.bindCompetitorToElement(this.audioA, matchup.competitorA);
    this.bindCompetitorToElement(this.audioB, matchup.competitorB);
    this.resetElementPosition(this.audioA);
    this.resetElementPosition(this.audioB);
    this.syncMutedToElements();
    this.emit();
  }

  private bindCompetitorToElement(
    el: HTMLAudioElement | null,
    competitor: BattleCompetitor,
  ): void {
    if (!el) return;
    const desiredUrl = resolveDesiredPreviewUrl(competitor);
    const identityMismatch = el.dataset.competitorId !== competitor.id;
    const srcMismatch = Boolean(desiredUrl && el.src !== desiredUrl);
    el.dataset.competitorId = competitor.id;
    if (desiredUrl && (identityMismatch || srcMismatch)) {
      this.pauseElement(el);
      el.src = desiredUrl;
      try {
        el.load();
      } catch {
        // Ignore load() errors in jsdom
      }
    } else if (!desiredUrl && identityMismatch) {
      this.clearElementMedia(el);
      el.dataset.competitorId = competitor.id;
    }
  }

  private clearElementMedia(el: HTMLAudioElement | null): void {
    if (!el) return;
    this.pauseElement(el);
    try {
      el.removeAttribute('src');
      el.src = '';
      el.load();
    } catch {
      // Ignore media teardown errors in jsdom
    }
  }

  private resetElementPosition(el: HTMLAudioElement | null): void {
    if (!el) return;
    try { el.currentTime = 0; } catch { /* Ignore if metadata is not loaded yet */ }
  }

  private pauseElement(el: HTMLAudioElement | null): void {
    if (!el) return;
    try { el.pause(); } catch { /* Ignore pause errors in jsdom */ }
  }

  private syncMutedToElements(): void {
    const muted = audioManager.isMuted();
    if (this.audioA) this.audioA.muted = muted;
    if (this.audioB) this.audioB.muted = muted;
  }

  private getSideCompetitor(side: BattleSide): BattleCompetitor | null {
    if (!this.matchup) return null;
    return side === 'A' ? this.matchup.competitorA : this.matchup.competitorB;
  }

  private getSideElement(side: BattleSide): HTMLAudioElement | null {
    return side === 'A' ? this.audioA : this.audioB;
  }

  private publishNowPlaying(): void {
    if (!this.matchup || !this.activeSide) return;
    const competitor = this.getSideCompetitor(this.activeSide);
    if (!competitor) return;

    const isBlind = this.options.blindMode;
    const sideLabel = this.activeSide === 'A' ? 'Contender A' : 'Contender B';

    nowPlayingBus.publish({
      source: 'musicBattle',
      title: isBlind ? 'Blind Audio Duel' : competitor.title,
      subtitle: isBlind ? sideLabel : competitor.artistName,
      artworkUrl: isBlind ? undefined : competitor.coverUrl,
      accent: '#F59E0B',
      isPlaying: this.playing,
      canNext: true,
      canPrev: true,
      controls: {
        toggle: () => {
          if (this.playing) this.pause();
          else if (this.activeSide) void this.playSide(this.activeSide);
        },
        next: () => void this.playSide('B'),
        prev: () => void this.playSide('A'),
        stop: () => this.stopAll(),
      },
    });
  }

  private clearStallWatchdog(): void {
    if (this.stallTimer) {
      clearTimeout(this.stallTimer);
      this.stallTimer = null;
    }
    if (this.cleanupMediaListeners) {
      this.cleanupMediaListeners();
      this.cleanupMediaListeners = null;
    }
  }

  private armStallWatchdog(side: BattleSide, el: HTMLAudioElement, gen: number): void {
    this.clearStallWatchdog();

    const onReady = () => {
      if (this.disposed || gen !== this.loadGeneration || this.activeSide !== side) return;
      if (this.stallTimer) {
        clearTimeout(this.stallTimer);
        this.stallTimer = null;
      }
      if (this.buffering) {
        this.buffering = false;
        this.emit();
      }
    };

    const onMediaProblem = () => {
      if (this.disposed || gen !== this.loadGeneration || this.activeSide !== side || !this.playing) {
        return;
      }
      const failedSrc = el.currentSrc || el.src || this.getSideCompetitor(side)?.previewUrl || '';
      void this.handlePlaybackFailover(side, gen, failedSrc);
    };

    if (typeof el.addEventListener === 'function') {
      el.addEventListener('playing', onReady);
      el.addEventListener('canplay', onReady);
      el.addEventListener('loadeddata', onReady);
      el.addEventListener('error', onMediaProblem);
      this.cleanupMediaListeners = () => {
        el.removeEventListener('playing', onReady);
        el.removeEventListener('canplay', onReady);
        el.removeEventListener('loadeddata', onReady);
        el.removeEventListener('error', onMediaProblem);
      };
    }

    if (el.readyState < 2) {
      this.stallTimer = setTimeout(() => {
        this.stallTimer = null;
        if (
          this.disposed ||
          gen !== this.loadGeneration ||
          !this.playing ||
          this.activeSide !== side ||
          this.youtubeFallback.isPlaying()
        ) {
          return;
        }
        if (el.readyState < 2 && el.currentTime === 0) {
          const stalledSrc = el.currentSrc || el.src || this.getSideCompetitor(side)?.previewUrl || '';
          void this.handlePlaybackFailover(side, gen, stalledSrc);
        }
      }, STALL_WATCHDOG_MS);
    }
  }

  private startTick(): void {
    if (this.tickTimer) return;
    this.lastTickAt = performance.now();
    this.tickTimer = setInterval(() => this.handleTick(), TICK_INTERVAL_MS);
  }

  private stopTick(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private handleTick(): void {
    const now = performance.now();
    const delta = Math.max(0, Math.min(500, now - this.lastTickAt));
    this.lastTickAt = now;

    if (!this.playing || !this.activeSide || this.youtubeFallback.isPlaying()) return;
    const activeEl = this.getSideElement(this.activeSide);
    if (!activeEl || activeEl.paused || activeEl.readyState < 2) {
      this.buffering = Boolean(activeEl && !activeEl.paused && activeEl.readyState < 2);
      this.emit();
      return;
    }

    this.buffering = false;
    const maxMs = this.options.durationTierSec * 1000;
    const playbackCapSec = this.options.fullPreview ? 30 : this.options.durationTierSec;

    if (this.activeSide === 'A') {
      this.listenAMs = Math.min(maxMs, this.listenAMs + delta);
      if (activeEl.currentTime >= playbackCapSec) {
        if (this.options.autoHandoff && !this.options.fullPreview) {
          this.emit();
          void this.playSide('B');
          return;
        }
        this.resetElementPosition(activeEl);
      }
    } else {
      this.listenBMs = Math.min(maxMs, this.listenBMs + delta);
      if (activeEl.currentTime >= playbackCapSec) {
        this.resetElementPosition(activeEl);
      }
    }
    this.emit();
  }

  private tryYoutubeFailover(side: BattleSide): boolean {
    const ytId = findYoutubeFallbackId(this.getSideCompetitor(side));
    if (!ytId) return false;
    const maxMs = this.options.durationTierSec * 1000;
    const playbackCapSec = this.options.fullPreview ? 30 : this.options.durationTierSec;
    return this.youtubeFallback.play(ytId, playbackCapSec, {
      onProgress: (delta) => {
        if (this.disposed || this.activeSide !== side) return;
        if (side === 'A') this.listenAMs = Math.min(maxMs, this.listenAMs + delta);
        else this.listenBMs = Math.min(maxMs, this.listenBMs + delta);
        this.buffering = false;
        this.emit();
      },
      onComplete: () => {
        if (this.disposed || this.activeSide !== side) return;
        if (side === 'A' && this.options.autoHandoff) void this.playSide('B');
        else {
          this.playing = false;
          this.publishNowPlaying();
          this.emit();
        }
      },
    });
  }

  private async hydrateExactCompetitorAudio(
    competitor: BattleCompetitor,
    excludeUrl?: string,
  ): Promise<string | null> {
    const pairKey = getCompetitorPairKey(competitor);
    if (!pairKey) return null;
    const resolved = await hydratePairIdsViaWorker([pairKey], undefined, competitor.countryCode);
    const entry = resolved[pairKey];
    if (!entry) return null;

    if (entry.itunesPreviewUrl?.startsWith('https://')) {
      competitor.itunesPreviewUrl = entry.itunesPreviewUrl;
    } else if (entry.provider === 'itunes' && entry.previewUrl.startsWith('https://')) {
      competitor.itunesPreviewUrl = entry.previewUrl;
    }
    if (entry.deezerPreviewUrl?.startsWith('https://')) {
      competitor.deezerPreviewUrl = entry.deezerPreviewUrl;
    } else if (entry.provider === 'deezer' && entry.previewUrl.startsWith('https://')) {
      competitor.deezerPreviewUrl = entry.previewUrl;
    }

    const candidates = [
      entry.previewUrl,
      competitor.itunesPreviewUrl,
      competitor.deezerPreviewUrl,
    ].filter((u): u is string => Boolean(u && u.startsWith('https://')));

    const chosen =
      candidates.find((u) => !excludeUrl || u !== excludeUrl) ?? candidates[0] ?? null;
    if (chosen) {
      competitor.previewUrl = chosen;
    }
    return chosen;
  }

  private async resolveNextSameArtistAuditionTrack(
    competitor: BattleCompetitor,
    failedUrls: ReadonlySet<string>,
  ): Promise<{ url: string; source: BattleBackupSource } | null> {
    if (competitor.competitorType !== 'artist' && competitor.competitorType !== 'album') {
      return null;
    }
    const candidates: BattleBackupSource[] = [
      ...(competitor.auditionTracks ?? []),
      ...(competitor.signatureTracks ?? []),
      ...competitor.backupSources,
    ];
    const seen = new Set<string>();
    for (const source of candidates) {
      const key = `${source.provider}:${source.externalId}:${source.title ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const direct = [source.deezerPreviewUrl, source.itunesPreviewUrl, source.previewUrl].find(
        (u): u is string => Boolean(u && u.startsWith('https://') && !failedUrls.has(u)),
      );
      if (direct) {
        return { url: direct, source };
      }

      const hydrated = await hydrateBackupSourcePreview(source, undefined, competitor.countryCode);
      if (hydrated && hydrated.startsWith('https://') && !failedUrls.has(hydrated)) {
        return { url: hydrated, source };
      }

      if (source.title) {
        const resolved = await resolveExactAudioViaWorker(
          competitor.artistName,
          source.title,
          competitor.countryCode,
        );
        if (resolved?.previewUrl && !failedUrls.has(resolved.previewUrl)) {
          source.previewUrl = resolved.previewUrl;
          return { url: resolved.previewUrl, source };
        }
      }
    }
    return null;
  }

  private async handlePlaybackFailover(
    side: BattleSide,
    gen: number,
    failedUrl?: string,
  ): Promise<void> {
    if (this.disposed || gen !== this.loadGeneration || this.activeSide !== side || !this.playing) {
      return;
    }
    if (this.failoverInFlightSide === side) return;
    this.failoverInFlightSide = side;
    this.clearStallWatchdog();

    const targetEl = this.getSideElement(side);
    const competitor = this.getSideCompetitor(side);
    const failedUrls = this.failedUrlsBySide[side];
    if (failedUrl && failedUrl.startsWith('https://')) {
      failedUrls.add(failedUrl);
    }

    const isStillCurrent = () =>
      !this.disposed && gen === this.loadGeneration && this.activeSide === side && this.playing;

    const tryPlayCandidateUrl = async (candidateUrl: string): Promise<boolean> => {
      if (!targetEl || !competitor || !isStillCurrent()) return false;
      try {
        competitor.previewUrl = candidateUrl;
        this.pauseElement(targetEl);
        targetEl.src = candidateUrl;
        targetEl.dataset.competitorId = competitor.id;
        targetEl.currentTime = 0;
        targetEl.load();
        const retryPromise = targetEl.play();
        if (retryPromise && typeof retryPromise.then === 'function') {
          await retryPromise;
        }
        if (!isStillCurrent()) return false;
        this.buffering = targetEl.readyState < 2;
        this.errorSide = null;
        this.needsGestureSide = null;
        this.failoverInFlightSide = null;
        this.armStallWatchdog(side, targetEl, gen);
        this.publishNowPlaying();
        this.emit();
        return true;
      } catch (err) {
        const errName =
          err instanceof Error
            ? err.name
            : typeof err === 'object' && err !== null && 'name' in err
              ? String((err as { name?: unknown }).name)
              : '';
        if (errName === 'NotAllowedError') {
          // Keep newly resolved URL bound to the element so a single user tap starts audio immediately.
          this.clearStallWatchdog();
          this.stopTick();
          this.playing = false;
          this.buffering = false;
          this.errorSide = null;
          this.needsGestureSide = side;
          this.failoverInFlightSide = null;
          this.publishNowPlaying();
          this.emit();
          return true;
        }
        failedUrls.add(candidateUrl);
        return false;
      }
    };

    try {
      if (competitor && targetEl) {
        // Tier 1: Alternate provider URL already on the competitor (Deezer <-> iTunes)
        const alternateLocal = findAlternateProviderUrl(competitor, failedUrls);
        if (alternateLocal && (await tryPlayCandidateUrl(alternateLocal))) {
          return;
        }
        if (!isStillCurrent()) return;

        // Tier 2: Existing catalog backup / country-aware Worker hydration
        const backupUrl =
          (await resolveBackupPreviewUrl(competitor, failedUrl)) ??
          (await this.hydrateExactCompetitorAudio(competitor, failedUrl));
        if (!isStillCurrent()) return;
        if (backupUrl && !failedUrls.has(backupUrl) && (await tryPlayCandidateUrl(backupUrl))) {
          return;
        }
        if (!isStillCurrent()) return;

        // Tier 3: Multi-provider /battle/resolve-audio racing Deezer + iTunes + Audius
        const exactResolved = await resolveExactAudioViaWorker(
          competitor.artistName,
          resolveTrackTitleForAudio(competitor),
          competitor.countryCode,
        );
        if (!isStillCurrent()) return;
        if (
          exactResolved?.previewUrl &&
          !failedUrls.has(exactResolved.previewUrl) &&
          (await tryPlayCandidateUrl(exactResolved.previewUrl))
        ) {
          return;
        }
        if (!isStillCurrent()) return;

        // Tier 4: Same-artist / same-album next audition track failover
        const nextSameArtist = await this.resolveNextSameArtistAuditionTrack(competitor, failedUrls);
        if (!isStillCurrent()) return;
        if (nextSameArtist) {
          competitor.externalId = nextSameArtist.source.externalId;
          if (await tryPlayCandidateUrl(nextSameArtist.url)) {
            return;
          }
        }
        if (!isStillCurrent()) return;
      }

      // Tier 5: YouTube fallback if present
      this.stopTick();
      if (this.tryYoutubeFailover(side)) {
        this.buffering = false;
        this.errorSide = null;
        this.publishNowPlaying();
        this.emit();
        return;
      }

      this.playing = false;
      this.buffering = false;
      this.errorSide = side;
      this.publishNowPlaying();
      this.emit();
    } finally {
      if (this.failoverInFlightSide === side) {
        this.failoverInFlightSide = null;
      }
    }
  }

  ensureMatchupLoaded(matchup: BattleMatchup | null): void {
    if (this.disposed || !matchup) return;
    if (!this.matchup || !this.audioA || !this.audioB) {
      this.loadMatchup(matchup);
    }
  }

  async playSide(side: BattleSide): Promise<void> {
    if (this.disposed || !this.matchup) return;
    const gen = this.loadGeneration;
    const targetEl = this.getSideElement(side);
    const otherEl = this.getSideElement(side === 'A' ? 'B' : 'A');
    const competitor = this.getSideCompetitor(side);
    if (!targetEl) return;

    // Synchronously prime the target element inside the user gesture turn before any await.
    targetEl.muted = audioManager.isMuted();
    targetEl.preload = 'auto';

    audioManager.requestExclusive('musicBattle', EXCL_REASON);
    this.clearStallWatchdog();
    this.youtubeFallback.stop();
    this.pauseElement(otherEl);
    this.syncMutedToElements();

    this.activeSide = side;
    this.errorSide = null;
    this.needsGestureSide = null;
    this.playing = true;
    this.buffering = true;
    this.publishNowPlaying();
    this.startTick();
    this.emit();

    // Synchronously verify element belongs to the active competitor and has a valid URL.
    // If missing or previously errored, immediately run hydrate -> Worker/browser iTunes waterfall.
    let desiredUrl = resolveDesiredPreviewUrl(competitor);
    if (competitor && (!desiredUrl || targetEl.error)) {
      const excludeFailed = targetEl.error ? targetEl.currentSrc || targetEl.src : undefined;
      const hydrated = await this.hydrateExactCompetitorAudio(competitor, excludeFailed);
      if (this.disposed || gen !== this.loadGeneration || this.activeSide !== side) return;
      if (hydrated) {
        desiredUrl = hydrated;
      } else {
        const resolved = await resolveExactAudioViaWorker(
          competitor.artistName,
          resolveTrackTitleForAudio(competitor),
          competitor.countryCode,
        );
        if (this.disposed || gen !== this.loadGeneration || this.activeSide !== side) return;
        if (resolved?.previewUrl && resolved.previewUrl !== excludeFailed) {
          desiredUrl = resolved.previewUrl;
          competitor.previewUrl = resolved.previewUrl;
          if (resolved.provider === 'itunes') {
            competitor.itunesPreviewUrl = resolved.previewUrl;
          } else if (resolved.provider === 'deezer') {
            competitor.deezerPreviewUrl = resolved.previewUrl;
          }
        }
      }
    }

    if (competitor && !desiredUrl) {
      await this.handlePlaybackFailover(side, gen, '');
      return;
    }

    targetEl.preload = 'auto';
    if (
      competitor &&
      desiredUrl &&
      (targetEl.dataset.competitorId !== competitor.id || targetEl.src !== desiredUrl)
    ) {
      this.pauseElement(targetEl);
      targetEl.src = desiredUrl;
      targetEl.dataset.competitorId = competitor.id;
      try {
        targetEl.load();
      } catch {
        // Ignore load() errors in jsdom
      }
    } else if (competitor && !targetEl.dataset.competitorId) {
      targetEl.dataset.competitorId = competitor.id;
    }

    this.buffering = targetEl.readyState < 2;
    this.armStallWatchdog(side, targetEl, gen);
    this.emit();

    try {
      const playPromise = targetEl.play();
      if (playPromise && typeof playPromise.then === 'function') await playPromise;
      if (this.disposed || gen !== this.loadGeneration || this.activeSide !== side) return;
      this.needsGestureSide = null;
      this.buffering = targetEl.readyState < 2;
      if (!this.buffering && this.stallTimer) {
        clearTimeout(this.stallTimer);
        this.stallTimer = null;
      }
      this.publishNowPlaying();
      this.emit();
    } catch (err) {
      if (this.disposed || gen !== this.loadGeneration || this.activeSide !== side) return;

      const errName =
        err instanceof Error
          ? err.name
          : typeof err === 'object' && err !== null && 'name' in err
            ? String((err as { name?: unknown }).name)
            : '';

      // Never trigger backup/failover swap on AbortError or browser autoplay policy NotAllowedError
      if (errName === 'AbortError' || errName === 'NotAllowedError') {
        if (errName === 'NotAllowedError' && desiredUrl && targetEl.src !== desiredUrl) {
          targetEl.src = desiredUrl;
          try {
            targetEl.load();
          } catch {
            // Ignore load() errors in jsdom
          }
        }
        this.clearStallWatchdog();
        this.stopTick();
        this.playing = false;
        this.buffering = false;
        this.errorSide = null;
        this.needsGestureSide = errName === 'NotAllowedError' ? side : null;
        this.publishNowPlaying();
        this.emit();
        return;
      }

      const failedSrc = targetEl.currentSrc || targetEl.src || competitor?.previewUrl || '';
      await this.handlePlaybackFailover(side, gen, failedSrc);
    }
  }

  pause(): void {
    this.clearStallWatchdog();
    this.youtubeFallback.stop();
    this.pauseElement(this.audioA);
    this.pauseElement(this.audioB);
    this.playing = false;
    this.buffering = false;
    this.needsGestureSide = null;
    this.stopTick();
    this.publishNowPlaying();
    this.emit();
  }

  toggleSide(side: BattleSide): void {
    if (this.activeSide === side && this.playing) this.pause();
    else void this.playSide(side);
  }

  async switchSidePreview(side: BattleSide, previewUrl: string): Promise<void> {
    if (this.disposed || !this.matchup) return;
    const clean = previewUrl.trim();
    if (!clean.startsWith('https://')) return;
    const targetEl = this.getSideElement(side);
    const competitor = this.getSideCompetitor(side);
    if (!targetEl || !competitor) return;
    competitor.previewUrl = clean;
    this.failedUrlsBySide[side].delete(clean);
    this.loadedMatchupKey = buildCompositeMatchupKey(this.matchup);
    try {
      targetEl.pause();
      targetEl.src = clean;
      targetEl.dataset.competitorId = competitor.id;
      targetEl.currentTime = 0;
      targetEl.load();
    } catch {
      // Ignore jsdom media load errors
    }
    await this.playSide(side);
  }

  stopAll(): void {
    this.loadGeneration += 1;
    this.loadedMatchupKey = null;
    this.clearStallWatchdog();
    this.youtubeFallback.stop();
    this.pauseElement(this.audioA);
    this.pauseElement(this.audioB);
    this.resetElementPosition(this.audioA);
    this.resetElementPosition(this.audioB);
    this.activeSide = null;
    this.playing = false;
    this.buffering = false;
    this.needsGestureSide = null;
    this.failoverInFlightSide = null;
    this.stopTick();
    nowPlayingBus.clear('musicBattle');
    audioManager.releaseExclusive(EXCL_REASON);
    this.emit();
  }

  resetForNewSession(): void {
    this.loadGeneration += 1;
    this.clearStallWatchdog();
    this.stopTick();
    this.youtubeFallback.stop();
    this.clearElementMedia(this.audioA);
    this.clearElementMedia(this.audioB);
    this.audioA = null;
    this.audioB = null;
    this.matchup = null;
    this.loadedMatchupKey = null;
    this.activeSide = null;
    this.playing = false;
    this.buffering = false;
    this.listenAMs = 0;
    this.listenBMs = 0;
    this.errorSide = null;
    this.needsGestureSide = null;
    this.failoverInFlightSide = null;
    this.failedUrlsBySide = { A: new Set<string>(), B: new Set<string>() };
    nowPlayingBus.clear('musicBattle');
    audioManager.releaseExclusive(EXCL_REASON);
    this.emit();
  }

  dispose(): void {
    if (this.disposed) return;
    this.resetForNewSession();
    this.youtubeFallback.dispose();
    this.disposed = true;
    this.unsubExternal?.();
    this.unsubExternal = null;
    this.unsubMuted?.();
    this.unsubMuted = null;
    this.unsubTimeFreeze?.();
    this.unsubTimeFreeze = null;
    this.pausedByTimeFreezeSide = null;
    this.listeners.clear();
  }
}

export function useDualBattleAudioDeck(matchup: BattleMatchup | null, options: DualDeckOptions) {
  const deckRef = useRef<DualBattleAudioDeck | null>(null);
  if (!deckRef.current) deckRef.current = new DualBattleAudioDeck(options);
  const [snapshot, setSnapshot] = useState<DualDeckSnapshot>(() =>
    buildEmptySnapshot(options.durationTierSec),
  );

  useEffect(() => {
    const deck = deckRef.current;
    if (!deck) return;
    const unsub = deck.subscribe(() => setSnapshot(deck.getSnapshot()));
    return () => {
      unsub();
      deck.dispose();
      deckRef.current = null;
    };
  }, []);

  const { durationTierSec, blindMode, autoHandoff, fullPreview } = options;
  useEffect(() => {
    deckRef.current?.updateOptions({ durationTierSec, blindMode, autoHandoff, fullPreview });
  }, [durationTierSec, blindMode, autoHandoff, fullPreview]);

  useEffect(() => {
    deckRef.current?.loadMatchup(matchup);
    if (deckRef.current) setSnapshot(deckRef.current.getSnapshot());
  }, [matchup]);

  const playSide = useCallback(
    (side: BattleSide) => {
      deckRef.current?.ensureMatchupLoaded(matchup);
      void deckRef.current?.playSide(side);
    },
    [matchup],
  );
  const toggleSide = useCallback(
    (side: BattleSide) => {
      deckRef.current?.ensureMatchupLoaded(matchup);
      deckRef.current?.toggleSide(side);
    },
    [matchup],
  );
  const switchSidePreview = useCallback(
    (side: BattleSide, previewUrl: string) => {
      deckRef.current?.ensureMatchupLoaded(matchup);
      return deckRef.current?.switchSidePreview(side, previewUrl);
    },
    [matchup],
  );
  const pause = useCallback(() => deckRef.current?.pause(), []);
  const stopAll = useCallback(() => deckRef.current?.stopAll(), []);
  const resetForNewSession = useCallback(() => deckRef.current?.resetForNewSession(), []);

  return useMemo(
    () => ({
      ...snapshot,
      playSide,
      toggleSide,
      switchSidePreview,
      pause,
      stopAll,
      resetForNewSession,
    }),
    [snapshot, playSide, toggleSide, switchSidePreview, pause, stopAll, resetForNewSession],
  );
}
