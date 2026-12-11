import { MENA_COUNTRY_CODES, SUBGENRE_LEXICON } from './subgenreLexicon';

export type GenreSignalSource = 'chart' | 'apple' | 'deezer' | 'musicbrainz' | 'artist_memory';

export interface GenreSignal {
  source: GenreSignalSource;
  rawLabel: string;
}

export interface ResolvedGenre {
  superGenre: string;
  subgenre: string;
  confidence: number;
  needsReview: boolean;
}

const SOURCE_WEIGHTS: Record<GenreSignalSource, number> = {
  chart: 0.30,
  apple: 0.25,
  deezer: 0.20,
  musicbrainz: 0.20,
  artist_memory: 0.05,
};

function matchLexicon(rawLabel: string): { superGenre: string; subgenre: string } | null {
  const lower = rawLabel.trim().toLowerCase();
  if (!lower || lower === 'world' || lower === 'worldwide' || lower === 'music' || lower === 'all') {
    return null;
  }
  for (const rule of SUBGENRE_LEXICON) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return { superGenre: rule.superGenre, subgenre: rule.subgenre };
    }
  }
  return null;
}

export function resolveGenre(
  signals: readonly GenreSignal[],
  countryCode?: string,
): ResolvedGenre {
  const superVotes = new Map<string, number>();
  const subVotes = new Map<string, number>();
  let totalWeight = 0;

  const upperCountry = (countryCode || '').trim().toUpperCase();
  const isMena = MENA_COUNTRY_CODES.has(upperCountry);

  for (const signal of signals) {
    const raw = signal.rawLabel?.trim() || '';
    if (!raw) continue;

    // Never trust Apple generic "World" alone
    if (signal.source === 'apple' && /^world(wide)?$/i.test(raw)) {
      continue;
    }

    const matched = matchLexicon(raw);
    if (!matched) continue;

    let { superGenre, subgenre } = matched;
    if (superGenre === 'pop' && subgenre === 'mainstream_pop' && isMena) {
      superGenre = 'arab_oriental';
      subgenre = 'pop_arabic';
    }

    const w = SOURCE_WEIGHTS[signal.source] ?? 0.1;
    totalWeight += w;
    superVotes.set(superGenre, (superVotes.get(superGenre) ?? 0) + w);
    subVotes.set(subgenre, (subVotes.get(subgenre) ?? 0) + w);
  }

  if (totalWeight <= 0 || superVotes.size === 0) {
    return {
      superGenre: isMena ? 'arab_oriental' : 'pop',
      subgenre: isMena ? 'pop_arabic' : 'mainstream_pop',
      confidence: 0.25,
      needsReview: true,
    };
  }

  let bestSuper = 'pop';
  let bestSuperWeight = -1;
  for (const [g, w] of superVotes.entries()) {
    if (w > bestSuperWeight) {
      bestSuper = g;
      bestSuperWeight = w;
    }
  }

  let bestSub = bestSuper;
  let bestSubWeight = -1;
  for (const [s, w] of subVotes.entries()) {
    if (w > bestSubWeight) {
      bestSub = s;
      bestSubWeight = w;
    }
  }

  const confidence = Math.min(1, Math.round((bestSuperWeight / totalWeight) * 100) / 100);
  return {
    superGenre: bestSuper,
    subgenre: bestSub,
    confidence,
    needsReview: confidence < 0.5,
  };
}
