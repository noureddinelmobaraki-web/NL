window.NL_ANIMATIONS = window.NL_ANIMATIONS || {};
window.NL_ANIMATIONS['art'] = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const PI = Math.PI;
  const PHI = (1 + Math.sqrt(5)) * 0.5;
  const GOLDEN_B = (2 * Math.log(PHI)) / PI;

  function createRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function makeCanvas(w, h) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function bakePigmentCloud(size, colCore, colMid, colEdge) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;

    // Multi-lobe organic pigment wash for backlit glass marbling texture
    const lobes = [
      [0.0, 0.0, 0.48, 1.0],
      [-0.16, -0.10, 0.34, 0.65],
      [0.18, 0.08, 0.32, 0.62],
      [0.04, -0.18, 0.28, 0.48]
    ];
    for (let i = 0; i < lobes.length; i++) {
      const lx = half + lobes[i][0] * size;
      const ly = half + lobes[i][1] * size;
      const lr = lobes[i][2] * size;
      const grad = g.createRadialGradient(lx, ly, 0, lx, ly, lr);
      grad.addColorStop(0.0, colCore);
      grad.addColorStop(0.42, colMid);
      grad.addColorStop(0.76, colEdge);
      grad.addColorStop(1.0, 'rgba(0,0,0,0)');
      g.save();
      g.globalAlpha = lobes[i][3];
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      g.restore();
    }
    return c;
  }

  function bakeDispersionBeam(w, h, colStart, colMid, colEnd) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const cy = h * 0.5;

    // Fanning optical caustic wedge expanding from left (x=0) to right (x=w)
    const passes = 7;
    for (let p = 0; p < passes; p++) {
      const f = p / (passes - 1);
      const startSpread = lerp(1.2, h * 0.08, f);
      const endSpread = lerp(h * 0.09, h * 0.48, f);
      const alpha = lerp(0.36, 0.055, f);
      const grad = g.createLinearGradient(0, cy, w, cy);
      grad.addColorStop(0.0, colStart);
      grad.addColorStop(0.34, colMid);
      grad.addColorStop(0.78, colEnd);
      grad.addColorStop(1.0, 'rgba(0,0,0,0)');
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, cy - startSpread);
      g.lineTo(w, cy - endSpread);
      g.lineTo(w, cy + endSpread);
      g.lineTo(0, cy + startSpread);
      g.closePath();
      g.fill();
      g.restore();
    }
    return c;
  }

  function bakeCrystalGlint(size, coreCol, haloCol) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;

    // Soft halo
    const rad = g.createRadialGradient(half, half, 0, half, half, half * 0.85);
    rad.addColorStop(0.0, coreCol);
    rad.addColorStop(0.28, haloCol);
    rad.addColorStop(1.0, 'rgba(0,0,0,0)');
    g.fillStyle = rad;
    g.fillRect(0, 0, size, size);

    // Crisp 4-point diamond crystalline specular spikes
    g.save();
    g.translate(half, half);
    for (let k = 0; k < 2; k++) {
      g.rotate(PI * 0.5);
      const spike = g.createLinearGradient(-half, 0, half, 0);
      spike.addColorStop(0.0, 'rgba(0,0,0,0)');
      spike.addColorStop(0.38, haloCol);
      spike.addColorStop(0.50, coreCol);
      spike.addColorStop(0.62, haloCol);
      spike.addColorStop(1.0, 'rgba(0,0,0,0)');
      g.fillStyle = spike;
      g.beginPath();
      g.moveTo(-half * 0.96, 0);
      g.lineTo(0, -1.6);
      g.lineTo(half * 0.96, 0);
      g.lineTo(0, 1.6);
      g.closePath();
      g.fill();
    }
    g.restore();
    return c;
  }

  function bakeVignette(size) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;
    const grad = g.createRadialGradient(half, half, half * 0.28, half, half, half);
    grad.addColorStop(0.0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.60, 'rgba(5, 3, 8, 0.18)');
    grad.addColorStop(0.84, 'rgba(4, 2, 7, 0.68)');
    grad.addColorStop(1.0, 'rgba(2, 1, 4, 0.95)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  let initialized = false;
  let lastT = -1;
  let inkClock = 0;
  let glintClock = 0;

  // Offscreen sprites
  let sprInkAmber = null;
  let sprInkMagenta = null;
  let sprInkCyan = null;
  let sprBeamWhite = null;
  let sprRibbonAmber = null;
  let sprRibbonMagenta = null;
  let sprRibbonCyan = null;
  let sprGlintWhite = null;
  let sprGlintAmber = null;
  let sprGlintMagenta = null;
  let sprGlintCyan = null;
  let sprVignette = null;

  // Cached size-dependent gradients
  let cachedW = -1;
  let cachedH = -1;
  let bgGrad = null;
  let centerDarkGrad = null;

  // 3D Triangular Glass Prism Geometry (6 vertices: front triangle 0..2, back triangle 3..5)
  const PRISM_VERTS = 6;
  const pVertX = new Float32Array(PRISM_VERTS);
  const pVertY = new Float32Array(PRISM_VERTS);
  const pVertZ = new Float32Array(PRISM_VERTS);
  const projX = new Float32Array(PRISM_VERTS);
  const projY = new Float32Array(PRISM_VERTS);
  const projZ = new Float32Array(PRISM_VERTS);

  // 5 prism faces: 2 triangles (front, back) + 3 rectangular side facets
  const FACE_COUNT = 5;
  const faceLen = new Uint8Array([3, 3, 4, 4, 4]);
  const faceIdx = new Uint8Array([
    0, 1, 2, 0,
    3, 5, 4, 0,
    0, 1, 4, 3,
    1, 2, 5, 4,
    2, 0, 3, 5
  ]);
  const faceOrder = new Uint8Array(FACE_COUNT);
  const faceDepth = new Float32Array(FACE_COUNT);

  // Liquid pigment marbling veil contour buffer
  const VEIL_PTS = 30;
  const veilX = new Float32Array(VEIL_PTS);
  const veilY = new Float32Array(VEIL_PTS);

  // Precomputed Fibonacci / Golden Spiral normalized LUT (84 points)
  const SPIRAL_PTS = 84;
  const spiralX = new Float32Array(SPIRAL_PTS);
  const spiralY = new Float32Array(SPIRAL_PTS);

  // Floating gallery dust & crystalline micro-glints (58 pre-allocated)
  const GLINT_COUNT = 58;
  const glX = new Float32Array(GLINT_COUNT);
  const glY = new Float32Array(GLINT_COUNT);
  const glVx = new Float32Array(GLINT_COUNT);
  const glVy = new Float32Array(GLINT_COUNT);
  const glSize = new Float32Array(GLINT_COUNT);
  const glPhase = new Float32Array(GLINT_COUNT);
  const glDepth = new Float32Array(GLINT_COUNT);

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  function ensureSizeCache(ctx, w, h) {
    if (w === cachedW && h === cachedH && bgGrad && centerDarkGrad) return;
    cachedW = w;
    cachedH = h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.max(w, h) * 0.64;

    bgGrad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
    bgGrad.addColorStop(0.0, '#120a1c');
    bgGrad.addColorStop(0.44, '#08050e');
    bgGrad.addColorStop(0.80, '#050308');
    bgGrad.addColorStop(1.0, '#010003');

    const cR = Math.min(w, h) * 0.24;
    centerDarkGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cR);
    centerDarkGrad.addColorStop(0.0, 'rgba(5, 3, 9, 0.58)');
    centerDarkGrad.addColorStop(0.65, 'rgba(5, 3, 9, 0.22)');
    centerDarkGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }

  // Render organic slow-morphing translucent ink-marbling ribbon veil
  function drawInkVeil(ctx, cx, cy, minDim, time, hover, veilIdx) {
    const baseR = minDim * (veilIdx === 0 ? 0.34 : veilIdx === 1 ? 0.30 : 0.27);
    const rot = time * (veilIdx === 0 ? 0.12 : veilIdx === 1 ? -0.10 : 0.08) + veilIdx * 2.1;
    const offsetX = Math.cos(time * 0.28 + veilIdx * 2.09) * minDim * 0.14;
    const offsetY = Math.sin(time * 0.24 + veilIdx * 2.09) * minDim * 0.12;

    for (let i = 0; i < VEIL_PTS; i++) {
      const a = (i / VEIL_PTS) * TAU + rot;
      const morph =
        1.0 +
        Math.sin(a * 3.0 + time * 0.65 + veilIdx * 1.4) * 0.18 +
        Math.cos(a * 5.0 - time * 0.48 + veilIdx * 2.3) * 0.10 +
        Math.sin(a * 2.0 + time * 0.9) * 0.12;
      const rx = baseR * morph * (1.0 + 0.14 * Math.sin(veilIdx + time * 0.3));
      const ry = baseR * morph * 0.62;
      const cr = Math.cos(rot * 0.5);
      const sr = Math.sin(rot * 0.5);
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      veilX[i] = cx + offsetX + px * cr - py * sr;
      veilY[i] = cy + offsetY + px * sr + py * cr;
    }

    ctx.beginPath();
    const startMx = (veilX[VEIL_PTS - 1] + veilX[0]) * 0.5;
    const startMy = (veilY[VEIL_PTS - 1] + veilY[0]) * 0.5;
    ctx.moveTo(startMx, startMy);
    for (let i = 0; i < VEIL_PTS; i++) {
      const next = (i + 1) % VEIL_PTS;
      const mx = (veilX[i] + veilX[next]) * 0.5;
      const my = (veilY[i] + veilY[next]) * 0.5;
      ctx.quadraticCurveTo(veilX[i], veilY[i], mx, my);
    }
    ctx.closePath();

    const fillA = lerp(0.055, 0.11, hover);
    const strokeA = lerp(0.11, 0.24, hover);
    if (veilIdx === 0) {
      ctx.fillStyle = `rgba(255, 145, 0, ${fillA.toFixed(3)})`;
      ctx.strokeStyle = `rgba(255, 145, 0, ${strokeA.toFixed(3)})`;
    } else if (veilIdx === 1) {
      ctx.fillStyle = `rgba(255, 64, 129, ${fillA.toFixed(3)})`;
      ctx.strokeStyle = `rgba(255, 64, 129, ${strokeA.toFixed(3)})`;
    } else {
      ctx.fillStyle = `rgba(0, 229, 255, ${fillA.toFixed(3)})`;
      ctx.strokeStyle = `rgba(0, 229, 255, ${strokeA.toFixed(3)})`;
    }
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  function drawGoldenHairlines(ctx, cx, cy, minDim, time, hover, ptrX, ptrY) {
    // At hover -> 1, compass & framing guides snap crisply toward architectural alignment
    const focusSharpness = smoothstep(0.0, 1.0, hover);
    const outerR = minDim * lerp(0.415, 0.395, focusSharpness);
    const innerR = outerR / PHI;
    const subR = innerR / PHI;

    const restSpin = time * 0.085;
    // Snaps smoothly toward nearest 45-degree museum framing axis as hover rises
    const snapTarget = Math.round(restSpin / (PI * 0.25)) * (PI * 0.25);
    const compassRot = lerp(restSpin, snapTarget, focusSharpness * 0.65) + (ptrX - 0.5) * 0.08 * hover;
    const lineAlpha = lerp(0.16, 0.46, focusSharpness);

    ctx.save();
    ctx.translate(cx, cy);

    // Outer & golden-ratio concentric compass arcs
    ctx.strokeStyle = `rgba(255, 255, 255, ${(lineAlpha * 0.68).toFixed(3)})`;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, compassRot, compassRot + PI * 1.42);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 255, 255, ${(lineAlpha * 0.52).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, -compassRot * 1.2 + 0.4, -compassRot * 1.2 + 0.4 + PI * 1.28);
    ctx.stroke();

    // Innermost golden circle dashed architectural arc
    ctx.strokeStyle = `rgba(0, 229, 255, ${(lineAlpha * 0.44).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, subR, compassRot * 0.8 + 1.1, compassRot * 0.8 + 1.1 + PI * 0.92);
    ctx.stroke();

    // True Fibonacci / Golden Spiral segment etched in delicate silver
    ctx.save();
    ctx.rotate(compassRot * 0.5 - 0.35);
    const spScale = outerR * 0.98;
    ctx.beginPath();
    for (let i = 0; i < SPIRAL_PTS; i++) {
      const sx = spiralX[i] * spScale;
      const sy = spiralY[i] * spScale;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = `rgba(255, 255, 255, ${(lineAlpha * 0.62).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.restore();

    // Architectural museum framing crosshairs & corner L-brackets (pull slightly tighter on hover)
    const frameHalf = minDim * lerp(0.355, 0.325, focusSharpness);
    const cornerLen = minDim * lerp(0.036, 0.056, focusSharpness);
    const ox = (ptrX - 0.5) * minDim * 0.018 * hover;
    const oy = (ptrY - 0.5) * minDim * 0.018 * hover;

    ctx.strokeStyle = `rgba(255, 255, 255, ${(lineAlpha * 0.88).toFixed(3)})`;
    ctx.lineWidth = lerp(0.75, 1.1, focusSharpness);
    ctx.beginPath();
    // 4 Museum framing corner crop marks (pure geometry, zero text)
    for (let sxSign = -1; sxSign <= 1; sxSign += 2) {
      for (let sySign = -1; sySign <= 1; sySign += 2) {
        const bx = ox + sxSign * frameHalf;
        const by = oy + sySign * frameHalf;
        ctx.moveTo(bx - sxSign * cornerLen, by);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx, by - sySign * cornerLen);
      }
    }
    // Delicate axial golden-section tick marks on outer perimeter
    const tickIn = outerR * 0.94;
    const tickOut = outerR * 1.045;
    for (let k = 0; k < 4; k++) {
      const a = k * PI * 0.5 + compassRot * 0.25;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.moveTo(c * tickIn, s * tickIn);
      ctx.lineTo(c * tickOut, s * tickOut);
    }
    ctx.stroke();

    // Subtle amber & cyan golden-ratio intersection reticles
    const retX = innerR * Math.cos(compassRot + 0.65);
    const retY = innerR * Math.sin(compassRot + 0.65);
    const retSz = 4.0 + focusSharpness * 2.5;
    ctx.strokeStyle = `rgba(255, 145, 0, ${(lineAlpha * 0.95).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(retX - retSz, retY);
    ctx.lineTo(retX + retSz, retY);
    ctx.moveTo(retX, retY - retSz);
    ctx.lineTo(retX, retY + retSz);
    ctx.stroke();

    const ret2X = -retX * 0.86;
    const ret2Y = -retY * 0.86;
    ctx.strokeStyle = `rgba(0, 229, 255, ${(lineAlpha * 0.90).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(ret2X - retSz, ret2Y);
    ctx.lineTo(ret2X + retSz, ret2Y);
    ctx.moveTo(ret2X, ret2Y - retSz);
    ctx.lineTo(ret2X, ret2Y + retSz);
    ctx.stroke();

    ctx.restore();
  }

  return {
    id: 'art',

    init() {
      if (initialized) return;
      initialized = true;

      const rng = createRng(0x5f3759df);

      // Build unit 3D equilateral triangular glass prism centered at origin
      const triR = 0.24;
      const halfDepth = 0.145;
      for (let i = 0; i < 3; i++) {
        const a = -PI * 0.5 + (i * TAU) / 3;
        const vx = Math.cos(a) * triR;
        const vy = Math.sin(a) * triR;
        // Front triangular face
        pVertX[i] = vx;
        pVertY[i] = vy;
        pVertZ[i] = halfDepth;
        // Back triangular face
        pVertX[i + 3] = vx;
        pVertY[i + 3] = vy;
        pVertZ[i + 3] = -halfDepth;
      }

      // Precompute exact normalized logarithmic Golden Spiral LUT (2.25 turns)
      const maxTheta = PI * 2.25;
      const maxR = Math.exp(GOLDEN_B * maxTheta);
      for (let i = 0; i < SPIRAL_PTS; i++) {
        const f = i / (SPIRAL_PTS - 1);
        const theta = f * maxTheta;
        const r = Math.exp(GOLDEN_B * theta) / maxR;
        spiralX[i] = Math.cos(theta) * r;
        spiralY[i] = Math.sin(theta) * r;
      }

      // Initialize 58 floating gallery dust & crystalline specular glints
      for (let i = 0; i < GLINT_COUNT; i++) {
        glX[i] = rng();
        glY[i] = rng();
        glVx[i] = (rng() - 0.35) * 0.024;
        glVy[i] = (rng() - 0.55) * 0.020;
        glSize[i] = 4.2 + rng() * 8.5;
        glPhase[i] = rng() * TAU;
        glDepth[i] = 0.45 + rng() * 0.75;
      }

      // Pre-bake organic liquid pigment marbling clouds
      sprInkAmber = bakePigmentCloud(
        224,
        'rgba(255, 145, 0, 0.44)',
        'rgba(255, 110, 0, 0.20)',
        'rgba(255, 64, 129, 0.06)'
      );
      sprInkMagenta = bakePigmentCloud(
        224,
        'rgba(255, 64, 129, 0.44)',
        'rgba(210, 32, 110, 0.20)',
        'rgba(120, 20, 140, 0.06)'
      );
      sprInkCyan = bakePigmentCloud(
        224,
        'rgba(0, 229, 255, 0.42)',
        'rgba(0, 150, 220, 0.18)',
        'rgba(40, 60, 180, 0.05)'
      );

      // Pre-bake crisp white incoming beam & fanning chromatic spectral ribbons
      sprBeamWhite = bakeDispersionBeam(
        224,
        56,
        'rgba(255, 255, 255, 0.96)',
        'rgba(240, 248, 255, 0.52)',
        'rgba(220, 235, 255, 0.12)'
      );
      sprRibbonAmber = bakeDispersionBeam(
        256,
        112,
        'rgba(255, 235, 175, 0.92)',
        'rgba(255, 145, 0, 0.56)',
        'rgba(255, 110, 0, 0.14)'
      );
      sprRibbonMagenta = bakeDispersionBeam(
        256,
        112,
        'rgba(255, 205, 225, 0.92)',
        'rgba(255, 64, 129, 0.56)',
        'rgba(255, 40, 110, 0.14)'
      );
      sprRibbonCyan = bakeDispersionBeam(
        256,
        112,
        'rgba(215, 252, 255, 0.92)',
        'rgba(0, 229, 255, 0.56)',
        'rgba(0, 165, 235, 0.14)'
      );

      // Pre-bake crystalline micro-glints
      sprGlintWhite = bakeCrystalGlint(48, 'rgba(255, 255, 255, 1.0)', 'rgba(225, 240, 255, 0.48)');
      sprGlintAmber = bakeCrystalGlint(48, 'rgba(255, 248, 220, 1.0)', 'rgba(255, 145, 0, 0.62)');
      sprGlintMagenta = bakeCrystalGlint(48, 'rgba(255, 228, 242, 1.0)', 'rgba(255, 64, 129, 0.62)');
      sprGlintCyan = bakeCrystalGlint(48, 'rgba(228, 254, 255, 1.0)', 'rgba(0, 229, 255, 0.62)');

      sprVignette = bakeVignette(256);
    },

    draw(ctx, w, h, t, state) {
      if (!initialized) this.init();
      if (!ctx || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return;

      const time = Number.isFinite(t) ? t : 0;
      const s = state || DEFAULT_STATE;
      const hover = Number.isFinite(s.hover) ? clamp(s.hover, 0, 1) : 0;
      const ptrX = Number.isFinite(s.pointerX) ? clamp(s.pointerX, 0, 1) : 0.5;
      const ptrY = Number.isFinite(s.pointerY) ? clamp(s.pointerY, 0, 1) : 0.5;
      const active = Boolean(s.active);

      let dt = 0.016;
      if (lastT >= 0 && time >= lastT) {
        dt = clamp(time - lastT, 0, 0.08);
      }
      lastT = time;
      inkClock += dt * lerp(0.24, 0.45, hover);
      glintClock += dt * lerp(1.0, 1.85, hover);

      const minDim = Math.min(w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      ensureSizeCache(ctx, w, h);

      ctx.save();

      // 0. Deep dark-obsidian gallery void (#050308)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad || '#050308';
      ctx.fillRect(0, 0, w, h);

      // 2. LAYER 2: Liquid Pigment & Backlit Museum Ink Marbling
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const inkDrift = inkClock;
      const inkSize = minDim * (0.76 + hover * 0.12);

      if (sprInkAmber) {
        const ax = cx + Math.cos(inkDrift * 0.9) * minDim * 0.24 - minDim * 0.08;
        const ay = cy + Math.sin(inkDrift * 0.7) * minDim * 0.20 - minDim * 0.10;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(inkDrift * 0.35);
        ctx.globalAlpha = 0.34 + hover * 0.22;
        ctx.drawImage(sprInkAmber, -inkSize * 0.5, -inkSize * 0.5, inkSize, inkSize);
        ctx.restore();
      }
      if (sprInkMagenta) {
        const mx = cx + Math.cos(inkDrift * 0.75 + 2.2) * minDim * 0.24 + minDim * 0.06;
        const my = cy + Math.sin(inkDrift * 0.85 + 2.2) * minDim * 0.22 + minDim * 0.08;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(-inkDrift * 0.30 + 1.1);
        ctx.globalAlpha = 0.34 + hover * 0.24;
        ctx.drawImage(sprInkMagenta, -inkSize * 0.5, -inkSize * 0.5, inkSize, inkSize);
        ctx.restore();
      }
      if (sprInkCyan) {
        const qx = cx + Math.cos(inkDrift * 0.65 + 4.3) * minDim * 0.22;
        const qy = cy + Math.sin(inkDrift * 0.95 + 4.3) * minDim * 0.20;
        ctx.save();
        ctx.translate(qx, qy);
        ctx.rotate(inkDrift * 0.25 + 2.4);
        ctx.globalAlpha = 0.28 + hover * 0.24;
        ctx.drawImage(sprInkCyan, -inkSize * 0.5, -inkSize * 0.5, inkSize, inkSize);
        ctx.restore();
      }

      // Layered organic morphing glass ink marbling veils
      drawInkVeil(ctx, cx, cy, minDim, time, hover, 0);
      drawInkVeil(ctx, cx, cy, minDim, time, hover, 1);
      drawInkVeil(ctx, cx, cy, minDim, time, hover, 2);
      ctx.restore();

      // 3. LAYER 3: Golden-Ratio Architectural Hairlines & Fibonacci Spiral
      drawGoldenHairlines(ctx, cx, cy, minDim, time, hover, ptrX, ptrY);

      // 1. LAYER 1: 3D Optical Glass Prism & Spectral Dispersion Caustics
      // Compute prism 3D orientation (slow graceful museum float + dynamic tilt toward pointer on hover)
      const yaw = time * 0.32 + (ptrX - 0.5) * (0.28 + 1.15 * hover);
      const pitch = 0.24 + Math.sin(time * 0.45) * 0.16 + (ptrY - 0.5) * (0.20 + 0.85 * hover);
      const roll = Math.sin(time * 0.28) * 0.14 + (ptrX - 0.5) * 0.25 * hover;

      const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
      const cpitch = Math.cos(pitch), spitch = Math.sin(pitch);
      const croll = Math.cos(roll), sroll = Math.sin(roll);
      const focal = 2.6;
      const prismScale = minDim * (1.02 + hover * 0.06);

      // Transform & perspective-project all 6 vertices of the 3D triangular glass prism
      for (let i = 0; i < PRISM_VERTS; i++) {
        const vx0 = pVertX[i];
        const vy0 = pVertY[i];
        const vz0 = pVertZ[i];

        // Yaw around Y
        const x1 = vx0 * cyaw + vz0 * syaw;
        const z1 = -vx0 * syaw + vz0 * cyaw;
        const y1 = vy0;

        // Pitch around X
        const y2 = y1 * cpitch - z1 * spitch;
        const z2 = y1 * spitch + z1 * cpitch;
        const x2 = x1;

        // Roll around Z
        const x3 = x2 * croll - y2 * sroll;
        const y3 = x2 * sroll + y2 * croll;

        const persp = focal / (focal - z2);
        projX[i] = cx + x3 * prismScale * persp;
        projY[i] = cy + y3 * prismScale * persp;
        projZ[i] = z2;
      }

      // Compute incoming white gallery beam & outgoing chromatic dispersion fan geometry
      const beamTilt = (ptrY - 0.5) * (0.14 + 0.38 * hover) + Math.sin(time * 0.42) * 0.08;
      const entryX = cx - minDim * 0.075;
      const entryY = cy - minDim * 0.015 + beamTilt * minDim * 0.08;
      const exitX = cx + minDim * 0.075;
      const exitY = cy + minDim * 0.01 + beamTilt * minDim * 0.06;

      // Incoming white gallery spotlight beam hitting left prism face
      const inAngle = PI - 0.24 - beamTilt * 0.55;
      // Outgoing central refraction axis & hover-widened spectral dispersion fan
      const outBaseAngle = 0.08 + beamTilt * 0.72;
      const fanSpread = lerp(0.19, 0.42, hover) + (active ? 0.05 : 0);
      const angAmber = outBaseAngle - fanSpread;
      const angMagenta = outBaseAngle;
      const angCyan = outBaseAngle + fanSpread;

      // Render incoming gallery beam & outgoing chromatic spectral ribbons (additive light)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Incoming crisp white gallery light beam (drawn from prism entry outward to left edge)
      if (sprBeamWhite) {
        const bLen = minDim * 0.56;
        const bH = minDim * lerp(0.085, 0.115, hover);
        ctx.save();
        ctx.translate(entryX, entryY);
        ctx.rotate(inAngle);
        ctx.globalAlpha = clamp(0.48 + hover * 0.36, 0, 0.92);
        ctx.drawImage(sprBeamWhite, 0, -bH * 0.5, bLen, bH);
        ctx.restore();
      }

      // Fanning chromatic dispersion caustic ribbons exiting right prism face
      const dispLen = minDim * lerp(0.50, 0.62, hover);
      const dispH = minDim * lerp(0.16, 0.26, hover);
      const dispAlpha = clamp(0.44 + hover * 0.40 + (active ? 0.08 : 0), 0, 0.94);

      if (sprRibbonAmber) {
        ctx.save();
        ctx.translate(exitX, exitY - minDim * 0.012);
        ctx.rotate(angAmber);
        ctx.globalAlpha = dispAlpha;
        ctx.drawImage(sprRibbonAmber, 0, -dispH * 0.5, dispLen, dispH);
        ctx.restore();
      }
      if (sprRibbonMagenta) {
        ctx.save();
        ctx.translate(exitX, exitY);
        ctx.rotate(angMagenta);
        ctx.globalAlpha = dispAlpha * 0.96;
        ctx.drawImage(sprRibbonMagenta, 0, -dispH * 0.48, dispLen * 1.03, dispH * 0.96);
        ctx.restore();
      }
      if (sprRibbonCyan) {
        ctx.save();
        ctx.translate(exitX, exitY + minDim * 0.012);
        ctx.rotate(angCyan);
        ctx.globalAlpha = dispAlpha;
        ctx.drawImage(sprRibbonCyan, 0, -dispH * 0.5, dispLen, dispH);
        ctx.restore();
      }

      // Razor caustic dispersion filaments inside the fan (zero per-frame array allocations)
      ctx.lineCap = 'round';
      const rayA = (0.28 + 0.38 * hover).toFixed(3);
      ctx.lineWidth = lerp(1.0, 1.7, hover);
      ctx.strokeStyle = `rgba(255, 145, 0, ${rayA})`;
      ctx.beginPath();
      ctx.moveTo(exitX, exitY - minDim * 0.01);
      ctx.lineTo(exitX + Math.cos(angAmber) * dispLen * 0.92, exitY - minDim * 0.01 + Math.sin(angAmber) * dispLen * 0.92);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 64, 129, ${rayA})`;
      ctx.beginPath();
      ctx.moveTo(exitX, exitY);
      ctx.lineTo(exitX + Math.cos(angMagenta) * dispLen * 0.92, exitY + Math.sin(angMagenta) * dispLen * 0.92);
      ctx.stroke();

      ctx.strokeStyle = `rgba(0, 229, 255, ${rayA})`;
      ctx.beginPath();
      ctx.moveTo(exitX, exitY + minDim * 0.01);
      ctx.lineTo(exitX + Math.cos(angCyan) * dispLen * 0.92, exitY + minDim * 0.01 + Math.sin(angCyan) * dispLen * 0.92);
      ctx.stroke();
      ctx.restore();

      // Depth-sort 5 prism faces (simple insertion sort on pre-allocated 5-element arrays)
      for (let f = 0; f < FACE_COUNT; f++) {
        faceOrder[f] = f;
        const count = faceLen[f];
        const base = f * 4;
        let zSum = 0;
        for (let k = 0; k < count; k++) {
          zSum += projZ[faceIdx[base + k]];
        }
        faceDepth[f] = zSum / count;
      }
      for (let i = 1; i < FACE_COUNT; i++) {
        const keyF = faceOrder[i];
        const keyD = faceDepth[keyF];
        let j = i - 1;
        while (j >= 0 && faceDepth[faceOrder[j]] > keyD) {
          faceOrder[j + 1] = faceOrder[j];
          j--;
        }
        faceOrder[j + 1] = keyF;
      }

      // Render translucent faceted smoked-crystal glass prism faces back-to-front
      for (let fi = 0; fi < FACE_COUNT; fi++) {
        const f = faceOrder[fi];
        const count = faceLen[f];
        const base = f * 4;
        const i0 = faceIdx[base];
        const i1 = faceIdx[base + 1];
        const i2 = faceIdx[base + 2];

        // 2D screen cross product gives facet orientation & specular sheen angle
        const ux = projX[i1] - projX[i0];
        const uy = projY[i1] - projY[i0];
        const vx = projX[i2] - projX[i0];
        const vy = projY[i2] - projY[i0];
        const areaSign = ux * vy - uy * vx;
        const facing = clamp(0.5 + areaSign / (minDim * minDim * 0.055), 0.12, 1.0);

        ctx.beginPath();
        ctx.moveTo(projX[i0], projY[i0]);
        for (let k = 1; k < count; k++) {
          const vi = faceIdx[base + k];
          ctx.lineTo(projX[vi], projY[vi]);
        }
        ctx.closePath();

        // Dark refractive liquid-glass fill preserves high legibility behind center icon
        const glassAlpha = f < 2 ? 0.42 : 0.28 + facing * 0.16;
        if (f === 2) {
          ctx.fillStyle = `rgba(34, 18, 22, ${glassAlpha.toFixed(3)})`;
        } else if (f === 3) {
          ctx.fillStyle = `rgba(26, 12, 34, ${glassAlpha.toFixed(3)})`;
        } else if (f === 4) {
          ctx.fillStyle = `rgba(10, 26, 38, ${glassAlpha.toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(12, 9, 20, ${(glassAlpha + 0.12).toFixed(3)})`;
        }
        ctx.fill();

        // Chromatic specular glass facet edges
        ctx.lineWidth = f < 2 ? 1.35 : 1.0;
        if (f === 2) {
          ctx.strokeStyle = `rgba(255, 145, 0, ${(0.32 + 0.36 * hover * facing).toFixed(3)})`;
        } else if (f === 3) {
          ctx.strokeStyle = `rgba(255, 64, 129, ${(0.32 + 0.36 * hover * facing).toFixed(3)})`;
        } else if (f === 4) {
          ctx.strokeStyle = `rgba(0, 229, 255, ${(0.32 + 0.36 * hover * facing).toFixed(3)})`;
        } else {
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.28 + 0.40 * hover + 0.16 * facing).toFixed(3)})`;
        }
        ctx.stroke();
      }

      // Subtle internal optical beam refraction bridging entry -> exit inside the prism
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.24 + 0.34 * hover).toFixed(3)})`;
      ctx.lineWidth = lerp(1.2, 2.2, hover);
      ctx.beginPath();
      ctx.moveTo(entryX, entryY);
      ctx.lineTo(exitX, exitY);
      ctx.stroke();
      ctx.restore();

      // 4. LAYER 4: Floating Gallery Dust & Crystalline Micro-Glints catching refracted spectrum
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < GLINT_COUNT; i++) {
        const d = glDepth[i];
        let nx = (glX[i] + glVx[i] * glintClock * d + Math.sin(time * 0.5 + glPhase[i]) * 0.015) % 1;
        let ny = (glY[i] + glVy[i] * glintClock * d + Math.cos(time * 0.45 + glPhase[i]) * 0.015) % 1;
        if (nx < 0) nx += 1;
        if (ny < 0) ny += 1;

        const gx = nx * w + (ptrX - 0.5) * minDim * 0.03 * d * hover;
        const gy = ny * h + (ptrY - 0.5) * minDim * 0.03 * d * hover;

        // Determine if glint drifts through the spectral dispersion fan on the right side
        const rx = gx - exitX;
        const ry = gy - exitY;
        const dist = Math.sqrt(rx * rx + ry * ry) + 1e-4;
        const ang = Math.atan2(ry, rx);

        let beamBoost = 0;
        let spr = sprGlintWhite;

        if (rx > -minDim * 0.02 && dist < dispLen * 1.15) {
          const dAmber = Math.abs(ang - angAmber);
          const dMag = Math.abs(ang - angMagenta);
          const dCyan = Math.abs(ang - angCyan);
          const bandWidth = lerp(0.18, 0.28, hover);

          if (dAmber <= dMag && dAmber <= dCyan && dAmber < bandWidth) {
            beamBoost = 1.0 - dAmber / bandWidth;
            spr = sprGlintAmber;
          } else if (dMag <= dAmber && dMag <= dCyan && dMag < bandWidth) {
            beamBoost = 1.0 - dMag / bandWidth;
            spr = sprGlintMagenta;
          } else if (dCyan < bandWidth) {
            beamBoost = 1.0 - dCyan / bandWidth;
            spr = sprGlintCyan;
          }
        }

        const sparkle = Math.pow(0.5 + 0.5 * Math.sin(time * (2.4 + d * 2.0) + glPhase[i]), 2.0);
        const alpha = (0.14 + beamBoost * (0.58 + hover * 0.30)) * (0.45 + 0.55 * sparkle);
        if (alpha <= 0.015 || !spr) continue;

        const sz = glSize[i] * (minDim / 320) * (0.65 + beamBoost * (0.65 + hover * 0.35)) * d;
        ctx.globalAlpha = clamp(alpha, 0, 0.96);
        ctx.drawImage(spr, gx - sz, gy - sz, sz * 2, sz * 2);
      }
      ctx.restore();

      // Subtle center obsidian contrast cushion for white NL icon & label legibility
      if (centerDarkGrad) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = centerDarkGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.24, 0, TAU);
        ctx.fill();
      }

      // 5. Sculptural Obsidian Gallery Outer Vignette
      if (sprVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(sprVignette, 0, 0, w, h);
      }

      ctx.restore();
    }
  };
})();
