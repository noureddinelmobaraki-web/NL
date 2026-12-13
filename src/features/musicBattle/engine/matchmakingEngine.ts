import {
  makeCanonicalTrackKey,
  normalizeArtistName,
  selectSignatureTracks,
} from '../selection';
import type {
  BattleBackupSource,
  BattleCompetitor,
  BattleCompetitorScope,
} from '../types/battleTypes';

export function makeUnorderedPairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
}

function toBackupSource(item: BattleCompetitor): BattleBackupSource {
  return {
    provider: item.provider,
    externalId: item.externalId,
    title: item.title,
    previewUrl: item.previewUrl,
    coverUrl: item.coverUrl,
  };
}

function buildTrackScopeRoster(items: readonly BattleCompetitor[]): BattleCompetitor[] {
  const deduped = new Map<string, BattleCompetitor>();
  for (const item of items) {
    const key = makeCanonicalTrackKey(item.artistName, item.title, item.isrc);
    const existing = deduped.get(key);
    if (!existing || item.eloRating > existing.eloRating) {
      deduped.set(key, {
        ...item,
        competitorType: 'track',
        backupSources: [...item.backupSources],
        recentForm: [...item.recentForm],
      });
    }
  }
  return [...deduped.values()];
}

function buildArtistScopeRoster(items: readonly BattleCompetitor[]): BattleCompetitor[] {
  const grouped = new Map<string, BattleCompetitor[]>();
  for (const item of items) {
    const key = normalizeArtistName(item.artistName) || item.id;
    const bucket = grouped.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      grouped.set(key, [item]);
    }
  }

  const artists: BattleCompetitor[] = [];
  for (const bucket of grouped.values()) {
    const sorted = [...bucket].sort((a, b) => {
      if (b.eloRating !== a.eloRating) return b.eloRating - a.eloRating;
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.matchesPlayed - a.matchesPlayed;
    });
    const primary = sorted[0];
    const extraCandidates = sorted.slice(1);
    const selectedSignatures = selectSignatureTracks(extraCandidates, 3);
    const signatureTracks =
      selectedSignatures.length > 0
        ? selectedSignatures
        : extraCandidates.slice(0, 3).map(toBackupSource);
    const mergedBackupSources = [...primary.backupSources, ...signatureTracks];

    artists.push({
      ...primary,
      competitorType: 'artist',
      backupSources: mergedBackupSources,
      signatureTracks,
      recentForm: [...primary.recentForm],
    });
  }

  return artists;
}

function buildAlbumScopeRoster(items: readonly BattleCompetitor[]): BattleCompetitor[] {
  const preExpanded = items.filter((item) => item.competitorType === 'album');
  if (preExpanded.length > 0) {
    const dedup = new Map<string, BattleCompetitor>();
    for (const item of preExpanded) {
      if (!dedup.has(item.id)) {
        dedup.set(item.id, {
          ...item,
          competitorType: 'album',
          backupSources: [...item.backupSources],
          recentForm: [...item.recentForm],
        });
      }
    }
    return [...dedup.values()];
  }

  const grouped = new Map<string, BattleCompetitor[]>();
  for (const item of items) {
    const albumName = (item.albumTitle || '').trim();
    if (!albumName) continue;
    const key = `${normalizeArtistName(item.artistName) || item.id}::${albumName.toLowerCase()}`;
    const bucket = grouped.get(key);
    if (bucket) bucket.push(item);
    else grouped.set(key, [item]);
  }

  const albums: BattleCompetitor[] = [];
  for (const bucket of grouped.values()) {
    const sorted = [...bucket].sort((a, b) => b.eloRating - a.eloRating);
    const lead = sorted[0];
    const auditionSources = sorted.slice(0, 3).map(toBackupSource);
    albums.push({
      ...lead,
      id: `album:${lead.artistExternalId ?? normalizeArtistName(lead.artistName)}:${(lead.albumTitle ?? lead.title).toLowerCase().replace(/\s+/g, '_')}`,
      competitorType: 'album',
      title: lead.albumTitle ?? lead.title,
      albumTrackCount: lead.albumTrackCount ?? Math.max(sorted.length, 6),
      backupSources: auditionSources,
      signatureTracks: auditionSources,
      auditionTracks: auditionSources,
      recentForm: [...lead.recentForm],
    });
  }
  return albums;
}

export function buildTrackVsArtistRoster(
  items: readonly BattleCompetitor[],
  scope: BattleCompetitorScope,
): BattleCompetitor[] {
  if (scope === 'artist') {
    const preExpanded = items.filter((item) => item.competitorType === 'artist');
    if (preExpanded.length === items.length && preExpanded.length > 0) {
      return preExpanded.map((item) => ({
        ...item,
        backupSources: [...item.backupSources],
        recentForm: [...item.recentForm],
      }));
    }
    return buildArtistScopeRoster(items);
  }
  if (scope === 'album') {
    return buildAlbumScopeRoster(items);
  }
  return buildTrackScopeRoster(items);
}

export interface SelectNextDuelOptions {
  seed?: number;
  excludeIds?: ReadonlySet<string>;
}

function scoreCandidatePair(
  anchor: BattleCompetitor,
  opponent: BattleCompetitor,
  seed: number,
): number {
  const eloDiff = Math.abs(anchor.eloRating - opponent.eloRating);
  const matchesWeight = (anchor.matchesPlayed + opponent.matchesPlayed) * 12;
  const jitter = ((seed % 7) + 1) * 0.01;
  return eloDiff + matchesWeight + jitter;
}

export function selectNextDuelPair(
  competitors: readonly BattleCompetitor[],
  recentPairKeys: ReadonlySet<string>,
  options?: SelectNextDuelOptions,
): [BattleCompetitor, BattleCompetitor] | null {
  const excludeIds = options?.excludeIds;
  const active = competitors.filter(
    (item) => item.isActive && (!excludeIds || !excludeIds.has(item.id)),
  );
  if (active.length < 2) {
    return null;
  }

  const seed = Math.abs(Math.floor(options?.seed ?? 0));
  const sortedAnchors = [...active].sort((a, b) => {
    if (a.matchesPlayed !== b.matchesPlayed) {
      return a.matchesPlayed - b.matchesPlayed;
    }
    return b.eloRating - a.eloRating;
  });

  const startOffset = seed % sortedAnchors.length;
  const rotatedAnchors = [
    ...sortedAnchors.slice(startOffset),
    ...sortedAnchors.slice(0, startOffset),
  ];

  // Pass 1: find best pair not in recentPairKeys, prioritizing lowest matchesPlayed anchor
  for (const anchor of rotatedAnchors) {
    let bestOpponent: BattleCompetitor | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const candidate of active) {
      if (candidate.id === anchor.id) continue;
      const key = makeUnorderedPairKey(anchor.id, candidate.id);
      if (recentPairKeys.has(key)) continue;

      const score = scoreCandidatePair(anchor, candidate, seed);
      if (score < bestScore) {
        bestScore = score;
        bestOpponent = candidate;
      }
    }

    if (bestOpponent) {
      return [anchor, bestOpponent];
    }
  }

  // Pass 2: all pairs are on cooldown -> relax cooldown and pick closest Elo valid pair
  let fallbackPair: [BattleCompetitor, BattleCompetitor] | null = null;
  let fallbackScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < sortedAnchors.length; i += 1) {
    for (let j = i + 1; j < sortedAnchors.length; j += 1) {
      const a = sortedAnchors[i];
      const b = sortedAnchors[j];
      if (a.id === b.id) continue;
      const score = scoreCandidatePair(a, b, seed);
      if (score < fallbackScore) {
        fallbackScore = score;
        fallbackPair = [a, b];
      }
    }
  }

  return fallbackPair;
}
