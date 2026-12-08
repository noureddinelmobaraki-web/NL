/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bespoke Pseudo-3D Pro Icon Factory for «عين الإله» (MapLibre + Cesium).
 * Pre-renders every layer icon ONCE into crisp 128x128 offscreen canvases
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

function drawSoftAura(
  ctx: CanvasRenderingContext2D,
  innerColor: string,
  radius = 56,
  midColor?: string,
): void {
  const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, radius);
  aura.addColorStop(0, innerColor);
  if (midColor) {
    aura.addColorStop(0.55, midColor);
  }
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 1. Commercial Jetliner (`commercialJetSprite`)
 * Metallic pearl-silver & ice-cyan (#f8fafc -> #7dd3fc -> #0284c7) swept-wing airliner
 * pointing UP (heading = 0° North) with cylindrical specular fuselage, winglets,
 * dual under-wing engine nacelles, horizontal/vertical stabilizers, cockpit glint,
 * and soft offset drop shadow.
 */
function buildCommercialJetSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  drawSoftAura(ctx, 'rgba(56, 189, 248, 0.34)', 56, 'rgba(2, 132, 199, 0.12)');

  const traceAirframe = () => {
    ctx.beginPath();
    // Tapered aerodynamic nose
    ctx.moveTo(0, -50);
    ctx.bezierCurveTo(6.2, -43, 7.6, -28, 7.6, -15);
    // Right swept main wing + upturned winglet
    ctx.lineTo(49, 10);
    ctx.lineTo(52, 14.5);
    ctx.lineTo(47, 19.5);
    ctx.lineTo(11, 8.5);
    // Right rear fuselage
    ctx.lineTo(6.6, 30);
    // Right horizontal tail stabilizer
    ctx.lineTo(23, 42);
    ctx.lineTo(20.5, 47);
    ctx.lineTo(5.2, 40);
    // Tail cone
    ctx.lineTo(0, 47.5);
    // Left horizontal tail stabilizer
    ctx.lineTo(-5.2, 40);
    ctx.lineTo(-20.5, 47);
    ctx.lineTo(-23, 42);
    ctx.lineTo(-6.6, 30);
    // Left swept main wing + upturned winglet
    ctx.lineTo(-11, 8.5);
    ctx.lineTo(-47, 19.5);
    ctx.lineTo(-52, 14.5);
    ctx.lineTo(-49, 10);
    // Left wing root to nose
    ctx.lineTo(-7.6, -15);
    ctx.bezierCurveTo(-7.6, -28, -6.2, -43, 0, -50);
    ctx.closePath();
  };

  // Offset airborne drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.62)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  traceAirframe();
  ctx.fill();
  ctx.restore();

  // Dual under-wing turbofan engine nacelles
  ctx.save();
  for (const side of [-1, 1]) {
    const ex = side * 21.5;
    const ey = 0.5;
    // Subtle engine pylon
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(ex - 1.4, ey - 10, 2.8, 12);

    const engGrad = ctx.createLinearGradient(ex - 4.2, ey, ex + 4.2, ey);
    engGrad.addColorStop(0, '#f8fafc');
    engGrad.addColorStop(0.45, '#7dd3fc');
    engGrad.addColorStop(1, '#0369a1');
    ctx.fillStyle = engGrad;
    ctx.beginPath();
    ctx.roundRect(ex - 4, ey - 9, 8, 17, 3.6);
    ctx.fill();

    // Intake ring & dark fan core
    ctx.fillStyle = '#0c1829';
    ctx.beginPath();
    ctx.ellipse(ex, ey - 8.4, 3.3, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  ctx.restore();

  // Swept wing metallic pearl -> ice-cyan -> deep sky gradient
  const wingGrad = ctx.createLinearGradient(-50, -24, 50, 38);
  wingGrad.addColorStop(0, '#f8fafc');
  wingGrad.addColorStop(0.42, '#bae6fd');
  wingGrad.addColorStop(0.72, '#38bdf8');
  wingGrad.addColorStop(1, '#0284c7');
  ctx.fillStyle = wingGrad;
  traceAirframe();
  ctx.fill();

  // Subtle wing flap panel shading
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.42)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.lineTo(-43, 14.5);
  ctx.moveTo(12, 4);
  ctx.lineTo(43, 14.5);
  ctx.stroke();

  // Leading-edge specular highlight ridge
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-7.6, -15);
  ctx.lineTo(-48.5, 10);
  ctx.moveTo(7.6, -15);
  ctx.lineTo(48.5, 10);
  ctx.stroke();

  // Winglet accent tips
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.moveTo(-48.5, 10);
  ctx.lineTo(-52.5, 14.5);
  ctx.lineTo(-47, 19.5);
  ctx.lineTo(-44.5, 14);
  ctx.closePath();
  ctx.moveTo(48.5, 10);
  ctx.lineTo(52.5, 14.5);
  ctx.lineTo(47, 19.5);
  ctx.lineTo(44.5, 14);
  ctx.closePath();
  ctx.fill();

  // Tapered cylindrical metallic fuselage with top-left specular ridge
  const fuseGrad = ctx.createLinearGradient(-8, 0, 8, 0);
  fuseGrad.addColorStop(0, '#e0f2fe');
  fuseGrad.addColorStop(0.28, '#ffffff');
  fuseGrad.addColorStop(0.62, '#7dd3fc');
  fuseGrad.addColorStop(1, '#0284c7');
  ctx.fillStyle = fuseGrad;
  ctx.beginPath();
  ctx.moveTo(0, -50);
  ctx.bezierCurveTo(7.4, -40, 7.8, -18, 7.2, 17);
  ctx.bezierCurveTo(6.4, 34, 3.2, 43, 0, 47.5);
  ctx.bezierCurveTo(-3.2, 43, -6.4, 34, -7.2, 17);
  ctx.bezierCurveTo(-7.8, -18, -7.4, -40, 0, -50);
  ctx.closePath();
  ctx.fill();

  // Top-left pearl specular highlight stripe along fuselage crown
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-1.8, -30);
  ctx.lineTo(-1.5, 26);
  ctx.stroke();

  // Glossy dark cockpit glass + curved glint
  ctx.fillStyle = '#081226';
  ctx.beginPath();
  ctx.moveTo(0, -39.5);
  ctx.quadraticCurveTo(5, -35.8, 4.7, -30.5);
  ctx.quadraticCurveTo(0, -33.2, -4.7, -30.5);
  ctx.quadraticCurveTo(-5, -35.8, 0, -39.5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-2.7, -35);
  ctx.quadraticCurveTo(-0.2, -37.5, 2.2, -35.4);
  ctx.stroke();

  // Vertical tail fin 3D spine
  const finGrad = ctx.createLinearGradient(-2.2, 23, 2.2, 46);
  finGrad.addColorStop(0, '#f8fafc');
  finGrad.addColorStop(0.55, '#38bdf8');
  finGrad.addColorStop(1, '#0369a1');
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.roundRect(-1.9, 24, 3.8, 22, 1.8);
  ctx.fill();

  // Crisp silhouette edge for high-contrast clarity over clouds or dark ocean
  ctx.strokeStyle = 'rgba(7, 45, 76, 0.72)';
  ctx.lineWidth = 1.3;
  traceAirframe();
  ctx.stroke();

  ctx.restore();
  return canvas;
}

/**
 * 2. Military Tactical Fighter (`militaryJetSprite`) — Unmistakably Distinct
 * Sharp stealth delta-wing / twin-tail fighter silhouette in glowing tactical
 * amber-gold (#fef08a -> #f59e0b) with crimson wing-edge stripes (#ef4444),
 * narrow needle nose, chiseled stealth facets, and warm golden afterburner glow.
 */
function buildMilitaryFighterSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 62);

  drawSoftAura(ctx, 'rgba(245, 158, 11, 0.42)', 58, 'rgba(239, 68, 68, 0.14)');

  // Warm golden-orange twin afterburner exhaust glow behind nozzles
  for (const side of [-1, 1]) {
    const nx = side * 5.2;
    const plume = ctx.createRadialGradient(nx, 42, 1.5, nx, 48, 17);
    plume.addColorStop(0, '#ffffff');
    plume.addColorStop(0.28, '#fef08a');
    plume.addColorStop(0.62, 'rgba(249, 115, 22, 0.82)');
    plume.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.ellipse(nx, 46, 5.4, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const traceDeltaSilhouette = () => {
    ctx.beginPath();
    // Sharp needle nose
    ctx.moveTo(0, -52);
    // Forward stealth chine / LERX
    ctx.lineTo(5.5, -34);
    ctx.lineTo(10.5, -20);
    // Sharp swept delta wing
    ctx.lineTo(44, 14);
    ctx.lineTo(42, 23);
    // Notched stealth trailing edge into rear fuselage
    ctx.lineTo(15, 21);
    // Right canted tailplane
    ctx.lineTo(23, 35);
    ctx.lineTo(19, 41);
    ctx.lineTo(9.5, 36);
    // Twin exhaust tail notch
    ctx.lineTo(8.5, 42);
    ctx.lineTo(2.2, 42);
    ctx.lineTo(0, 36);
    ctx.lineTo(-2.2, 42);
    ctx.lineTo(-8.5, 42);
    // Left canted tailplane
    ctx.lineTo(-9.5, 36);
    ctx.lineTo(-19, 41);
    ctx.lineTo(-23, 35);
    ctx.lineTo(-15, 21);
    // Left delta wing
    ctx.lineTo(-42, 23);
    ctx.lineTo(-44, 14);
    ctx.lineTo(-10.5, -20);
    ctx.lineTo(-5.5, -34);
    ctx.closePath();
  };

  // Soft offset drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.7)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
  traceDeltaSilhouette();
  ctx.fill();
  ctx.restore();

  // Base amber-gold stealth body
  const bodyGrad = ctx.createLinearGradient(-44, -30, 44, 38);
  bodyGrad.addColorStop(0, '#fef08a');
  bodyGrad.addColorStop(0.45, '#f59e0b');
  bodyGrad.addColorStop(1, '#92400e');
  ctx.fillStyle = bodyGrad;
  traceDeltaSilhouette();
  ctx.fill();

  // Chiseled left-side stealth highlight facet for dramatic 3D angular depth
  const leftFacetGrad = ctx.createLinearGradient(-44, -20, 2, 28);
  leftFacetGrad.addColorStop(0, '#fef9c3');
  leftFacetGrad.addColorStop(0.55, '#fbbf24');
  leftFacetGrad.addColorStop(1, '#d97706');
  ctx.fillStyle = leftFacetGrad;
  ctx.beginPath();
  ctx.moveTo(0, -52);
  ctx.lineTo(-5.5, -34);
  ctx.lineTo(-10.5, -20);
  ctx.lineTo(-44, 14);
  ctx.lineTo(-42, 23);
  ctx.lineTo(-15, 21);
  ctx.lineTo(0, 36);
  ctx.closePath();
  ctx.fill();

  // Crimson tactical wing-edge stripes (#ef4444) — bold visual signature
  ctx.fillStyle = '#ef4444';
  // Left crimson wing-edge stripe
  ctx.beginPath();
  ctx.moveTo(-25, -5.5);
  ctx.lineTo(-44, 14);
  ctx.lineTo(-42, 23);
  ctx.lineTo(-34.5, 22.4);
  ctx.lineTo(-37.2, 15.2);
  ctx.lineTo(-20.5, -1);
  ctx.closePath();
  ctx.fill();

  // Right crimson wing-edge stripe
  ctx.beginPath();
  ctx.moveTo(25, -5.5);
  ctx.lineTo(44, 14);
  ctx.lineTo(42, 23);
  ctx.lineTo(34.5, 22.4);
  ctx.lineTo(37.2, 15.2);
  ctx.lineTo(20.5, -1);
  ctx.closePath();
  ctx.fill();

  // Twin canted stealth vertical tail fins (distinct twin-tail silhouette!)
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.fillStyle = side < 0 ? '#fef08a' : '#d97706';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(side * 6.5, 16);
    ctx.lineTo(side * 12.5, 36);
    ctx.lineTo(side * 8.2, 37.5);
    ctx.lineTo(side * 4.2, 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Dark metallic stealth intake shoulders
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.moveTo(-7.5, -18);
  ctx.lineTo(-13, -10);
  ctx.lineTo(-9, -8);
  ctx.closePath();
  ctx.moveTo(7.5, -18);
  ctx.lineTo(13, -10);
  ctx.lineTo(9, -8);
  ctx.closePath();
  ctx.fill();

  // Narrow needle-nose radar tip highlight + dorsal spine
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -51);
  ctx.lineTo(0, 32);
  ctx.stroke();

  // Gold-tinted teardrop fighter canopy with bright glint
  const canopyGrad = ctx.createLinearGradient(-4, -33, 4, -14);
  canopyGrad.addColorStop(0, '#0f172a');
  canopyGrad.addColorStop(0.55, '#1e293b');
  canopyGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = canopyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -35);
  ctx.bezierCurveTo(4.2, -30, 4.4, -18, 0, -13);
  ctx.bezierCurveTo(-4.4, -18, -4.2, -30, 0, -35);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-1.8, -29);
  ctx.quadraticCurveTo(-2.4, -23, -1, -18);
  ctx.stroke();

  // Crisp tactical silhouette outline
  ctx.strokeStyle = 'rgba(69, 26, 3, 0.82)';
  ctx.lineWidth = 1.4;
  traceDeltaSilhouette();
  ctx.stroke();

  ctx.restore();
  return canvas;
}

/**
 * 3. Orbital Satellite (`satelliteSprite`)
 * Detailed miniature spacecraft: central hexagonal gold thermal-foil body (#fbbf24 / #b45309),
 * twin wide deep-blue/emerald gridded solar panel wings (#065f46 / #34d399 with cell grid lines),
 * and a white parabolic communication dish.
 */
function buildOrbitalSatelliteSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);
  drawSoftAura(ctx, 'rgba(52, 211, 153, 0.36)', 56, 'rgba(251, 191, 36, 0.14)');

  ctx.rotate(-Math.PI / 6);

  // Soft offset drop shadow for entire spacecraft
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.68)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;

  // Support trusses connecting bus to solar wings
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-48, 0);
  ctx.lineTo(48, 0);
  ctx.stroke();

  // Twin wide deep-blue/emerald gridded solar panel wings
  const drawSolarWing = (x: number, y: number, w: number, h: number) => {
    const panelGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    panelGrad.addColorStop(0, '#0f766e');
    panelGrad.addColorStop(0.45, '#065f46');
    panelGrad.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = panelGrad;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fill();

    // Specular sheen diagonal across panel
    ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 2);
    ctx.lineTo(x + w * 0.65, y + 2);
    ctx.lineTo(x + w * 0.32, y + h - 2);
    ctx.lineTo(x + 2, y + h - 2);
    ctx.closePath();
    ctx.fill();

    // Crisp photovoltaic cell grid lines
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
    ctx.lineWidth = 1;
    const cols = 4;
    for (let c = 1; c < cols; c++) {
      const gx = x + (w / cols) * c;
      ctx.beginPath();
      ctx.moveTo(gx, y + 1);
      ctx.lineTo(gx, y + h - 1);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x + 1, y + h / 2);
    ctx.lineTo(x + w - 1, y + h / 2);
    ctx.stroke();

    // Metallic emerald-bright frame border
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, y, w, h);
  };

  drawSolarWing(-52, -13, 32, 26);
  drawSolarWing(20, -13, 32, 26);

  // White parabolic communication dish (mounted on bottom-front of bus)
  ctx.save();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(0, 22);
  ctx.stroke();

  const dishGrad = ctx.createRadialGradient(-3, 25, 1, 0, 27, 13);
  dishGrad.addColorStop(0, '#ffffff');
  dishGrad.addColorStop(0.65, '#e2e8f0');
  dishGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = dishGrad;
  ctx.beginPath();
  ctx.arc(0, 26, 12, Math.PI, Math.PI * 2, true);
  ctx.quadraticCurveTo(0, 22, -12, 26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Feed horn needle
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, 28);
  ctx.lineTo(0, 38);
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(0, 38, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Central hexagonal gold thermal-foil (MLI) spacecraft body
  const hexR = 17;
  const traceHex = (r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const hx = Math.cos(a) * r;
      const hy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
  };

  const foilGrad = ctx.createLinearGradient(-hexR, -hexR, hexR, hexR);
  foilGrad.addColorStop(0, '#fef08a');
  foilGrad.addColorStop(0.42, '#fbbf24');
  foilGrad.addColorStop(0.78, '#d97706');
  foilGrad.addColorStop(1, '#92400e');
  ctx.fillStyle = foilGrad;
  traceHex(hexR);
  ctx.fill();

  // Thermal foil facet creases & specular highlight
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-hexR * 0.5, -hexR * 0.7);
  ctx.lineTo(0, 0);
  ctx.lineTo(hexR * 0.65, -hexR * 0.35);
  ctx.moveTo(0, 0);
  ctx.lineTo(-hexR * 0.3, hexR * 0.8);
  ctx.stroke();

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.8;
  traceHex(hexR);
  ctx.stroke();

  // Sensor optical lens port on top of bus
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(-1, -5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
  return canvas;
}

/**
 * 4. International Space Station (`issSprite`)
 * Distinct wide multi-truss golden-emerald orbital station silhouette with
 * 4 paired solar arrays and luminous central core.
 */
function buildIssSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  drawSoftAura(ctx, 'rgba(250, 204, 21, 0.44)', 58, 'rgba(52, 211, 153, 0.18)');
  ctx.rotate(-Math.PI / 10);

  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.72)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;

  // Integrated main structural truss spine
  const trussGrad = ctx.createLinearGradient(-56, -3, 56, 3);
  trussGrad.addColorStop(0, '#94a3b8');
  trussGrad.addColorStop(0.5, '#f8fafc');
  trussGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = trussGrad;
  ctx.fillRect(-54, -2.6, 108, 5.2);

  // 4 paired solar arrays (2 pairs port, 2 pairs starboard -> 8 blankets total)
  const arrayXs = [-46, -30, 30, 46];
  for (const ax of arrayXs) {
    for (const dir of [-1, 1]) {
      const yTop = dir < 0 ? -36 : 7;
      const h = 29;
      const w = 10.5;
      const xLeft = ax - w / 2;

      const arrGrad = ctx.createLinearGradient(xLeft, yTop, xLeft + w, yTop + h);
      arrGrad.addColorStop(0, '#fef08a');
      arrGrad.addColorStop(0.45, '#d97706');
      arrGrad.addColorStop(0.85, '#065f46');
      arrGrad.addColorStop(1, '#047857');
      ctx.fillStyle = arrGrad;
      ctx.beginPath();
      ctx.roundRect(xLeft, yTop, w, h, 2);
      ctx.fill();

      // Solar blanket horizontal ribs
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.6)';
      ctx.lineWidth = 0.85;
      for (let r = 1; r <= 4; r++) {
        const gy = yTop + (h / 5) * r;
        ctx.beginPath();
        ctx.moveTo(xLeft + 1, gy);
        ctx.lineTo(xLeft + w - 1, gy);
        ctx.stroke();
      }

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(xLeft, yTop, w, h);
    }
    // Rotary alpha gimbal joint
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(ax, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Secondary thermal radiator panels near center
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(-17, 5, 5, 16);
  ctx.fillRect(12, 5, 5, 16);

  // Pressurized module cross (vertical spine + lateral labs)
  const modGrad = ctx.createLinearGradient(-10, -20, 10, 20);
  modGrad.addColorStop(0, '#ffffff');
  modGrad.addColorStop(0.5, '#e2e8f0');
  modGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = modGrad;
  ctx.beginPath();
  ctx.roundRect(-5.2, -23, 10.4, 46, 4.5);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-14, -6.5, 28, 13, 4.5);
  ctx.fill();

  // Luminous emerald-gold central core hub
  const coreGlow = ctx.createRadialGradient(0, 0, 1.5, 0, 0, 10);
  coreGlow.addColorStop(0, '#ffffff');
  coreGlow.addColorStop(0.4, '#fef08a');
  coreGlow.addColorStop(0.85, '#10b981');
  coreGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
  return canvas;
}

/**
 * 5. YouTube Live Webcam (`youtubeWebcamSprite`) — Distinct Color & Badge
 * Vibrant crimson-red (#dc2626 / #ef4444) video camera emblem with a crisp white
 * centered play triangle and glowing outer live ring halo.
 */
function buildYoutubeWebcamSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  // Glowing outer crimson live ring halo
  drawSoftAura(ctx, 'rgba(239, 68, 68, 0.58)', 60, 'rgba(220, 38, 38, 0.2)');

  ctx.strokeStyle = 'rgba(252, 165, 165, 0.85)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.stroke();

  // Drop shadow for crimson video camera emblem
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 5;

  // Glossy crimson-red rounded video body
  const bodyGrad = ctx.createLinearGradient(-34, -26, 34, 26);
  bodyGrad.addColorStop(0, '#f87171');
  bodyGrad.addColorStop(0.32, '#ef4444');
  bodyGrad.addColorStop(0.75, '#dc2626');
  bodyGrad.addColorStop(1, '#991b1b');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(-34, -24, 68, 48, 14);
  ctx.fill();

  ctx.strokeStyle = '#fecaca';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  // Top glossy glass specular sheen inside emblem
  const gloss = ctx.createLinearGradient(0, -22, 0, 2);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.roundRect(-30, -21, 60, 20, 10);
  ctx.fill();

  // Crisp white centered play triangle with subtle drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(127, 29, 29, 0.65)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-9, -13);
  ctx.lineTo(15, 0);
  ctx.lineTo(-9, 13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Bright LIVE indicator beacon dot at top-right rim
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.arc(27, -23, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(27, -23, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(25.5, -24.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

/**
 * 6. Public Traffic / Weather Webcam (`webcamSprite`) — Distinct Color & Shape
 * Sleek cyan-teal (#0891b2 / #22d3ee) circular CCTV dome lens icon with
 * multi-coated optical rings and specular glass lens reflection.
 */
function buildPublicWebcamSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  drawSoftAura(ctx, 'rgba(34, 211, 238, 0.44)', 58, 'rgba(8, 145, 178, 0.14)');

  // Outer metallic cyan-teal CCTV dome housing ring
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 5;

  const rimGrad = ctx.createLinearGradient(-36, -36, 36, 36);
  rimGrad.addColorStop(0, '#cffafe');
  rimGrad.addColorStop(0.38, '#22d3ee');
  rimGrad.addColorStop(0.75, '#0891b2');
  rimGrad.addColorStop(1, '#164e63');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Inner dark recessed CCTV dome bezel
  const bezelGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, 30);
  bezelGrad.addColorStop(0, '#0f172a');
  bezelGrad.addColorStop(0.75, '#082f49');
  bezelGrad.addColorStop(1, '#020617');
  ctx.fillStyle = bezelGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();

  // Multi-coated optical lens aperture rings
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.stroke();

  const lensGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, 17);
  lensGrad.addColorStop(0, '#38bdf8');
  lensGrad.addColorStop(0.38, '#0891b2');
  lensGrad.addColorStop(0.72, '#0c4a6e');
  lensGrad.addColorStop(1, '#020617');
  ctx.fillStyle = lensGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
  ctx.fill();

  // Optical iris pupil
  ctx.fillStyle = '#020617';
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Specular glass dome reflections (crescent glare + secondary catchlight)
  ctx.fillStyle = 'rgba(236, 254, 255, 0.85)';
  ctx.beginPath();
  ctx.ellipse(-9.5, -10.5, 8.5, 4.5, -Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(165, 243, 252, 0.72)';
  ctx.beginPath();
  ctx.arc(8.5, 8.5, 3, 0, Math.PI * 2);
  ctx.fill();

  // Top bezel metallic highlight arc
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 35, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();

  ctx.restore();
  return canvas;
}

/**
 * 7. World TV Hub (`tvCountrySprite`)
 * Warm coral-amber (#f97316 / #fb7185) sleek widescreen monitor emblem
 * with dual top broadcast signal arcs.
 */
function buildTvCountrySprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 68);

  drawSoftAura(ctx, 'rgba(249, 115, 22, 0.46)', 58, 'rgba(251, 113, 133, 0.16)');

  // Dual top broadcast signal arcs radiating above monitor
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#fed7aa';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, -20, 14, -Math.PI * 0.78, -Math.PI * 0.22);
  ctx.stroke();

  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -20, 23, -Math.PI * 0.76, -Math.PI * 0.24);
  ctx.stroke();

  // Monitor stand & sleek base
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 5;

  const standGrad = ctx.createLinearGradient(-16, 22, 16, 30);
  standGrad.addColorStop(0, '#fed7aa');
  standGrad.addColorStop(0.5, '#f97316');
  standGrad.addColorStop(1, '#9a3412');
  ctx.fillStyle = standGrad;
  ctx.fillRect(-5, 19, 10, 8);
  ctx.beginPath();
  ctx.roundRect(-18, 25, 36, 5.5, 2.8);
  ctx.fill();

  // Sleek widescreen coral-amber monitor bezel
  const bezelGrad = ctx.createLinearGradient(-36, -24, 36, 22);
  bezelGrad.addColorStop(0, '#fda4af');
  bezelGrad.addColorStop(0.35, '#fb7185');
  bezelGrad.addColorStop(0.7, '#f97316');
  bezelGrad.addColorStop(1, '#c2410c');
  ctx.fillStyle = bezelGrad;
  ctx.beginPath();
  ctx.roundRect(-36, -22, 72, 44, 10);
  ctx.fill();

  ctx.strokeStyle = '#ffedd5';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  // Deep widescreen glass display
  const screenGrad = ctx.createLinearGradient(-30, -16, 30, 16);
  screenGrad.addColorStop(0, '#1e1b4b');
  screenGrad.addColorStop(0.55, '#0f172a');
  screenGrad.addColorStop(1, '#020617');
  ctx.fillStyle = screenGrad;
  ctx.beginPath();
  ctx.roundRect(-29, -15.5, 58, 31, 5.5);
  ctx.fill();

  // Diagonal screen glass sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(-27, -14);
  ctx.lineTo(8, -14);
  ctx.lineTo(-10, 14);
  ctx.lineTo(-27, 14);
  ctx.closePath();
  ctx.fill();

  // Minimal broadcast equalizer / signal graphic inside screen
  ctx.fillStyle = '#fb923c';
  ctx.beginPath();
  ctx.roundRect(-18, -2, 6, 12, 2);
  ctx.roundRect(-9, -8, 6, 18, 2);
  ctx.roundRect(0, -4, 6, 14, 2);
  ctx.roundRect(9, -10, 6, 20, 2);
  ctx.fill();

  // Live indicator dot
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(21.5, -9, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

/**
 * 8. World Radio Station (`radioSprite`)
 * Luminous violet-magenta (#9333ea / #d946ef) broadcast antenna tower
 * radiating concentric signal arcs.
 */
function buildRadioSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  drawSoftAura(ctx, 'rgba(217, 70, 239, 0.48)', 58, 'rgba(147, 51, 234, 0.18)');

  // Dark luminous violet glass badge backdrop for crisp legibility at small zoom
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 5;

  const discGrad = ctx.createLinearGradient(-36, -36, 36, 36);
  discGrad.addColorStop(0, '#c026d3');
  discGrad.addColorStop(0.45, '#9333ea');
  discGrad.addColorStop(1, '#3b0764');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#f0abfc';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.restore();

  // Top specular rim arc
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 34, -Math.PI * 0.84, -Math.PI * 0.16);
  ctx.stroke();

  // Concentric broadcast signal arcs radiating from tower apex (0, -10)
  ctx.lineCap = 'round';
  for (const [r, alpha, lw] of [
    [12, 0.95, 3],
    [21, 0.72, 2.8],
  ] as const) {
    ctx.strokeStyle = `rgba(250, 232, 255, ${alpha})`;
    ctx.lineWidth = lw;
    // Left wave arc
    ctx.beginPath();
    ctx.arc(0, -10, r, Math.PI * 0.78, Math.PI * 1.25);
    ctx.stroke();
    // Right wave arc
    ctx.beginPath();
    ctx.arc(0, -10, r, -Math.PI * 0.25, Math.PI * 0.22);
    ctx.stroke();
  }

  // Tapered lattice broadcast antenna tower
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(-11, 22);
  ctx.moveTo(0, -10);
  ctx.lineTo(11, 22);
  // Cross braces
  ctx.moveTo(-4.5, 4);
  ctx.lineTo(4.5, 4);
  ctx.moveTo(-8, 14);
  ctx.lineTo(8, 14);
  // Base bar
  ctx.moveTo(-14, 22);
  ctx.lineTo(14, 22);
  ctx.stroke();

  // Glowing transmitter beacon orb at apex
  const orbGrad = ctx.createRadialGradient(0, -10, 1, 0, -10, 7);
  orbGrad.addColorStop(0, '#ffffff');
  orbGrad.addColorStop(0.5, '#f5d0fe');
  orbGrad.addColorStop(1, '#d946ef');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(0, -10, 6.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

/**
 * 9. Space Launch (`launchSprite`)
 * Vertical orbital rocket with metallic white/silver fairing, crimson fins,
 * cockpit porthole, and glowing orange-gold thruster flame plume.
 */
function buildLaunchSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 60);

  drawSoftAura(ctx, 'rgba(251, 146, 60, 0.42)', 58, 'rgba(56, 189, 248, 0.14)');

  // Glowing orange-gold thruster flame plume
  const plumeGlow = ctx.createRadialGradient(0, 34, 3, 0, 40, 24);
  plumeGlow.addColorStop(0, '#ffffff');
  plumeGlow.addColorStop(0.28, '#fef08a');
  plumeGlow.addColorStop(0.62, 'rgba(249, 115, 22, 0.85)');
  plumeGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = plumeGlow;
  ctx.beginPath();
  ctx.ellipse(0, 39, 13, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer sculpted flame tongue
  const flameGrad = ctx.createLinearGradient(0, 24, 0, 56);
  flameGrad.addColorStop(0, '#fef08a');
  flameGrad.addColorStop(0.5, '#f97316');
  flameGrad.addColorStop(1, '#dc2626');
  ctx.fillStyle = flameGrad;
  ctx.beginPath();
  ctx.moveTo(-9, 24);
  ctx.quadraticCurveTo(-11, 38, 0, 56);
  ctx.quadraticCurveTo(11, 38, 9, 24);
  ctx.closePath();
  ctx.fill();

  // White-hot inner flame core
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-4.5, 25);
  ctx.quadraticCurveTo(-5, 34, 0, 44);
  ctx.quadraticCurveTo(5, 34, 4.5, 25);
  ctx.closePath();
  ctx.fill();

  // Soft drop shadow for rocket assembly
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 5;

  // Crimson aerodynamic tail fins
  const finGrad = ctx.createLinearGradient(-26, 6, 26, 28);
  finGrad.addColorStop(0, '#f87171');
  finGrad.addColorStop(0.5, '#dc2626');
  finGrad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = finGrad;
  // Left fin
  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.quadraticCurveTo(-24, 13, -25, 27);
  ctx.lineTo(-11, 21);
  ctx.closePath();
  ctx.fill();
  // Right fin
  ctx.beginPath();
  ctx.moveTo(12, 4);
  ctx.quadraticCurveTo(24, 13, 25, 27);
  ctx.lineTo(11, 21);
  ctx.closePath();
  ctx.fill();

  // Dark metallic engine nozzle bell
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(-8, 20);
  ctx.lineTo(-10.5, 27);
  ctx.lineTo(10.5, 27);
  ctx.lineTo(8, 20);
  ctx.closePath();
  ctx.fill();

  // Metallic white/silver fairing & cylindrical rocket body
  const bodyGrad = ctx.createLinearGradient(-14, 0, 14, 0);
  bodyGrad.addColorStop(0, '#cbd5e1');
  bodyGrad.addColorStop(0.32, '#ffffff');
  bodyGrad.addColorStop(0.68, '#e2e8f0');
  bodyGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.bezierCurveTo(13, -32, 15, -8, 12.5, 21);
  ctx.lineTo(-12.5, 21);
  ctx.bezierCurveTo(-15, -8, -13, -32, 0, -48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crimson nose cone cap
  const noseGrad = ctx.createLinearGradient(-8, -48, 8, -32);
  noseGrad.addColorStop(0, '#f87171');
  noseGrad.addColorStop(0.5, '#ef4444');
  noseGrad.addColorStop(1, '#991b1b');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.quadraticCurveTo(7.5, -39, 9.5, -32);
  ctx.lineTo(-9.5, -32);
  ctx.quadraticCurveTo(-7.5, -39, 0, -48);
  ctx.closePath();
  ctx.fill();

  // Stage separation band
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-12.8, 12, 25.6, 4);

  // Center dorsal crimson fin ridge
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.roundRect(-2.2, 6, 4.4, 21, 2);
  ctx.fill();

  // Glossy cyan-blue cockpit porthole with silver bezel
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.arc(0, -12, 7.6, 0, Math.PI * 2);
  ctx.fill();
  const portGrad = ctx.createRadialGradient(-2, -14, 1, 0, -12, 6);
  portGrad.addColorStop(0, '#bae6fd');
  portGrad.addColorStop(0.45, '#0ea5e9');
  portGrad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = portGrad;
  ctx.beginPath();
  ctx.arc(0, -12, 5.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-2, -14, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Crisp silhouette border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.bezierCurveTo(13, -32, 15, -8, 12.5, 21);
  ctx.lineTo(-12.5, 21);
  ctx.bezierCurveTo(-15, -8, -13, -32, 0, -48);
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
  return canvas;
}

/**
 * 10. Earthquake (`quakeSprite` & `quakeMajorSprite`)
 * Concentric translucent seismic shockwave rings with glowing epicenter core
 * (warm amber for M < 4.8, intense crimson-orange for major M >= 4.8).
 */
function buildQuakeSprite(isMajor: boolean): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  // Ambient seismic radial aura
  drawSoftAura(
    ctx,
    isMajor ? 'rgba(239, 68, 68, 0.56)' : 'rgba(245, 158, 11, 0.48)',
    58,
    isMajor ? 'rgba(249, 115, 22, 0.18)' : 'rgba(251, 191, 36, 0.15)',
  );

  // Concentric translucent seismic shockwave rings
  const rings = isMajor
    ? ([
        [53, 0.28, 3.6, '248, 113, 113'],
        [40, 0.52, 4.0, '251, 146, 60'],
        [27, 0.78, 4.2, '239, 68, 68'],
      ] as const)
    : ([
        [51, 0.24, 2.8, '253, 224, 71'],
        [38, 0.48, 3.2, '251, 191, 36'],
        [25, 0.74, 3.4, '245, 158, 11'],
      ] as const);

  for (const [r, alpha, lw, rgb] of rings) {
    ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Translucent seismic fill inside inner wave
  ctx.fillStyle = isMajor ? 'rgba(239, 68, 68, 0.22)' : 'rgba(245, 158, 11, 0.2)';
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.fill();

  // Glowing 3D epicenter core orb
  ctx.save();
  ctx.shadowColor = isMajor ? 'rgba(239, 68, 68, 0.85)' : 'rgba(245, 158, 11, 0.8)';
  ctx.shadowBlur = 10;
  const coreGrad = ctx.createRadialGradient(-4, -4, 1.5, 0, 0, 17);
  coreGrad.addColorStop(0, '#ffffff');
  coreGrad.addColorStop(0.35, isMajor ? '#fef08a' : '#fef9c3');
  coreGrad.addColorStop(0.68, isMajor ? '#ef4444' : '#f59e0b');
  coreGrad.addColorStop(1, isMajor ? '#991b1b' : '#b45309');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(0, 0, isMajor ? 16.5 : 14.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp epicenter rim & specular glint
  ctx.strokeStyle = isMajor ? '#fecaca' : '#fef3c7';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, isMajor ? 16.5 : 14.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(-4.5, -5, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

/**
 * 11. Volcano / Disaster (`disasterSprite`)
 * Crisp hazard emblem with stylized glowing volcanic flame silhouette
 * inside a dark-glass rimmed badge.
 */
function buildDisasterSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  drawSoftAura(ctx, 'rgba(249, 115, 22, 0.5)', 58, 'rgba(220, 38, 38, 0.16)');

  // Dark-glass rimmed circular hazard badge
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.72)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 5;

  const glassGrad = ctx.createLinearGradient(-36, -36, 36, 36);
  glassGrad.addColorStop(0, '#1e293b');
  glassGrad.addColorStop(0.55, '#0f172a');
  glassGrad.addColorStop(1, '#020617');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();

  const rimGrad = ctx.createLinearGradient(-38, -38, 38, 38);
  rimGrad.addColorStop(0, '#fde68a');
  rimGrad.addColorStop(0.45, '#f97316');
  rimGrad.addColorStop(1, '#dc2626');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.restore();

  // Subtle dark-glass top specular reflection
  const sheen = ctx.createLinearGradient(0, -34, 0, -4);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.arc(0, 0, 34, Math.PI, Math.PI * 2);
  ctx.fill();

  // Outer glowing volcanic flame silhouette
  ctx.save();
  ctx.shadowColor = 'rgba(249, 115, 22, 0.85)';
  ctx.shadowBlur = 8;
  const outerFlame = ctx.createLinearGradient(0, -25, 0, 23);
  outerFlame.addColorStop(0, '#fef08a');
  outerFlame.addColorStop(0.45, '#f97316');
  outerFlame.addColorStop(1, '#dc2626');
  ctx.fillStyle = outerFlame;
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.bezierCurveTo(10, -14, 21, -2, 18, 12);
  ctx.bezierCurveTo(15, 22, 6, 25, 0, 25);
  ctx.bezierCurveTo(-6, 25, -15, 22, -18, 12);
  ctx.bezierCurveTo(-21, -1, -9, -10, -10, -16);
  ctx.bezierCurveTo(-5, -13, -3, -18, 0, -25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Inner bright molten core flame
  const innerFlame = ctx.createLinearGradient(0, -7, 0, 21);
  innerFlame.addColorStop(0, '#ffffff');
  innerFlame.addColorStop(0.55, '#fef08a');
  innerFlame.addColorStop(1, '#fb923c');
  ctx.fillStyle = innerFlame;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.bezierCurveTo(9, 4, 10, 16, 0, 21);
  ctx.bezierCurveTo(-10, 16, -9, 4, 0, -6);
  ctx.closePath();
  ctx.fill();

  // Rising volcanic embers
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(-11, -19, 2, 0, Math.PI * 2);
  ctx.arc(12, -16, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas;
}

/**
 * 12. Maritime Chokepoint (`chokepointSprite`)
 * Refined metallic golden naval anchor inside a deep-navy ring badge.
 */
function buildChokepointSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  drawSoftAura(ctx, 'rgba(251, 191, 36, 0.36)', 56, 'rgba(30, 58, 138, 0.22)');

  // Deep-navy maritime ring badge with metallic gold outer rim
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.72)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 5;

  const navyGrad = ctx.createLinearGradient(-36, -36, 36, 36);
  navyGrad.addColorStop(0, '#1e3a8a');
  navyGrad.addColorStop(0.52, '#0f172a');
  navyGrad.addColorStop(1, '#020617');
  ctx.fillStyle = navyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();

  const goldRim = ctx.createLinearGradient(-38, -38, 38, 38);
  goldRim.addColorStop(0, '#fef3c7');
  goldRim.addColorStop(0.4, '#fbbf24');
  goldRim.addColorStop(0.75, '#d97706');
  goldRim.addColorStop(1, '#92400e');
  ctx.strokeStyle = goldRim;
  ctx.lineWidth = 3.8;
  ctx.stroke();
  ctx.restore();

  // Subtle inner navy nautical ring
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, Math.PI * 2);
  ctx.stroke();

  // Metallic golden naval anchor
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  const anchorGrad = ctx.createLinearGradient(-20, -24, 20, 24);
  anchorGrad.addColorStop(0, '#fef9c3');
  anchorGrad.addColorStop(0.4, '#fbbf24');
  anchorGrad.addColorStop(0.8, '#d97706');
  anchorGrad.addColorStop(1, '#92400e');
  ctx.strokeStyle = anchorGrad;
  ctx.fillStyle = anchorGrad;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Top anchor shackle ring
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(0, -17.5, 5.2, 0, Math.PI * 2);
  ctx.stroke();

  // Vertical anchor shank
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(0, 21);
  ctx.stroke();

  // Horizontal stock crossbar + end finials
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-12.5, -5.5);
  ctx.lineTo(12.5, -5.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-13, -5.5, 2.8, 0, Math.PI * 2);
  ctx.arc(13, -5.5, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Curved anchor arms
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-19, 8);
  ctx.quadraticCurveTo(-14, 22.5, 0, 21.5);
  ctx.quadraticCurveTo(14, 22.5, 19, 8);
  ctx.stroke();

  // Sharp triangular naval fluke arrowheads
  ctx.beginPath();
  ctx.moveTo(-22.5, 10.5);
  ctx.lineTo(-18.5, 2);
  ctx.lineTo(-13, 9.5);
  ctx.closePath();
  ctx.moveTo(22.5, 10.5);
  ctx.lineTo(18.5, 2);
  ctx.lineTo(13, 9.5);
  ctx.closePath();
  ctx.fill();

  // Specular highlight ridge on anchor shank
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-1.1, -10);
  ctx.lineTo(-1.1, 18);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
  return canvas;
}

/**
 * 13. «موقعي» User Location Tactical Beacon (`userBeaconSprite`)
 */
function buildUserBeaconSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(64, 64);

  drawSoftAura(ctx, 'rgba(56, 189, 248, 0.65)', 58, 'rgba(250, 204, 21, 0.25)');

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
    commercialJetSprite: buildCommercialJetSprite(),
    militaryJetSprite: buildMilitaryFighterSprite(),
    webcamSprite: buildPublicWebcamSprite(),
    youtubeWebcamSprite: buildYoutubeWebcamSprite(),
    tvCountrySprite: buildTvCountrySprite(),
    radioSprite: buildRadioSprite(),
    satelliteSprite: buildOrbitalSatelliteSprite(),
    issSprite: buildIssSprite(),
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
