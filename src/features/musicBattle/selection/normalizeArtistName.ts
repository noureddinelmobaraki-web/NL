const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u0640]/g;
const FEATURING_SPLIT_RE = /\b(?:feat\.?|ft\.?|featuring|with|prod\.?\s*by)\b.*$/i;
const PAREN_NOISE_RE = /\([^)]*\)|\[[^\]]*\]/g;

export function normalizeArabicScript(raw: string): string {
  return raw
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[إأآا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

export function normalizeArtistName(raw: string): string {
  return normalizeArabicScript(raw)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(PAREN_NOISE_RE, ' ')
    .replace(FEATURING_SPLIT_RE, '')
    .replace(/\s+[xX×&,+]\s+.*$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
    .trim();
}

export function normalizeTrackTitle(raw: string): string {
  return normalizeArabicScript(raw)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(PAREN_NOISE_RE, ' ')
    .replace(FEATURING_SPLIT_RE, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

export function makeCanonicalTrackKey(
  artistName: string,
  title: string,
  isrc?: string,
): string {
  const cleanIsrc = isrc?.trim().toUpperCase();
  if (cleanIsrc && /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(cleanIsrc)) {
    return `isrc:${cleanIsrc}`;
  }
  return `${normalizeArtistName(artistName)}::${normalizeTrackTitle(title)}`;
}
