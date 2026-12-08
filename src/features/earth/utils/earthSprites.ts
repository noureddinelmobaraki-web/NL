/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Phase 8 — Pseudo-3D Instanced Aircraft Sprites & Shared Offscreen Icon Factory.
 * Pre-renders every high-count layer icon ONCE into 128x128 offscreen canvases
 * (+ lazy cached PNG Data URLs for Cesium billboards) for locked 60 FPS stamping.
 */

export type EarthSpriteKey =
  | 'commercialJetSprite'
  | 'militaryJetSprite'
  | 'webcamSprite'
  | 'youtubeWebcamSprite'
  | 'tvCountrySprite'
  | 'radioSprite'
  | 'satelliteSprite'
  | 'issSprite'
  | 'quakeSprite'
  | 'quakeMajorSprite'
  | 'chokepointSprite'
  | 'disasterSprite'
  | 'launchSprite'
  | 'userBeaconSprite';

export type EarthSpriteMap = Record<EarthSpriteKey, HTMLCanvasElement>;

const SPRITE_SIZE = 128;

function makeCanvas(size = SPRITE_SIZE): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  return [c, ctx];
}

/**
 * Pseudo-3D sculpted aircraft sprite pointing UP (heading = 0° North).
 * Features offset altitude drop-shadow, top-left metallic specular highlight,
 * darker shaded underside, swept wings with winglets, twin under-wing nacelles,
 * horizontal/vertical stabilizers, and glossy dark cockpit windshield glint.
 */
function buildAircraftSprite(variant: 'commercial' | 'military'): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  const isMil = variant === 'military';
  const topHighlight = isMil ? '#fef08a' : '#f0f9ff';
  const midBody = isMil ? '#f59e0b' : '#7dd3fc';
  const darkShade = isMil ? '#92400e' : '#0369a1';
  const wingLight = isMil ? '#fde047' : '#e0f2fe';
  const wingDark = isMil ? '#b45309' : '#0284c7';
  const glowColor = isMil ? 'rgba(245, 158, 11, 0.38)' : 'rgba(56, 189, 248, 0.35)';

  ctx.save();
  ctx.translate(64, 64);

  // Subtle ambient rim glow behind jet
  const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 54);
  aura.addColorStop(0, glowColor);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.fill();

  const traceAirframe = () => {
    ctx.beginPath();
    // Nose tip
    ctx.moveTo(0, -48);
    // Right nose curve to wing root
    ctx.bezierCurveTo(6.5, -42, 7.5, -26, 7.5, -14);
    // Right swept main wing + winglet
    ctx.lineTo(48, 10);
    ctx.lineTo(50, 14);
    ctx.lineTo(45, 19);
    ctx.lineTo(10, 8);
    // Right rear fuselage
    ctx.lineTo(6.5, 29);
    // Right horizontal tail stabilizer
    ctx.lineTo(22, 41);
    ctx.lineTo(20, 46);
    ctx.lineTo(5, 39);
    // Tail cone
    ctx.lineTo(0, 46);
    // Left horizontal tail stabilizer
    ctx.lineTo(-5, 39);
    ctx.lineTo(-20, 46);
    ctx.lineTo(-22, 41);
    ctx.lineTo(-6.5, 29);
    // Left swept main wing + winglet
    ctx.lineTo(-10, 8);
    ctx.lineTo(-45, 19);
    ctx.lineTo(-50, 14);
    ctx.lineTo(-48, 10);
    // Left wing root to nose
    ctx.lineTo(-7.5, -14);
    ctx.bezierCurveTo(-7.5, -26, -6.5, -42, 0, -48);
    ctx.closePath();
  };

  // 1. Offset altitude drop-shadow (pseudo-3D elevation illusion)
  ctx.save();
  ctx.translate(5.5, 7.5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.filter = 'blur(2.5px)';
  traceAirframe();
  ctx.fill();
  ctx.restore();

  // 2. Twin under-wing engine nacelles
  ctx.save();
  for (const side of [-1, 1]) {
    const ex = side * 21;
    const ey = 0;
    const engGrad = ctx.createLinearGradient(ex - 4, ey - 10, ex + 4, ey + 10);
    engGrad.addColorStop(0, topHighlight);
    engGrad.addColorStop(0.55, midBody);
    engGrad.addColorStop(1, darkShade);
    ctx.fillStyle = engGrad;
    ctx.beginPath();
    ctx.roundRect(ex - 3.6, ey - 8.5, 7.2, 16, 3.2);
    ctx.fill();
    // Engine intake dark lip
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(ex, ey - 8.2, 3.1, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Swept wings base gradient (lit from top-left, shaded bottom-right)
  const wingGrad = ctx.createLinearGradient(-46, -24, 46, 34);
  wingGrad.addColorStop(0, wingLight);
  wingGrad.addColorStop(0.48, midBody);
  wingGrad.addColorStop(1, wingDark);
  ctx.fillStyle = wingGrad;
  traceAirframe();
  ctx.fill();

  // Wing leading-edge specular highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-7.5, -14);
  ctx.lineTo(-47.5, 10);
  ctx.moveTo(7.5, -14);
  ctx.lineTo(47.5, 10);
  ctx.stroke();

  // Winglet accent tips
  ctx.fillStyle = isMil ? '#f97316' : '#38bdf8';
  ctx.beginPath();
  ctx.arc(-48, 13.5, 2.3, 0, Math.PI * 2);
  ctx.arc(48, 13.5, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // 4. Sculpted cylindrical metallic fuselage overlay
  const fuseGrad = ctx.createLinearGradient(-8, 0, 8, 0);
  fuseGrad.addColorStop(0, topHighlight);
  fuseGrad.addColorStop(0.35, '#ffffff');
  fuseGrad.addColorStop(0.68, midBody);
  fuseGrad.addColorStop(1, darkShade);
  ctx.fillStyle = fuseGrad;
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.bezierCurveTo(7.2, -38, 7.6, -18, 7.2, 16);
  ctx.bezierCurveTo(6.5, 34, 3.2, 42, 0, 46);
  ctx.bezierCurveTo(-3.2, 42, -6.5, 34, -7.2, 16);
  ctx.bezierCurveTo(-7.6, -18, -7.2, -38, 0, -48);
  ctx.closePath();
  ctx.fill();

  // 5. Glossy dark cockpit windshield + glint
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.moveTo(0, -37.5);
  ctx.quadraticCurveTo(4.6, -34, 4.3, -29.5);
  ctx.quadraticCurveTo(0, -31.8, -4.3, -29.5);
  ctx.quadraticCurveTo(-4.6, -34, 0, -37.5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-2.4, -33.6);
  ctx.quadraticCurveTo(0, -35.8, 2.1, -33.9);
  ctx.stroke();

  // 6. Vertical tail fin ridge (3D dorsal spine)
  const finGrad = ctx.createLinearGradient(-2, 22, 2, 45);
  finGrad.addColorStop(0, topHighlight);
  finGrad.addColorStop(1, darkShade);
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.roundRect(-1.7, 23, 3.4, 21, 1.5);
  ctx.fill();

  // Crisp silhouette edge
  ctx.strokeStyle = isMil ? 'rgba(120, 53, 15, 0.7)' : 'rgba(12, 74, 110, 0.65)';
  ctx.lineWidth = 1.25;
  traceAirframe();
  ctx.stroke();

  ctx.restore();
  return canvas;
}

function drawBadgeBase(
  ctx: CanvasRenderingContext2D,
  outerGlow: string,
  gradTop: string,
  gradBottom: string,
  ringStroke: string,
  radius = 36,
) {
  ctx.save();
  ctx.translate(64, 64);

  // Outer glow halo
  const halo = ctx.createRadialGradient(0, 0, radius * 0.5, 0, 0, 60);
  halo.addColorStop(0, outerGlow);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 60, 0, Math.PI * 2);
  ctx.fill();

  // Drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.arc(2.5, 4, radius, 0, Math.PI * 2);
  ctx.fill();

  // Disc fill
  const bg = ctx.createLinearGradient(-radius, -radius, radius, radius);
  bg.addColorStop(0, gradTop);
  bg.addColorStop(1, gradBottom);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Crisp rim
  ctx.strokeStyle = ringStroke;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Subtle top specular highlight arc
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 3, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.stroke();

  ctx.restore();
}

function buildWebcamSprite(isYoutube: boolean): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  if (isYoutube) {
    drawBadgeBase(ctx, 'rgba(239, 68, 68, 0.55)', '#ef4444', '#991b1b', '#fecaca', 38);
  } else {
    drawBadgeBase(ctx, 'rgba(56, 189, 248, 0.45)', '#0ea5e9', '#0369a1', '#e0f2fe', 35);
  }

  ctx.save();
  ctx.translate(64, 64);
  ctx.fillStyle = '#ffffff';
  // Camera body
  ctx.beginPath();
  ctx.roundRect(-18, -12, 26, 24, 5);
  ctx.fill();
  // Camera lens cone
  ctx.beginPath();
  ctx.moveTo(9, -6);
  ctx.lineTo(20, -12);
  ctx.lineTo(20, 12);
  ctx.lineTo(9, 6);
  ctx.closePath();
  ctx.fill();

  if (isYoutube) {
    // Red play triangle inside white body + live dot
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.lineTo(2, 0);
    ctx.lineTo(-9, 6);
    ctx.closePath();
    ctx.fill();

    // Small LIVE pill at top
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.roundRect(-20, -45, 40, 16, 6);
    ctx.fill();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE', 0, -37);
  } else {
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.arc(-5, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return canvas;
}

function buildTvCountrySprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  drawBadgeBase(ctx, 'rgba(244, 63, 94, 0.5)', '#f43f5e', '#b45309', '#fde68a', 37);

  ctx.save();
  ctx.translate(64, 64);
  // Antenna
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, -12);
  ctx.lineTo(-15, -22);
  ctx.moveTo(8, -12);
  ctx.lineTo(15, -22);
  ctx.stroke();
  // TV bezel
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-20, -12, 40, 27, 6);
  ctx.fill();
  // Screen
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.roundRect(-15, -8, 25, 19, 3);
  ctx.fill();
  // Live red indicator dot
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(14.5, -4, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(14.5, 4, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return canvas;
}

function buildRadioSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  drawBadgeBase(ctx, 'rgba(168, 85, 247, 0.48)', '#a855f7', '#581c87', '#e9d5ff', 34);

  ctx.save();
  ctx.translate(64, 64);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  // Center tower dot
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 2, 5, 0, Math.PI * 2);
  ctx.fill();
  // Stem
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(0, 18);
  ctx.moveTo(-7, 18);
  ctx.lineTo(7, 18);
  ctx.stroke();
  // Radio wave arcs
  for (const r of [12, 20]) {
    ctx.beginPath();
    ctx.arc(0, 2, r, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 2, r, -Math.PI * 1.15, -Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 2, r, -Math.PI * 0.15, Math.PI * 0.15);
    ctx.stroke();
  }
  ctx.restore();
  return canvas;
}

function buildSatelliteSprite(isIss: boolean): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  if (isIss) {
    drawBadgeBase(ctx, 'rgba(250, 204, 21, 0.55)', '#f59e0b', '#78350f', '#fef08a', 36);
  } else {
    drawBadgeBase(ctx, 'rgba(56, 189, 248, 0.45)', '#0284c7', '#1e3a8a', '#bae6fd', 32);
  }

  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-Math.PI / 5);
  // Solar panels
  ctx.fillStyle = isIss ? '#fef08a' : '#7dd3fc';
  ctx.fillRect(-26, -7, 16, 14);
  ctx.fillRect(10, -7, 16, 14);
  // Panel grid lines
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-26, -7, 16, 14);
  ctx.strokeRect(10, -7, 16, 14);
  // Central bus
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-8, -10, 16, 20, 3);
  ctx.fill();
  ctx.restore();
  return canvas;
}

function buildQuakeSprite(isMajor: boolean): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);
  const baseColor = isMajor ? '#ef4444' : '#f59e0b';
  const glowColor = isMajor ? 'rgba(239,68,68,0.5)' : 'rgba(245,158,11,0.45)';

  // Concentric seismic ripples
  for (const [r, alpha] of [
    [52, 0.22],
    [38, 0.42],
    [25, 0.65],
  ] as const) {
    ctx.strokeStyle = isMajor ? `rgba(248,113,113,${alpha})` : `rgba(251,191,36,${alpha})`;
    ctx.lineWidth = isMajor ? 4 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, baseColor);
  grad.addColorStop(1, glowColor);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return canvas;
}

function buildChokepointSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  drawBadgeBase(ctx, 'rgba(20, 184, 166, 0.45)', '#14b8a6', '#115e59', '#99f6e4', 34);
  ctx.save();
  ctx.translate(64, 64);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Anchor icon
  ctx.beginPath();
  ctx.arc(0, -14, 5, 0, Math.PI * 2);
  ctx.moveTo(0, -9);
  ctx.lineTo(0, 18);
  ctx.moveTo(-10, -2);
  ctx.lineTo(10, -2);
  ctx.moveTo(-16, 8);
  ctx.quadraticCurveTo(-12, 20, 0, 18);
  ctx.quadraticCurveTo(12, 20, 16, 8);
  ctx.stroke();
  ctx.restore();
  return canvas;
}

function buildDisasterSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  drawBadgeBase(ctx, 'rgba(249, 115, 22, 0.5)', '#f97316', '#9a3412', '#fed7aa', 35);
  ctx.save();
  ctx.translate(64, 64);
  // Flame silhouette
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.bezierCurveTo(16, -6, 18, 12, 0, 20);
  ctx.bezierCurveTo(-18, 12, -16, -6, 0, -20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fb923c';
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.bezierCurveTo(7, 4, 7, 12, 0, 16);
  ctx.bezierCurveTo(-7, 12, -7, 4, 0, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return canvas;
}

function buildLaunchSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  drawBadgeBase(ctx, 'rgba(52, 211, 153, 0.5)', '#10b981', '#065f46', '#a7f3d0', 35);
  ctx.save();
  ctx.translate(64, 64);
  ctx.fillStyle = '#ffffff';
  // Rocket body
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.quadraticCurveTo(10, -8, 8, 10);
  ctx.lineTo(-8, 10);
  ctx.quadraticCurveTo(-10, -8, 0, -22);
  ctx.closePath();
  ctx.fill();
  // Fins
  ctx.beginPath();
  ctx.moveTo(-8, 4);
  ctx.lineTo(-16, 14);
  ctx.lineTo(-7, 12);
  ctx.moveTo(8, 4);
  ctx.lineTo(16, 14);
  ctx.lineTo(7, 12);
  ctx.fill();
  // Exhaust flame
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(-4, 12);
  ctx.lineTo(0, 22);
  ctx.lineTo(4, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return canvas;
}

function buildUserBeaconSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  // Outer radar glow
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 58);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.65)');
  glow.addColorStop(0.55, 'rgba(250, 204, 21, 0.25)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();

  // Outer gold/cyan ring
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.stroke();

  // 3D diamond core
  const dGrad = ctx.createLinearGradient(-20, -24, 20, 24);
  dGrad.addColorStop(0, '#ffffff');
  dGrad.addColorStop(0.35, '#38bdf8');
  dGrad.addColorStop(0.75, '#0284c7');
  dGrad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = dGrad;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(20, 0);
  ctx.lineTo(0, 26);
  ctx.lineTo(-20, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Inner bright specular core
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -4, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

let cachedSprites: EarthSpriteMap | null = null;
const cachedDataUrls = new Map<EarthSpriteKey, string>();

export function getEarthSprites(): EarthSpriteMap {
  if (cachedSprites) return cachedSprites;
  cachedSprites = {
    commercialJetSprite: buildAircraftSprite('commercial'),
    militaryJetSprite: buildAircraftSprite('military'),
    webcamSprite: buildWebcamSprite(false),
    youtubeWebcamSprite: buildWebcamSprite(true),
    tvCountrySprite: buildTvCountrySprite(),
    radioSprite: buildRadioSprite(),
    satelliteSprite: buildSatelliteSprite(false),
    issSprite: buildSatelliteSprite(true),
    quakeSprite: buildQuakeSprite(false),
    quakeMajorSprite: buildQuakeSprite(true),
    chokepointSprite: buildChokepointSprite(),
    disasterSprite: buildDisasterSprite(),
    launchSprite: buildLaunchSprite(),
    userBeaconSprite: buildUserBeaconSprite(),
  };
  return cachedSprites;
}

export function getEarthSpriteDataUrl(key: EarthSpriteKey): string {
  const existing = cachedDataUrls.get(key);
  if (existing) return existing;
  const sprites = getEarthSprites();
  const url = sprites[key].toDataURL('image/png');
  cachedDataUrls.set(key, url);
  return url;
}
