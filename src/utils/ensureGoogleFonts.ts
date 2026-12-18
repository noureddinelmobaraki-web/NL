/**
 * CSP-safe on-demand Google Fonts stylesheet loader.
 * Injects <link rel="stylesheet"> into document.head at most once per id,
 * avoiding inline event handlers and keeping secondary decorative fonts
 * off the critical initial boot path.
 */
export function ensureGoogleFonts(id: string, href: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  if (!id || !href) return;
  if (document.getElementById(id)) return;

  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

export const GOOGLE_FONT_PRESETS = {
  win95: {
    id: 'nl-gfont-win95',
    href: 'https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap',
  },
  synthwave: {
    id: 'nl-gfont-synthwave',
    href: 'https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;800&display=swap',
  },
  gotico: {
    id: 'nl-gfont-gotico',
    href: 'https://fonts.googleapis.com/css2?family=UnifrakturMaguntia&family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400;1,600&family=Playfair+Display:ital,wght@1,500;1,700&display=swap',
  },
  editorialSerif: {
    id: 'nl-gfont-editorial-serif',
    href: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400;1,600&family=Playfair+Display:ital,wght@1,500;1,700&display=swap',
  },
  arabicClassical: {
    id: 'nl-gfont-arabic-classical',
    href: 'https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Aref+Ruqaa:wght@400;700&family=Scheherazade+New:wght@400;600;700&display=swap',
  },
  scheherazade: {
    id: 'nl-gfont-scheherazade',
    href: 'https://fonts.googleapis.com/css2?family=Scheherazade+New:wght@400;600;700&display=swap',
  },
  vt323: {
    id: 'nl-gfont-vt323',
    href: 'https://fonts.googleapis.com/css2?family=VT323&display=swap',
  },
} as const;
