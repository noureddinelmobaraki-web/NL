import { CRAFT_SUITE_APPS } from '../../features/craftSuite/craftSuiteRegistry';

export const ORB_JEWEL_COLORS: Record<string, string> = {
  // Watch orbit (7 distinct jewel tones)
  movies: '#ff1744',
  anime: '#ff6d00',
  cartoon: '#ffd600',
  sharat: '#00e5ff',
  tv: '#2979ff',
  'nl-tv': '#2979ff',
  noir: '#7c4dff',
  commercials: '#d500f9',
  vintage: '#d500f9',
  // Listen orbit (3 distinct jewel tones)
  music: '#00e676',
  'nl-music': '#00e676',
  albums: '#1de9b6',
  'og-albums': '#1de9b6',
  audiobooks: '#e040fb',
  // Read & Art orbit (distinct jewel tones)
  quran: '#d4af37',
  books: '#2979ff',
  poetry: '#ffd600',
  magazines: '#ff9100',
  art: '#ff4081',
  'photos-museums': '#ff4081',
  // Play
  games: '#7c4dff',
  // AI Tools (5 distinct jewel tones)
  sub: '#ffd600',
  'txt-to-audio': '#1de9b6',
  'ai-images': '#ff1744',
  chat: '#00e5ff',
  call: '#00e676',
  'ai-video': '#818cf8',
  'voice-cloning': '#e11d48',
  'vocal-remover': '#008080',
  'ai-music': '#10b981',
  'ai-style-lab': '#f472b6',
  // Browser Tools (Converter, BG RE + 11 Craft Suite Labs)
  converter: '#ff4081',
  'bg-re': '#00b0ff',
  ...CRAFT_SUITE_APPS.reduce(
    (acc, app) => {
      acc[app.orbId] = app.accentHex;
      return acc;
    },
    {} as Record<string, string>,
  ),
  // Nostalgia extras
  xp: '#00e676',
  retro: '#ff9100',
  room: '#f59e0b',
};

export function getOrbJewelColor(orbId: string, fallbackHex = '#00e5ff'): string {
  return ORB_JEWEL_COLORS[orbId] ?? fallbackHex;
}

export interface LiquidGlassStop {
  offset: string;
  color: string;
}

/**
 * Exact 4-stop 3D Liquid-Glass jewel radial gradient from the approved NL HTML prototype:
 * - 0%   : luminous specular glass highlight (+110 RGB)
 * - 28%  : vivid jewel midtone
 * - 72%  : saturated deep jewel body (0.62x RGB)
 * - 100% : deep dark sculptural glass rim (0.26x RGB)
 */
export function buildLiquidGlassStops(hex: string): LiquidGlassStop[] {
  const clean = (hex || '#00e5ff').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 229;
  const b = parseInt(clean.slice(4, 6), 16) || 255;

  const lr = Math.min(255, r + 110);
  const lg = Math.min(255, g + 110);
  const lb = Math.min(255, b + 110);
  const mr = Math.round(r * 0.62);
  const mg = Math.round(g * 0.62);
  const mb = Math.round(b * 0.62);
  const dr = Math.round(r * 0.26);
  const dg = Math.round(g * 0.26);
  const db = Math.round(b * 0.26);

  return [
    { offset: '0%', color: `rgba(${lr}, ${lg}, ${lb}, 0.94)` },
    { offset: '28%', color: `rgba(${r}, ${g}, ${b}, 0.84)` },
    { offset: '72%', color: `rgba(${mr}, ${mg}, ${mb}, 0.88)` },
    { offset: '100%', color: `rgba(${dr}, ${dg}, ${db}, 0.96)` },
  ];
}
