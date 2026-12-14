import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioManager } from '../../../audio/audioManager';
import { nowPlayingBus } from '../../../audio/nowPlayingBus';
import { validateListenGate, type ListenGateResult } from '../engine/ratingEngine';
import { battleAudioPrewarmer } from '../preload/BattleAudioPrewarmer';
import { resolveBackupPreviewUrl } from '../services/battleCatalogOrchestrator';
import type {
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
}

const EXCL_REASON = 'excl_musicBattle';
const TICK_INTERVAL_MS = 100;

function buildEmptySnapshot(durationTierSec: BattleDurationTierSec): DualDeckSnapshot {
  return {
    matchId: '', activeSide: null, isPlaying: false, isBuffering: false,
    listenAMs: 0, listenBMs: 0, progressA: 0, progressB: 0,
    gateStatus: validateListenGate(0, 0, durationTierSec), errorSide: null,
  };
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
  private errorSide: BattleSide | null = null;
  private listeners = new Set<() => void>();
  private unsubExternal: (() => void) | null = null;
  private unsubMuted: (() => void) | null = null;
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
      progressA, progressB, errorSide: this.errorSide,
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
    if (matchup && this.matchup?.matchId === matchup.matchId) return;

    this.stopTick();
    this.youtubeFallback.stop();
    this.pauseElement(this.audioA);
    this.pauseElement(this.audioB);
    this.matchup = matchup;
    this.activeSide = null;
    this.playing = false;
    this.buffering = false;
    this.listenAMs = 0;
    this.listenBMs = 0;
    this.errorSide = null;

    if (!matchup) {
      this.audioA = null;
      this.audioB = null;
      nowPlayingBus.clear('musicBattle');
      this.emit();
      return;
    }

    this.audioA = battleAudioPrewarmer.acquireAudioElement(matchup.competitorA);
    this.audioB = battleAudioPrewarmer.acquireAudioElement(matchup.competitorB);
    this.resetElementPosition(this.audioA);
    this.resetElementPosition(this.audioB);
    this.syncMutedToElements();
    this.emit();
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

  async playSide(side: BattleSide): Promise<void> {
    if (this.disposed || !this.matchup) return;
    const targetEl = this.getSideElement(side);
    const otherEl = this.getSideElement(side === 'A' ? 'B' : 'A');
    const competitor = this.getSideCompetitor(side);
    if (!targetEl) return;

    audioManager.requestExclusive('musicBattle', EXCL_REASON);
    this.youtubeFallback.stop();
    this.pauseElement(otherEl);
    this.syncMutedToElements();

    // Synchronously verify element belongs to the active competitor and matches desiredUrl before calling play()
    const desiredUrl =
      competitor?.previewUrl?.trim() ||
      competitor?.itunesPreviewUrl?.trim() ||
      competitor?.deezerPreviewUrl?.trim() ||
      competitor?.backupSources.find((b) => b.previewUrl?.startsWith('https://'))?.previewUrl?.trim() ||
      '';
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

    this.activeSide = side;
    this.errorSide = null;
    this.playing = true;
    this.buffering = targetEl.readyState < 2;
    this.publishNowPlaying();
    this.startTick();
    this.emit();

    try {
      const playPromise = targetEl.play();
      if (playPromise && typeof playPromise.then === 'function') await playPromise;
      if (this.disposed || this.activeSide !== side) return;
      this.buffering = targetEl.readyState < 2;
      this.publishNowPlaying();
      this.emit();
    } catch (err) {
      if (this.disposed || this.activeSide !== side) return;

      const errName =
        err instanceof Error
          ? err.name
          : typeof err === 'object' && err !== null && 'name' in err
            ? String((err as { name?: unknown }).name)
            : '';

      // Never trigger backup/failover swap on AbortError or browser autoplay policy NotAllowedError
      if (errName === 'AbortError' || errName === 'NotAllowedError') {
        this.stopTick();
        this.playing = false;
        this.buffering = false;
        this.errorSide = null;
        this.publishNowPlaying();
        this.emit();
        return;
      }

      if (competitor) {
        const failedSrc = targetEl.currentSrc || targetEl.src || competitor.previewUrl;
        const backupUrl = await resolveBackupPreviewUrl(competitor, failedSrc);
        if (this.disposed || this.activeSide !== side) return;
        if (backupUrl && backupUrl !== failedSrc) {
          try {
            targetEl.src = backupUrl;
            targetEl.dataset.competitorId = competitor.id;
            targetEl.load();
            const retryPromise = targetEl.play();
            if (retryPromise && typeof retryPromise.then === 'function') await retryPromise;
            if (this.disposed || this.activeSide !== side) return;
            this.buffering = targetEl.readyState < 2;
            this.errorSide = null;
            this.publishNowPlaying();
            this.emit();
            return;
          } catch {
            // Fall through to YouTube or error state
          }
        }
      }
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
    }
  }

  pause(): void {
    this.youtubeFallback.stop();
    this.pauseElement(this.audioA);
    this.pauseElement(this.audioB);
    this.playing = false;
    this.buffering = false;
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
    try {
      targetEl.pause();
      targetEl.src = clean;
      targetEl.currentTime = 0;
      targetEl.load();
    } catch {
      // Ignore jsdom media load errors
    }
    await this.playSide(side);
  }

  stopAll(): void {
    this.youtubeFallback.stop();
    this.pauseElement(this.audioA);
    this.pauseElement(this.audioB);
    this.resetElementPosition(this.audioA);
    this.resetElementPosition(this.audioB);
    this.activeSide = null;
    this.playing = false;
    this.buffering = false;
    this.stopTick();
    nowPlayingBus.clear('musicBattle');
    audioManager.releaseExclusive(EXCL_REASON);
    this.emit();
  }

  dispose(): void {
    if (this.disposed) return;
    this.stopAll();
    this.youtubeFallback.dispose();
    this.disposed = true;
    this.unsubExternal?.();
    this.unsubExternal = null;
    this.unsubMuted?.();
    this.unsubMuted = null;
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

  const playSide = useCallback((side: BattleSide) => void deckRef.current?.playSide(side), []);
  const toggleSide = useCallback((side: BattleSide) => deckRef.current?.toggleSide(side), []);
  const switchSidePreview = useCallback(
    (side: BattleSide, previewUrl: string) => deckRef.current?.switchSidePreview(side, previewUrl),
    [],
  );
  const pause = useCallback(() => deckRef.current?.pause(), []);
  const stopAll = useCallback(() => deckRef.current?.stopAll(), []);

  return useMemo(
    () => ({ ...snapshot, playSide, toggleSide, switchSidePreview, pause, stopAll }),
    [snapshot, playSide, toggleSide, switchSidePreview, pause, stopAll],
  );
}
