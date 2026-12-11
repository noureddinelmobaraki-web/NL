export type CountrySignalSource = 'admin' | 'musicbrainz' | 'wikidata' | 'audiodb' | 'chart';

export interface CountrySignal {
  source: CountrySignalSource;
  countryCode: string;
  cityHint?: string;
}

export interface CityLineBadge {
  lineCode: string;
  lineColor: string;
}

export interface ResolvedCountry {
  primaryCountry: string;
  sceneAffiliations: string[];
  confidence: number;
  lineCode?: string;
  lineColor?: string;
}

const COUNTRY_WEIGHTS: Record<CountrySignalSource, number> = {
  admin: 1.0,
  musicbrainz: 0.40,
  wikidata: 0.30,
  audiodb: 0.15,
  chart: 0.15,
};

const CITY_LINE_MAP: Record<string, Record<string, CityLineBadge>> = {
  MA: {
    casablanca: { lineCode: 'CAS', lineColor: '#D62F25' },
    rabat: { lineCode: 'RAB', lineColor: '#0A7D55' },
    sale: { lineCode: 'SAL', lineColor: '#2357D8' },
    meknes: { lineCode: 'MEK', lineColor: '#EE8A00' },
    tangier: { lineCode: 'TNG', lineColor: '#7E4BE0' },
    tanger: { lineCode: 'TNG', lineColor: '#7E4BE0' },
    safi: { lineCode: 'SAF', lineColor: '#C42470' },
    oujda: { lineCode: 'OUJ', lineColor: '#08799A' },
    agadir: { lineCode: 'AGA', lineColor: '#DDA600' },
    fes: { lineCode: 'FES', lineColor: '#9E4626' },
    fez: { lineCode: 'FES', lineColor: '#9E4626' },
    marrakech: { lineCode: 'MRK', lineColor: '#C44536' },
  },
  FR: {
    paris: { lineCode: 'PAR', lineColor: '#2563EB' },
    marseille: { lineCode: 'MRS', lineColor: '#0EA5E9' },
    lyon: { lineCode: 'LYO', lineColor: '#DC2626' },
  },
  US: {
    'new york': { lineCode: 'NYC', lineColor: '#2563EB' },
    atlanta: { lineCode: 'ATL', lineColor: '#D97706' },
    'los angeles': { lineCode: 'LAX', lineColor: '#9333EA' },
    chicago: { lineCode: 'CHI', lineColor: '#DC2626' },
  },
  GB: {
    london: { lineCode: 'LDN', lineColor: '#DC2626' },
    manchester: { lineCode: 'MAN', lineColor: '#0284C7' },
    birmingham: { lineCode: 'BHM', lineColor: '#059669' },
  },
  EG: {
    cairo: { lineCode: 'CAI', lineColor: '#D97706' },
    alexandria: { lineCode: 'ALX', lineColor: '#0284C7' },
  },
  SA: {
    riyadh: { lineCode: 'RUH', lineColor: '#059669' },
    jeddah: { lineCode: 'JED', lineColor: '#0D9488' },
  },
};

export function normalizeIsoCountry(raw?: string): string {
  const clean = (raw || '').trim().toUpperCase();
  if (clean === 'UK') return 'GB';
  return /^[A-Z]{2}$/.test(clean) ? clean : 'ALL';
}

export function resolveCityLineBadge(
  countryCode: string,
  cityHint?: string,
): CityLineBadge | undefined {
  const cc = normalizeIsoCountry(countryCode);
  const map = CITY_LINE_MAP[cc];
  if (!map || !cityHint) return undefined;
  const lower = cityHint.trim().toLowerCase();
  for (const [key, badge] of Object.entries(map)) {
    if (lower.includes(key)) return badge;
  }
  return cc === 'MA' ? { lineCode: 'OTH', lineColor: '#716A63' } : undefined;
}

export function resolveCountry(
  signals: readonly CountrySignal[],
  fallbackCountry = 'ALL',
): ResolvedCountry {
  const adminSignal = signals.find((s) => s.source === 'admin' && normalizeIsoCountry(s.countryCode) !== 'ALL');
  if (adminSignal) {
    const primary = normalizeIsoCountry(adminSignal.countryCode);
    const badge = resolveCityLineBadge(primary, adminSignal.cityHint);
    return {
      primaryCountry: primary,
      sceneAffiliations: [primary],
      confidence: 1,
      lineCode: badge?.lineCode,
      lineColor: badge?.lineColor,
    };
  }

  const votes = new Map<string, number>();
  let total = 0;
  let cityHint: string | undefined;

  for (const s of signals) {
    const code = normalizeIsoCountry(s.countryCode);
    if (code === 'ALL') continue;
    if (!cityHint && s.cityHint) cityHint = s.cityHint;
    const w = COUNTRY_WEIGHTS[s.source] ?? 0.1;
    votes.set(code, (votes.get(code) ?? 0) + w);
    total += w;
  }

  if (total <= 0 || votes.size === 0) {
    const fb = normalizeIsoCountry(fallbackCountry);
    return {
      primaryCountry: fb,
      sceneAffiliations: fb !== 'ALL' ? [fb] : [],
      confidence: fb !== 'ALL' ? 0.35 : 0,
    };
  }

  const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1]);
  const primaryCountry = ranked[0][0];
  const primaryShare = ranked[0][1] / total;
  const sceneAffiliations = ranked
    .filter(([, w]) => w / total >= 0.25)
    .map(([code]) => code);

  const badge = resolveCityLineBadge(primaryCountry, cityHint);
  return {
    primaryCountry,
    sceneAffiliations,
    confidence: Math.min(1, Math.round(primaryShare * 100) / 100),
    lineCode: badge?.lineCode,
    lineColor: badge?.lineColor,
  };
}
