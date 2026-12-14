const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u0640]/g;
const FEATURING_SPLIT_RE = /\b(?:feat\.?|ft\.?|featuring|with|prod\.?\s*by)\b.*$/i;
const PAREN_NOISE_RE = /\([^)]*\)|\[[^\]]*\]/g;
const PAREN_FEAT_RE =
  /\s*[([](?:\s*(?:feat\.?|ft\.?|featuring|with|prod\.?\s*by)\b[^)\]]*)[)\]]/gi;
const PRIMARY_ARTIST_SPLIT_RE =
  /\s*(?:\b(?:featuring|feat\.?|ft\.?|with|prod\.?\s*by)\b|[&,;/×]|\s+[xX]\s+)\s*/i;
const COLLAB_SIGNAL_RE =
  /(?:\b(?:feat\.?|ft\.?|featuring|with|vs\.?)\b|\s+[xX×&]\s+|[([\s](?:feat\.?|ft\.?|featuring|with)\b)/i;

const KNOWN_AMPERSAND_ACTS = new Set([
  'simon & garfunkel',
  'hall & oates',
  'earth, wind & fire',
  'florence + the machine',
  'polo & pan',
  'mumford & sons',
  'above & beyond',
  'chase & status',
  'brooks & dunn',
  'kool & the gang',
]);

export function normalizeArabicScript(raw: string): string {
  return raw
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[إأآا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

export function extractPrimaryArtistName(rawName: string): string {
  const collapsed = String(rawName || '').replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  if (KNOWN_AMPERSAND_ACTS.has(collapsed.toLowerCase())) {
    return collapsed;
  }
  const withoutParenFeat = collapsed.replace(PAREN_FEAT_RE, ' ').trim();
  const segments = withoutParenFeat
    .split(PRIMARY_ARTIST_SPLIT_RE)
    .map((part) => part.replace(/[([{,|;&/\s]+$/, '').trim())
    .filter(Boolean);
  return segments[0] ?? withoutParenFeat;
}

export function isCollabTrack(title: string, artistName?: string): boolean {
  if (COLLAB_SIGNAL_RE.test(title || '')) {
    return true;
  }
  const cleanArtist = String(artistName || '').trim();
  if (cleanArtist && !KNOWN_AMPERSAND_ACTS.has(cleanArtist.toLowerCase())) {
    if (COLLAB_SIGNAL_RE.test(cleanArtist)) {
      return true;
    }
  }
  return false;
}

export function normalizeArtistName(raw: string): string {
  return normalizeArabicScript(extractPrimaryArtistName(raw))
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
