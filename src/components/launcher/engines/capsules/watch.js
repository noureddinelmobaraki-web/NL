window.NL_ANIMATIONS = window.NL_ANIMATIONS || {};
window.NL_ANIMATIONS['watch'] = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const HALF_PI = Math.PI * 0.5;

  // Deterministic PRNG (Mulberry32)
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

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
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

  function bakeRadialGlow(size, stops) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    for (let i = 0; i < stops.length; i++) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function bakeAnamorphicStreak(w, h, coreRgba, midRgba, edgeRgba) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Wide horizontal Gaussian-like glow
    g.save();
    g.translate(cx, cy);
    g.scale(1, h / w);
    const wide = g.createRadialGradient(0, 0, 0, 0, 0, cx);
    wide.addColorStop(0.0, coreRgba);
    wide.addColorStop(0.18, midRgba);
    wide.addColorStop(0.55, edgeRgba);
    wide.addColorStop(1.0, 'rgba(0,0,0,0)');
    g.fillStyle = wide;
    g.beginPath();
    g.arc(0, 0, cx, 0, TAU);
    g.fill();
    g.restore();

    // Razor-sharp horizontal optical filament
    const horiz = g.createLinearGradient(0, cy, w, cy);
    horiz.addColorStop(0.0, 'rgba(0,0,0,0)');
    horiz.addColorStop(0.22, edgeRgba);
    horiz.addColorStop(0.46, midRgba);
    horiz.addColorStop(0.5, coreRgba);
    horiz.addColorStop(0.54, midRgba);
    horiz.addColorStop(0.78, edgeRgba);
    horiz.addColorStop(1.0, 'rgba(0,0,0,0)');
    g.fillStyle = horiz;
    g.fillRect(0, cy - 1.4, w, 2.8);

    return c;
  }

  function bakeBokehRing(size, rimColor, innerTint, outerHalo) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;
    const grad = g.createRadialGradient(half, half, half * 0.1, half, half, half);
    grad.addColorStop(0.0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.52, innerTint);
    grad.addColorStop(0.74, rimColor);
    grad.addColorStop(0.84, outerHalo);
    grad.addColorStop(1.0, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function bakeProjectorBeam(size, colHead, colMid, colTail) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const cx = size * 0.5;
    // Fan cone starting at (cx, 6) opening downward to y = size
    const layers = 9;
    for (let i = 0; i < layers; i++) {
      const f = i / (layers - 1);
      const spread = lerp(0.18, 0.48, f);
      const alpha = lerp(0.32, 0.045, f);
      const grad = g.createLinearGradient(cx, 0, cx, size);
      grad.addColorStop(0.0, colHead);
      grad.addColorStop(0.28, colMid);
      grad.addColorStop(0.72, colTail);
      grad.addColorStop(1.0, 'rgba(0,0,0,0)');
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(cx - size * 0.018, 0);
      g.lineTo(cx + size * 0.018, 0);
      g.lineTo(cx + size * spread, size);
      g.lineTo(cx - size * spread, size);
      g.closePath();
      g.fill();
      g.restore();
    }
    // Subtle axial volumetric rays inside the cone
    const rayOffsets = [-0.26, -0.14, -0.04, 0.05, 0.16, 0.28];
    for (let r = 0; r < rayOffsets.length; r++) {
      const off = rayOffsets[r];
      const rGrad = g.createLinearGradient(cx, 0, cx + size * off, size);
      rGrad.addColorStop(0.0, colHead);
      rGrad.addColorStop(0.55, colMid);
      rGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
      g.save();
      g.globalAlpha = 0.09;
      g.fillStyle = rGrad;
      g.beginPath();
      g.moveTo(cx, 0);
      g.lineTo(cx + size * (off - 0.03), size);
      g.lineTo(cx + size * (off + 0.03), size);
      g.closePath();
      g.fill();
      g.restore();
    }
    return c;
  }

  function bakeVignette(size) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;
    const grad = g.createRadialGradient(half, half, half * 0.25, half, half, half);
    grad.addColorStop(0.0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.58, 'rgba(2,4,10,0.16)');
    grad.addColorStop(0.82, 'rgba(1,2,6,0.62)');
    grad.addColorStop(1.0, 'rgba(0,0,0,0.92)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  // Pre-allocated state & buffers
  let initialized = false;
  let lastT = -1;
  let filmPhase = 0;
  let irisPhase = 0;
  let dustClock = 0;

  // Offscreen sprites
  let sprBeamAmber = null;
  let sprBeamCrimson = null;
  let sprBeamCyan = null;
  let sprDustGold = null;
  let sprDustAmber = null;
  let sprDustCrimson = null;
  let sprDustCyan = null;
  let sprDustViolet = null;
  let sprFlareCyan = null;
  let sprFlareCrimson = null;
  let sprFlareGold = null;
  let sprBokehCyan = null;
  let sprBokehCrimson = null;
  let sprBokehAmber = null;
  let sprCenterOrb = null;
  let sprVignette = null;

  // Cached dimension-dependent backdrop gradient
  let cachedW = -1;
  let cachedH = -1;
  let bgGrad = null;
  let irisBackingGrad = null;

  // Dust motes (76 pre-allocated)
  const DUST_COUNT = 76;
  const dustX = new Float32Array(DUST_COUNT);
  const dustY = new Float32Array(DUST_COUNT);
  const dustZ = new Float32Array(DUST_COUNT);
  const dustVx = new Float32Array(DUST_COUNT);
  const dustVy = new Float32Array(DUST_COUNT);
  const dustSize = new Float32Array(DUST_COUNT);
  const dustPhase = new Float32Array(DUST_COUNT);
  const dustTint = new Uint8Array(DUST_COUNT); // 0: gold, 1: amber, 2: crimson, 3: cyan, 4: violet

  // Film ribbon pre-allocated 3D path vertices (2 ribbons, 36 segments each)
  const RIBBON_SEGS = 36;
  const RIBBON_PTS = RIBBON_SEGS + 1;
  const ribTopX = new Float32Array(RIBBON_PTS);
  const ribTopY = new Float32Array(RIBBON_PTS);
  const ribBotX = new Float32Array(RIBBON_PTS);
  const ribBotY = new Float32Array(RIBBON_PTS);
  const ribDepth = new Float32Array(RIBBON_PTS);
  const ribScale = new Float32Array(RIBBON_PTS);
  const ribU = new Float32Array(RIBBON_PTS);

  // 7-blade aperture lookup tables
  const BLADE_COUNT = 7;
  const bladeCos = new Float32Array(BLADE_COUNT);
  const bladeSin = new Float32Array(BLADE_COUNT);
  const bladeNextCos = new Float32Array(BLADE_COUNT);
  const bladeNextSin = new Float32Array(BLADE_COUNT);

  // Bokeh flare chain configuration (pre-allocated)
  const BOKEH_COUNT = 7;
  const bokehPos = new Float32Array(BOKEH_COUNT);
  const bokehScale = new Float32Array(BOKEH_COUNT);
  const bokehType = new Uint8Array(BOKEH_COUNT);

  // Aperture ring engraved ticks (28 ticks precomputed)
  const TICK_COUNT = 28;
  const tickCos = new Float32Array(TICK_COUNT);
  const tickSin = new Float32Array(TICK_COUNT);

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  function ensureSizeCache(ctx, w, h) {
    if (w === cachedW && h === cachedH && bgGrad && irisBackingGrad) return;
    cachedW = w;
    cachedH = h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.max(w, h) * 0.62;

    bgGrad = ctx.createRadialGradient(cx, cy * 0.92, rad * 0.05, cx, cy, rad);
    bgGrad.addColorStop(0.0, '#0a0e1a');
    bgGrad.addColorStop(0.45, '#050710');
    bgGrad.addColorStop(0.78, '#020308');
    bgGrad.addColorStop(1.0, '#000000');

    const irisRad = Math.min(w, h) * 0.34;
    irisBackingGrad = ctx.createRadialGradient(cx, cy, irisRad * 0.12, cx, cy, irisRad);
    irisBackingGrad.addColorStop(0.0, 'rgba(3, 4, 10, 0.86)');
    irisBackingGrad.addColorStop(0.62, 'rgba(4, 6, 14, 0.58)');
    irisBackingGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }

  function drawFilmRibbon(ctx, w, h, t, hover, ptrX, ptrY, ribbonIndex, drawBackPass) {
    const minDim = Math.min(w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const dir = ribbonIndex === 0 ? 1 : -1;
    const yBase = ribbonIndex === 0 ? -0.17 : 0.19;
    const tiltAngle = (ribbonIndex === 0 ? -0.26 : 0.21) + (ptrY - 0.5) * (0.14 * hover + 0.04) * dir;
    const yawShift = (ptrX - 0.5) * (0.32 * hover + 0.08);
    const cosTilt = Math.cos(tiltAngle);
    const sinTilt = Math.sin(tiltAngle);

    const ribbonHalfWidth = minDim * (ribbonIndex === 0 ? 0.072 : 0.062);
    const focal = 2.25;
    const scrollPhase = filmPhase * dir + ribbonIndex * 2.3;

    // Fill pre-allocated 3D ribbon ribbon strip points
    for (let i = 0; i <= RIBBON_SEGS; i++) {
      const f = i / RIBBON_SEGS; // 0..1 along ribbon
      const s = (f - 0.5) * 2.0; // -1..1
      const arcAngle = s * 1.48 + yawShift;

      // Sinusoidal 3D orbital curve wrapping in front and behind center
      const x3d = Math.sin(arcAngle) * 0.72 + s * 0.18;
      const z3d = Math.cos(arcAngle) * 0.62 * dir + Math.sin(s * 2.4 + t * 0.45 * dir) * 0.18;
      const y3d = yBase + Math.sin(s * 2.2 - t * 0.6 + ribbonIndex * 1.7) * 0.11;

      const persp = focal / (focal + z3d + 0.85);
      const px0 = x3d * minDim * 0.64 * persp;
      const py0 = y3d * minDim * 0.58 * persp;

      // Rotate in screen plane
      const sx = cx + px0 * cosTilt - py0 * sinTilt;
      const sy = cy + px0 * sinTilt + py0 * cosTilt;

      // Ribbon local perpendicular normal (tilted slightly with depth)
      const localHalfH = ribbonHalfWidth * persp * (0.86 + 0.14 * Math.cos(s * 1.5));
      const nx = -sinTilt;
      const ny = cosTilt;

      ribTopX[i] = sx + nx * localHalfH;
      ribTopY[i] = sy + ny * localHalfH;
      ribBotX[i] = sx - nx * localHalfH;
      ribBotY[i] = sy - ny * localHalfH;
      ribDepth[i] = z3d;
      ribScale[i] = persp;
      ribU[i] = f * 7.5 + scrollPhase;
    }

    // Render quad segments belonging to current depth pass
    for (let i = 0; i < RIBBON_SEGS; i++) {
      const zMid = (ribDepth[i] + ribDepth[i + 1]) * 0.5;
      const isBack = zMid > 0.04;
      if (isBack !== drawBackPass) continue;

      const fMid = (i + 0.5) / RIBBON_SEGS;
      const edgeFade = Math.sin(fMid * Math.PI);
      const depthAlpha = clamp(1.0 - (zMid + 0.7) * 0.42, 0.22, 1.0);

      // Center legibility attenuation on front pass near middle
      const mx = (ribTopX[i] + ribBotX[i] + ribTopX[i + 1] + ribBotX[i + 1]) * 0.25;
      const my = (ribTopY[i] + ribBotY[i] + ribTopY[i + 1] + ribBotY[i + 1]) * 0.25;
      const dxC = (mx - cx) / (minDim * 0.32);
      const dyC = (my - cy) / (minDim * 0.32);
      const centerDist = Math.sqrt(dxC * dxC + dyC * dyC);
      const centerAtten = drawBackPass ? 1.0 : lerp(0.52, 1.0, smoothstep(0.15, 0.95, centerDist));

      const baseAlpha = edgeFade * depthAlpha * centerAtten * (drawBackPass ? 0.52 : 0.85);
      if (baseAlpha <= 0.015) continue;

      const x0t = ribTopX[i], y0t = ribTopY[i];
      const x1t = ribTopX[i + 1], y1t = ribTopY[i + 1];
      const x1b = ribBotX[i + 1], y1b = ribBotY[i + 1];
      const x0b = ribBotX[i], y0b = ribBotY[i];

      // Translucent smoked liquid-glass film body
      ctx.beginPath();
      ctx.moveTo(x0t, y0t);
      ctx.lineTo(x1t, y1t);
      ctx.lineTo(x1b, y1b);
      ctx.lineTo(x0b, y0b);
      ctx.closePath();

      if (ribbonIndex === 0) {
        ctx.fillStyle = `rgba(18, 28, 62, ${(baseAlpha * (0.28 + 0.14 * hover)).toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(42, 14, 48, ${(baseAlpha * (0.26 + 0.14 * hover)).toFixed(3)})`;
      }
      ctx.fill();

      // Inner cinematic cel luminance glow inside each film frame
      const uMid = (ribU[i] + ribU[i + 1]) * 0.5;
      const cellFrac = uMid - Math.floor(uMid);
      const cellIdx = ((Math.floor(uMid) % 4) + 4) % 4;
      if (cellFrac > 0.14 && cellFrac < 0.86) {
        const ix0t = lerp(x0t, x0b, 0.24), iy0t = lerp(y0t, y0b, 0.24);
        const ix1t = lerp(x1t, x1b, 0.24), iy1t = lerp(y1t, y1b, 0.24);
        const ix1b = lerp(x1t, x1b, 0.76), iy1b = lerp(y1t, y1b, 0.76);
        const ix0b = lerp(x0t, x0b, 0.76), iy0b = lerp(y0t, y0b, 0.76);

        ctx.beginPath();
        ctx.moveTo(ix0t, iy0t);
        ctx.lineTo(ix1t, iy1t);
        ctx.lineTo(ix1b, iy1b);
        ctx.lineTo(ix0b, iy0b);
        ctx.closePath();

        const celA = baseAlpha * (0.14 + 0.16 * hover) * (0.75 + 0.25 * Math.sin(uMid * 3.1 + t));
        if (cellIdx === 0) {
          ctx.fillStyle = `rgba(255, 23, 68, ${celA.toFixed(3)})`;
        } else if (cellIdx === 1) {
          ctx.fillStyle = `rgba(255, 109, 0, ${celA.toFixed(3)})`;
        } else if (cellIdx === 2) {
          ctx.fillStyle = `rgba(0, 229, 255, ${(celA * 0.9).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(124, 77, 255, ${celA.toFixed(3)})`;
        }
        ctx.fill();
      } else {
        // Dark cinema frame divider bar
        ctx.strokeStyle = `rgba(255, 214, 0, ${(baseAlpha * (0.28 + 0.22 * hover)).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.7, ribScale[i] * 1.1);
        ctx.beginPath();
        ctx.moveTo(lerp(x0t, x0b, 0.2), lerp(y0t, y0b, 0.2));
        ctx.lineTo(lerp(x0t, x0b, 0.8), lerp(y0t, y0b, 0.8));
        ctx.stroke();
      }

      // Glowing glass top and bottom ribbon rails
      ctx.lineWidth = Math.max(0.75, ribScale[i] * 1.25);
      ctx.strokeStyle = ribbonIndex === 0
        ? `rgba(0, 229, 255, ${(baseAlpha * (0.48 + 0.34 * hover)).toFixed(3)})`
        : `rgba(255, 23, 68, ${(baseAlpha * (0.46 + 0.34 * hover)).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x0t, y0t);
      ctx.lineTo(x1t, y1t);
      ctx.moveTo(x0b, y0b);
      ctx.lineTo(x1b, y1b);
      ctx.stroke();

      // Sprocket perforations along both margins (2 sprockets per frame)
      const sprockU = uMid * 2.0;
      const sprockFrac = sprockU - Math.floor(sprockU);
      if (sprockFrac > 0.26 && sprockFrac < 0.74) {
        const spAlpha = baseAlpha * (0.62 + 0.32 * hover);
        ctx.fillStyle = ribbonIndex === 0
          ? `rgba(255, 214, 0, ${spAlpha.toFixed(3)})`
          : `rgba(255, 165, 90, ${spAlpha.toFixed(3)})`;

        // Upper & lower sprocket hole quads batched into a single fill pass
        const u0t = lerp(x0t, x0b, 0.06), uy0t = lerp(y0t, y0b, 0.06);
        const u1t = lerp(x1t, x1b, 0.06), uy1t = lerp(y1t, y1b, 0.06);
        const u1b = lerp(x1t, x1b, 0.16), uy1b = lerp(y1t, y1b, 0.16);
        const u0b = lerp(x0t, x0b, 0.16), uy0b = lerp(y0t, y0b, 0.16);
        const l0t = lerp(x0t, x0b, 0.84), ly0t = lerp(y0t, y0b, 0.84);
        const l1t = lerp(x1t, x1b, 0.84), ly1t = lerp(y1t, y1b, 0.84);
        const l1b = lerp(x1t, x1b, 0.94), ly1b = lerp(y1t, y1b, 0.94);
        const l0b = lerp(x0t, x0b, 0.94), ly0b = lerp(y0t, y0b, 0.94);

        ctx.beginPath();
        ctx.moveTo(lerp(u0t, u1t, 0.18), lerp(uy0t, uy1t, 0.18));
        ctx.lineTo(lerp(u0t, u1t, 0.82), lerp(uy0t, uy1t, 0.82));
        ctx.lineTo(lerp(u0b, u1b, 0.82), lerp(uy0b, uy1b, 0.82));
        ctx.lineTo(lerp(u0b, u1b, 0.18), lerp(uy0b, uy1b, 0.18));
        ctx.closePath();

        ctx.moveTo(lerp(l0t, l1t, 0.18), lerp(ly0t, ly1t, 0.18));
        ctx.lineTo(lerp(l0t, l1t, 0.82), lerp(ly0t, ly1t, 0.82));
        ctx.lineTo(lerp(l0b, l1b, 0.82), lerp(ly0b, ly1b, 0.82));
        ctx.lineTo(lerp(l0b, l1b, 0.18), lerp(ly0b, ly1b, 0.18));
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawApertureIris(ctx, cx, cy, minDim, t, hover, ptrX, ptrY, active) {
    const breathe = Math.sin(t * 1.15) * 0.035 + Math.sin(t * 2.3) * 0.012;
    const openAmount = clamp(0.30 + breathe + hover * 0.42 + (active ? 0.08 : 0), 0.16, 0.84);
    const outerR = minDim * (0.295 + hover * 0.022);
    const innerR = outerR * lerp(0.28, 0.68, openAmount);
    const irisSpin = irisPhase + (ptrX - 0.5) * 0.35 * hover;

    // Subtle dark optical chamber backing behind iris (preserves center text contrast)
    if (irisBackingGrad) {
      ctx.fillStyle = irisBackingGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR * 1.14, 0, TAU);
      ctx.fill();
    }

    // Precision outer lens housing ring & abstract micro-ticks
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-irisSpin * 0.45);
    ctx.strokeStyle = `rgba(41, 121, 255, ${(0.28 + 0.34 * hover).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 1.07, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = `rgba(0, 229, 255, ${(0.22 + 0.36 * hover).toFixed(3)})`;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    for (let k = 0; k < TICK_COUNT; k++) {
      const r0 = outerR * 1.03;
      const r1 = outerR * (k % 4 === 0 ? 1.11 : 1.075);
      ctx.moveTo(tickCos[k] * r0, tickSin[k] * r0);
      ctx.lineTo(tickCos[k] * r1, tickSin[k] * r1);
    }
    ctx.stroke();
    ctx.restore();

    // Clip blades cleanly to outer circular aperture housing
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, TAU);
    ctx.clip();

    // Deep obsidian-violet optical cavity behind blades
    ctx.fillStyle = 'rgba(4, 6, 15, 0.82)';
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, TAU);
    ctx.fill();

    // Subtle glowing cobalt-violet inner lens rim visible as blades open
    if (sprCenterOrb) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16 + hover * 0.24;
      const orbSize = innerR * 2.55;
      ctx.drawImage(sprCenterOrb, cx - orbSize * 0.5, cy - orbSize * 0.5, orbSize, orbSize);
      ctx.restore();
    }

    // Draw 7 precision overlapping shutter blades
    const rotCos = Math.cos(irisSpin);
    const rotSin = Math.sin(irisSpin);
    const bladeSweepOffset = lerp(0.88, 0.42, openAmount);

    for (let b = 0; b < BLADE_COUNT; b++) {
      // Pivot on outer ring
      const c0 = bladeCos[b] * rotCos - bladeSin[b] * rotSin;
      const s0 = bladeSin[b] * rotCos + bladeCos[b] * rotSin;
      const c1 = bladeNextCos[b] * rotCos - bladeNextSin[b] * rotSin;
      const s1 = bladeNextSin[b] * rotCos + bladeNextCos[b] * rotSin;

      // Inner tangency point rotated forward by bladeSweepOffset
      const innerAng = (b / BLADE_COUNT) * TAU + irisSpin + bladeSweepOffset;
      const ic = Math.cos(innerAng);
      const is = Math.sin(innerAng);

      // Extended outer wing so blades overlap cleanly
      const extAng = ((b + 1.38) / BLADE_COUNT) * TAU + irisSpin;
      const ec = Math.cos(extAng);
      const es = Math.sin(extAng);

      const px0 = cx + c0 * outerR * 1.03;
      const py0 = cy + s0 * outerR * 1.03;
      const px1 = cx + c1 * outerR * 1.03;
      const py1 = cy + s1 * outerR * 1.03;
      const ex = cx + ec * outerR * 1.03;
      const ey = cy + es * outerR * 1.03;
      const ix = cx + ic * innerR;
      const iy = cy + is * innerR;

      // Control point for curved liquid-glass leading shutter edge
      const ctrlAng = innerAng - bladeSweepOffset * 0.48;
      const ctrlR = lerp(innerR, outerR, 0.48);
      const qx = cx + Math.cos(ctrlAng) * ctrlR;
      const qy = cy + Math.sin(ctrlAng) * ctrlR;

      // Blade fill: dark sculptural cinema glass with subtle directional sheen
      const sheen = 0.5 + 0.5 * Math.cos(innerAng - (ptrX - 0.5) * 1.8 - 0.8);
      const rTone = Math.round(10 + sheen * (16 + hover * 26));
      const gTone = Math.round(13 + sheen * (18 + hover * 20));
      const bTone = Math.round(28 + sheen * (34 + hover * 40));

      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.quadraticCurveTo(qx, qy, ix, iy);
      ctx.lineTo(ex, ey);
      ctx.lineTo(px1, py1);
      ctx.closePath();

      ctx.fillStyle = `rgba(${rTone}, ${gTone}, ${bTone}, 0.84)`;
      ctx.fill();

      // Blade bevel inner shadow + luminous leading edge catchlight
      const isWarmBlade = b % 2 === 0;
      ctx.strokeStyle = isWarmBlade
        ? `rgba(255, 23, 68, ${(0.34 + 0.44 * hover * sheen + 0.14).toFixed(3)})`
        : `rgba(0, 229, 255, ${(0.30 + 0.44 * hover * sheen + 0.12).toFixed(3)})`;
      ctx.lineWidth = 1.05 + hover * 0.5;
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.quadraticCurveTo(qx, qy, ix, iy);
      ctx.stroke();

      // Micro-gold specular glint near inner apex
      ctx.strokeStyle = `rgba(255, 214, 0, ${(0.22 + 0.36 * hover * sheen).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(lerp(qx, ix, 0.55), lerp(qy, iy, 0.55));
      ctx.lineTo(ix, iy);
      ctx.stroke();
    }

    // Crisp inner aperture polygon ring highlight
    ctx.strokeStyle = `rgba(255, 109, 0, ${(0.22 + 0.38 * hover).toFixed(3)})`;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, TAU);
    ctx.stroke();

    ctx.restore();

    // Outer optical rim specular highlight arc (top-left glass catchlight)
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.22 + 0.24 * hover).toFixed(3)})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, -Math.PI * 0.86, -Math.PI * 0.28);
    ctx.stroke();

    // Opposite rim warm crimson reflection arc
    ctx.strokeStyle = `rgba(255, 23, 68, ${(0.28 + 0.34 * hover).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, Math.PI * 0.16, Math.PI * 0.68);
    ctx.stroke();
  }

  return {
    id: 'watch',

    init() {
      if (initialized) return;
      initialized = true;

      const rng = createRng(0x35a1f09d);

      // Initialize 7-blade angular LUTs
      for (let b = 0; b < BLADE_COUNT; b++) {
        const a0 = (b / BLADE_COUNT) * TAU;
        const a1 = ((b + 1) / BLADE_COUNT) * TAU;
        bladeCos[b] = Math.cos(a0);
        bladeSin[b] = Math.sin(a0);
        bladeNextCos[b] = Math.cos(a1);
        bladeNextSin[b] = Math.sin(a1);
      }

      // Initialize aperture ring ticks
      for (let k = 0; k < TICK_COUNT; k++) {
        const a = (k / TICK_COUNT) * TAU;
        tickCos[k] = Math.cos(a);
        tickSin[k] = Math.sin(a);
      }

      // Initialize pre-allocated floating cinema dust motes
      for (let i = 0; i < DUST_COUNT; i++) {
        dustX[i] = rng();
        dustY[i] = rng();
        dustZ[i] = 0.35 + rng() * 0.85;
        dustVx[i] = (rng() - 0.38) * 0.032;
        dustVy[i] = (rng() - 0.55) * 0.028;
        dustSize[i] = 2.4 + rng() * 6.2;
        dustPhase[i] = rng() * TAU;
        const pick = rng();
        if (pick < 0.34) dustTint[i] = 0; // gold
        else if (pick < 0.60) dustTint[i] = 1; // amber
        else if (pick < 0.78) dustTint[i] = 2; // crimson
        else if (pick < 0.90) dustTint[i] = 3; // cyan
        else dustTint[i] = 4; // violet
      }

      // Initialize optical bokeh flare chain positions along lens axis
      const bPos = [-0.72, -0.44, -0.20, 0.16, 0.38, 0.62, 0.84];
      const bSc = [0.22, 0.14, 0.09, 0.11, 0.18, 0.25, 0.13];
      const bTp = [0, 1, 2, 0, 2, 1, 0];
      for (let i = 0; i < BOKEH_COUNT; i++) {
        bokehPos[i] = bPos[i];
        bokehScale[i] = bSc[i];
        bokehType[i] = bTp[i];
      }

      // Pre-bake offscreen volumetric projector beams
      sprBeamAmber = bakeProjectorBeam(
        256,
        'rgba(255, 214, 0, 0.92)',
        'rgba(255, 109, 0, 0.42)',
        'rgba(255, 23, 68, 0.12)'
      );
      sprBeamCrimson = bakeProjectorBeam(
        256,
        'rgba(255, 23, 68, 0.88)',
        'rgba(124, 77, 255, 0.32)',
        'rgba(41, 121, 255, 0.10)'
      );
      sprBeamCyan = bakeProjectorBeam(
        256,
        'rgba(0, 229, 255, 0.82)',
        'rgba(41, 121, 255, 0.30)',
        'rgba(124, 77, 255, 0.08)'
      );

      // Pre-bake micro-dust glow sprites
      sprDustGold = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 252, 225, 1.0)'],
        [0.24, 'rgba(255, 214, 0, 0.85)'],
        [0.62, 'rgba(255, 109, 0, 0.24)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprDustAmber = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 235, 190, 1.0)'],
        [0.28, 'rgba(255, 109, 0, 0.82)'],
        [0.65, 'rgba(255, 23, 68, 0.20)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprDustCrimson = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 215, 225, 0.98)'],
        [0.26, 'rgba(255, 23, 68, 0.82)'],
        [0.64, 'rgba(124, 77, 255, 0.18)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprDustCyan = bakeRadialGlow(48, [
        [0.0, 'rgba(220, 255, 255, 0.96)'],
        [0.28, 'rgba(0, 229, 255, 0.80)'],
        [0.65, 'rgba(41, 121, 255, 0.20)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprDustViolet = bakeRadialGlow(48, [
        [0.0, 'rgba(232, 220, 255, 0.92)'],
        [0.28, 'rgba(124, 77, 255, 0.72)'],
        [0.66, 'rgba(41, 121, 255, 0.16)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);

      // Pre-bake razor-sharp anamorphic horizontal lens flare sprites
      sprFlareCyan = bakeAnamorphicStreak(
        256,
        36,
        'rgba(235, 255, 255, 0.98)',
        'rgba(0, 229, 255, 0.68)',
        'rgba(41, 121, 255, 0.16)'
      );
      sprFlareCrimson = bakeAnamorphicStreak(
        256,
        36,
        'rgba(255, 225, 232, 0.96)',
        'rgba(255, 23, 68, 0.66)',
        'rgba(255, 109, 0, 0.15)'
      );
      sprFlareGold = bakeAnamorphicStreak(
        256,
        32,
        'rgba(255, 250, 220, 0.95)',
        'rgba(255, 214, 0, 0.56)',
        'rgba(255, 109, 0, 0.12)'
      );

      // Pre-bake optical bokeh rings
      sprBokehCyan = bakeBokehRing(
        96,
        'rgba(0, 229, 255, 0.52)',
        'rgba(41, 121, 255, 0.08)',
        'rgba(124, 77, 255, 0.18)'
      );
      sprBokehCrimson = bakeBokehRing(
        96,
        'rgba(255, 23, 68, 0.54)',
        'rgba(255, 109, 0, 0.07)',
        'rgba(255, 214, 0, 0.14)'
      );
      sprBokehAmber = bakeBokehRing(
        96,
        'rgba(255, 214, 0, 0.46)',
        'rgba(255, 109, 0, 0.06)',
        'rgba(255, 23, 68, 0.12)'
      );

      // Pre-bake center optical lens depth glow
      sprCenterOrb = bakeRadialGlow(128, [
        [0.0, 'rgba(41, 121, 255, 0.48)'],
        [0.42, 'rgba(124, 77, 255, 0.28)'],
        [0.75, 'rgba(255, 23, 68, 0.12)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);

      // Pre-bake sculptural dark vignette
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
      filmPhase += dt * lerp(0.24, 0.56, hover);
      irisPhase += dt * lerp(0.14, 0.38, hover);
      dustClock += dt * lerp(1.0, 2.35, hover);

      const minDim = Math.min(w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      ensureSizeCache(ctx, w, h);

      ctx.save();

      // 0. Deep obsidian cinema void backdrop
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad || '#03050a';
      ctx.fillRect(0, 0, w, h);

      // Subtle atmospheric noir violet & deep cobalt peripheral haze
      if (sprCenterOrb) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.22 + hover * 0.18;
        const hazeW = minDim * 1.15;
        ctx.drawImage(
          sprCenterOrb,
          cx - hazeW * 0.5 + (ptrX - 0.5) * minDim * 0.08,
          cy - hazeW * 0.5 + (ptrY - 0.5) * minDim * 0.08,
          hazeW,
          hazeW
        );
        ctx.restore();
      }

      // Compute sweeping 35mm projector cone kinematics
      // Originates near upper-left cinema booth corner, sweeps across chamber
      const beamOriginX = cx + minDim * (-0.42 + (ptrX - 0.5) * 0.14 * hover);
      const beamOriginY = cy + minDim * (-0.48 + (ptrY - 0.5) * 0.10 * hover);

      // Target angle sweeps gently at rest, tracks pointer smoothly on hover
      const restSweep = 0.52 + Math.sin(time * 0.52) * 0.34 + Math.sin(time * 0.23) * 0.12;
      const ptrDx = ptrX * w - beamOriginX;
      const ptrDy = ptrY * h - beamOriginY;
      const ptrAim = Math.atan2(ptrDy, ptrDx) - HALF_PI; // cone sprite points along +Y
      const beamRot = lerp(restSweep, clamp(ptrAim, -1.25, 0.45), hover * 0.72);
      const beamAxisAngle = beamRot + HALF_PI; // actual world angle of cone centerline
      const beamAxisCos = Math.cos(beamAxisAngle);
      const beamAxisSin = Math.sin(beamAxisAngle);

      // Authentic 24fps-inspired subtle cinema gate micro-flicker
      const gateFlicker = 0.93 + 0.05 * Math.sin(time * 18.0) + 0.02 * Math.cos(time * 31.3);
      const coneHalfAngle = lerp(0.28, 0.36, hover);

      // 1. LAYER 1 (Part A): Volumetric 35mm Projector Cone
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(beamOriginX, beamOriginY);
      ctx.rotate(beamRot);

      const coneLen = minDim * (1.28 + hover * 0.18);
      const coneWidth = minDim * (0.96 + hover * 0.28);

      if (sprBeamAmber) {
        ctx.globalAlpha = (0.34 + hover * 0.36) * gateFlicker;
        ctx.drawImage(sprBeamAmber, -coneWidth * 0.5, 0, coneWidth, coneLen);
      }
      if (sprBeamCrimson) {
        ctx.save();
        ctx.rotate(0.065 + Math.sin(time * 0.8) * 0.025);
        ctx.globalAlpha = (0.26 + hover * 0.34) * gateFlicker;
        ctx.drawImage(sprBeamCrimson, -coneWidth * 0.55, 0, coneWidth * 1.1, coneLen * 1.04);
        ctx.restore();
      }
      if (sprBeamCyan) {
        ctx.save();
        ctx.rotate(-0.075 - Math.cos(time * 0.7) * 0.02);
        ctx.globalAlpha = (0.14 + hover * 0.24) * gateFlicker;
        ctx.drawImage(sprBeamCyan, -coneWidth * 0.44, 0, coneWidth * 0.88, coneLen * 0.96);
        ctx.restore();
      }
      ctx.restore();

      // 3. LAYER 3 (Back Pass): Far-depth segments of 3D Film-Strip Ribbons
      drawFilmRibbon(ctx, w, h, time, hover, ptrX, ptrY, 0, true);
      drawFilmRibbon(ctx, w, h, time, hover, ptrX, ptrY, 1, true);

      // 4. LAYER 4: Rotating 7-Blade Optical Aperture Iris
      drawApertureIris(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, active);

      // 3. LAYER 3 (Front Pass): Foreground parallax segments of 3D Film-Strip Ribbons
      drawFilmRibbon(ctx, w, h, time, hover, ptrX, ptrY, 0, false);
      drawFilmRibbon(ctx, w, h, time, hover, ptrX, ptrY, 1, false);

      // 1. LAYER 1 (Part B): Drifting Micro-Dust Motes dynamically illuminated by projector cone
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < DUST_COUNT; i++) {
        const z = dustZ[i];
        const driftT = dustClock * z;
        // Wrap smoothly inside [0, 1] using fractional modulo
        let nx = (dustX[i] + dustVx[i] * driftT + Math.sin(time * 0.55 + dustPhase[i]) * 0.018) % 1;
        let ny = (dustY[i] + dustVy[i] * driftT + Math.cos(time * 0.48 + dustPhase[i]) * 0.016) % 1;
        if (nx < 0) nx += 1;
        if (ny < 0) ny += 1;

        // Subtle pointer parallax on dust field
        const mx = nx * w + (ptrX - 0.5) * minDim * 0.05 * z * hover;
        const my = ny * h + (ptrY - 0.5) * minDim * 0.05 * z * hover;

        // Test angular proximity to sweeping 35mm projector beam cone
        const rx = mx - beamOriginX;
        const ry = my - beamOriginY;
        const dist = Math.sqrt(rx * rx + ry * ry) + 1e-4;
        const along = rx * beamAxisCos + ry * beamAxisSin;
        let inBeam = 0;
        if (along > 0) {
          const cosAng = along / dist;
          const ang = Math.acos(clamp(cosAng, -1, 1));
          const distFade = 1.0 - smoothstep(minDim * 0.65, minDim * 1.18, dist);
          inBeam = (1.0 - smoothstep(coneHalfAngle * 0.45, coneHalfAngle * 1.25, ang)) * distFade;
        }

        const twinkle = 0.62 + 0.38 * Math.sin(time * (2.2 + z * 1.8) + dustPhase[i]);
        const alpha = (0.07 + inBeam * (0.58 + hover * 0.34)) * twinkle * gateFlicker;
        if (alpha <= 0.012) continue;

        const sz = dustSize[i] * (minDim / 320) * (0.75 + inBeam * (0.7 + hover * 0.35)) * z;
        const tint = dustTint[i];
        let spr = sprDustGold;
        if (inBeam > 0.32) {
          spr = tint === 2 ? sprDustCrimson : tint === 1 ? sprDustAmber : sprDustGold;
        } else {
          spr = tint === 3 ? sprDustCyan : tint === 4 ? sprDustViolet : sprDustAmber;
        }

        if (spr) {
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.drawImage(spr, mx - sz, my - sz, sz * 2, sz * 2);
        }
      }
      ctx.restore();

      // 2. LAYER 2: Anamorphic Cinema Lens Flares & Chromatic Bokeh Rings
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Primary lens flare source sits along projector mouth / edge rim (keeps exact center clean)
      const flareOrbit = time * 0.42;
      const flareAx = cx + minDim * (-0.28 + Math.cos(flareOrbit) * 0.09 + (ptrX - 0.5) * (0.14 + 0.24 * hover));
      const flareAy = cy + minDim * (-0.24 + Math.sin(flareOrbit * 0.8) * 0.06 + (ptrY - 0.5) * (0.10 + 0.20 * hover));

      // Secondary opposing flare anchor on bottom-right rim
      const flareBx = cx * 2 - flareAx;
      const flareBy = cy * 2 - flareAy;

      const flareBoost = (0.52 + hover * 0.62 + (active ? 0.12 : 0)) * gateFlicker;
      const chromSplit = minDim * (0.010 + hover * 0.016);

      // Razor-sharp horizontal cyan anamorphic streak (upper-left anchor)
      if (sprFlareCyan) {
        const fw = minDim * (0.86 + hover * 0.42);
        const fh = minDim * (0.095 + hover * 0.045);
        ctx.globalAlpha = clamp(0.58 * flareBoost, 0, 0.95);
        ctx.drawImage(sprFlareCyan, flareAx - fw * 0.5 - chromSplit, flareAy - fh * 0.5, fw, fh);
      }

      // Chromatically separated crimson streak paired slightly offset
      if (sprFlareCrimson) {
        const fw = minDim * (0.76 + hover * 0.38);
        const fh = minDim * (0.088 + hover * 0.042);
        ctx.globalAlpha = clamp(0.54 * flareBoost, 0, 0.92);
        ctx.drawImage(sprFlareCrimson, flareAx - fw * 0.5 + chromSplit, flareAy - fh * 0.5 + 1.5, fw, fh);

        // Secondary crimson streak across lower-right rim
        const fw2 = minDim * (0.68 + hover * 0.36);
        const fh2 = minDim * (0.078 + hover * 0.036);
        ctx.globalAlpha = clamp(0.46 * flareBoost, 0, 0.88);
        ctx.drawImage(sprFlareCrimson, flareBx - fw2 * 0.5, flareBy - fh2 * 0.5, fw2, fh2);
      }

      // Golden warm projector glint streak at projector aperture
      if (sprFlareGold) {
        const fwg = minDim * (0.52 + hover * 0.30);
        const fhg = minDim * (0.064 + hover * 0.028);
        ctx.globalAlpha = clamp(0.42 * flareBoost, 0, 0.85);
        ctx.drawImage(sprFlareGold, flareAx - fwg * 0.5, flareAy - fhg * 0.5 - 1.0, fwg, fhg);
      }

      // Optical bokeh rings arranged along the lens axis (passing around center)
      const axisDx = flareAx - cx;
      const axisDy = flareAy - cy;
      for (let i = 0; i < BOKEH_COUNT; i++) {
        const p = bokehPos[i];
        const bx = cx + axisDx * p * 1.55;
        const by = cy + axisDy * p * 1.55;
        const bRad = minDim * bokehScale[i] * (0.85 + hover * 0.25);

        // Attenuate bokeh directly over center text zone
        const distC = Math.sqrt((bx - cx) * (bx - cx) + (by - cy) * (by - cy));
        const legibFade = lerp(0.28, 1.0, smoothstep(minDim * 0.06, minDim * 0.24, distC));

        const tp = bokehType[i];
        const spr = tp === 0 ? sprBokehCyan : tp === 1 ? sprBokehCrimson : sprBokehAmber;
        if (spr) {
          ctx.globalAlpha = clamp((0.24 + hover * 0.34) * legibFade, 0, 0.72);
          ctx.drawImage(spr, bx - bRad, by - bRad, bRad * 2, bRad * 2);
        }
      }

      // Crisp specular projector bulb pinpoint at flareAx, flareAy
      if (sprDustGold) {
        const bulbR = minDim * (0.055 + hover * 0.032);
        ctx.globalAlpha = clamp(0.65 * flareBoost, 0, 0.95);
        ctx.drawImage(sprDustGold, flareAx - bulbR, flareAy - bulbR, bulbR * 2, bulbR * 2);
      }
      ctx.restore();

      // 5. Sculptural Obsidian Outer Vignette (ensures dark capsule perimeter & crisp contrast)
      if (sprVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(sprVignette, 0, 0, w, h);
      }

      ctx.restore();
    }
  };
})();
