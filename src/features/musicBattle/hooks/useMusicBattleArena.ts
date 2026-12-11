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
  fetchBattleArtistProfile,
  getCachedBattleArtistProfile,
  type BattleArtistProfile,
} from '../services/battleApiClient';
import { fetchBattleRoster } from '../services/battleCatalogOrchestrator';
import {
  computeNextLocalStats,
  syncRunToSupabaseIfEligible,
  syncVoteToSupabaseIfEligible,
} from '../services/battleCloudSync';
import type {
  BattleChampionshipSession,
  BattleCountryEntry,
  BattleSessionConfig,
  BattleUserStats,
} from '../types/battleTypes';

export type BattleArenaView = 'arena' | 'path' | 'standings' | 'dashboard';
export type BattleArenaStatus = 'loading' | 'ready' | 'error';

export interface BattleVoteFeedback {
  winnerId: string;
  isUpset: boolean;
  eloDelta: number;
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
    return Math.min(64, Math.max(16, config.bracketSize));
  }
  return config.format === 'season_league' ? 16 : 24;
}

function useArenaRosterLoader(
  config: BattleSessionConfig,
  searchTerm: string,
  reloadNonce: number,
  setSession: React.Dispatch<React.SetStateAction<BattleChampionshipSession | null>>,
  setStatus: React.Dispatch<React.SetStateAction<BattleArenaStatus>>,
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>,
  setEraExpandedNotice: React.Dispatch<React.SetStateAction<string | null>>,
  setLastVoteFeedback: React.Dispatch<React.SetStateAction<BattleVoteFeedback | null>>,
): void {
  const configRef = useRef(config);
  configRef.current = config;
  const yearFrom = config.yearFilter?.from ?? null;
  const yearTo = config.yearFilter?.to ?? null;

  useEffect(() => {
    const controller = new AbortController();
    const activeConfig = configRef.current;
    setStatus('loading');
    setErrorMessage(null);
    setEraExpandedNotice(null);
    setLastVoteFeedback(null);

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
          const foundPrefix =
            result.competitors.length > 0
              ? `Only ${result.competitors.length} verified playable ${result.competitors.length === 1 ? 'track' : 'tracks'} matched this strict genre and country filter (8 required for a bracket).`
              : 'Not enough verified playable tracks matched this strict genre and country filter.';
          setErrorMessage(
            `${foundPrefix} Try widening the era/decade filter or choosing a different genre or country.`,
          );
          return;
        }
        setEraExpandedNotice(result.eraExpandedNotice ?? null);
        const nextSession = createChampionshipSession(configRef.current, result.competitors, {
          recentPairKeys: loadRecentPairCooldowns(),
          seed: Date.now(),
        });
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
    setEraExpandedNotice,
    setLastVoteFeedback,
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
  const [eraExpandedNotice, setEraExpandedNotice] = useState<string | null>(null);
  const [localStats, setLocalStats] = useState<BattleUserStats>(() => loadLocalBattleStats());
  const [activeView, setActiveView] = useState<BattleArenaView>('arena');
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => battleSfxSynth.isMuted());
  const [autoHandoff, setAutoHandoff] = useState(false);
  const [fullPreviewEnabled, setFullPreviewEnabled] = useState(false);
  const [lastVoteFeedback, setLastVoteFeedback] = useState<BattleVoteFeedback | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [readinessTick, setReadinessTick] = useState(0);

  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentMatchup = useMemo(() => (session ? getCurrentMatchup(session) : null), [session]);
  const championArtistProfile = useChampionArtistProfile(session);
  const deck = useDualBattleAudioDeck(currentMatchup, {
    durationTierSec: config.durationTierSec,
    blindMode: config.blindMode,
    autoHandoff,
    fullPreview: fullPreviewEnabled,
  });

  useArenaRosterLoader(
    config,
    searchTerm,
    reloadNonce,
    setSession,
    setStatus,
    setErrorMessage,
    setEraExpandedNotice,
    setLastVoteFeedback,
  );

  useEffect(() => {
    let active = true;
    void loadBattleCountries().then((list) => {
      if (active && list.length > 0) setCountries(list);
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

  const updateConfig = useCallback((partial: Partial<BattleSessionConfig>) => {
    setConfig((prev) => {
      const next: BattleSessionConfig = { ...prev, ...partial };
      if (next.format === 'year_cup' && !next.yearFilter) next.yearFilter = { from: 2010, to: 2026 };
      return next;
    });
  }, []);

  const submitSearch = useCallback((term: string) => setSearchTerm(term.trim()), []);

  const restartChampionship = useCallback(() => {
    deck.stopAll();
    clearActiveBattleSession();
    setActiveView('arena');
    setReloadNonce((n) => n + 1);
  }, [deck]);

  const playSide = useCallback((side: BattleSide) => {
    battleSfxSynth.playSwitchSide();
    deck.playSide(side);
  }, [deck]);

  const toggleSide = useCallback((side: BattleSide) => {
    battleSfxSynth.playSwitchSide();
    deck.toggleSide(side);
  }, [deck]);

  const pauseAudio = useCallback(() => deck.pause(), [deck]);

  const toggleSfxMuted = useCallback(() => {
    setSfxMuted((prev) => {
      battleSfxSynth.setMuted(!prev);
      return !prev;
    });
  }, []);

  const toggleAutoHandoff = useCallback(() => setAutoHandoff((prev) => !prev), []);
  const toggleFullPreview = useCallback(() => setFullPreviewEnabled((prev) => !prev), []);

  const voteWinner = useCallback(
    (winnerId: string) => {
      if (!session || !currentMatchup || !deck.gateStatus.valid) return;
      const { session: updatedSession, record, ratingUpdate } = recordMatchWinner(session, winnerId, {
        listenAMs: deck.listenAMs,
        listenBMs: deck.listenBMs,
        blindMode: config.blindMode,
      });

      if (updatedSession.isComplete) battleSfxSynth.playChampionFanfare();
      else if (ratingUpdate.isUpset) battleSfxSynth.playUpset();
      else battleSfxSynth.playVoteLock();

      deck.stopAll();
      syncSessionLookahead(updatedSession);
      recordPairCooldown(makeUnorderedPairKey(currentMatchup.competitorA.id, currentMatchup.competitorB.id));

      if (updatedSession.isComplete) {
        clearActiveBattleSession();
        const runSummary = buildChampionshipRunSummary(updatedSession);
        appendLocalBattleRun(runSummary);
        void syncRunToSupabaseIfEligible(runSummary);
      } else {
        saveActiveBattleSession(updatedSession);
      }

      setLocalStats((prev) => {
        const nextStats = computeNextLocalStats(prev, record, updatedSession);
        saveLocalBattleStats(nextStats);
        return nextStats;
      });

      setLastVoteFeedback({ winnerId, isUpset: ratingUpdate.isUpset, eloDelta: ratingUpdate.winnerDelta });
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = setTimeout(() => setLastVoteFeedback(null), 2800);

      setSession(updatedSession);
      void syncVoteToSupabaseIfEligible(record);
    },
    [session, currentMatchup, deck, config.blindMode],
  );

  return {
    countries, config, searchTerm, session, currentMatchup, championArtistProfile, readiness, status, errorMessage,
    eraExpandedNotice, localStats, activeView, sfxMuted, autoHandoff, fullPreviewEnabled, lastVoteFeedback, deck,
    updateConfig, submitSearch, restartChampionship, playSide, toggleSide, pauseAudio,
    voteWinner, toggleSfxMuted, toggleAutoHandoff, toggleFullPreview, setActiveView,
  };
}
