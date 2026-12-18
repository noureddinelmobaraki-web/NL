import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useDualBattleAudioDeck,
  type BattleSide,
} from '../audio/DualBattleAudioDeck';
import { battleSfxSynth } from '../audio/battleSfxSynth';
import {
  FALLBACK_BATTLE_COUNTRIES,
  loadBattleCountries,
} from '../data/countryRegistry';
import {
  buildChampionshipRunSummary,
  createChampionshipSession,
  getCurrentMatchup,
  recordMatchWinner,
} from '../engine/championshipEngine';
import {
  appendLocalBattleRun,
  clearActiveBattleSession,
  loadLocalBattleStats,
  loadRecentPairCooldowns,
  recordPairCooldown,
  saveActiveBattleSession,
  saveLocalBattleStats,
} from '../engine/localBattleStorage';
import { makeUnorderedPairKey } from '../engine/matchmakingEngine';
import { battleAudioPrewarmer } from '../preload/BattleAudioPrewarmer';
import {
  getRoundReadiness,
  resetLookaheadPipeline,
  subscribeLookaheadReadiness,
  syncSessionLookahead,
  type RoundReadinessStatus,
} from '../preload/RoundLookaheadPipeline';
import {
  getRecentOpeningDuelIds,
  getSeenRecency,
  recordDrawnTournament,
  recordOpeningDuelIds,
} from '../selection';
import {
  fetchBattleArtistProfile,
  getCachedBattleArtistProfile,
  type BattleArtistProfile,
} from '../services/battleApiClient';
import { fetchBattleRoster } from '../services/battleCatalogOrchestrator';
import type { InsufficientVerifiedPoolInfo } from '../services/battleCatalogTypes';
import {
  computeNextLocalStats,
  syncRunToSupabaseIfEligible,
  syncVoteToSupabaseIfEligible,
} from '../services/battleCloudSync';
import {
  fetchAtlasManifest,
  hydrateBackupSourcePreview,
  hydrateCompetitorPreviews,
  resolveExactAudioViaWorker,
  type AtlasManifest,
} from '../services/musicAtlasClient';
import type {
  BattleBackupSource,
  BattleChampionshipSession,
  BattleCompetitor,
  BattleCountryEntry,
  BattleSessionConfig,
  BattleUserStats,
} from '../types/battleTypes';

export type BattleArenaView = 'arena' | 'path' | 'standings' | 'dashboard';
export type BattleArenaStatus = 'loading' | 'ready' | 'error';
export type BattleStageFlow =
  | 'intro'
  | 'bracket_draw'
  | 'round_splash'
  | 'duel'
  | 'bracket_advance'
  | 'champion';

export interface BattleVoteFeedback {
  winnerId: string;
  isUpset: boolean;
  eloDelta: number;
}

export interface BattleAdvanceSummary {
  winner: BattleCompetitor;
  matchId: string;
  roundLabel: string;
  playedInRound: number;
  totalInRound: number;
  enteringNewRound: boolean;
  isUpset: boolean;
  eloDelta: number;
}

export interface VoteWinnerOptions {
  bypassGate?: boolean;
}

function buildInitialConfig(initialLeagueSlug?: string): BattleSessionConfig {
  return {
    leagueSlug: initialLeagueSlug?.trim() || 'global-music-cup',
    leagueTitleEn: 'Global Music Cup',
    leagueTitleAr: 'كأس الموسيقى العالمي',
    format: 'knockout',
    scope: 'track',
    durationTierSec: 10,
    bracketSize: 8,
    countryCode: 'ALL',
    genreId: 'hiphop_rap',
    blindMode: false,
    eraPreset: 'all',
    yearFilter: null,
  };
}

function resolveRosterLimit(config: BattleSessionConfig): number {
  if (config.format === 'knockout' || config.format === 'year_cup') {
    return Math.min(128, Math.max(16, config.bracketSize));
  }
  return config.format === 'season_league' ? 16 : 24;
}

function resolveCompetitorTrackTitle(competitor: BattleCompetitor): string {
  if (competitor.competitorType === 'track') return competitor.title;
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

async function eagerlyResolveMatchupAudio(
  competitors: readonly BattleCompetitor[],
  signal?: AbortSignal,
): Promise<void> {
  if (competitors.length === 0) return;
  await hydrateCompetitorPreviews([...competitors], signal);
  if (signal?.aborted) return;

  await Promise.allSettled(
    competitors.map(async (comp) => {
      if (comp.previewUrl?.trim().startsWith('https://')) {
        battleAudioPrewarmer.prewarmCompetitor(comp, 'immediate');
      } else {
        const resolved = await resolveExactAudioViaWorker(
          comp.artistName,
          resolveCompetitorTrackTitle(comp),
          comp.countryCode,
          signal,
        );
        if (signal?.aborted) return;
        if (resolved?.previewUrl?.startsWith('https://')) {
          comp.previewUrl = resolved.previewUrl;
          if (resolved.provider === 'itunes') {
            comp.itunesPreviewUrl = resolved.previewUrl;
          } else if (resolved.provider === 'deezer') {
            comp.deezerPreviewUrl = resolved.previewUrl;
          }
          if (comp.backupSources[0] && !comp.backupSources[0].previewUrl) {
            comp.backupSources[0].previewUrl = resolved.previewUrl;
          }
          if (comp.auditionTracks?.[0] && !comp.auditionTracks[0].previewUrl) {
            comp.auditionTracks[0].previewUrl = resolved.previewUrl;
          }
          if (comp.signatureTracks?.[0] && !comp.signatureTracks[0].previewUrl) {
            comp.signatureTracks[0].previewUrl = resolved.previewUrl;
          }
          battleAudioPrewarmer.prewarmCompetitor(comp, 'immediate');
        }
      }

      if (
        !signal?.aborted &&
        (comp.competitorType === 'artist' || comp.competitorType === 'album')
      ) {
        const unhydratedPills = (comp.auditionTracks ?? comp.signatureTracks ?? [])
          .slice(0, 3)
          .filter((src) => !src.previewUrl?.startsWith('https://') && Boolean(src.title?.trim()));

        if (unhydratedPills.length > 0) {
          await Promise.allSettled(
            unhydratedPills.map(async (src) => {
              const pillResolved = await resolveExactAudioViaWorker(
                comp.artistName,
                src.title ?? '',
                comp.countryCode,
                signal,
              );
              if (signal?.aborted || !pillResolved?.previewUrl?.startsWith('https://')) return;
              src.previewUrl = pillResolved.previewUrl;
              if (pillResolved.provider === 'itunes') {
                src.itunesPreviewUrl = pillResolved.previewUrl;
              } else if (pillResolved.provider === 'deezer') {
                src.deezerPreviewUrl = pillResolved.previewUrl;
              }
            }),
          );
        }
      }
    }),
  );
}

function useArenaRosterLoader(
  config: BattleSessionConfig,
  searchTerm: string,
  reloadNonce: number,
  setSession: React.Dispatch<React.SetStateAction<BattleChampionshipSession | null>>,
  setStatus: React.Dispatch<React.SetStateAction<BattleArenaStatus>>,
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>,
  setInsufficientPool: React.Dispatch<React.SetStateAction<InsufficientVerifiedPoolInfo | null>>,
  setEraExpandedNotice: React.Dispatch<React.SetStateAction<string | null>>,
  setLastVoteFeedback: React.Dispatch<React.SetStateAction<BattleVoteFeedback | null>>,
  setLastAdvanceSummary: React.Dispatch<React.SetStateAction<BattleAdvanceSummary | null>>,
): void {
  const configRef = useRef(config);
  configRef.current = config;
  const yearFrom = config.yearFilter?.from ?? null;
  const yearTo = config.yearFilter?.to ?? null;

  useEffect(() => {
    const controller = new AbortController();
    const activeConfig = configRef.current;
    resetLookaheadPipeline();
    battleAudioPrewarmer.disposeAll();
    setStatus('loading');
    setErrorMessage(null);
    setInsufficientPool(null);
    setEraExpandedNotice(null);
    setLastVoteFeedback(null);
    setLastAdvanceSummary(null);

    const runFetch = async (): Promise<void> => {
      try {
        const result = await fetchBattleRoster({
          countryCode: activeConfig.countryCode,
          genreId: activeConfig.genreId,
          searchTerm: searchTerm.trim() || undefined,
          scope: activeConfig.scope,
          limit: resolveRosterLimit(activeConfig),
          yearFilter: activeConfig.yearFilter ?? null,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (result.competitors.length < 8) {
          setSession(null);
          setStatus('error');
          setInsufficientPool(
            result.insufficientVerifiedPool ?? {
              foundCount: result.competitors.length,
              requiredCount: 8,
              countryCode: activeConfig.countryCode,
              genreId: activeConfig.genreId,
              scope: activeConfig.scope,
              hasYearFilter: Boolean(activeConfig.yearFilter),
            },
          );
          const noun =
            activeConfig.scope === 'artist'
              ? 'artists'
              : activeConfig.scope === 'album'
                ? 'albums'
                : 'tracks';
          const foundPrefix =
            result.competitors.length > 0
              ? `Only ${result.competitors.length} verified ${noun} matched this strict country and genre filter (8 required).`
              : `No verified ${noun} matched this strict country and genre filter yet.`;
          setErrorMessage(
            `${foundPrefix} Widen Era or Genre while keeping your country locked, or switch to the Global Arena.`,
          );
          return;
        }
        const combinedNotice = [result.eraExpandedNotice, result.autoDownsizeNotice]
          .filter(Boolean)
          .join(' ');
        setEraExpandedNotice(combinedNotice || null);

        const effectiveConfig: BattleSessionConfig = result.downsizedBracketSize
          ? { ...configRef.current, bracketSize: result.downsizedBracketSize }
          : configRef.current;
        const seenRecency = getSeenRecency(
          effectiveConfig.scope,
          effectiveConfig.countryCode,
          effectiveConfig.genreId,
        );
        const recentOpeningDuelIds = getRecentOpeningDuelIds(
          effectiveConfig.scope,
          effectiveConfig.countryCode,
          effectiveConfig.genreId,
        );
        const nextSession = createChampionshipSession(effectiveConfig, result.competitors, {
          recentPairKeys: loadRecentPairCooldowns(),
          recentOpeningDuelIds,
          seenRecency,
        });
        recordDrawnTournament(
          effectiveConfig.scope,
          effectiveConfig.countryCode,
          effectiveConfig.genreId,
          nextSession.roster,
        );
        const openingDuel = getCurrentMatchup(nextSession);
        if (openingDuel) {
          recordOpeningDuelIds(
            effectiveConfig.scope,
            effectiveConfig.countryCode,
            effectiveConfig.genreId,
            [openingDuel.competitorA.id, openingDuel.competitorB.id],
          );
          void eagerlyResolveMatchupAudio(
            [openingDuel.competitorA, openingDuel.competitorB],
            controller.signal,
          );
        }
        saveActiveBattleSession(nextSession);
        setSession(nextSession);
        setStatus('ready');
        syncSessionLookahead(nextSession);
      } catch (err) {
        if (controller.signal.aborted) return;
        setSession(null);
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load global music catalog right now.',
        );
      }
    };

    void runFetch();
    return () => controller.abort();
  }, [
    config.countryCode,
    config.genreId,
    config.scope,
    config.format,
    config.bracketSize,
    config.eraPreset,
    yearFrom,
    yearTo,
    searchTerm,
    reloadNonce,
    setSession,
    setStatus,
    setErrorMessage,
    setInsufficientPool,
    setEraExpandedNotice,
    setLastVoteFeedback,
    setLastAdvanceSummary,
  ]);
}

function useChampionArtistProfile(
  session: BattleChampionshipSession | null,
): BattleArtistProfile | null {
  const championArtistName =
    session?.isComplete && session.champion ? session.champion.artistName.trim() : '';

  const synchronousCached = useMemo(
    () => (championArtistName ? getCachedBattleArtistProfile(championArtistName) : null),
    [championArtistName],
  );

  const [asyncProfile, setAsyncProfile] = useState<BattleArtistProfile | null>(null);

  useEffect(() => {
    if (!championArtistName) {
      setAsyncProfile(null);
      return;
    }
    const existing = getCachedBattleArtistProfile(championArtistName);
    if (existing) {
      setAsyncProfile(existing);
      return;
    }
    const ctrl = new AbortController();
    void fetchBattleArtistProfile(championArtistName, 'en', ctrl.signal).then((profile) => {
      if (!ctrl.signal.aborted && profile) {
        setAsyncProfile(profile);
      }
    });
    return () => ctrl.abort();
  }, [championArtistName]);

  if (!championArtistName) return null;
  return synchronousCached ?? asyncProfile;
}

export function useMusicBattleArena(initialLeagueSlug?: string) {
  const [countries, setCountries] = useState<BattleCountryEntry[]>([...FALLBACK_BATTLE_COUNTRIES]);
  const [config, setConfig] = useState<BattleSessionConfig>(() => buildInitialConfig(initialLeagueSlug));
  const [searchTerm, setSearchTerm] = useState('');
  const [session, setSession] = useState<BattleChampionshipSession | null>(null);
  const [status, setStatus] = useState<BattleArenaStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [insufficientPool, setInsufficientPool] = useState<InsufficientVerifiedPoolInfo | null>(null);
  const [atlasManifest, setAtlasManifest] = useState<AtlasManifest | null>(null);
  const [eraExpandedNotice, setEraExpandedNotice] = useState<string | null>(null);
  const [localStats, setLocalStats] = useState<BattleUserStats>(() => loadLocalBattleStats());
  const [activeView, setActiveView] = useState<BattleArenaView>('arena');
  const [stageFlow, setStageFlow] = useState<BattleStageFlow>('intro');
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => battleSfxSynth.isMuted());
  const [autoHandoff, setAutoHandoff] = useState(false);
  const [fullPreviewEnabled, setFullPreviewEnabled] = useState(false);
  const [lastVoteFeedback, setLastVoteFeedback] = useState<BattleVoteFeedback | null>(null);
  const [lastAdvanceSummary, setLastAdvanceSummary] = useState<BattleAdvanceSummary | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [readinessTick, setReadinessTick] = useState(0);

  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastVotedMatchIdRef = useRef<string | null>(null);
  const auditionReqSeqRef = useRef(0);
  const currentMatchup = useMemo(() => (session ? getCurrentMatchup(session) : null), [session]);
  const currentMatchIdRef = useRef<string | null>(null);
  currentMatchIdRef.current = currentMatchup?.matchId ?? null;
  const championArtistProfile = useChampionArtistProfile(session);
  const deck = useDualBattleAudioDeck(currentMatchup, {
    durationTierSec: config.durationTierSec,
    blindMode: config.blindMode,
    autoHandoff,
    fullPreview: fullPreviewEnabled,
  });

  const {
    playSide: deckPlaySide,
    toggleSide: deckToggleSide,
    switchSidePreview: deckSwitchSidePreview,
    pause: deckPause,
    stopAll: deckStopAll,
    resetForNewSession: deckResetForNewSession,
    gateStatus: deckGateStatus,
    listenAMs: deckListenAMs,
    listenBMs: deckListenBMs,
  } = deck;

  useArenaRosterLoader(
    config,
    searchTerm,
    reloadNonce,
    setSession,
    setStatus,
    setErrorMessage,
    setInsufficientPool,
    setEraExpandedNotice,
    setLastVoteFeedback,
    setLastAdvanceSummary,
  );

  useEffect(() => {
    let active = true;
    void loadBattleCountries().then((list) => {
      if (active && list.length > 0) setCountries(list);
    });
    void fetchAtlasManifest().then((manifest) => {
      if (active && manifest) setAtlasManifest(manifest);
    });
    const unsub = subscribeLookaheadReadiness(() => setReadinessTick((t) => t + 1));
    return () => {
      active = false;
      unsub();
      resetLookaheadPipeline();
      battleAudioPrewarmer.disposeAll();
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setSession((prev) => {
      if (!prev) return prev;
      if (prev.config.durationTierSec === config.durationTierSec && prev.config.blindMode === config.blindMode) {
        return prev;
      }
      const next: BattleChampionshipSession = {
        ...prev,
        config: { ...prev.config, durationTierSec: config.durationTierSec, blindMode: config.blindMode },
      };
      saveActiveBattleSession(next);
      return next;
    });
  }, [config.durationTierSec, config.blindMode]);

  const readiness: RoundReadinessStatus = useMemo(() => {
    void readinessTick;
    return getRoundReadiness(currentMatchup);
  }, [currentMatchup, readinessTick]);

  const updateConfig = useCallback(
    (partial: Partial<BattleSessionConfig>) => {
      const reloadsRoster =
        partial.countryCode !== undefined ||
        partial.genreId !== undefined ||
        partial.scope !== undefined ||
        partial.format !== undefined ||
        partial.bracketSize !== undefined ||
        partial.eraPreset !== undefined ||
        partial.yearFilter !== undefined;

      if (reloadsRoster) {
        deckResetForNewSession();
        resetLookaheadPipeline();
        battleAudioPrewarmer.disposeAll();
        setStageFlow((prev) => (prev === 'intro' ? 'intro' : 'bracket_draw'));
      }

      setConfig((prev) => {
        const next: BattleSessionConfig = { ...prev, ...partial };
        if (next.format === 'year_cup' && !next.yearFilter) next.yearFilter = { from: 2010, to: 2026 };
        return next;
      });
    },
    [deckResetForNewSession],
  );

  const submitSearch = useCallback(
    (term: string) => {
      lastVotedMatchIdRef.current = null;
      auditionReqSeqRef.current += 1;
      deckResetForNewSession();
      resetLookaheadPipeline();
      battleAudioPrewarmer.disposeAll();
      setSearchTerm(term.trim());
    },
    [deckResetForNewSession],
  );

  const restartChampionship = useCallback(() => {
    lastVotedMatchIdRef.current = null;
    auditionReqSeqRef.current += 1;
    deckResetForNewSession();
    resetLookaheadPipeline();
    battleAudioPrewarmer.disposeAll();
    clearActiveBattleSession();
    setActiveView('arena');
    setStageFlow('intro');
    setLastAdvanceSummary(null);
    setReloadNonce((n) => n + 1);
  }, [deckResetForNewSession]);

  const exitToIntro = useCallback(() => {
    lastVotedMatchIdRef.current = null;
    auditionReqSeqRef.current += 1;
    deckResetForNewSession();
    resetLookaheadPipeline();
    battleAudioPrewarmer.disposeAll();
    setActiveView('arena');
    setStageFlow('intro');
  }, [deckResetForNewSession]);

  useEffect(() => {
    if (
      !currentMatchup ||
      (stageFlow !== 'bracket_draw' && stageFlow !== 'round_splash' && stageFlow !== 'duel')
    ) {
      return;
    }
    const controller = new AbortController();
    void eagerlyResolveMatchupAudio(
      [currentMatchup.competitorA, currentMatchup.competitorB],
      controller.signal,
    );
    return () => controller.abort();
  }, [currentMatchup, stageFlow]);

  const enterArenaFromIntro = useCallback(() => {
    if (status !== 'ready' || !session) return;
    deckStopAll();
    const opening = getCurrentMatchup(session);
    if (opening) {
      void eagerlyResolveMatchupAudio([opening.competitorA, opening.competitorB]);
    }
    syncSessionLookahead(session);
    setActiveView('arena');
    setStageFlow('bracket_draw');
  }, [deckStopAll, session, status]);

  const beginTournamentFromDraw = useCallback(() => {
    if (!session) return;
    const opening = getCurrentMatchup(session);
    if (opening) {
      void eagerlyResolveMatchupAudio([opening.competitorA, opening.competitorB]);
    }
    syncSessionLookahead(session);
    setActiveView('arena');
    setStageFlow('round_splash');
  }, [session]);

  const completeRoundSplash = useCallback(() => {
    setStageFlow('duel');
  }, []);

  const advanceToNextDuel = useCallback(() => {
    if (!session) return;
    if (session.isComplete) {
      setStageFlow('champion');
      return;
    }
    if (lastAdvanceSummary?.enteringNewRound) {
      setStageFlow('round_splash');
    } else {
      setStageFlow('duel');
    }
  }, [lastAdvanceSummary, session]);

  const playSide = useCallback((side: BattleSide) => {
    battleSfxSynth.playSwitchSide();
    deckPlaySide(side);
  }, [deckPlaySide]);

  const toggleSide = useCallback((side: BattleSide) => {
    battleSfxSynth.playSwitchSide();
    deckToggleSide(side);
  }, [deckToggleSide]);

  const pauseAudio = useCallback(() => deckPause(), [deckPause]);

  const toggleSfxMuted = useCallback(() => {
    setSfxMuted((prev) => {
      battleSfxSynth.setMuted(!prev);
      return !prev;
    });
  }, []);

  const toggleAutoHandoff = useCallback(() => setAutoHandoff((prev) => !prev), []);
  const toggleFullPreview = useCallback(() => setFullPreviewEnabled((prev) => !prev), []);
  const enableFullPreview = useCallback(() => setFullPreviewEnabled(true), []);

  const voteWinner = useCallback(
    (winnerId: string, options?: VoteWinnerOptions) => {
      const bypassGate = Boolean(options?.bypassGate);
      if (!session || !currentMatchup) return;
      if (!bypassGate && !deckGateStatus.valid) return;
      if (lastVotedMatchIdRef.current === currentMatchup.matchId) return;
      lastVotedMatchIdRef.current = currentMatchup.matchId;
      auditionReqSeqRef.current += 1;

      const prevRoundNumber = session.activeRoundNumber;
      const prevRoundLabel = currentMatchup.roundLabel;
      const { session: updatedSession, record, ratingUpdate } = recordMatchWinner(session, winnerId, {
        listenAMs: deckListenAMs,
        listenBMs: deckListenBMs,
        blindMode: config.blindMode,
        bypassGate,
      });

      if (updatedSession.isComplete) battleSfxSynth.playChampionFanfare();
      else if (ratingUpdate.isUpset) battleSfxSynth.playUpset();
      else battleSfxSynth.playVoteLock();

      deckStopAll();
      syncSessionLookahead(updatedSession);
      recordPairCooldown(makeUnorderedPairKey(currentMatchup.competitorA.id, currentMatchup.competitorB.id));

      if (updatedSession.isComplete) {
        clearActiveBattleSession();
        const runSummary = buildChampionshipRunSummary(updatedSession);
        appendLocalBattleRun(runSummary);
        void syncRunToSupabaseIfEligible(runSummary, {
          countryCode: updatedSession.config.countryCode,
          genreId: updatedSession.config.genreId,
        });
      } else {
        saveActiveBattleSession(updatedSession);
      }

      setLocalStats((prev) => {
        const nextStats = computeNextLocalStats(prev, record, updatedSession);
        saveLocalBattleStats(nextStats);
        return nextStats;
      });

      const resolvedWinner =
        updatedSession.roster.find((c) => c.id === winnerId) ??
        (currentMatchup.competitorA.id === winnerId ? currentMatchup.competitorA : currentMatchup.competitorB);
      const resolvedLoser =
        currentMatchup.competitorA.id === winnerId
          ? currentMatchup.competitorB
          : currentMatchup.competitorA;
      const completedRound = updatedSession.rounds.find((r) => r.roundNumber === prevRoundNumber);
      const playedInRound = completedRound?.matches.length ?? 1;
      const totalInRound = completedRound?.totalSlots ?? session.roundMatchups.length;
      const enteringNewRound = !updatedSession.isComplete && updatedSession.activeRoundNumber !== prevRoundNumber;

      if (enteringNewRound && updatedSession.roundMatchups.length > 0) {
        // Hydrate newly rotated tracks for advancing winners in the next round
        const nextRoundCompetitors: BattleCompetitor[] = [];
        for (const m of updatedSession.roundMatchups.slice(0, 6)) {
          nextRoundCompetitors.push(m.competitorA, m.competitorB);
        }
        void hydrateCompetitorPreviews(nextRoundCompetitors);
      }

      setLastAdvanceSummary({
        winner: resolvedWinner,
        matchId: record.matchId,
        roundLabel: prevRoundLabel,
        playedInRound,
        totalInRound,
        enteringNewRound,
        isUpset: ratingUpdate.isUpset,
        eloDelta: ratingUpdate.winnerDelta,
      });

      setLastVoteFeedback({ winnerId, isUpset: ratingUpdate.isUpset, eloDelta: ratingUpdate.winnerDelta });
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = setTimeout(() => setLastVoteFeedback(null), 2800);

      setSession(updatedSession);
      setStageFlow(updatedSession.isComplete ? 'champion' : 'bracket_advance');
      void syncVoteToSupabaseIfEligible(record, {
        winner: resolvedWinner,
        loser: resolvedLoser,
        competitorType: updatedSession.config.scope,
        countryCode: updatedSession.config.countryCode,
        genreId: updatedSession.config.genreId,
        blindMode: updatedSession.config.blindMode,
        isUpset: ratingUpdate.isUpset,
      });
    },
    [session, currentMatchup, deckGateStatus.valid, deckListenAMs, deckListenBMs, deckStopAll, config.blindMode],
  );

  const selectAuditionTrack = useCallback(
    async (side: BattleSide, source: BattleBackupSource) => {
      const reqSeq = ++auditionReqSeqRef.current;
      const expectedMatchId = currentMatchIdRef.current;
      const comp =
        side === 'A' ? currentMatchup?.competitorA : currentMatchup?.competitorB;
      let url = await hydrateBackupSourcePreview(source, undefined, comp?.countryCode);
      if (reqSeq !== auditionReqSeqRef.current || currentMatchIdRef.current !== expectedMatchId) {
        return;
      }
      if (!url && comp) {
        const resolved = await resolveExactAudioViaWorker(
          comp.artistName,
          source.title || '',
          comp.countryCode,
        );
        if (reqSeq !== auditionReqSeqRef.current || currentMatchIdRef.current !== expectedMatchId) {
          return;
        }
        if (resolved?.previewUrl) {
          source.previewUrl = resolved.previewUrl;
          if (resolved.provider === 'itunes') {
            source.itunesPreviewUrl = resolved.previewUrl;
          }
          url = resolved.previewUrl;
        }
      }
      if (!url) {
        const directFallback = [
          source.itunesPreviewUrl,
          source.previewUrl,
          source.deezerPreviewUrl,
        ].find((u): u is string => Boolean(u && u.trim().startsWith('https://')));
        if (directFallback) {
          url = directFallback.trim();
        }
      }
      if (reqSeq !== auditionReqSeqRef.current || currentMatchIdRef.current !== expectedMatchId) {
        return;
      }
      if (url && deckSwitchSidePreview) {
        if (comp) {
          comp.externalId = source.externalId;
        }
        battleSfxSynth.playSwitchSide();
        await deckSwitchSidePreview(side, url);
      }
    },
    [currentMatchup, deckSwitchSidePreview],
  );

  return {
    countries, config, searchTerm, session, currentMatchup, championArtistProfile, readiness, status, errorMessage,
    insufficientPool, atlasManifest, eraExpandedNotice, localStats, activeView, stageFlow, sfxMuted, autoHandoff, fullPreviewEnabled,
    lastVoteFeedback, lastAdvanceSummary, deck,
    updateConfig, submitSearch, restartChampionship, exitToIntro,
    enterArenaFromIntro, beginTournamentFromDraw, completeRoundSplash, advanceToNextDuel,
    playSide, toggleSide, selectAuditionTrack, pauseAudio, voteWinner,
    toggleSfxMuted, toggleAutoHandoff, toggleFullPreview, enableFullPreview, setActiveView, setStageFlow,
  };
}
