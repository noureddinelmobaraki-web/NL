// src/config/socialIcons.ts
// Custom 250x250 brand icons for the Home streaming/social lattice windows.
// Keyed by the SAME ids used in src/config/streaming.ts so the map stays in sync.
const ICON_BASE =
  'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/optimized/streaming.socia.licons';

// Inline 250x250 tiles for platforms with no uploaded brand file yet.
// Permitted by the page CSP in index.html: img-src 'self' data: blob: https:
// Geometry only, no <text>, so the mark never depends on an installed font.
const svgTile = (svg: string): string =>
  'data:image/svg+xml,' + encodeURIComponent(svg);

const QOBUZ_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<rect width="250" height="250" rx="56" fill="#0A0A0C"/>' +
    '<rect x="7" y="7" width="236" height="236" rx="50" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="3"/>' +
    '<circle cx="116" cy="112" r="49" fill="none" stroke="#FFFFFF" stroke-width="22"/>' +
    '<rect x="154" y="112" width="22" height="86" rx="11" fill="#FFFFFF"/>' +
    '</svg>',
);

const LINKTREE_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<rect width="250" height="250" rx="56" fill="#43E660"/>' +
    '<g stroke="#FFFFFF" stroke-width="16" stroke-linecap="round" fill="none">' +
    '<path d="M125 104 L125 196"/>' +
    '<path d="M74 62 L125 104"/>' +
    '<path d="M176 62 L125 104"/>' +
    '<path d="M84 150 L166 150"/>' +
    '</g>' +
    '</svg>',
);

const SPOTIFY_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<rect width="250" height="250" rx="56" fill="#1DB954"/>' +
    '<g stroke="#FFFFFF" stroke-linecap="round" fill="none">' +
    '<path d="M58 92 C104 76, 158 80, 194 102" stroke-width="20"/>' +
    '<path d="M68 130 C106 118, 150 122, 182 140" stroke-width="17"/>' +
    '<path d="M78 166 C110 156, 144 160, 170 174" stroke-width="14"/>' +
    '</g>' +
    '</svg>',
);

const AMAZON_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<defs>' +
    '<linearGradient id="az" x1="0%" y1="0%" x2="100%" y2="100%">' +
    '<stop offset="0%" stop-color="#00A8E1"/>' +
    '<stop offset="100%" stop-color="#0B1E36"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect width="250" height="250" rx="56" fill="url(#az)"/>' +
    '<path d="M104 134 V72 L166 56 V118" fill="none" stroke="#FFFFFF" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="88" cy="134" r="20" fill="#FFFFFF"/>' +
    '<circle cx="150" cy="118" r="20" fill="#FFFFFF"/>' +
    '<path d="M58 176 C96 206, 154 206, 192 174" fill="none" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round"/>' +
    '<path d="M174 168 L196 172 L188 194" fill="none" stroke="#FFFFFF" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>',
);

const ANGHAMI_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<defs>' +
    '<linearGradient id="ang" x1="0%" y1="0%" x2="100%" y2="100%">' +
    '<stop offset="0%" stop-color="#7B2CBF"/>' +
    '<stop offset="100%" stop-color="#EC4899"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect width="250" height="250" rx="56" fill="url(#ang)"/>' +
    '<circle cx="125" cy="125" r="68" fill="none" stroke="#FFFFFF" stroke-width="18" stroke-opacity="0.35"/>' +
    '<path d="M58 134 C82 96, 108 156, 132 114 C150 82, 172 146, 194 114" fill="none" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>',
);

const SOUNDCLOUD_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<rect width="250" height="250" rx="56" fill="#FF5500"/>' +
    '<path d="M114 170 H188 C204 170, 216 158, 216 142 C216 127, 205 115, 190 114 C186 88, 164 70, 138 72 C126 73, 117 79, 114 87 Z" fill="#FFFFFF"/>' +
    '<g stroke="#FFFFFF" stroke-width="11" stroke-linecap="round">' +
    '<line x1="42" y1="130" x2="42" y2="164"/>' +
    '<line x1="60" y1="116" x2="60" y2="164"/>' +
    '<line x1="78" y1="104" x2="78" y2="164"/>' +
    '<line x1="96" y1="96" x2="96" y2="164"/>' +
    '</g>' +
    '</svg>',
);

const INSTAGRAM_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<defs>' +
    '<linearGradient id="ig" x1="12%" y1="92%" x2="88%" y2="8%">' +
    '<stop offset="0%" stop-color="#F58529"/>' +
    '<stop offset="50%" stop-color="#DD2A7B"/>' +
    '<stop offset="100%" stop-color="#8134AF"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect width="250" height="250" rx="56" fill="url(#ig)"/>' +
    '<rect x="52" y="52" width="146" height="146" rx="40" fill="none" stroke="#FFFFFF" stroke-width="16"/>' +
    '<circle cx="125" cy="125" r="34" fill="none" stroke="#FFFFFF" stroke-width="16"/>' +
    '<circle cx="168" cy="82" r="10" fill="#FFFFFF"/>' +
    '</svg>',
);

const TIKTOK_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<rect width="250" height="250" rx="56" fill="#0A0A0C"/>' +
    '<rect x="7" y="7" width="236" height="236" rx="50" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="3"/>' +
    '<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="20">' +
    '<path d="M134 62 V154 C134 174, 118 188, 98 188 C78 188, 64 173, 64 154 C64 136, 78 122, 96 122" stroke="#25F4EE" transform="translate(-6,-5)"/>' +
    '<path d="M134 62 C142 86, 160 100, 184 102" stroke="#25F4EE" transform="translate(-6,-5)"/>' +
    '<path d="M134 62 V154 C134 174, 118 188, 98 188 C78 188, 64 173, 64 154 C64 136, 78 122, 96 122" stroke="#FE2C55" transform="translate(6,5)"/>' +
    '<path d="M134 62 C142 86, 160 100, 184 102" stroke="#FE2C55" transform="translate(6,5)"/>' +
    '<path d="M134 62 V154 C134 174, 118 188, 98 188 C78 188, 64 173, 64 154 C64 136, 78 122, 96 122" stroke="#FFFFFF"/>' +
    '<path d="M134 62 C142 86, 160 100, 184 102" stroke="#FFFFFF"/>' +
    '</g>' +
    '</svg>',
);

const FACEBOOK_TILE = svgTile(
  '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">' +
    '<rect width="250" height="250" rx="56" fill="#1877F2"/>' +
    '<path d="M144 214 V142 H168 L173 112 H144 V94 C144 85, 148 78, 160 78 H175 V52 C170 51, 160 50, 150 50 C124 50, 108 66, 108 92 V112 H84 V142 H108 V214 Z" fill="#FFFFFF"/>' +
    '</svg>',
);

export const SOCIAL_ICON_URLS: Record<string, string> = {
  spotify: SPOTIFY_TILE,
  apple: `${ICON_BASE}/apple%20music.ico`,
  apple_nordine: `${ICON_BASE}/apple%20music.ico`,
  deezer: `${ICON_BASE}/dezzer.ico`,
  deezer_nordine: `${ICON_BASE}/dezzer.ico`,
  amazon: AMAZON_TILE,
  anghami: ANGHAMI_TILE,
  anghami_nordine: ANGHAMI_TILE,
  qobuz: QOBUZ_TILE,
  soundcloud: SOUNDCLOUD_TILE,
  instagram: INSTAGRAM_TILE,
  tiktok: TIKTOK_TILE,
  facebook: FACEBOOK_TILE,
  linktree: LINKTREE_TILE,
};
