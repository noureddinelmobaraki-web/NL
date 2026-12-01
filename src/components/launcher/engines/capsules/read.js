window.NL_ANIMATIONS = window.NL_ANIMATIONS || {};
window.NL_ANIMATIONS['read'] = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const PI = Math.PI;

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

  function bakeNibSpark(size) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;

    // Soft golden lantern halo
    const rad = g.createRadialGradient(half, half, 0, half, half, half);
    rad.addColorStop(0.0, 'rgba(255, 253, 232, 1.0)');
    rad.addColorStop(0.22, 'rgba(255, 214, 0, 0.85)');
    rad.addColorStop(0.55, 'rgba(255, 171, 64, 0.25)');
    rad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = rad;
    g.fillRect(0, 0, size, size);

    // Subtle 4-point calligraphic reed glint star
    g.save();
    g.translate(half, half);
    g.rotate(0.42);
    for (let k = 0; k < 2; k++) {
      g.rotate(PI * 0.5);
      const flare = g.createLinearGradient(-half, 0, half, 0);
      flare.addColorStop(0.0, 'rgba(255, 214, 0, 0)');
      flare.addColorStop(0.45, 'rgba(255, 240, 170, 0.72)');
      flare.addColorStop(0.5, 'rgba(255, 255, 255, 0.98)');
      flare.addColorStop(0.55, 'rgba(255, 240, 170, 0.72)');
      flare.addColorStop(1.0, 'rgba(255, 214, 0, 0)');
      g.fillStyle = flare;
      g.fillRect(-half, -1.1, size, 2.2);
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
    grad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.58, 'rgba(2, 4, 12, 0.20)');
    grad.addColorStop(0.84, 'rgba(2, 4, 12, 0.68)');
    grad.addColorStop(1.0, 'rgba(1, 2, 7, 0.94)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  let initialized = false;
  let lastT = -1;
  let pageClock = 0;
  let calClock = 0;
  let emberClock = 0;

  // Offscreen sprites
  let sprLanternGold = null;
  let sprLanternAmber = null;
  let sprRimBlue = null;
  let sprAuraViolet = null;
  let sprEmberGold = null;
  let sprEmberAmber = null;
  let sprEmberViolet = null;
  let sprEmberBlue = null;
  let sprNibSpark = null;
  let sprVignette = null;

  // Cached size-dependent gradients
  let cachedW = -1;
  let cachedH = -1;
  let bgGrad = null;
  let centerContrastGrad = null;

  // 40 pre-allocated rising gilded stardust embers
  const EMBER_COUNT = 40;
  const embBaseX = new Float32Array(EMBER_COUNT);
  const embBaseY = new Float32Array(EMBER_COUNT);
  const embSpeed = new Float32Array(EMBER_COUNT);
  const embSize = new Float32Array(EMBER_COUNT);
  const embPhase = new Float32Array(EMBER_COUNT);
  const embCurlScale = new Float32Array(EMBER_COUNT);
  const embTint = new Uint8Array(EMBER_COUNT); // 0: gold, 1: amber, 2: violet, 3: ink-blue

  // 3D curved page geometry buffers
  const PAGE_SEGS = 14;
  const PAGE_PTS = PAGE_SEGS + 1;
  const pgTopX = new Float32Array(PAGE_PTS);
  const pgTopY = new Float32Array(PAGE_PTS);
  const pgBotX = new Float32Array(PAGE_PTS);
  const pgBotY = new Float32Array(PAGE_PTS);

  // Fluid calligraphic reed-pen ribbon buffers
  const CAL_COUNT = 5;
  const CAL_SEGS = 42;
  const CAL_PTS = CAL_SEGS + 1;
  const calLX = new Float32Array(CAL_PTS);
  const calLY = new Float32Array(CAL_PTS);
  const calRX = new Float32Array(CAL_PTS);
  const calRY = new Float32Array(CAL_PTS);
  const calCX = new Float32Array(CAL_PTS);
  const calCY = new Float32Array(CAL_PTS);

  // Pre-allocated cubic Bezier flourish templates (5 curves x 8 coords: x0,y0, x1,y1, x2,y2, x3,y3)
  const calCurves = new Float32Array(CAL_COUNT * 8);
  const calNibAngle = new Float32Array(CAL_COUNT);
  const calMaxWidth = new Float32Array(CAL_COUNT);
  const calPhaseOff = new Float32Array(CAL_COUNT);
  const calStyle = new Uint8Array(CAL_COUNT); // 0: gold, 1: royal blue, 2: violet-gold

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  function ensureSizeCache(ctx, w, h) {
    if (w === cachedW && h === cachedH && bgGrad && centerContrastGrad) return;
    cachedW = w;
    cachedH = h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.max(w, h) * 0.64;

    bgGrad = ctx.createRadialGradient(cx, cy * 0.9, rad * 0.04, cx, cy, rad);
    bgGrad.addColorStop(0.0, '#09122b');
    bgGrad.addColorStop(0.45, '#04091b');
    bgGrad.addColorStop(0.80, '#02040c');
    bgGrad.addColorStop(1.0, '#010207');

    const cR = Math.min(w, h) * 0.25;
    centerContrastGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cR);
    centerContrastGrad.addColorStop(0.0, 'rgba(2, 5, 15, 0.58)');
    centerContrastGrad.addColorStop(0.62, 'rgba(2, 5, 15, 0.24)');
    centerContrastGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }

  // Draw one curved translucent 3D glass page at turn angle theta (0 = flat right, PI/2 = upright, PI = flat left)
  function drawGlassPage(ctx, spineX, spineY, pageW, pageH, theta, tiltX, tiltY, hover, isTurning, depthRank) {
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const fanSpread = lerp(0.86, 1.08, hover);
    // Natural elastic curl peaks as page lifts through vertical apex
    const curlLift = Math.sin(theta) * (0.20 + 0.08 * hover) + 0.075;
    const focal = 2.45;
    const perspBase = 0.56 + tiltY * 0.14;

    for (let i = 0; i <= PAGE_SEGS; i++) {
      const u = i / PAGE_SEGS; // 0 at spine -> 1 at outer gilt page edge
      // Soft S-bow arch of real turning book leaf
      const arch = Math.sin(u * PI) * curlLift * pageW + Math.sin(u * PI * 0.5) * 0.04 * pageW;

      // 3D page point in book local coordinates (x horizontal, y height along spine, z depth toward viewer)
      const lx = (cosT * u * pageW * fanSpread) - sinT * arch * 0.35;
      const lz = (sinT * u * pageW * fanSpread) + cosT * arch * 0.32;
      const liftY = -arch * 0.62 - Math.sin(theta) * u * pageW * 0.16;

      // Perspective scale for top & bottom page corners
      const zNorm = lz / (pageW * 1.45);
      const pScale = focal / (focal - zNorm * 0.65);

      // Gentle 3D book perspective tilt
      const topLocalY = -pageH * 0.52 + liftY - u * pageH * 0.05 * (1.0 - Math.abs(cosT));
      const botLocalY = pageH * 0.48 + liftY + u * pageH * 0.04;

      const xScreen = spineX + (lx + tiltX * lz * 0.35) * pScale;
      const topY = spineY + (topLocalY - lz * perspBase * 0.36) * pScale;
      const botY = spineY + (botLocalY - lz * perspBase * 0.24) * pScale;

      pgTopX[i] = xScreen;
      pgTopY[i] = topY;
      pgBotX[i] = xScreen - sinT * u * pageW * 0.04;
      pgBotY[i] = botY;
    }

    // Build closed translucent curved page silhouette
    ctx.beginPath();
    ctx.moveTo(pgTopX[0], pgTopY[0]);
    for (let i = 1; i <= PAGE_SEGS; i++) {
      ctx.lineTo(pgTopX[i], pgTopY[i]);
    }
    for (let i = PAGE_SEGS; i >= 0; i--) {
      ctx.lineTo(pgBotX[i], pgBotY[i]);
    }
    ctx.closePath();

    // Shading responds to angle facing the warm celestial lantern
    const lanternFace = 0.5 + 0.5 * Math.sin(theta);
    const bodyAlpha = (isTurning ? 0.22 : 0.16) + lanternFace * 0.10 + hover * 0.06;
    const rFill = Math.round(lerp(14, 52, lanternFace * (0.45 + 0.55 * hover)));
    const gFill = Math.round(lerp(28, 46, lanternFace));
    const bFill = Math.round(lerp(72, 118, 1.0 - lanternFace * 0.45 + depthRank * 0.2));
    ctx.fillStyle = `rgba(${rFill}, ${gFill}, ${bFill}, ${clamp(bodyAlpha, 0.08, 0.42).toFixed(3)})`;
    ctx.fill();

    // Subtle abstract golden lantern sheen rules across page glass (no text)
    if (isTurning) {
      ctx.strokeStyle = `rgba(255, 214, 0, ${(0.07 + 0.10 * lanternFace + 0.06 * hover).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      for (let row = 1; row <= 3; row++) {
        const rf = row * 0.25;
        ctx.beginPath();
        for (let i = 2; i <= PAGE_SEGS - 2; i++) {
          const rx = lerp(pgTopX[i], pgBotX[i], rf);
          const ry = lerp(pgTopY[i], pgBotY[i], rf);
          if (i === 2) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.stroke();
      }
    }

    // Royal midnight ink-blue upper & lower glass rim
    ctx.strokeStyle = `rgba(41, 121, 255, ${(0.28 + 0.28 * hover + 0.18 * lanternFace).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(pgTopX[0], pgTopY[0]);
    for (let i = 1; i <= PAGE_SEGS; i++) ctx.lineTo(pgTopX[i], pgTopY[i]);
    ctx.moveTo(pgBotX[0], pgBotY[0]);
    for (let i = 1; i <= PAGE_SEGS; i++) ctx.lineTo(pgBotX[i], pgBotY[i]);
    ctx.stroke();

    // Illuminated gilded golden outer leaf edge (fore-edge + corner glint)
    const goldEdgeA = (isTurning ? 0.58 : 0.34) + lanternFace * 0.24 + hover * 0.22;
    ctx.strokeStyle = `rgba(255, 214, 0, ${clamp(goldEdgeA, 0.2, 0.96).toFixed(3)})`;
    ctx.lineWidth = isTurning ? 1.65 : 1.15;
    ctx.beginPath();
    ctx.moveTo(pgTopX[PAGE_SEGS - 2], pgTopY[PAGE_SEGS - 2]);
    ctx.lineTo(pgTopX[PAGE_SEGS], pgTopY[PAGE_SEGS]);
    ctx.lineTo(pgBotX[PAGE_SEGS], pgBotY[PAGE_SEGS]);
    ctx.lineTo(pgBotX[PAGE_SEGS - 2], pgBotY[PAGE_SEGS - 2]);
    ctx.stroke();

    // Warm amber glint bead at turning page tip
    if (isTurning && sprEmberGold) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(0.32 + lanternFace * 0.36 + hover * 0.26, 0, 0.9);
      const glR = pageW * 0.15;
      ctx.drawImage(sprEmberGold, pgTopX[PAGE_SEGS] - glR, pgTopY[PAGE_SEGS] - glR, glR * 2, glR * 2);
      ctx.restore();
    }
  }

  function evalCubic(p0, p1, p2, p3, u) {
    const inv = 1 - u;
    return inv * inv * inv * p0 + 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u * p3;
  }

  function evalCubicDeriv(p0, p1, p2, p3, u) {
    const inv = 1 - u;
    return 3 * inv * inv * (p1 - p0) + 6 * inv * u * (p2 - p1) + 3 * u * u * (p3 - p2);
  }

  // Fluid abstract variable-width Bezier reed-pen stroke drawing itself & dissolving into gilded dust
  function drawCalligraphicRibbon(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, idx) {
    const phase = (calClock + calPhaseOff[idx]) % 1.0;

    // Head sweeps 0 -> 1 during [0..0.68], tail catches up during [0.22..0.96] creating draw-then-dissolve flow
    const headU = smoothstep(0.0, 0.68, phase);
    const tailU = smoothstep(0.24, 0.96, phase);
    const span = headU - tailU;
    if (span <= 0.015) return;

    const base = idx * 8;
    // Gentle poetic breathing & pointer drift of control points
    const swayX = Math.sin(time * 0.65 + idx * 1.9) * 0.032 + (ptrX - 0.5) * (0.04 + 0.09 * hover);
    const swayY = Math.cos(time * 0.55 + idx * 1.4) * 0.028 + (ptrY - 0.5) * (0.03 + 0.08 * hover);

    const x0 = cx + (calCurves[base + 0] + swayX) * minDim;
    const y0 = cy + (calCurves[base + 1] + swayY) * minDim;
    const x1 = cx + (calCurves[base + 2] - swayX * 0.7) * minDim;
    const y1 = cy + (calCurves[base + 3] + swayY * 1.2) * minDim;
    const x2 = cx + (calCurves[base + 4] + swayX * 1.1) * minDim;
    const y2 = cy + (calCurves[base + 5] - swayY * 0.8) * minDim;
    const x3 = cx + (calCurves[base + 6] - swayX * 0.5) * minDim;
    const y3 = cy + (calCurves[base + 7] + swayY * 0.5) * minDim;

    const nibAng = calNibAngle[idx];
    const maxW = calMaxWidth[idx] * (minDim / 320) * lerp(0.92, 1.26, hover);

    for (let i = 0; i <= CAL_SEGS; i++) {
      const f = i / CAL_SEGS; // 0 at tail -> 1 at head
      const u = lerp(tailU, headU, f);
      const px = evalCubic(x0, x1, x2, x3, u);
      const py = evalCubic(y0, y1, y2, y3, u);
      let dx = evalCubicDeriv(x0, x1, x2, x3, u);
      let dy = evalCubicDeriv(y0, y1, y2, y3, u);
      const len = Math.sqrt(dx * dx + dy * dy) + 1e-5;
      dx /= len;
      dy /= len;

      // Classical reed-pen qalam thickness modulation: thin parallel to nib, broad perpendicular
      const tangentAng = Math.atan2(dy, dx);
      const nibFactor = 0.22 + 0.78 * Math.abs(Math.sin(tangentAng - nibAng));
      // Elegant calligraphic entry & exit taper
      const taper = Math.sin(f * PI);
      const taperProfile = Math.pow(taper, 0.55);
      const halfW = maxW * nibFactor * taperProfile;

      // Normal vector
      const nx = -dy;
      const ny = dx;

      calCX[i] = px;
      calCY[i] = py;
      calLX[i] = px + nx * halfW;
      calLY[i] = py + ny * halfW;
      calRX[i] = px - nx * halfW;
      calRY[i] = py - ny * halfW;
    }

    const fadeGlobal = smoothstep(0.0, 0.12, phase) * (1.0 - smoothstep(0.84, 1.0, phase));
    const style = calStyle[idx];
    const intensity = fadeGlobal * lerp(0.68, 1.0, hover);

    // Closed variable-width calligraphic ribbon body
    ctx.beginPath();
    ctx.moveTo(calLX[0], calLY[0]);
    for (let i = 1; i <= CAL_SEGS; i++) ctx.lineTo(calLX[i], calLY[i]);
    for (let i = CAL_SEGS; i >= 0; i--) ctx.lineTo(calRX[i], calRY[i]);
    ctx.closePath();

    if (style === 0) {
      ctx.fillStyle = `rgba(255, 214, 0, ${(intensity * (0.44 + 0.24 * hover)).toFixed(3)})`;
    } else if (style === 1) {
      ctx.fillStyle = `rgba(41, 121, 255, ${(intensity * (0.46 + 0.24 * hover)).toFixed(3)})`;
    } else {
      ctx.fillStyle = `rgba(224, 64, 251, ${(intensity * (0.30 + 0.34 * hover)).toFixed(3)})`;
    }
    ctx.fill();

    // Specular luminous spine highlight along the calligraphic ribbon center
    ctx.beginPath();
    ctx.moveTo(calCX[0], calCY[0]);
    for (let i = 1; i <= CAL_SEGS; i++) ctx.lineTo(calCX[i], calCY[i]);
    ctx.lineWidth = Math.max(0.8, (minDim / 320) * (1.0 + hover * 0.45));
    if (style === 0) {
      ctx.strokeStyle = `rgba(255, 245, 190, ${(intensity * 0.72).toFixed(3)})`;
    } else if (style === 1) {
      ctx.strokeStyle = `rgba(148, 198, 255, ${(intensity * 0.68).toFixed(3)})`;
    } else {
      ctx.strokeStyle = `rgba(255, 200, 255, ${(intensity * (0.45 + 0.35 * hover)).toFixed(3)})`;
    }
    ctx.stroke();

    // Glowing reed-pen nib spark leading the stroke while actively drawing
    if (phase < 0.72 && sprNibSpark) {
      const headAlpha = fadeGlobal * (1.0 - smoothstep(0.56, 0.72, phase)) * (0.65 + 0.35 * hover);
      const sparkR = (minDim / 320) * (10 + hover * 7);
      ctx.globalAlpha = clamp(headAlpha, 0, 0.95);
      ctx.drawImage(sprNibSpark, calCX[CAL_SEGS] - sparkR, calCY[CAL_SEGS] - sparkR, sparkR * 2, sparkR * 2);
    }

    // Dissolving gilded micro-dust shedding from the trailing tail end
    if (phase > 0.26) {
      const dissolveSpr = style === 1 ? sprEmberBlue : style === 2 ? sprEmberViolet : sprEmberGold;
      if (dissolveSpr) {
        const dissolveAlpha = smoothstep(0.26, 0.42, phase) * (1.0 - smoothstep(0.88, 1.0, phase));
        for (let d = 0; d < 4; d++) {
          const dt = (d + 1) * 0.24;
          const idxPt = Math.min(CAL_SEGS, d * 2);
          const dx = Math.sin(time * 2.4 + idx * 3.1 + d * 2.3) * minDim * 0.024 * dt;
          const dy = -dt * minDim * (0.042 + 0.025 * hover);
          const dr = (minDim / 320) * (3.2 + (1.0 - dt) * 3.8);
          ctx.globalAlpha = clamp(dissolveAlpha * (0.48 - d * 0.09) * (0.8 + 0.4 * hover), 0, 0.85);
          ctx.drawImage(dissolveSpr, calCX[idxPt] + dx - dr, calCY[idxPt] + dy - dr, dr * 2, dr * 2);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  return {
    id: 'read',

    init() {
      if (initialized) return;
      initialized = true;

      const rng = createRng(0x8b4c92e1);

      // Initialize 40 rising gilded stardust embers
      for (let i = 0; i < EMBER_COUNT; i++) {
        embBaseX[i] = rng();
        embBaseY[i] = rng();
        embSpeed[i] = 0.045 + rng() * 0.075;
        embSize[i] = 2.6 + rng() * 5.8;
        embPhase[i] = rng() * TAU;
        embCurlScale[i] = 0.035 + rng() * 0.055;
        const p = rng();
        if (p < 0.46) embTint[i] = 0; // gilded poetry gold
        else if (p < 0.74) embTint[i] = 1; // warm amber lantern
        else if (p < 0.90) embTint[i] = 2; // audiobook violet
        else embTint[i] = 3; // royal ink blue
      }

      // Curated abstract sweeping calligraphic Bezier ribbons framing the capsule periphery & crown
      // Purely organic fluid curves (no literal characters)
      const curvesData = [
        // 0: Sweeping upper golden crescent flourish
        -0.40, -0.14, -0.22, -0.44, 0.22, -0.42, 0.40, -0.10,
        // 1: Lower royal-blue counter-flourish cradling the book
        0.38, 0.24, 0.16, 0.45, -0.18, 0.44, -0.40, 0.18,
        // 2: Diagonal upward golden reed swoop left-to-top-right
        -0.38, 0.10, -0.34, -0.32, 0.10, -0.36, 0.36, -0.22,
        // 3: Graceful audiobook-violet harmonic arc right-to-bottom-left
        0.41, -0.02, 0.30, 0.34, -0.12, 0.36, -0.34, 0.26,
        // 4: High poetic S-curve ribbon in gold
        -0.28, -0.34, 0.04, -0.46, 0.38, -0.24, 0.30, 0.12
      ];
      for (let i = 0; i < curvesData.length; i++) {
        calCurves[i] = curvesData[i];
      }

      const nibAngles = [0.62, -0.58, 0.74, -0.68, 0.52];
      const maxWidths = [5.8, 5.2, 4.8, 4.6, 4.4];
      const phases = [0.0, 0.21, 0.43, 0.64, 0.82];
      const styles = [0, 1, 0, 2, 0];
      for (let i = 0; i < CAL_COUNT; i++) {
        calNibAngle[i] = nibAngles[i];
        calMaxWidth[i] = maxWidths[i];
        calPhaseOff[i] = phases[i];
        calStyle[i] = styles[i];
      }

      // Pre-bake celestial lantern & rim lighting sprites
      sprLanternGold = bakeRadialGlow(192, [
        [0.0, 'rgba(255, 240, 165, 0.82)'],
        [0.26, 'rgba(255, 214, 0, 0.52)'],
        [0.58, 'rgba(255, 171, 64, 0.18)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprLanternAmber = bakeRadialGlow(192, [
        [0.0, 'rgba(255, 198, 110, 0.78)'],
        [0.34, 'rgba(255, 171, 64, 0.40)'],
        [0.68, 'rgba(224, 64, 251, 0.10)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprRimBlue = bakeRadialGlow(192, [
        [0.0, 'rgba(92, 162, 255, 0.65)'],
        [0.36, 'rgba(41, 121, 255, 0.34)'],
        [0.72, 'rgba(20, 62, 165, 0.10)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprAuraViolet = bakeRadialGlow(160, [
        [0.0, 'rgba(242, 140, 255, 0.62)'],
        [0.38, 'rgba(224, 64, 251, 0.30)'],
        [0.74, 'rgba(41, 121, 255, 0.08)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);

      // Pre-bake rising stardust ember sprites
      sprEmberGold = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 254, 232, 1.0)'],
        [0.24, 'rgba(255, 214, 0, 0.88)'],
        [0.62, 'rgba(255, 171, 64, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprEmberAmber = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 240, 200, 1.0)'],
        [0.28, 'rgba(255, 171, 64, 0.85)'],
        [0.66, 'rgba(255, 120, 30, 0.18)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprEmberViolet = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 224, 255, 0.98)'],
        [0.28, 'rgba(224, 64, 251, 0.82)'],
        [0.66, 'rgba(41, 121, 255, 0.18)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprEmberBlue = bakeRadialGlow(48, [
        [0.0, 'rgba(220, 238, 255, 0.96)'],
        [0.28, 'rgba(41, 121, 255, 0.82)'],
        [0.66, 'rgba(41, 121, 255, 0.16)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);

      sprNibSpark = bakeNibSpark(64);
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
      pageClock += dt * lerp(0.19, 0.38, hover);
      calClock += dt * lerp(0.16, 0.34, hover);
      emberClock += dt * lerp(1.0, 2.05, hover);

      const minDim = Math.min(w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      ensureSizeCache(ctx, w, h);

      ctx.save();

      // 0. Royal midnight sky obsidian void
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad || '#02040c';
      ctx.fillRect(0, 0, w, h);

      // 3. LAYER 3: Celestial Lantern Aura + Deep Royal-Blue Rim Lighting
      const lanternBreath = 0.88 + 0.12 * Math.sin(time * 1.1) + 0.05 * Math.sin(time * 2.3);
      const lanternX = cx + (ptrX - 0.5) * minDim * (0.08 + 0.24 * hover) + Math.sin(time * 0.42) * minDim * 0.025;
      const lanternY = cy + minDim * 0.10 + (ptrY - 0.5) * minDim * (0.06 + 0.20 * hover);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Deep royal-blue peripheral rim glows (upper-left & lower-right nocturnal sky balance)
      if (sprRimBlue) {
        const rimR = minDim * 0.56;
        ctx.globalAlpha = (0.34 + hover * 0.22) * lanternBreath;
        ctx.drawImage(sprRimBlue, cx - minDim * 0.30 - rimR, cy - minDim * 0.26 - rimR, rimR * 2, rimR * 2);
        ctx.globalAlpha = (0.28 + hover * 0.20) * lanternBreath;
        ctx.drawImage(sprRimBlue, cx + minDim * 0.30 - rimR, cy + minDim * 0.24 - rimR, rimR * 2, rimR * 2);
      }

      // Audiobook violet poetic shimmer drifting behind upper crest
      if (sprAuraViolet) {
        const vR = minDim * (0.36 + hover * 0.08);
        ctx.globalAlpha = (0.14 + hover * 0.28 + (active ? 0.08 : 0)) * lanternBreath;
        ctx.drawImage(
          sprAuraViolet,
          cx + Math.cos(time * 0.35) * minDim * 0.14 - vR,
          cy - minDim * 0.20 - vR,
          vR * 2,
          vR * 2
        );
      }

      // Warm golden-amber lantern core radiating behind the open glass book spine
      if (sprLanternAmber) {
        const aR = minDim * (0.42 + hover * 0.12) * lanternBreath;
        ctx.globalAlpha = clamp((0.30 + hover * 0.30) * lanternBreath, 0, 0.72);
        ctx.drawImage(sprLanternAmber, lanternX - aR, lanternY - aR, aR * 2, aR * 2);
      }
      if (sprLanternGold) {
        const gR = minDim * (0.25 + hover * 0.08) * lanternBreath;
        ctx.globalAlpha = clamp((0.28 + hover * 0.28) * lanternBreath, 0, 0.68);
        ctx.drawImage(sprLanternGold, lanternX - gR, lanternY - gR, gR * 2, gR * 2);
      }
      ctx.restore();

      // 1. LAYER 1: 3D Translucent Turning Glass Pages
      const spineX = cx + (ptrX - 0.5) * minDim * 0.035 * hover;
      const spineY = cy + minDim * 0.08 + (ptrY - 0.5) * minDim * 0.03 * hover;
      const pageW = minDim * (0.34 + hover * 0.035);
      const pageH = minDim * (0.36 + hover * 0.025);
      const tiltX = (ptrX - 0.5) * (0.12 + 0.35 * hover);
      const tiltY = (ptrY - 0.5) * (0.10 + 0.26 * hover);

      // Luminous gilded spine seam anchored at book center
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 214, 0, ${(0.32 + hover * 0.36).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(spineX, spineY - pageH * 0.50);
      ctx.lineTo(spineX, spineY + pageH * 0.46);
      ctx.stroke();
      ctx.restore();

      // Fanned left & right base glass stacks (open wider on hover)
      const fanLift = lerp(0.09, 0.19, hover);
      for (let k = 0; k < 3; k++) {
        const frac = k / 2;
        const rightAng = 0.10 + frac * fanLift;
        const leftAng = PI - (0.10 + frac * fanLift);
        drawGlassPage(ctx, spineX, spineY, pageW * (0.94 + frac * 0.04), pageH, rightAng, tiltX, tiltY, hover, false, frac);
        drawGlassPage(ctx, spineX, spineY, pageW * (0.94 + frac * 0.04), pageH, leftAng, tiltX, tiltY, hover, false, frac);
      }

      // 3 continuously turning translucent glass leaves sweeping gracefully right -> left
      for (let p = 0; p < 3; p++) {
        const raw = (pageClock + p / 3) % 1.0;
        // Ease-in-out turning arc for natural papery grace
        const eased = smoothstep(0.03, 0.97, raw);
        const theta = lerp(0.16 + fanLift, PI - (0.16 + fanLift), eased);
        drawGlassPage(ctx, spineX, spineY, pageW * 0.99, pageH, theta, tiltX, tiltY, hover, true, p * 0.33);
      }

      // 2. LAYER 2: Fluid Calligraphic Light Ribbons (variable-width Bezier reed strokes)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < CAL_COUNT; i++) {
        drawCalligraphicRibbon(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, i);
      }
      ctx.restore();

      // 4. LAYER 4: 40 Rising Gilded Stardust Embers along curl-like sinusoidal air currents
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < EMBER_COUNT; i++) {
        // Continuous upward progress modulo 1
        let ny = (embBaseY[i] - emberClock * embSpeed[i]) % 1;
        if (ny < 0) ny += 1;

        // Analytic curl-like horizontal & vertical air-current eddies
        const tWave = emberClock * 0.75 + embPhase[i];
        const curlX =
          Math.sin(ny * TAU * 1.5 + tWave) * embCurlScale[i] +
          Math.cos(ny * TAU * 2.5 - tWave * 0.7) * embCurlScale[i] * 0.45;
        const curlY = Math.sin(embBaseX[i] * TAU * 2.0 + tWave * 0.8) * 0.018;

        let nx = (embBaseX[i] + curlX + (ptrX - 0.5) * 0.04 * hover) % 1;
        if (nx < 0) nx += 1;

        const ex = nx * w;
        const ey = clamp(ny + curlY, 0, 1) * h;

        // Fade smoothly as embers birth near bottom lantern and ascend into night sky
        const edgeY = smoothstep(0.04, 0.22, ny) * (1.0 - smoothstep(0.84, 0.99, ny));
        const twinkle = 0.55 + 0.45 * Math.sin(time * 3.1 + embPhase[i] * 2.0);
        const alpha = edgeY * twinkle * lerp(0.55, 0.92, hover);
        if (alpha <= 0.015) continue;

        const tint = embTint[i];
        const spr =
          tint === 0 ? sprEmberGold
            : tint === 1 ? sprEmberAmber
              : tint === 2 ? sprEmberViolet
                : sprEmberBlue;
        if (spr) {
          const sz = embSize[i] * (minDim / 320) * (0.85 + 0.35 * hover) * (0.7 + 0.3 * twinkle);
          ctx.globalAlpha = clamp(alpha, 0, 0.95);
          ctx.drawImage(spr, ex - sz, ey - sz, sz * 2, sz * 2);
        }
      }
      ctx.restore();

      // Subtle midnight legibility veil right behind centered white icon/label
      if (centerContrastGrad) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = centerContrastGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.25, 0, TAU);
        ctx.fill();
      }

      // 5. Sculptural Midnight Outer Vignette
      if (sprVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(sprVignette, 0, 0, w, h);
      }

      ctx.restore();
    }
  };
})();
