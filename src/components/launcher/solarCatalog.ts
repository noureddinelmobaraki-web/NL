/**
 * Deduplicated Cosmic Liquid-Glass Solar Launcher Catalog.
 * - 8 central disc wedges (capsule worlds)
 * - 26 unique orbital destinations across 4 nested elliptical orbits
 * - Dual-tether items appear ONCE in space with 2 tethers:
 *   • Noir B&W (Watch orbit → watch + nostalgia)
 *   • Vintage Ads (Watch orbit → watch + nostalgia)
 *   • Audiobooks (Listen orbit → listen + read)
 */

import { CRAFT_SUITE_APPS } from '../../features/craftSuite/craftSuiteRegistry';
import type { CapsuleId } from './engines/engineRegistry';
import type { OpenHandler } from './graph.config';

export function distributeOrbitAngles(
  count: number,
  startDeg: number,
  sweepDeg: number,
): number[] {
  if (count <= 0) return [];
  if (count === 1) return [startDeg];
  const step = sweepDeg / (count - 1);
  return Array.from({ length: count }, (_, idx) => Math.round(startDeg + idx * step));
}

function buildCraftSuiteSolarOrbs(): SolarOrbSpec[] {
  const angles = distributeOrbitAngles(CRAFT_SUITE_APPS.length, -48, 200);
  return CRAFT_SUITE_APPS.map((app, index) => ({
    id: app.orbId,
    label: app.label,
    icon: app.icon,
    animId: 'browser-tools',
    primaryWedge: app.primaryWedge,
    tethers: app.tethers as readonly CapsuleId[],
    orbitRing: 3,
    baseAngleDeg: angles[index],
    orbitSpeed: -0.009,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: app.openHandler },
  }));
}

export type WarpStyle = 'pages' | 'iris' | 'sonic' | 'prism' | 'crt';

export type SolarDestinationAction =
  | { kind: 'open'; handler: OpenHandler }
  | { kind: 'home' };

export interface SolarWedgeSpec {
  id: CapsuleId;
  label: string;
  icon: string;
  accentHex: string;
  secondaryHex: string;
  warpStyle: WarpStyle;
  /** Default mobile dock bucket (null for non-dock worlds like Play / AI Tools / Browser Tools / Nostalgia) */
  mobileDockGroup: MobileDockTab | null;
}

export type MobileDockTab = 'all' | 'watch' | 'listen' | 'read-art';

export interface SolarOrbSpec {
  id: string;
  label: string;
  icon: string;
  animId: CapsuleId;
  /** Primary parent wedge (determines home orbit sector) */
  primaryWedge: CapsuleId;
  /** All connected wedges (1 for normal items, 2 for dual-tether items) */
  tethers: readonly CapsuleId[];
  /** Nested elliptical orbit ring index (0 = inner .. 3 = outer) */
  orbitRing: 0 | 1 | 2 | 3;
  /** Base orbital angle in degrees (aligned gracefully near parent wedge) */
  baseAngleDeg: number;
  /** Subtle per-orb angular precession speed (rad/sec) */
  orbitSpeed: number;
  /** Optional warp style override */
  warpStyle: WarpStyle;
  action: SolarDestinationAction;
}

export const SOLAR_WEDGES: readonly SolarWedgeSpec[] = [
  {
    id: 'watch',
    label: 'Watch',
    icon: 'clapperboard',
    accentHex: '#ff3b5c',
    secondaryHex: '#00e5ff',
    warpStyle: 'iris',
    mobileDockGroup: 'watch',
  },
  {
    id: 'listen',
    label: 'Listen',
    icon: 'headphones',
    accentHex: '#00e5ff',
    secondaryHex: '#7c4dff',
    warpStyle: 'sonic',
    mobileDockGroup: 'listen',
  },
  {
    id: 'read',
    label: 'Read',
    icon: 'book-open',
    accentHex: '#f5c16c',
    secondaryHex: '#d97706',
    warpStyle: 'pages',
    mobileDockGroup: 'read-art',
  },
  {
    id: 'art',
    label: 'Art',
    icon: 'palette',
    accentHex: '#f472b6',
    secondaryHex: '#fbbf24',
    warpStyle: 'prism',
    mobileDockGroup: 'read-art',
  },
  {
    id: 'play',
    label: 'Play',
    icon: 'gamepad-2',
    accentHex: '#34d399',
    secondaryHex: '#22d3ee',
    warpStyle: 'iris',
    mobileDockGroup: null,
  },
  {
    id: 'ai-tools',
    label: 'AI Tools',
    icon: 'sparkles',
    accentHex: '#a78bfa',
    secondaryHex: '#38bdf8',
    warpStyle: 'prism',
    mobileDockGroup: null,
  },
  {
    id: 'browser-tools',
    label: 'Browser Tools',
    icon: 'wrench',
    accentHex: '#60a5fa',
    secondaryHex: '#2dd4bf',
    warpStyle: 'sonic',
    mobileDockGroup: null,
  },
  {
    id: 'nostalgia',
    label: 'Nostalgia',
    icon: 'tv-2',
    accentHex: '#fb923c',
    secondaryHex: '#facc15',
    warpStyle: 'crt',
    mobileDockGroup: null,
  },
] as const;

export const WEDGE_BY_ID: Record<CapsuleId, SolarWedgeSpec> = SOLAR_WEDGES.reduce(
  (acc, wedge) => {
    acc[wedge.id] = wedge;
    return acc;
  },
  {} as Record<CapsuleId, SolarWedgeSpec>,
);

/**
 * 26 unique deduplicated orbital satellites across 4 nested elliptical orbits.
 * Angles are distributed cleanly so zero orbs overlap on desktop viewports.
 */
export const SOLAR_ORBS: readonly SolarOrbSpec[] = [
  // ── Orbit 0 (Inner Ring: Watch Orbit — 7 orbs, including Noir B&W & Vintage Ads dual-tether) ──
  {
    id: 'movies',
    label: 'Movies & Series',
    icon: 'popcorn',
    animId: 'watch',
    primaryWedge: 'watch',
    tethers: ['watch'],
    orbitRing: 0,
    baseAngleDeg: -108,
    orbitSpeed: 0.016,
    warpStyle: 'iris',
    action: { kind: 'open', handler: 'openMovies' },
  },
  {
    id: 'anime',
    label: 'Anime',
    icon: 'flame',
    animId: 'watch',
    primaryWedge: 'watch',
    tethers: ['watch'],
    orbitRing: 0,
    baseAngleDeg: -74,
    orbitSpeed: 0.016,
    warpStyle: 'iris',
    action: { kind: 'open', handler: 'openAnime' },
  },
  {
    id: 'cartoon',
    label: 'Cartoon',
    icon: 'smile',
    animId: 'watch',
    primaryWedge: 'watch',
    tethers: ['watch'],
    orbitRing: 0,
    baseAngleDeg: -42,
    orbitSpeed: 0.016,
    warpStyle: 'iris',
    action: { kind: 'open', handler: 'openCartoon' },
  },
  {
    id: 'sharat',
    label: 'Sharat',
    icon: 'disc-3',
    animId: 'watch',
    primaryWedge: 'watch',
    tethers: ['watch'],
    orbitRing: 0,
    baseAngleDeg: 138,
    orbitSpeed: 0.016,
    warpStyle: 'iris',
    action: { kind: 'open', handler: 'openSharat' },
  },
  {
    id: 'tv',
    label: 'NL TV',
    icon: 'tv',
    animId: 'watch',
    primaryWedge: 'watch',
    tethers: ['watch'],
    orbitRing: 0,
    baseAngleDeg: 174,
    orbitSpeed: 0.016,
    warpStyle: 'iris',
    action: { kind: 'open', handler: 'openTv' },
  },
  {
    id: 'noir',
    label: 'Noir B&W',
    icon: 'contrast',
    animId: 'nostalgia',
    primaryWedge: 'watch',
    tethers: ['watch', 'nostalgia'],
    orbitRing: 0,
    baseAngleDeg: -146,
    orbitSpeed: 0.016,
    warpStyle: 'crt',
    action: { kind: 'open', handler: 'openNoir' },
  },
  {
    id: 'commercials',
    label: 'Vintage Ads',
    icon: 'radio',
    animId: 'nostalgia',
    primaryWedge: 'watch',
    tethers: ['watch', 'nostalgia'],
    orbitRing: 0,
    baseAngleDeg: 204,
    orbitSpeed: 0.016,
    warpStyle: 'crt',
    action: { kind: 'open', handler: 'openCommercials' },
  },

  // ── Orbit 1 (Mid-Inner Ring: Listen + Read + Art — 7 orbs, Audiobooks dual-tether) ──
  {
    id: 'music',
    label: 'NL Music',
    icon: 'music',
    animId: 'listen',
    primaryWedge: 'listen',
    tethers: ['listen'],
    orbitRing: 1,
    baseAngleDeg: -26,
    orbitSpeed: -0.013,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: 'openMusic' },
  },
  {
    id: 'radio',
    label: 'Live Radio',
    icon: 'radio',
    animId: 'listen',
    primaryWedge: 'listen',
    tethers: ['listen', 'nostalgia'],
    orbitRing: 1,
    baseAngleDeg: -5,
    orbitSpeed: -0.013,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: 'openRadio' },
  },
  {
    id: 'og-albums',
    label: 'OG Albums',
    icon: 'disc-3',
    animId: 'listen',
    primaryWedge: 'listen',
    tethers: ['listen'],
    orbitRing: 1,
    baseAngleDeg: 6,
    orbitSpeed: -0.013,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: 'openLiquidAlbums' },
  },
  {
    id: 'music-battle',
    label: 'Music Battle',
    icon: 'swords',
    animId: 'listen',
    primaryWedge: 'listen',
    tethers: ['listen'],
    orbitRing: 1,
    baseAngleDeg: 18,
    orbitSpeed: -0.013,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: 'openMusicBattle' },
  },
  {
    id: 'audiobooks',
    label: 'Audiobooks',
    icon: 'headphones',
    animId: 'listen',
    primaryWedge: 'listen',
    tethers: ['listen', 'read'],
    orbitRing: 1,
    baseAngleDeg: 30,
    orbitSpeed: -0.013,
    warpStyle: 'pages',
    action: { kind: 'open', handler: 'openLiquidAudiobooks' },
  },
  {
    id: 'quran',
    label: 'القرآن الكريم',
    icon: 'book-open',
    animId: 'read',
    primaryWedge: 'read',
    tethers: ['read'],
    orbitRing: 1,
    baseAngleDeg: 54,
    orbitSpeed: -0.013,
    warpStyle: 'pages',
    action: { kind: 'open', handler: 'openQuran' },
  },
  {
    id: 'books',
    label: 'Books',
    icon: 'book-open',
    animId: 'read',
    primaryWedge: 'read',
    tethers: ['read'],
    orbitRing: 1,
    baseAngleDeg: 76,
    orbitSpeed: -0.013,
    warpStyle: 'pages',
    action: { kind: 'open', handler: 'openLiquidBooks' },
  },
  {
    id: 'poetry',
    label: 'Poetry',
    icon: 'feather',
    animId: 'read',
    primaryWedge: 'read',
    tethers: ['read'],
    orbitRing: 1,
    baseAngleDeg: 98,
    orbitSpeed: -0.013,
    warpStyle: 'pages',
    action: { kind: 'open', handler: 'openPoetry' },
  },
  {
    id: 'manga',
    label: 'Manga',
    icon: 'book-open',
    animId: 'read',
    primaryWedge: 'read',
    tethers: ['read', 'watch'],
    orbitRing: 1,
    baseAngleDeg: 110,
    orbitSpeed: -0.013,
    warpStyle: 'pages',
    action: { kind: 'open', handler: 'openManga' },
  },
  {
    id: 'magazines',
    label: 'Magazines',
    icon: 'newspaper',
    animId: 'art',
    primaryWedge: 'art',
    tethers: ['art'],
    orbitRing: 1,
    baseAngleDeg: 122,
    orbitSpeed: -0.013,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openMagazines' },
  },
  {
    id: 'photos-museums',
    label: 'Photos & Museums',
    icon: 'palette',
    animId: 'art',
    primaryWedge: 'art',
    tethers: ['art'],
    orbitRing: 1,
    baseAngleDeg: -56,
    orbitSpeed: -0.013,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openArtPhotos' },
  },

  // ── Orbit 2 (Mid-Outer Ring: Play + AI Tools — 6 orbs) ──
  {
    id: 'games',
    label: 'Games',
    icon: 'joystick',
    animId: 'play',
    primaryWedge: 'play',
    tethers: ['play'],
    orbitRing: 2,
    baseAngleDeg: 152,
    orbitSpeed: 0.011,
    warpStyle: 'iris',
    action: { kind: 'open', handler: 'openGames' },
  },
  {
    id: 'sub',
    label: 'Sub',
    icon: 'captions',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools'],
    orbitRing: 2,
    baseAngleDeg: 194,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openSub' },
  },
  {
    id: 'txt-to-audio',
    label: 'Txt to Audio',
    icon: 'audio-lines',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools'],
    orbitRing: 2,
    baseAngleDeg: 224,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openTxtToAudio' },
  },
  {
    id: 'ai-images',
    label: 'AI Images',
    icon: 'image',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools'],
    orbitRing: 2,
    baseAngleDeg: 254,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openAiImages' },
  },
  {
    id: 'photo-lab',
    label: 'PhotoLab',
    icon: 'layers',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools', 'browser-tools'],
    orbitRing: 2,
    baseAngleDeg: 274,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openPhotoLab' },
  },
  {
    id: 'chat',
    label: 'Chat',
    icon: 'message-square-text',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools'],
    orbitRing: 2,
    baseAngleDeg: -10,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openChat' },
  },
  {
    id: 'call',
    label: 'Call',
    icon: 'phone-call',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools'],
    orbitRing: 2,
    baseAngleDeg: 24,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openCall' },
  },
  {
    id: 'ai-video',
    label: 'AI Video',
    icon: 'film',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools'],
    orbitRing: 2,
    baseAngleDeg: 58,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openAiVideo' },
  },
  {
    id: 'voice-cloning',
    label: 'Voice Cloning',
    icon: 'audio-lines',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools'],
    orbitRing: 2,
    baseAngleDeg: 96,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openVoiceCloning' },
  },
  {
    id: 'vocal-remover',
    label: 'Vocal Remover',
    icon: 'sliders-horizontal',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools', 'listen'],
    orbitRing: 2,
    baseAngleDeg: 154,
    orbitSpeed: 0.011,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: 'openVocalRemover' },
  },
  {
    id: 'ai-music',
    label: 'AI Music',
    icon: 'music',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools', 'listen'],
    orbitRing: 2,
    baseAngleDeg: 124,
    orbitSpeed: 0.011,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: 'openAiMusic' },
  },
  {
    id: 'ai-style-lab',
    label: 'AI Style Lab',
    icon: 'sparkles',
    animId: 'ai-tools',
    primaryWedge: 'ai-tools',
    tethers: ['ai-tools'],
    orbitRing: 2,
    baseAngleDeg: -52,
    orbitSpeed: 0.011,
    warpStyle: 'prism',
    action: { kind: 'open', handler: 'openAiStyleLab' },
  },

  // ── Orbit 3 (Outer Ring: Browser Tools (11 Craft Labs + Converter + BG RE) + Nostalgia) ──
  {
    id: 'converter',
    label: 'Converter',
    icon: 'arrow-left-right',
    animId: 'browser-tools',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools'],
    orbitRing: 3,
    baseAngleDeg: -168,
    orbitSpeed: -0.009,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: 'openConverter' },
  },
  {
    id: 'bg-re',
    label: 'BG RE',
    icon: 'scissors',
    animId: 'browser-tools',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools'],
    orbitRing: 3,
    baseAngleDeg: -146,
    orbitSpeed: -0.009,
    warpStyle: 'sonic',
    action: { kind: 'open', handler: 'openBgRe' },
  },
  ...buildCraftSuiteSolarOrbs(),
  {
    id: 'xp',
    label: 'Windows XP',
    icon: 'monitor',
    animId: 'nostalgia',
    primaryWedge: 'nostalgia',
    tethers: ['nostalgia'],
    orbitRing: 3,
    baseAngleDeg: -124,
    orbitSpeed: -0.009,
    warpStyle: 'crt',
    action: { kind: 'open', handler: 'openXp' },
  },
  {
    id: 'retro',
    label: 'Retro',
    icon: 'cassette-tape',
    animId: 'nostalgia',
    primaryWedge: 'nostalgia',
    tethers: ['nostalgia'],
    orbitRing: 3,
    baseAngleDeg: 170,
    orbitSpeed: -0.009,
    warpStyle: 'crt',
    action: { kind: 'open', handler: 'openRetro' },
  },
  {
    id: 'earth',
    label: 'عين الإله',
    icon: 'gods-eye',
    animId: 'watch',
    primaryWedge: 'watch',
    tethers: ['watch', 'ai-tools'],
    orbitRing: 3,
    baseAngleDeg: -72,
    orbitSpeed: -0.009,
    warpStyle: 'iris',
    action: { kind: 'open', handler: 'openEarth' },
  },
  {
    id: 'room',
    label: 'Room',
    icon: 'flame',
    animId: 'art',
    primaryWedge: 'art',
    tethers: ['art', 'nostalgia'],
    orbitRing: 3,
    baseAngleDeg: -98,
    orbitSpeed: -0.009,
    warpStyle: 'pages',
    action: { kind: 'open', handler: 'openRoom' },
  },
] as const;

export function getOrbsForWedge(wedgeId: CapsuleId): SolarOrbSpec[] {
  return SOLAR_ORBS.filter((orb) => orb.tethers.includes(wedgeId));
}

export function getOrbsForMobileTab(
  tab: MobileDockTab | null,
  activeWedge: CapsuleId | null,
): SolarOrbSpec[] {
  if (activeWedge) {
    return getOrbsForWedge(activeWedge);
  }
  if (!tab) return [];
  if (tab === 'all') return [...SOLAR_ORBS];
  if (tab === 'watch') return getOrbsForWedge('watch');
  if (tab === 'listen') return getOrbsForWedge('listen');
  if (tab === 'read-art') {
    const seen = new Set<string>();
    const out: SolarOrbSpec[] = [];
    for (const orb of SOLAR_ORBS) {
      if (orb.tethers.includes('read') || orb.tethers.includes('art')) {
        if (!seen.has(orb.id)) {
          seen.add(orb.id);
          out.push(orb);
        }
      }
    }
    return out;
  }
  return [];
}
