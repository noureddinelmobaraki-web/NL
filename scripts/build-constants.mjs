// scripts/build-constants.mjs
// Single source of truth for the site's canonical origin, base path, and
// identity strings, shared across build-time generators so their URLs can
// never drift apart. Pure constants, no dependencies.

export const ORIGIN = 'https://noureddinelmobaraki.pages.dev';
export const BASE = '';
export const DOMAIN = ORIGIN; // https://noureddinelmobaraki.pages.dev
export const ARTIST = 'Noureddin El Mobaraki';
export const ARTIST_AR = 'نور الدين المباركي';
export const CDN_ORIGIN = 'https://noureddinelmobaraki-web.github.io';
export const CDN = CDN_ORIGIN + '/nl-audio-cdn/';
export const PLAYLIST_COVER = CDN + 'playlist_cover.webp';
export const DEFAULT_OG_IMAGE = DOMAIN + '/og-image.jpg';
export const ARTIST_ALIASES = [
  'Nordine GB',
  'NORDINE GB',
  'NordineGB',
  'Nourdine GB',
  'Noureddine GB',
  'Noureddin GB',
  'Nourdin GB',
  'Nordine',
  'NL',
  'NL MUSIC',
  'NL Music',
  'NL GB',
  'NL Studio',
  'NL Platform',
  'Noureddin El Mobaraki',
  'Noureddine El Mobaraki',
  'Noureddine El Moubaraki',
  'Noureddin El Moubaraki',
  'Nourdine El Mobaraki',
  'Nourdine El Moubaraki',
  'Nourdin El Mobaraki',
  'Nordine El Mobaraki',
  'Nordine El Moubaraki',
  'Noureddine El Mbarki',
  'Noureddin El Mbarki',
  'Noureddine Mobaraki',
  'Noureddin Mobaraki',
  'Nordine Mobaraki',
  'Noureddine Al Mobaraki',
  'Noureddine Al Moubaraki',
  'Noureddine Mubaraki',
  'Noureddin Mubaraki',
  'Nordine Lmbarki',
  'Nordine Lembarki',
  'Nordine Mbarki',
  'Noureddine Mbarki',
  'Nourdine Mbarki',
  'Noureddine Lmbarki',
  'Noureddine Lembarki',
  'Noureddine Elmbarki',
  'Nordine Elmbarki',
  'Noureddin Elmbarki',
  'El Mobaraki',
  'El Moubaraki',
  'Mbarki',
  'Lmbarki',
  'نور الدين المباركي',
  'نورالدين المباركي',
  'نوردين المباركي',
  'نور الدين لمباركي',
  'نورالدين لمباركي',
  'نوردين لمباركي',
  'نور الدين مباركي',
  'نورالدين مباركي',
  'نوردين مباركي',
  'نوردين جي بي',
  'نور الدين جي بي',
  'نوردين GB',
  'نورالدين GB',
  'إن إل',
  'موقع NL',
  'موسيقى NL',
];
export const ARTIST_SAMEAS = [
  "https://open.spotify.com/artist/5nwGOyilF1p4uv35v6vb2u",
  "https://music.apple.com/us/artist/nl/1535833912",
  "https://music.apple.com/us/artist/nordine-gb/1840766925",
  "https://www.deezer.com/en/artist/362375722",
  "https://www.deezer.com/en/artist/346653281",
  "https://play.anghami.com/artist/1430009",
  "https://play.anghami.com/artist/25733968",
  "https://www.qobuz.com/us-en/label/noureddin-el-mobaraki/download-streaming-albums/9928225",
  "https://music.amazon.fr/artists/B0025ODH90/nl",
  "https://on.soundcloud.com/Ok8zBgOjCPqjvStEA",
  "https://www.youtube.com/@nourdin_el_mobaraki",
  "https://www.instagram.com/nordine_el_mobaraki",
  "https://www.tiktok.com/@nourdine_el_mobaraki",
  "https://www.facebook.com/profile.php?id=61558584390374",
  "https://linktr.ee/URL_NL"
];
