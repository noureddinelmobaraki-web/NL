import {
  getCurrentMatchup,
  getUpcomingMatchups,
} from '../engine/championshipEngine';
import { fetchBattleArtistProfile } from '../services/battleApiClient';
import { prewarmBatchPreviewRefresh } from '../services/battleCatalogOrchestrator';
import { hydrateCompetitorPreviews } from '../services/musicAtlasClient';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
  BattleMatchup,
} from '../types/battleTypes';
import {
  battleAudioPrewarmer,
  type AudioWarmStatus,
} from './BattleAudioPrewarmer';
import {
  isImageDecoded,
  predecodeBatch,
  predecodeImage,
} from './InstantImagePipeline';

export interface RoundReadinessStatus {
  matchId: string;
  audioA: AudioWarmStatus;
  audioB: AudioWarmStatus;
  coverAReady: boolean;
  coverBReady: boolean;
  bothAudioReady: boolean;
  bothCoversReady: boolean;
  ready: boolean;
}

type IdleHandle = number;

const listeners = new Set<() => void>();
let scheduledCancel: (() => void) | null = null;
let unsubPrewarmer: (() => void) | null = null;
let syncVersion = 0;

function ensurePrewarmerSubscription(): void {
  if (unsubPrewarmer) return;
  unsubPrewarmer = battleAudioPrewarmer.subscribe(() => {
    emitLookaheadListeners();
  });
}

function emitLookaheadListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber failure
    }
  }
}

function collectMatchupKeepIds(
  matchups: readonly BattleMatchup[],
  target: Set<string>,
): void {
  for (const matchup of matchups) {
    target.add(matchup.competitorA.id);
    target.add(matchup.competitorB.id);
  }
}

function collectUniqueCompetitors(matchups: readonly BattleMatchup[]): BattleCompetitor[] {
  const seen = new Set<string>();
  const list: BattleCompetitor[] = [];
  for (const matchup of matchups) {
    for (const competitor of [matchup.competitorA, matchup.competitorB]) {
      if (seen.has(competitor.id)) continue;
      seen.add(competitor.id);
      list.push(competitor);
    }
  }
  return list;
}

function scheduleBackgroundWork(task: () => void): () => void {
  let cancelled = false;
  let idleId: IdleHandle | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const run = (): void => {
    if (cancelled) return;
    task();
  };

  if (typeof queueMicrotask === 'function') {
    queueMicrotask(() => {
      if (cancelled) return;
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        const ric = window.requestIdleCallback as (
          cb: () => void,
          opts?: { timeout: number },
        ) => IdleHandle;
        idleId = ric(run, { timeout: 120 });
      } else {
        timerId = setTimeout(run, 60);
      }
    });
  } else {
    timerId = setTimeout(run, 60);
  }

  return () => {
    cancelled = true;
    if (
      idleId !== null &&
      typeof window !== 'undefined' &&
      'cancelIdleCallback' in window
    ) {
      const cic = window.cancelIdleCallback as (id: IdleHandle) => void;
      cic(idleId);
    }
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  };
}

function prewarmMatchupImmediate(matchup: BattleMatchup): void {
  const images = [
    matchup.competitorA.coverUrl,
    matchup.competitorB.coverUrl,
    matchup.competitorA.artistPortraitUrl,
    matchup.competitorB.artistPortraitUrl,
  ];
  void predecodeBatch(images, 'high').then(() => {
    emitLookaheadListeners();
  });
  const unhydrated = [matchup.competitorA, matchup.competitorB].filter(
    (c) => !c.previewUrl || !c.previewUrl.startsWith('https://'),
  );
  if (unhydrated.length > 0) {
    void hydrateCompetitorPreviews(unhydrated).finally(() => {
      void battleAudioPrewarmer.prewarmCompetitor(matchup.competitorA, 'immediate');
      void battleAudioPrewarmer.prewarmCompetitor(matchup.competitorB, 'immediate');
      emitLookaheadListeners();
    });
  } else {
    void battleAudioPrewarmer.prewarmCompetitor(matchup.competitorA, 'immediate');
    void battleAudioPrewarmer.prewarmCompetitor(matchup.competitorB, 'immediate');
  }
}

function isFinalRoundMatchup(
  session: BattleChampionshipSession,
  current: BattleMatchup | null,
): boolean {
  if (!current || session.isComplete) return false;
  if (current.roundLabel.trim().toLowerCase() === 'final') return true;
  if (
    (session.config.format === 'knockout' || session.config.format === 'year_cup') &&
    session.roundMatchups.length === 1 &&
    session.currentMatchIndex === 0
  ) {
    return true;
  }
  return false;
}

function prefetchFinalistArtistProfile(artistName: string): void {
  const clean = artistName.trim();
  if (!clean) return;
  void fetchBattleArtistProfile(clean).then((profile) => {
    if (!profile) return;
    if (profile.backdropUrl) {
      void predecodeImage(profile.backdropUrl, 'low');
    }
    if (profile.thumbUrl) {
      void predecodeImage(profile.thumbUrl, 'low');
    }
    if (profile.clearLogoUrl) {
      void predecodeImage(profile.clearLogoUrl, 'low');
    }
  });
}

export function syncSessionLookahead(session: BattleChampionshipSession): void {
  ensurePrewarmerSubscription();
  syncVersion += 1;
  const localVersion = syncVersion;

  scheduledCancel?.();
  scheduledCancel = null;

  const current = getCurrentMatchup(session);
  const upcoming = getUpcomingMatchups(session, 2);

  const keepIds = new Set<string>();
  if (current) {
    keepIds.add(current.competitorA.id);
    keepIds.add(current.competitorB.id);
  }
  collectMatchupKeepIds(upcoming, keepIds);
  battleAudioPrewarmer.evictExcept(keepIds);

  if (current) {
    prewarmMatchupImmediate(current);
  }

  const finalRound = isFinalRoundMatchup(session, current);

  if (upcoming.length === 0 && !finalRound) {
    emitLookaheadListeners();
    return;
  }

  const upcomingCompetitors = collectUniqueCompetitors(upcoming).filter(
    (c) => !current || (c.id !== current.competitorA.id && c.id !== current.competitorB.id),
  );

  scheduledCancel = scheduleBackgroundWork(() => {
    if (localVersion !== syncVersion) return;

    for (const competitor of upcomingCompetitors) {
      if (competitor.coverUrl) {
        void predecodeImage(competitor.coverUrl, 'low').then(() => {
          emitLookaheadListeners();
        });
      }
      if (competitor.artistPortraitUrl) {
        void predecodeImage(competitor.artistPortraitUrl, 'low');
      }
    }

    const needsPreviewRefresh = upcomingCompetitors.filter(
      (c) =>
        c.provider === 'deezer' ||
        !c.previewUrl ||
        !c.previewUrl.startsWith('https://'),
    );
    if (needsPreviewRefresh.length > 0) {
      void prewarmBatchPreviewRefresh(needsPreviewRefresh)
        .catch(() => {})
        .finally(() => {
          if (localVersion !== syncVersion) return;
          for (const competitor of upcomingCompetitors) {
            void battleAudioPrewarmer.prewarmCompetitor(competitor, 'lookahead');
          }
        });
    } else {
      for (const competitor of upcomingCompetitors) {
        void battleAudioPrewarmer.prewarmCompetitor(competitor, 'lookahead');
      }
    }

    if (finalRound && current) {
      prefetchFinalistArtistProfile(current.competitorA.artistName);
      if (current.competitorB.artistName !== current.competitorA.artistName) {
        prefetchFinalistArtistProfile(current.competitorB.artistName);
      }
    }
  });
}

export function getRoundReadiness(matchup: BattleMatchup | null): RoundReadinessStatus {
  if (!matchup) {
    return {
      matchId: '',
      audioA: 'idle',
      audioB: 'idle',
      coverAReady: false,
      coverBReady: false,
      bothAudioReady: false,
      bothCoversReady: false,
      ready: false,
    };
  }

  const audioA = battleAudioPrewarmer.getAudioWarmStatus(matchup.competitorA.id);
  const audioB = battleAudioPrewarmer.getAudioWarmStatus(matchup.competitorB.id);
  const coverAReady = matchup.competitorA.coverUrl
    ? isImageDecoded(matchup.competitorA.coverUrl)
    : true;
  const coverBReady = matchup.competitorB.coverUrl
    ? isImageDecoded(matchup.competitorB.coverUrl)
    : true;
  const bothAudioReady = audioA === 'ready' && audioB === 'ready';
  const bothCoversReady = coverAReady && coverBReady;

  return {
    matchId: matchup.matchId,
    audioA,
    audioB,
    coverAReady,
    coverBReady,
    bothAudioReady,
    bothCoversReady,
    ready: bothAudioReady && bothCoversReady,
  };
}

export function subscribeLookaheadReadiness(listener: () => void): () => void {
  ensurePrewarmerSubscription();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetLookaheadPipeline(): void {
  syncVersion += 1;
  scheduledCancel?.();
  scheduledCancel = null;
}
