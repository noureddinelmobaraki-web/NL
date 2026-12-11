import type { BattleBracketSize, BattleCompetitor } from '../types/battleTypes';
import { normalizeArtistName } from './normalizeArtistName';
import { computeSeedScore } from './popularityAndSeeding';

export interface FairDrawOptions {
  bracketSize: BattleBracketSize;
  drawSeed?: number;
  enableDarkHorse?: boolean;
}

export interface FairDrawResult {
  seededRoster: BattleCompetitor[];
  pots: [BattleCompetitor[], BattleCompetitor[], BattleCompetitor[], BattleCompetitor[]];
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

function deterministicShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getMaxTracksPerArtist(bracketSize: BattleBracketSize): number {
  if (bracketSize <= 16) return 2;
  if (bracketSize <= 32) return 3;
  return 4;
}

/**
 * Prevents the same artist from meeting in Round 1 by swapping within the same pot.
 */
export function repairSameArtistProximity(
  seeded: BattleCompetitor[],
  potSize: number,
): BattleCompetitor[] {
  const arr = [...seeded];
  if (arr.length < 4 || potSize < 2) return arr;

  const sameArtist = (a: BattleCompetitor, b: BattleCompetitor) =>
    normalizeArtistName(a.artistName) === normalizeArtistName(b.artistName);

  for (let i = 0; i + 1 < arr.length; i += 2) {
    if (!sameArtist(arr[i], arr[i + 1])) continue;
    const potIndex = Math.floor((i + 1) / potSize);
    const potStart = potIndex * potSize;
    const potEnd = Math.min(arr.length, potStart + potSize);

    for (let j = potStart; j < potEnd; j += 1) {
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
  return arr;
}

export function drawWithPots(
  roster: readonly BattleCompetitor[],
  options: FairDrawOptions,
): FairDrawResult {
  const rng = mulberry32(options.drawSeed ?? 20261210);
  const maxPerArtist = getMaxTracksPerArtist(options.bracketSize);

  const ranked = [...roster].sort((a, b) => {
    const scoreDiff = computeSeedScore(b) - computeSeedScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    if (b.eloRating !== a.eloRating) return b.eloRating - a.eloRating;
    return a.id.localeCompare(b.id);
  });

  // Enforce max-per-artist cap before picking bracket slots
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

  const targetCount = Math.min(options.bracketSize, ranked.length);
  const selected = capped.slice(0, targetCount);

  // Dark Horse slot: replace last slot with a fresh mid-table contender if available
  if (options.enableDarkHorse !== false && selected.length >= 8 && capped.length > targetCount) {
    const darkHorsePool = capped.slice(targetCount, targetCount + 12);
    if (darkHorsePool.length > 0) {
      const picked = darkHorsePool[Math.floor(rng() * darkHorsePool.length)];
      selected[selected.length - 1] = { ...picked, isDarkHorse: true };
    }
  }

  // If still short of targetCount, top up from overflow
  if (selected.length < targetCount) {
    selected.push(...overflow.slice(0, targetCount - selected.length));
  }

  const potSize = Math.max(1, Math.ceil(selected.length / 4));
  const pot1 = selected.slice(0, potSize); // Pot 1 keeps canonical top order
  const pot2 = deterministicShuffle(selected.slice(potSize, potSize * 2), rng);
  const pot3 = deterministicShuffle(selected.slice(potSize * 2, potSize * 3), rng);
  const pot4 = deterministicShuffle(selected.slice(potSize * 3), rng);

  const combined = [...pot1, ...pot2, ...pot3, ...pot4].map((item, idx) => ({
    ...item,
    seed: idx + 1,
  }));

  const repaired = repairSameArtistProximity(combined, potSize);
  return {
    seededRoster: repaired,
    pots: [pot1, pot2, pot3, pot4],
  };
}
