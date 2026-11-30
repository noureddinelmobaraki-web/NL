/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Curated 64+ crisp vector SVG icon registry (24x24 viewBox) used identically across
 * interactive canvas rendering, SVG export, and high-res offscreen Canvas/PDF export.
 */

export interface VectorIconPrimitive {
  tag: 'path' | 'circle' | 'rect' | 'line' | 'polygon' | 'polyline';
  attrs: Record<string, string | number>;
}

export interface DesignVectorIcon {
  name: string;
  label: string;
  category: 'general' | 'business' | 'media' | 'arrows' | 'shapes' | 'social';
  primitives: VectorIconPrimitive[];
}

const p = (d: string, extra?: Record<string, string | number>): VectorIconPrimitive => ({
  tag: 'path',
  attrs: { d, ...extra },
});
const c = (cx: number, cy: number, r: number): VectorIconPrimitive => ({
  tag: 'circle',
  attrs: { cx, cy, r },
});
const r = (
  x: number,
  y: number,
  width: number,
  height: number,
  rx = 2,
): VectorIconPrimitive => ({
  tag: 'rect',
  attrs: { x, y, width, height, rx },
});
const l = (x1: number, y1: number, x2: number, y2: number): VectorIconPrimitive => ({
  tag: 'line',
  attrs: { x1, y1, x2, y2 },
});
const poly = (points: string): VectorIconPrimitive => ({
  tag: 'polygon',
  attrs: { points },
});

export const DESIGN_VECTOR_ICONS: DesignVectorIcon[] = [
  // General & UI
  { name: 'spark', label: 'Spark', category: 'general', primitives: [p('M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4Z')] },
  { name: 'star', label: 'Star', category: 'general', primitives: [poly('12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2')] },
  { name: 'heart', label: 'Heart', category: 'general', primitives: [p('M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z')] },
  { name: 'bolt', label: 'Bolt', category: 'general', primitives: [p('M13 2L3 14h9l-1 8 10-12h-9l1-8z')] },
  { name: 'flame', label: 'Flame', category: 'general', primitives: [p('M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z')] },
  { name: 'crown', label: 'Crown', category: 'general', primitives: [p('M2 4l3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14')] },
  { name: 'check', label: 'Check', category: 'general', primitives: [p('M20 6L9 17l-5-5')] },
  { name: 'check-circle', label: 'Verified', category: 'general', primitives: [c(12, 12, 10), p('M9 12l2 2 4-4')] },
  { name: 'shield', label: 'Shield', category: 'general', primitives: [p('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z')] },
  { name: 'compass', label: 'Compass', category: 'general', primitives: [c(12, 12, 10), poly('16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76')] },
  { name: 'sun', label: 'Sun', category: 'general', primitives: [c(12, 12, 4), l(12, 2, 12, 4), l(12, 20, 12, 22), l(4.93, 4.93, 6.34, 6.34), l(17.66, 17.66, 19.07, 19.07), l(2, 12, 4, 12), l(20, 12, 22, 12), l(6.34, 17.66, 4.93, 19.07), l(19.07, 4.93, 17.66, 6.34)] },
  { name: 'moon', label: 'Moon', category: 'general', primitives: [p('M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z')] },
  { name: 'eye', label: 'Eye', category: 'general', primitives: [p('M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z'), c(12, 12, 3)] },
  { name: 'lock', label: 'Lock', category: 'general', primitives: [r(3, 11, 18, 11, 2), p('M7 11V7a5 5 0 0 1 10 0v4')] },
  { name: 'key', label: 'Key', category: 'general', primitives: [c(7.5, 15.5, 4.5), p('M21 2l-9.6 9.6M15.5 7.5l3 3L22 7l-3-3')] },
  { name: 'bookmark', label: 'Bookmark', category: 'general', primitives: [p('M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z')] },

  // Business & CV
  { name: 'briefcase', label: 'Briefcase', category: 'business', primitives: [r(2, 7, 20, 14, 2), p('M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16')] },
  { name: 'graduation', label: 'Education', category: 'business', primitives: [p('M22 10v6M2 10l10-5 10 5-10 5z'), p('M6 12v5c3 3 9 3 12 0v-5')] },
  { name: 'award', label: 'Award', category: 'business', primitives: [c(12, 8, 6), p('M15.477 12.89L17 22l-5-3-5 3 1.523-9.11')] },
  { name: 'user', label: 'Profile', category: 'business', primitives: [p('M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2'), c(12, 7, 4)] },
  { name: 'users', label: 'Team', category: 'business', primitives: [p('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'), c(9, 7, 4), p('M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75')] },
  { name: 'phone', label: 'Phone', category: 'business', primitives: [p('M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z')] },
  { name: 'mail', label: 'Email', category: 'business', primitives: [r(2, 4, 20, 16, 2), p('M22 7l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7')] },
  { name: 'map-pin', label: 'Location', category: 'business', primitives: [p('M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'), c(12, 10, 3)] },
  { name: 'globe', label: 'Website', category: 'business', primitives: [c(12, 12, 10), p('M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20')] },
  { name: 'calendar', label: 'Calendar', category: 'business', primitives: [r(3, 4, 18, 18, 2), l(16, 2, 16, 6), l(8, 2, 8, 6), l(3, 10, 21, 10)] },
  { name: 'clock', label: 'Clock', category: 'business', primitives: [c(12, 12, 10), p('M12 6v6l4 2')] },
  { name: 'chart-bar', label: 'Analytics', category: 'business', primitives: [l(12, 20, 12, 10), l(18, 20, 18, 4), l(6, 20, 6, 16)] },
  { name: 'trending-up', label: 'Growth', category: 'business', primitives: [p('M22 7l-8.5 8.5-5-5L2 17'), p('M16 7h6v6')] },
  { name: 'target', label: 'Target', category: 'business', primitives: [c(12, 12, 10), c(12, 12, 6), c(12, 12, 2)] },
  { name: 'layers', label: 'Layers', category: 'business', primitives: [poly('12 2 2 7 12 12 22 7 12 2'), p('M2 17l10 5 10-5M2 12l10 5 10-5')] },
  { name: 'code', label: 'Code', category: 'business', primitives: [p('M16 18l6-6-6-6M8 6l-6 6 6 6')] },
  { name: 'cpu', label: 'Tech', category: 'business', primitives: [r(4, 4, 16, 16, 2), r(9, 9, 6, 6, 1), l(9, 1, 9, 4), l(15, 1, 15, 4), l(9, 20, 9, 23), l(15, 20, 15, 23), l(20, 9, 23, 9), l(20, 14, 23, 14), l(1, 9, 4, 9), l(1, 14, 4, 14)] },
  { name: 'rocket', label: 'Launch', category: 'business', primitives: [p('M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z'), p('M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z')] },

  // Media & Creative
  { name: 'play', label: 'Play', category: 'media', primitives: [poly('6 3 20 12 6 21 6 3')] },
  { name: 'music', label: 'Music', category: 'media', primitives: [p('M9 18V5l12-2v13'), c(6, 18, 3), c(18, 16, 3)] },
  { name: 'disc', label: 'Vinyl', category: 'media', primitives: [c(12, 12, 10), c(12, 12, 3)] },
  { name: 'headphones', label: 'Audio', category: 'media', primitives: [p('M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3')] },
  { name: 'mic', label: 'Podcast', category: 'media', primitives: [r(9, 2, 6, 11, 3), p('M19 10v2a7 7 0 0 1-14 0v-2M12 19v3')] },
  { name: 'camera', label: 'Camera', category: 'media', primitives: [p('M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z'), c(12, 13, 3)] },
  { name: 'film', label: 'Cinema', category: 'media', primitives: [r(2, 2, 20, 20, 2), l(7, 2, 7, 22), l(17, 2, 17, 22), l(2, 12, 22, 12), l(2, 7, 7, 7), l(2, 17, 7, 17), l(17, 17, 22, 17), l(17, 7, 22, 7)] },
  { name: 'palette', label: 'Design', category: 'media', primitives: [c(13.5, 6.5, 0.5), c(17.5, 10.5, 0.5), c(8.5, 7.5, 0.5), c(6.5, 12.5, 0.5), p('M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z')] },
  { name: 'pen-tool', label: 'Vector', category: 'media', primitives: [p('M12 19l7-7 3 3-7 7-3-3z'), p('M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5zM2 2l7.586 7.586'), c(11, 11, 2)] },
  { name: 'volume', label: 'Sound', category: 'media', primitives: [poly('11 5 6 9 2 9 2 15 6 15 11 19 11 5'), p('M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14')] },
  { name: 'book', label: 'Book', category: 'media', primitives: [p('M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20')] },

  // Arrows & Pointers
  { name: 'arrow-right', label: 'Arrow R', category: 'arrows', primitives: [l(5, 12, 19, 12), p('M12 5l7 7-7 7')] },
  { name: 'arrow-left', label: 'Arrow L', category: 'arrows', primitives: [l(19, 12, 5, 12), p('M12 19l-7-7 7-7')] },
  { name: 'arrow-up', label: 'Arrow Up', category: 'arrows', primitives: [l(12, 19, 12, 5), p('M5 12l7-7 7 7')] },
  { name: 'arrow-up-right', label: 'Link Arrow', category: 'arrows', primitives: [l(7, 17, 17, 7), p('M7 7h10v10')] },
  { name: 'chevron-right', label: 'Chevron', category: 'arrows', primitives: [p('M9 18l6-6-6-6')] },
  { name: 'refresh', label: 'Loop', category: 'arrows', primitives: [p('M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8'), p('M3 3v5h5M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16M16 16h5v5')] },

  // Geometric & Badges
  { name: 'hexagon', label: 'Hexagon', category: 'shapes', primitives: [p('M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z')] },
  { name: 'diamond', label: 'Diamond', category: 'shapes', primitives: [poly('12 2 22 12 12 22 2 12 12 2')] },
  { name: 'grid', label: 'Grid', category: 'shapes', primitives: [r(3, 3, 7, 7, 1), r(14, 3, 7, 7, 1), r(14, 14, 7, 7, 1), r(3, 14, 7, 7, 1)] },
  { name: 'crosshair', label: 'Focus', category: 'shapes', primitives: [c(12, 12, 10), l(22, 12, 18, 12), l(6, 12, 2, 12), l(12, 6, 12, 2), l(12, 22, 12, 18)] },
  { name: 'infinity', label: 'Infinity', category: 'shapes', primitives: [p('M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z')] },
  { name: 'hash', label: 'Hashtag', category: 'shapes', primitives: [l(4, 9, 20, 9), l(4, 15, 20, 15), l(10, 3, 8, 21), l(16, 3, 14, 21)] },

  // Social & Communication
  { name: 'message', label: 'Chat', category: 'social', primitives: [p('M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z')] },
  { name: 'quote', label: 'Quote', category: 'social', primitives: [p('M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1zM15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z')] },
  { name: 'share', label: 'Share', category: 'social', primitives: [c(18, 5, 3), c(6, 12, 3), c(18, 19, 3), l(8.59, 13.51, 15.42, 17.49), l(15.41, 6.51, 8.59, 10.49)] },
  { name: 'send', label: 'Send', category: 'social', primitives: [l(22, 2, 11, 13), poly('22 2 15 22 11 13 2 9 22 2')] },
  { name: 'thumbs-up', label: 'Like', category: 'social', primitives: [p('M7 10v12M15 5.88L14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z')] },
  { name: 'bell', label: 'Bell', category: 'social', primitives: [p('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0')] },
  { name: 'qr', label: 'QR Code', category: 'social', primitives: [r(3, 3, 7, 7, 1), r(14, 3, 7, 7, 1), r(3, 14, 7, 7, 1), p('M14 14h3v3h-3zM17 17h4v4h-4zM14 21h1')] },
  { name: 'link', label: 'Link', category: 'social', primitives: [p('M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'), p('M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71')] },
];

export const DESIGN_ICON_MAP: Record<string, DesignVectorIcon> = Object.fromEntries(
  DESIGN_VECTOR_ICONS.map((icon) => [icon.name, icon]),
);

export function buildVectorIconSvgMarkup(
  iconName: string,
  color: string,
  strokeWidth = 2,
  size = 24,
): string {
  const def = DESIGN_ICON_MAP[iconName] ?? DESIGN_ICON_MAP.spark;
  const body = def.primitives
    .map((prim) => {
      const attrs = Object.entries(prim.attrs)
        .map(([k, v]) => `${k}="${String(v).replace(/"/g, '&quot;')}"`)
        .join(' ');
      return `<${prim.tag} ${attrs} />`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
