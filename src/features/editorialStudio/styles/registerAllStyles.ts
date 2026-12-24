import type { StyleId, StyleRendererPlugin } from '../types/editorial.types';
import { getStyle, registerStyle } from './styleRegistry';
import { webglStylePlugin } from './modes/webgl';

export interface StyleModeMeta {
  id: StyleId;
  name: string;
  arabicLabel: string;
  category: StyleRendererPlugin['category'];
  usesWebGL: boolean;
}

export const STYLE_MODE_CATALOG: ReadonlyArray<StyleModeMeta> = [
  {
    id: 'webgl',
    name: 'WebGL GLSL 2x',
    arabicLabel: 'الزجاج السائل WebGL 2x',
    category: 'glass',
    usesWebGL: true,
  },
  {
    id: 'svg',
    name: 'SVG Filter DOM',
    arabicLabel: 'تموج SVG Turbulence',
    category: 'glass',
    usesWebGL: false,
  },
  {
    id: 'organic',
    name: 'Liquid Glass (Organic Lens)',
    arabicLabel: 'عدسة زجاج عضوية سائلة',
    category: 'glass',
    usesWebGL: true,
  },
  {
    id: 'crystal',
    name: 'Crystal Meniscus (Drop)',
    arabicLabel: 'قطرة الكريستال السائل',
    category: 'glass',
    usesWebGL: true,
  },
  {
    id: 'ethereal',
    name: 'Ethereal Glow',
    arabicLabel: 'فرشاة جافة متوهجة (Ethereal)',
    category: 'cinematic',
    usesWebGL: false,
  },
  {
    id: 'old',
    name: 'Old Crimson Script',
    arabicLabel: 'خط يدوي قرمزي كلاسيكي (Old)',
    category: 'cinematic',
    usesWebGL: false,
  },
  {
    id: 'whip',
    name: 'Whip-Pan Kinetic',
    arabicLabel: 'تحريك كاميرا خاطف (Whip-Pan)',
    category: 'cinematic',
    usesWebGL: false,
  },
  {
    id: 'crayon',
    name: 'Crayon Cel 10fps',
    arabicLabel: 'رسوم طباشير يدوية 10fps (Crayon)',
    category: 'retro',
    usesWebGL: false,
  },
  {
    id: 'kinescope',
    name: '1950s Kinescope',
    arabicLabel: 'تلفاز الخمسينات الأبيض والأسود (Kinescope)',
    category: 'retro',
    usesWebGL: false,
  },
  {
    id: 'chrome80',
    name: '1980s Chrome & VHS',
    arabicLabel: 'كروم الثمانينات و VHS',
    category: 'retro',
    usesWebGL: false,
  },
  {
    id: 'holo3d',
    name: 'Holo Brutalist 3D',
    arabicLabel: 'هولوغرافيك بروتاليست 3D',
    category: 'experimental',
    usesWebGL: false,
  },
  {
    id: 'botanical',
    name: 'Cel-Botanical Datamosh',
    arabicLabel: 'كولاج نباتي وداتاموش',
    category: 'experimental',
    usesWebGL: false,
  },
  {
    id: 'noir_rays',
    name: 'Noir Volumetric Rays',
    arabicLabel: 'أشعة نوار الحجمية وبوكيه',
    category: 'cinematic',
    usesWebGL: false,
  },
  {
    id: 'void_shatter',
    name: 'Industrial Void Shatter',
    arabicLabel: 'فراغ صناعي وتحطم 3D',
    category: 'experimental',
    usesWebGL: false,
  },
  {
    id: 'nebula_pts',
    name: 'Volumetric Nebula 2.39:1',
    arabicLabel: 'سديم نقطي ثلاثي الأبعاد',
    category: 'cinematic',
    usesWebGL: false,
  },
  {
    id: 'cli_lowpoly',
    name: 'Dual CLI & Low-Poly 3D',
    arabicLabel: 'طرفية CLI ويد ثلاثية الأبعاد',
    category: 'experimental',
    usesWebGL: false,
  },
  {
    id: 'chalk_tunnel',
    name: 'Pastel Chalkboard & 3D Tunnel',
    arabicLabel: 'سبورة باستيل ونفق مثلثات 3D',
    category: 'retro',
    usesWebGL: false,
  },
  {
    id: 'alien_crt',
    name: 'Alien CRT, ASCII & Plasma',
    arabicLabel: 'بث فضائي CRT وكوكب بلازما',
    category: 'experimental',
    usesWebGL: false,
  },
] as const;

const LAZY_STYLE_LOADERS: Record<StyleId, () => Promise<StyleRendererPlugin>> = {
  webgl: () => Promise.resolve(webglStylePlugin),
  svg: () => import('./modes/svg').then((m) => m.svgStylePlugin),
  organic: () => import('./modes/organic').then((m) => m.organicStylePlugin),
  crystal: () => import('./modes/crystal').then((m) => m.crystalStylePlugin),
  ethereal: () => import('./modes/ethereal').then((m) => m.etherealStylePlugin),
  old: () => import('./modes/old').then((m) => m.oldStylePlugin),
  whip: () => import('./modes/whip').then((m) => m.whipStylePlugin),
  crayon: () => import('./modes/crayon').then((m) => m.crayonStylePlugin),
  kinescope: () => import('./modes/kinescope').then((m) => m.kinescopeStylePlugin),
  chrome80: () => import('./modes/chrome80').then((m) => m.chrome80StylePlugin),
  holo3d: () => import('./modes/holo3d').then((m) => m.holo3dStylePlugin),
  botanical: () => import('./modes/botanical').then((m) => m.botanicalStylePlugin),
  noir_rays: () => import('./modes/noirRays').then((m) => m.noirRaysStylePlugin),
  void_shatter: () => import('./modes/voidShatter').then((m) => m.voidShatterStylePlugin),
  nebula_pts: () => import('./modes/nebulaPts').then((m) => m.nebulaPtsStylePlugin),
  cli_lowpoly: () => import('./modes/cliLowpoly').then((m) => m.cliLowpolyStylePlugin),
  chalk_tunnel: () => import('./modes/chalkTunnel').then((m) => m.chalkTunnelStylePlugin),
  alien_crt: () => import('./modes/alienCrt').then((m) => m.alienCrtStylePlugin),
};

const pendingLoads = new Map<StyleId, Promise<StyleRendererPlugin>>();
let defaultRegistered = false;

export function ensureDefaultStyleRegistered(): void {
  if (defaultRegistered) return;
  registerStyle(webglStylePlugin);
  defaultRegistered = true;
}

export function ensureStyleLoaded(id: StyleId): Promise<StyleRendererPlugin> {
  ensureDefaultStyleRegistered();
  const existing = getStyle(id);
  if (existing) {
    return Promise.resolve(existing);
  }
  const inFlight = pendingLoads.get(id);
  if (inFlight) {
    return inFlight;
  }
  const loader = LAZY_STYLE_LOADERS[id];
  const promise = loader()
    .then((plugin) => {
      registerStyle(plugin);
      return plugin;
    })
    .finally(() => {
      pendingLoads.delete(id);
    });
  pendingLoads.set(id, promise);
  return promise;
}

export function ensureAllStylesRegistered(): void {
  ensureDefaultStyleRegistered();
}
