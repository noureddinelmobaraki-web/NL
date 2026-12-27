import type {
  BattleBracketSize,
  BattleCompetitor,
  BattleCompetitorScope,
  BattleFameTier,
} from '../types/battleTypes';
import { normalizeArtistName } from './normalizeArtistName';
import { computeSeedScore } from './popularityAndSeeding';
import type { SeenRecencyMap } from './seenHistoryDeck';

export interface FairDrawOptions {
  bracketSize: BattleBracketSize;
  drawSeed?: number;
  enableDarkHorse?: boolean;
  seenRecency?: SeenRecencyMap;
  scope?: BattleCompetitorScope;
}

export interface FairDrawResult {
  seededRoster: BattleCompetitor[];
  pots: [BattleCompetitor[], BattleCompetitor[], BattleCompetitor[], BattleCompetitor[]];
  usedDealtShoe?: boolean;
}

export function createFreshDrawSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] || 1;
  }
  return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCryptoRng(): () => number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    return () => {
      crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    };
  }
  return () => Math.random();
}

export function fisherYatesShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getMaxTracksPerArtist(
  bracketSize: BattleBracketSize,
  scope: BattleCompetitorScope = 'track',
): number {
  if (scope === 'artist') return 1;
  if (scope === 'album') return bracketSize >= 16 ? 2 : 1;
  return bracketSize >= 16 ? 2 : 1;
}

/**
 * Prevents the same artist from meeting in Round 1 or sharing the same early
 * quadrant whenever possible by swapping across pots/halves.
 */
export function repairSameArtistProximity(
  seeded: BattleCompetitor[],
  potSize: number,
): BattleCompetitor[] {
  const arr = [...seeded];
  if (arr.length < 4 || potSize < 2) return arr;

  const sameArtist = (a: BattleCompetitor, b: BattleCompetitor) =>
    normalizeArtistName(a.artistName) === normalizeArtistName(b.artistName);

  // Pass 1: Eliminate any immediate Round 1 pair clashes
  for (let i = 0; i + 1 < arr.length; i += 2) {
    if (!sameArtist(arr[i], arr[i + 1])) continue;
    const potIndex = Math.floor((i + 1) / potSize);
    const potStart = potIndex * potSize;
    const potEnd = Math.min(arr.length, potStart + potSize);

    let swapped = false;
    for (let j = potStart; j < potEnd; j += 1) {
      if (j === i || j === i + 1) continue;
      const partnerIdx = j % 2 === 0 ? j + 1 : j - 1;
      const partner = arr[partnerIdx];
      if (
        !sameArtist(arr[i], arr[j]) &&
        (!partner || !sameArtist(arr[i + 1], partner))
      ) {
        [arr[i + 1], arr[j]] = [arr[j], arr[i + 1]];
        swapped = true;
        break;
      }
    }

    if (!swapped) {
      for (let j = 0; j < arr.length; j += 1) {
        if (j === i || j === i + 1) continue;
        const partnerIdx = j % 2 === 0 ? j + 1 : j - 1;
        const partner = arr[partnerIdx];
        if (
          !sameArtist(arr[i], arr[j]) &&
          (!partner || !sameArtist(arr[i + 1], partner))
        ) {
          [arr[i + 1], arr[j]] = [arr[j], arr[i + 1]];
          break;
        }
      }
    }
  }

  // Pass 2: Push duplicate artist appearances into opposite halves when possible
  const half = Math.floor(arr.length / 2);
  if (half >= 4) {
    const firstPositions = new Map<string, number>();
    for (let i = 0; i < arr.length; i += 1) {
      const key = normalizeArtistName(arr[i].artistName);
      if (!key) continue;
      const prevIdx = firstPositions.get(key);
      if (prevIdx === undefined) {
        firstPositions.set(key, i);
        continue;
      }
      const sameHalf = (prevIdx < half && i < half) || (prevIdx >= half && i >= half);
      if (!sameHalf) continue;
      const targetStart = i < half ? half : 0;
      const targetEnd = i < half ? arr.length : half;
      const myPartner = arr[i % 2 === 0 ? i + 1 : i - 1];
      for (let j = targetStart; j < targetEnd; j += 1) {
        const candPartner = arr[j % 2 === 0 ? j + 1 : j - 1];
        const candKey = normalizeArtistName(arr[j].artistName);
        if (
          candKey !== key &&
          (!myPartner || !sameArtist(arr[j], myPartner)) &&
          (!candPartner || !sameArtist(arr[i], candPartner))
        ) {
          [arr[i], arr[j]] = [arr[j], arr[i]];
          break;
        }
      }
    }
  }

  return arr;
}

function getRecencyDecayWeight(distance: number | undefined): number {
  if (!distance || distance <= 0) return 1.0;
  // Exponential recency penalty for items seen in the last 1-3 tournaments:
  // weight = 1 / (1 + 2.5 * recencyScore)
  const recencyScore = distance <= 3 ? Math.pow(2, 3 - distance) : 1 / distance;
  return 1 / (1 + 2.5 * recencyScore);
}

function getArtistCooldownMultiplier(distance: number | undefined): number {
  if (!distance || distance <= 0) return 1.0;
  const recencyScore = distance <= 3 ? (4 - distance) * 0.6 : 0.25;
  return 1 / (1 + 1.5 * recencyScore);
}

const FAME_TIER_SAMPLE_FACTOR: Readonly<Record<BattleFameTier, number>> = {
  S: 2.2,
  A: 1.5,
  B: 0.9,
  C: 0.55,
};

export function applyFameTierGate(
  ranked: readonly BattleCompetitor[],
  targetCount: number,
  bracketSize: BattleBracketSize,
): BattleCompetitor[] {
  const hasAnyTier = ranked.some((item) => Boolean(item.fameTier));
  if (!hasAnyTier) {
    return [...ranked];
  }

  const tierS: BattleCompetitor[] = [];
  const tierA: BattleCompetitor[] = [];
  const tierB: BattleCompetitor[] = [];
  const tierC: BattleCompetitor[] = [];

  for (const item of ranked) {
    if (item.fameTier === 'S') tierS.push(item);
    else if (item.fameTier === 'A') tierA.push(item);
    else if (item.fameTier === 'B') tierB.push(item);
    else tierC.push(item);
  }

  // Default brackets (8 / 16 / 32): S + A strictly first; spill into B then C only if short
  if (bracketSize <= 32) {
    const elite = [...tierS, ...tierA];
    if (elite.length >= targetCount) return elite;
    const withB = [...elite, ...tierB];
    if (withB.length >= targetCount) return withB;
    return [...withB, ...tierC];
  }

  // 64-bracket: S + A + B first; spill into C only if short
  if (bracketSize === 64) {
    const upper = [...tierS, ...tierA, ...tierB];
    if (upper.length >= targetCount) return upper;
    return [...upper, ...tierC];
  }

  // 128-bracket: all 4 tiers in S -> A -> B -> C order
  return [...tierS, ...tierA, ...tierB, ...tierC];
}

function computeTierPopularityWeight(item: BattleCompetitor, rankIndex: number, total: number): number {
  const ratio = total > 1 ? rankIndex / (total - 1) : 0;
  // 4 popularity tiers: Headliners (4.0), Core Hits (2.6), Deep Cuts (1.6), Gems (1.0)
  let tierWeight = 1.0;
  if (ratio < 0.25) tierWeight = 4.0;
  else if (ratio < 0.5) tierWeight = 2.6;
  else if (ratio < 0.75) tierWeight = 1.6;
  if (item.fameTier) {
    tierWeight *= FAME_TIER_SAMPLE_FACTOR[item.fameTier];
  }
  const popBoost = typeof item.popularityIndex === 'number' ? 0.6 + (item.popularityIndex / 100) * 0.8 : 1.0;
  return Math.max(0.05, tierWeight * popBoost);
}

/**
 * Efraimidis-Spirakis weighted sampling without replacement (`u^(1/w)`).
 */
function weightedSampleWithoutReplacement(
  ranked: readonly BattleCompetitor[],
  count: number,
  rng: () => number,
  seenRecency?: SeenRecencyMap,
): BattleCompetitor[] {
  const scored = ranked.map((item, idx) => {
    const baseWeight = computeTierPopularityWeight(item, idx, ranked.length);
    const itemDist = seenRecency?.itemRecency.get(item.id);
    const artistKey = normalizeArtistName(item.artistName);
    const artistDist = artistKey ? seenRecency?.artistRecency.get(artistKey) : undefined;
    const weight = Math.max(
      0.001,
      baseWeight * getRecencyDecayWeight(itemDist) * getArtistCooldownMultiplier(artistDist),
    );
    const u = Math.max(1e-7, Math.min(1 - 1e-7, rng()));
    const esKey = Math.pow(u, 1 / weight);
    return { item, esKey };
  });

  scored.sort((a, b) => b.esKey - a.esKey);
  return scored.slice(0, count).map((entry) => entry.item);
}

export function drawWithPots(
  roster: readonly BattleCompetitor[],
  options: FairDrawOptions,
): FairDrawResult {
  const hasExplicitSeed =
    typeof options.drawSeed === 'number' && Number.isFinite(options.drawSeed);
  const rng = hasExplicitSeed
    ? mulberry32(options.drawSeed as number)
    : createCryptoRng();
  const scope = options.scope ?? roster[0]?.competitorType ?? 'track';
  const targetCount = Math.min(options.bracketSize, roster.length);

  const ranked = [...roster].sort((a, b) => {
    const scoreDiff = computeSeedScore(b) - computeSeedScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    if (b.eloRating !== a.eloRating) return b.eloRating - a.eloRating;
    return a.id.localeCompare(b.id);
  });

  // Strict artist separation: max 1 track per primary artist whenever unique artists >= targetCount
  const uniqueArtistCount = new Set(
    ranked.map((item) => normalizeArtistName(item.artistName) || item.id),
  ).size;
  const maxPerArtist =
    uniqueArtistCount >= targetCount
      ? 1
      : getMaxTracksPerArtist(options.bracketSize, scope);

  const artistCounts = new Map<string, number>();
  const capped: BattleCompetitor[] = [];
  const overflow: BattleCompetitor[] = [];

  for (const item of ranked) {
    const artistKey = normalizeArtistName(item.artistName) || item.id;
    const count = artistCounts.get(artistKey) ?? 0;
    if (count < maxPerArtist) {
      artistCounts.set(artistKey, count + 1);
      capped.push(item);
    } else {
      overflow.push(item);
    }
  }

  const gatedPool = applyFameTierGate(capped, targetCount, options.bracketSize);

  const seenRecency = options.seenRecency;
  const hasSeenHistory = Boolean(seenRecency && seenRecency.totalRecordedDraws > 0);

  let selected: BattleCompetitor[] = [];
  let usedDealtShoe = false;

  if (hasSeenHistory && seenRecency) {
    const unseen = gatedPool.filter((item) => !seenRecency.itemRecency.has(item.id));
    if (unseen.length <= targetCount) {
      // Dealt Shoe mode: deal ALL unseen items first, then oldest-seen items cleanly
      usedDealtShoe = true;
      const seenItems = gatedPool
        .filter((item) => seenRecency.itemRecency.has(item.id))
        .sort((a, b) => {
          const distA = seenRecency.itemRecency.get(a.id) ?? 0;
          const distB = seenRecency.itemRecency.get(b.id) ?? 0;
          if (distB !== distA) return distB - distA;
          return computeSeedScore(b) - computeSeedScore(a);
        });
      const shuffledUnseen = fisherYatesShuffle(unseen, rng);
      const neededFromSeen = Math.max(0, targetCount - shuffledUnseen.length);
      selected = [...shuffledUnseen, ...seenItems.slice(0, neededFromSeen)];
    } else {
      // Fresh weighted draw from unseen pool first (still applies artist cooldown)
      selected = weightedSampleWithoutReplacement(unseen, targetCount, rng, seenRecency);
    }
  } else if (gatedPool.length > targetCount) {
    selected = weightedSampleWithoutReplacement(gatedPool, targetCount, rng, undefined);
  } else {
    selected = gatedPool.slice(0, targetCount);
  }

  // Dark Horse slot: replace last slot with a fresh mid-table contender if available
  if (
    !usedDealtShoe &&
    options.enableDarkHorse !== false &&
    selected.length >= 8 &&
    gatedPool.length > targetCount
  ) {
    const selectedIds = new Set(selected.map((c) => c.id));
    const darkHorsePool = gatedPool
      .filter((c) => !selectedIds.has(c.id))
      .slice(0, 12);
    if (darkHorsePool.length > 0) {
      const picked = darkHorsePool[Math.floor(rng() * darkHorsePool.length)];
      selected[selected.length - 1] = { ...picked, isDarkHorse: true };
    }
  }

  // If still short of targetCount, top up from overflow while respecting maxPerArtist
  if (selected.length < targetCount) {
    const selectedIds = new Set(selected.map((c) => c.id));
    const artistTrackCounts = new Map<string, number>();
    for (const item of selected) {
      const artistKey = normalizeArtistName(item.artistName) || item.id;
      artistTrackCounts.set(artistKey, (artistTrackCounts.get(artistKey) ?? 0) + 1);
    }
    for (const candidate of overflow) {
      if (selected.length >= targetCount) break;
      if (selectedIds.has(candidate.id)) continue;
      const artistKey = normalizeArtistName(candidate.artistName) || candidate.id;
      const count = artistTrackCounts.get(artistKey) ?? 0;
      if (count >= maxPerArtist) continue;
      artistTrackCounts.set(artistKey, count + 1);
      selectedIds.add(candidate.id);
      selected.push(candidate);
    }
  }

  // Re-order selected pool by seed score before splitting into 4 balanced pots
  const seedOrdered = [...selected].sort((a, b) => {
    const diff = computeSeedScore(b) - computeSeedScore(a);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  const potSize = Math.max(1, Math.ceil(seedOrdered.length / 4));
  const pot1 = fisherYatesShuffle(seedOrdered.slice(0, potSize), rng);
  const pot2 = fisherYatesShuffle(seedOrdered.slice(potSize, potSize * 2), rng);
  const pot3 = fisherYatesShuffle(seedOrdered.slice(potSize * 2, potSize * 3), rng);
  const pot4 = fisherYatesShuffle(seedOrdered.slice(potSize * 3), rng);

  const combined = [...pot1, ...pot2, ...pot3, ...pot4].map((item, idx) => ({
    ...item,
    seed: idx + 1,
  }));

  const repaired = repairSameArtistProximity(combined, potSize);
  return {
    seededRoster: repaired,
    pots: [pot1, pot2, pot3, pot4],
    usedDealtShoe,
  };
}
