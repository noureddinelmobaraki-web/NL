import {
  extractPrimaryArtistName,
  isCollabTrack,
  isValidAlbumOrEp,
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
    itunesPreviewUrl: item.itunesPreviewUrl,
    deezerPreviewUrl: item.deezerPreviewUrl,
    coverUrl: item.coverUrl,
  };
}

function buildTrackScopeRoster(items: readonly BattleCompetitor[]): BattleCompetitor[] {
  const deduped = new Map<string, BattleCompetitor>();
  for (const item of items) {
    const cleanArtist = extractPrimaryArtistName(item.artistName) || item.artistName;
    const collab = Boolean(item.isCollab || isCollabTrack(item.title, item.artistName));
    const key = makeCanonicalTrackKey(cleanArtist, item.title, item.isrc);
    const existing = deduped.get(key);
    const shouldReplace =
      !existing ||
      (existing.isCollab && !collab) ||
      (Boolean(existing.isCollab) === collab && item.eloRating > existing.eloRating);
    if (shouldReplace) {
      deduped.set(key, {
        ...item,
        artistName: cleanArtist,
        isCollab: collab,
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
    const cleanArtist = extractPrimaryArtistName(item.artistName) || item.artistName;
    const key = normalizeArtistName(cleanArtist) || item.id;
    const bucket = grouped.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      grouped.set(key, [item]);
    }
  }

  const artists: BattleCompetitor[] = [];
  for (const bucket of grouped.values()) {
    // Strongly prefer solo (non-collab) tracks as the artist's lead & signature tracks
    const sorted = [...bucket].sort((a, b) => {
      const aCollab = a.isCollab || isCollabTrack(a.title, a.artistName) ? 1 : 0;
      const bCollab = b.isCollab || isCollabTrack(b.title, b.artistName) ? 1 : 0;
      if (aCollab !== bCollab) return aCollab - bCollab;
      if (Boolean(b.artistPortraitUrl) !== Boolean(a.artistPortraitUrl)) {
        return b.artistPortraitUrl ? 1 : -1;
      }
      if (b.eloRating !== a.eloRating) return b.eloRating - a.eloRating;
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.matchesPlayed - a.matchesPlayed;
    });
    const primary = sorted[0];
    const cleanArtistName = extractPrimaryArtistName(primary.artistName) || primary.artistName;
    const portraitUrl = sorted.find((c) => c.artistPortraitUrl)?.artistPortraitUrl;
    const extraCandidates = sorted.slice(1);
    const selectedSignatures = selectSignatureTracks(extraCandidates, 3);
    const signatureTracks =
      selectedSignatures.length > 0
        ? selectedSignatures
        : extraCandidates.slice(0, 3).map(toBackupSource);
    const mergedBackupSources = [...primary.backupSources, ...signatureTracks];

    artists.push({
      ...primary,
      artistName: cleanArtistName,
      title: primary.competitorType === 'artist' ? cleanArtistName : primary.title,
      artistPortraitUrl: portraitUrl ?? primary.artistPortraitUrl,
      competitorType: 'artist',
      isCollab: false,
      backupSources: mergedBackupSources,
      signatureTracks: primary.signatureTracks?.length ? primary.signatureTracks : signatureTracks,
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
      if (!isValidAlbumOrEp(item.albumTitle ?? item.title, item.albumTrackCount, item.recordType)) {
        continue;
      }
      const cleanArtist = extractPrimaryArtistName(item.artistName) || item.artistName;
      if (!dedup.has(item.id)) {
        dedup.set(item.id, {
          ...item,
          artistName: cleanArtist,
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
    const cleanArtist = extractPrimaryArtistName(item.artistName) || item.artistName;
    const key = `${normalizeArtistName(cleanArtist) || item.id}::${albumName.toLowerCase()}`;
    const bucket = grouped.get(key);
    if (bucket) bucket.push(item);
    else grouped.set(key, [item]);
  }

  const albums: BattleCompetitor[] = [];
  for (const bucket of grouped.values()) {
    const sorted = [...bucket].sort((a, b) => {
      const aCollab = a.isCollab || isCollabTrack(a.title, a.artistName) ? 1 : 0;
      const bCollab = b.isCollab || isCollabTrack(b.title, b.artistName) ? 1 : 0;
      if (aCollab !== bCollab) return aCollab - bCollab;
      return b.eloRating - a.eloRating;
    });
    const lead = sorted[0];
    const albumTitle = (lead.albumTitle ?? lead.title).trim();
    const resolvedTrackCount =
      typeof lead.albumTrackCount === 'number' && lead.albumTrackCount > 0
        ? lead.albumTrackCount
        : sorted.length >= 4
          ? sorted.length
          : undefined;
    if (!isValidAlbumOrEp(albumTitle, resolvedTrackCount, lead.recordType)) {
      continue;
    }

    const cleanArtist = extractPrimaryArtistName(lead.artistName) || lead.artistName;
    const auditionSources = sorted.slice(0, 5).map(toBackupSource);
    albums.push({
      ...lead,
      id: `album:${lead.artistExternalId ?? normalizeArtistName(cleanArtist)}:${albumTitle.toLowerCase().replace(/\s+/g, '_')}`,
      competitorType: 'album',
      artistName: cleanArtist,
      title: albumTitle,
      albumTitle,
      albumTrackCount: resolvedTrackCount,
      backupSources: auditionSources,
      signatureTracks: auditionSources,
      auditionTracks: auditionSources.slice(0, 3),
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
