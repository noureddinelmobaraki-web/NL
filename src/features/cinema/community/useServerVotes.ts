import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthActionsOptional, useAuthSessionOptional } from '../../../context/AuthContext';
import type { CinemaHubId } from '../progress/progressStore';
import {
  castServerVote,
  fetchServerVotesSummary,
  type ServerVoteSummary,
  type ServerVotesMap,
} from './serverVotesService';

function applyOptimisticVote(
  prev: ServerVotesMap,
  serverId: string,
  nextVote: 1 | -1 | null,
): ServerVotesMap {
  const current: ServerVoteSummary = prev[serverId] ?? {
    upvotes: 0,
    downvotes: 0,
    total_votes: 0,
    approval_pct: 0,
    my_vote: null,
  };

  let upvotes = current.upvotes;
  let downvotes = current.downvotes;

  if (current.my_vote === 1) upvotes = Math.max(0, upvotes - 1);
  if (current.my_vote === -1) downvotes = Math.max(0, downvotes - 1);

  if (nextVote === 1) upvotes += 1;
  if (nextVote === -1) downvotes += 1;

  const totalVotes = upvotes + downvotes;
  const approvalPct =
    totalVotes > 0 ? Math.round((upvotes / totalVotes) * 100) : 0;

  return {
    ...prev,
    [serverId]: {
      upvotes,
      downvotes,
      total_votes: totalVotes,
      approval_pct: approvalPct,
      my_vote: nextVote,
    },
  };
}

export function useServerVotes(
  hub: CinemaHubId,
  itemId: string | number | null | undefined,
  enabled: boolean,
) {
  const authSession = useAuthSessionOptional();
  const authActions = useAuthActionsOptional();
  const user = authSession?.user ?? null;

  const [votesMap, setVotesMap] = useState<ServerVotesMap>({});
  const [guestPromptVisible, setGuestPromptVisible] = useState(false);

  const normalizedId = itemId !== null && itemId !== undefined ? String(itemId) : '';

  useEffect(() => {
    if (!enabled || !normalizedId) return undefined;
    let cancelled = false;
    void fetchServerVotesSummary(hub, normalizedId).then((summary) => {
      if (!cancelled) setVotesMap(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [hub, normalizedId, enabled, user?.id]);

  useEffect(() => {
    if (!guestPromptVisible) return undefined;
    const t = window.setTimeout(() => setGuestPromptVisible(false), 3800);
    return () => window.clearTimeout(t);
  }, [guestPromptVisible]);

  const topRecommendedServerId = useMemo<string | null>(() => {
    let bestId: string | null = null;
    let bestScore = -1;
    let bestUpvotes = -1;

    for (const [serverId, stats] of Object.entries(votesMap)) {
      if (stats.total_votes < 1 || stats.approval_pct < 70) continue;
      if (
        stats.approval_pct > bestScore ||
        (stats.approval_pct === bestScore && stats.upvotes > bestUpvotes)
      ) {
        bestId = serverId;
        bestScore = stats.approval_pct;
        bestUpvotes = stats.upvotes;
      }
    }
    return bestId;
  }, [votesMap]);

  const handleVote = useCallback(
    async (serverId: string, desiredVote: 1 | -1) => {
      if (!normalizedId) return;
      if (!user) {
        setGuestPromptVisible(true);
        return;
      }

      const existingVote = votesMap[serverId]?.my_vote ?? null;
      const nextVote: 1 | -1 | null = existingVote === desiredVote ? null : desiredVote;
      const snapshot = votesMap;

      setVotesMap((prev) => applyOptimisticVote(prev, serverId, nextVote));

      try {
        await castServerVote({
          userId: user.id,
          hub,
          itemId: normalizedId,
          serverId,
          vote: nextVote,
        });
      } catch {
        setVotesMap(snapshot);
      }
    },
    [hub, normalizedId, user, votesMap],
  );

  return {
    votesMap,
    topRecommendedServerId,
    handleVote,
    guestPromptVisible,
    dismissGuestPrompt: () => setGuestPromptVisible(false),
    openAuthModal: () => {
      setGuestPromptVisible(false);
      authActions?.openAuthModal();
    },
    isAuthenticated: Boolean(user),
  };
}
