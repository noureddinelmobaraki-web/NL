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
export const ARTIST_TAGLINE = 'All in One, One in All';
export const ARTIST_JOB_TITLE = 'Multidisciplinary Creator & Independent Technologist';
export const ARTIST_LOCATION = 'Somewhere in Africa';
export const ARTIST_BIO_EN =
  'Noureddin El Mobaraki — known online as Nordine GB and on Spotify as NL. An independent multidisciplinary creator who enters a field, masters it, and moves to the next. Somewhere in Africa.';
export const ARTIST_BIO_AR =
  'نور الدين المباركي (Noureddin El Mobaraki)، يُعرف على منصات التواصل بـ Nordine GB وعلى سبوتيفاي بـ NL. مبتكر مستقل متعدد التخصصات — يخوض المجال، يتقنه، ثم ينتقل إلى التالي. في مكان ما في إفريقيا.';
export const ARTIST_ALIASES = [
  'Noureddin El Mobaraki',
  'Noureddine El Mobaraki',
  'Noureddine El Moubaraki',
  'Noureddin El Moubaraki',
  'Nourdine El Mobaraki',
  'Nourdine El Moubaraki',
  'Nordine El Mobaraki',
  'Nordine El Moubaraki',
  'Nourdin El Mobaraki',
  'Noureddin El Mbarki',
  'Noureddine El Mbarki',
  'Nordine El Mbarki',
  'Noureddine Elmbarki',
  'Nordine Elmbarki',
  'Noureddin Elmbarki',
  'Nordine Lmbarki',
  'Nordine Lembarki',
  'Nourdine Lmbarki',
  'Noureddine Lmbarki',
  'Noureddine Lembarki',
  'Nordine Mbarki',
  'Noureddine Mbarki',
  'Noureddin Mbarki',
  'Nourdine Mbarki',
  'Nordine Mobaraki',
  'Noureddin Mobaraki',
  'Noureddine Mobaraki',
  'Nordine Moubaraki',
  'Noureddine Al Mobaraki',
  'Noureddine Al Moubaraki',
  'Noureddine Mubaraki',
  'Noureddin Mubaraki',
  'El Mobaraki',
  'El Moubaraki',
  'Mbarki',
  'Lmbarki',
  'Nordine GB',
  'NORDINE GB',
  'Nourdine GB',
  'NordineGB',
  'NourdineGB',
  'Noureddin GB',
  'Noureddine GB',
  'Nourdin GB',
  'Nordine',
  'NL',
  'NL MUSIC',
  'NL Music',
  'NL GB',
  'NL Platform',
  'NL Studio',
  'All in One One in All',
  'نور الدين المباركي',
  'نورالدين المباركي',
  'نور الدين لمباركي',
  'نورالدين لمباركي',
  'نور الدين مباركي',
  'نورالدين مباركي',
  'نوردين المباركي',
  'نوردين لمباركي',
  'نوردين مباركي',
  'نوردين الموباركي',
  'نور الدين الموباركي',
  'نوردين جي بي',
  'نور الدين جي بي',
  'نوردين GB',
  'نورالدين GB',
  'إن إل',
  'موقع NL',
  'منصة NL',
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
