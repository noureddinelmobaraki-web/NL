window.NL_ANIMATIONS = window.NL_ANIMATIONS || {};
window.NL_ANIMATIONS['nostalgia'] = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const PI = Math.PI;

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

  // Pre-bake intricate 6-spoke translucent analog cassette spool with wound magnetic tape rings
  function bakeCassetteReel(size, rimRgba, spokeRgba, tapeRgba) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const half = size * 0.5;
    const outerR = half * 0.94;
    const flangeR = half * 0.68;
    const hubR = half * 0.30;
    const boreR = half * 0.14;

    // Outer wound magnetic tape pack (dark smoked metallic brown-violet concentric wraps)
    const packGrad = g.createRadialGradient(half, half, flangeR * 0.92, half, half, outerR);
    packGrad.addColorStop(0.0, 'rgba(12, 8, 22, 0.72)');
    packGrad.addColorStop(0.55, tapeRgba);
    packGrad.addColorStop(0.92, 'rgba(18, 12, 32, 0.75)');
    packGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = packGrad;
    g.beginPath();
    g.arc(half, half, outerR, 0, TAU);
    g.fill();

    // Fine concentric magnetic tape layers on the outer pack
    for (let i = 0; i < 10; i++) {
      const r = lerp(flangeR * 1.04, outerR * 0.95, i / 9);
      g.strokeStyle = i % 2 === 0 ? 'rgba(255, 145, 0, 0.14)' : 'rgba(124, 77, 255, 0.14)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.arc(half, half, r, 0, TAU);
      g.stroke();
    }

    // Translucent smoked-glass reel flange disc
    const flGrad = g.createRadialGradient(half, half, boreR, half, half, flangeR);
    flGrad.addColorStop(0.0, 'rgba(6, 5, 14, 0.85)');
    flGrad.addColorStop(0.65, 'rgba(18, 14, 34, 0.58)');
    flGrad.addColorStop(1.0, 'rgba(32, 24, 52, 0.42)');
    g.fillStyle = flGrad;
    g.beginPath();
    g.arc(half, half, flangeR, 0, TAU);
    g.fill();

    // 6 radial precision cassette spool spokes & cut-out windows
    for (let s = 0; s < 6; s++) {
      const a0 = (s / 6) * TAU;
      const aMid = a0 + PI / 6;

      // Translucent trapezoidal spoke rib
      g.save();
      g.translate(half, half);
      g.rotate(a0);
      g.fillStyle = spokeRgba;
      g.beginPath();
      g.moveTo(hubR * 0.92, -3.4);
      g.lineTo(flangeR * 0.96, -2.0);
      g.lineTo(flangeR * 0.96, 2.0);
      g.lineTo(hubR * 0.92, 3.4);
      g.closePath();
      g.fill();

      // Delicate glowing edge highlight along each spoke
      g.strokeStyle = rimRgba;
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(hubR * 0.95, 0);
      g.lineTo(flangeR * 0.96, 0);
      g.stroke();

      // Inner drive gear cog tooth inside spindle hub
      g.fillStyle = rimRgba;
      g.fillRect(boreR * 0.95, -1.6, hubR * 0.42, 3.2);
      g.restore();

      // Subtle cut-out window accent arc between spokes
      g.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.arc(half, half, lerp(hubR, flangeR, 0.54), aMid - 0.24, aMid + 0.24);
      g.stroke();
    }

    // Precision glowing concentric rings (hub, flange rim, outer tape pack edge)
    g.strokeStyle = rimRgba;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(half, half, flangeR, 0, TAU);
    g.stroke();

    g.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(half, half, hubR, 0, TAU);
    g.stroke();

    g.strokeStyle = rimRgba;
    g.lineWidth = 1.0;
    g.beginPath();
    g.arc(half, half, outerR * 0.96, 0, TAU);
    g.stroke();

    // Dark center spindle bore
    g.fillStyle = 'rgba(4, 3, 8, 0.96)';
    g.beginPath();
    g.arc(half, half, boreR, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    g.lineWidth = 0.9;
    g.stroke();

    return c;
  }

  // Ultra-light horizontal CRT phosphor scanline texture
  function bakeScanlines(size) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    // Fine alternating horizontal shadow-mask scanlines (every 3px)
    for (let y = 0; y < size; y += 3) {
      g.fillStyle = 'rgba(0, 0, 0, 0.22)';
      g.fillRect(0, y, size, 1.2);
      g.fillStyle = 'rgba(0, 230, 118, 0.025)';
      g.fillRect(0, y + 1.2, size, 0.8);
    }
    return c;
  }

  // Curved CRT top-left glass specular meniscus reflection
  function bakeCrtGlassGlare(size) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    // Soft curved top-left elliptical highlight catching CRT glass dome curvature
    g.save();
    g.translate(size * 0.28, size * 0.24);
    g.rotate(-0.62);
    g.scale(1.65, 0.48);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, size * 0.28);
    grad.addColorStop(0.0, 'rgba(240, 255, 248, 0.30)');
    grad.addColorStop(0.35, 'rgba(180, 245, 225, 0.14)');
    grad.addColorStop(0.72, 'rgba(124, 77, 255, 0.05)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, size * 0.28, 0, TAU);
    g.fill();
    g.restore();

    // Delicate top-left outer bezel glass rim reflection arc
    g.strokeStyle = 'rgba(220, 255, 242, 0.24)';
    g.lineWidth = 2.0;
    g.beginPath();
    g.arc(size * 0.5, size * 0.5, size * 0.455, -PI * 0.88, -PI * 0.42);
    g.stroke();

    return c;
  }

  // Horizontal feathered VHS chromatic tracking shimmer band
  function bakeTrackingBand(w, h, colCore, colEdge) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const cy = h * 0.5;

    const vGrad = g.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    vGrad.addColorStop(0.34, colEdge);
    vGrad.addColorStop(0.50, colCore);
    vGrad.addColorStop(0.66, colEdge);
    vGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = vGrad;
    g.fillRect(0, 0, w, h);

    // Taper left and right edges softly into CRT bezel
    g.globalCompositeOperation = 'destination-in';
    const hMask = g.createLinearGradient(0, cy, w, cy);
    hMask.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    hMask.addColorStop(0.14, 'rgba(255, 255, 255, 1)');
    hMask.addColorStop(0.86, 'rgba(255, 255, 255, 1)');
    hMask.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    g.fillStyle = hMask;
    g.fillRect(0, 0, w, h);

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
    grad.addColorStop(0.58, 'rgba(4, 3, 8, 0.22)');
    grad.addColorStop(0.82, 'rgba(4, 3, 8, 0.72)');
    grad.addColorStop(1.0, 'rgba(1, 0, 3, 0.97)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  let initialized = false;
  let lastT = -1;
  let reelPhase = 0;
  let oscPhase = 0;
  let trackPhase = 0;

  // Offscreen sprites
  let sprReelAmber = null;
  let sprReelGreen = null;
  let sprScanlines = null;
  let sprGlassGlare = null;
  let sprTrackGreen = null;
  let sprTrackAmber = null;
  let sprTrackViolet = null;
  let sprTrackMagenta = null;
  let sprGlowGreen = null;
  let sprGlowAmber = null;
  let sprGlowViolet = null;
  let sprGlowMagenta = null;
  let sprVignette = null;

  // Cached size-dependent gradients
  let cachedW = -1;
  let cachedH = -1;
  let bgGrad = null;
  let centerShieldGrad = null;

  // Oscilloscope Lissajous curve buffers (88 points)
  const OSC_PTS = 88;
  const oscX = new Float32Array(OSC_PTS);
  const oscY = new Float32Array(OSC_PTS);

  // Tape guide rollers & shimmer positions
  const TAPE_SEG_PTS = 24;
  const tapeX = new Float32Array(TAPE_SEG_PTS);
  const tapeY = new Float32Array(TAPE_SEG_PTS);

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  function ensureSizeCache(ctx, w, h) {
    if (w === cachedW && h === cachedH && bgGrad && centerShieldGrad) return;
    cachedW = w;
    cachedH = h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.max(w, h) * 0.64;

    bgGrad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
    bgGrad.addColorStop(0.0, '#0e0a1a');
    bgGrad.addColorStop(0.45, '#070511');
    bgGrad.addColorStop(0.80, '#040308');
    bgGrad.addColorStop(1.0, '#010003');

    const shieldR = Math.min(w, h) * 0.225;
    centerShieldGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, shieldR);
    centerShieldGrad.addColorStop(0.0, 'rgba(4, 3, 8, 0.72)');
    centerShieldGrad.addColorStop(0.64, 'rgba(4, 3, 8, 0.30)');
    centerShieldGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }

  // Draw one harmonic oscilloscope Lissajous curve with 3-step analog CRT phosphor persistence
  function drawOscilloscopeTrace(ctx, cx, cy, minDim, phaseBase, freqX, freqY, ampX, ampY, rotTilt, hover, style) {
    const scalePx = minDim / 320;
    // 3 phosphor persistence layers: oldest wide faint echo -> mid afterglow -> crisp beam core
    for (let trail = 2; trail >= 0; trail--) {
      const lag = trail * 0.095;
      const p = phaseBase - lag;
      const deltaPhi = p * 0.65 + (style === 1 ? 1.15 : style === 2 ? 2.1 : 0.0);
      const cR = Math.cos(rotTilt);
      const sR = Math.sin(rotTilt);

      for (let i = 0; i < OSC_PTS; i++) {
        const f = i / (OSC_PTS - 1);
        const u = f * TAU;
        // Subtle CRT harmonic shimmer & overtone ripple
        const ripple = 1.0 + Math.sin(u * 7.0 + p * 3.0) * (0.018 + 0.024 * hover);
        const lx = Math.sin(freqX * u + deltaPhi) * ampX * ripple;
        const ly = Math.sin(freqY * u + p * 0.42) * ampY * ripple;
        oscX[i] = cx + lx * cR - ly * sR;
        oscY[i] = cy + lx * sR + ly * cR;
      }

      ctx.beginPath();
      ctx.moveTo(oscX[0], oscY[0]);
      for (let i = 1; i < OSC_PTS - 1; i++) {
        const mx = (oscX[i] + oscX[i + 1]) * 0.5;
        const my = (oscY[i] + oscY[i + 1]) * 0.5;
        ctx.quadraticCurveTo(oscX[i], oscY[i], mx, my);
      }
      ctx.lineTo(oscX[OSC_PTS - 1], oscY[OSC_PTS - 1]);

      const persistenceAlpha = trail === 2 ? 0.14 : trail === 1 ? 0.28 : 0.78;
      const hoverMul = style === 2 ? hover * 1.05 : lerp(0.75, 1.05, hover);
      const a = clamp(persistenceAlpha * hoverMul, 0, 0.95);
      if (a <= 0.012) continue;

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = scalePx * (trail === 2 ? 5.6 : trail === 1 ? 2.8 : 1.25);

      if (style === 0) {
        // Primary CRT Phosphor Green (#00e676) with pale bright phosphor core
        ctx.strokeStyle = trail === 0
          ? `rgba(175, 255, 212, ${a.toFixed(3)})`
          : `rgba(0, 230, 118, ${a.toFixed(3)})`;
      } else if (style === 1) {
        // Warm Analog Amber (#ff9100) harmonic trace
        ctx.strokeStyle = trail === 0
          ? `rgba(255, 224, 165, ${a.toFixed(3)})`
          : `rgba(255, 145, 0, ${a.toFixed(3)})`;
      } else {
        // Hover overtone Retro Magenta (#d500f9) & VHS Violet (#7c4dff)
        ctx.strokeStyle = trail === 0
          ? `rgba(248, 175, 255, ${a.toFixed(3)})`
          : trail === 1
            ? `rgba(213, 0, 249, ${a.toFixed(3)})`
            : `rgba(124, 77, 255, ${a.toFixed(3)})`;
      }
      ctx.stroke();

      // Glowing CRT electron-beam scanning spot tracing the active curve
      if (trail === 0) {
        const beamIdx = Math.floor(((p * 0.45) % 1 + 1) % 1 * (OSC_PTS - 1));
        const bx = oscX[beamIdx];
        const by = oscY[beamIdx];
        const spr = style === 0 ? sprGlowGreen : style === 1 ? sprGlowAmber : sprGlowMagenta;
        if (spr) {
          const bR = scalePx * (6.2 + hover * 4.5);
          ctx.globalAlpha = clamp(hoverMul * 0.92, 0, 0.98);
          ctx.drawImage(spr, bx - bR, by - bR, bR * 2, bR * 2);
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  return {
    id: 'nostalgia',

    init() {
      if (initialized) return;
      initialized = true;

      // Pre-bake dual translucent 6-spoke cassette spools
      sprReelAmber = bakeCassetteReel(
        160,
        'rgba(255, 145, 0, 0.72)',
        'rgba(255, 145, 0, 0.24)',
        'rgba(58, 30, 18, 0.65)'
      );
      sprReelGreen = bakeCassetteReel(
        160,
        'rgba(0, 230, 118, 0.66)',
        'rgba(124, 77, 255, 0.28)',
        'rgba(28, 18, 52, 0.68)'
      );

      // Pre-bake subtle horizontal CRT scanlines & top-left curved glass reflection
      sprScanlines = bakeScanlines(256);
      sprGlassGlare = bakeCrtGlassGlare(256);

      // Pre-bake chromatic RGB-split VHS tracking shimmer bands
      sprTrackGreen = bakeTrackingBand(256, 20, 'rgba(0, 230, 118, 0.42)', 'rgba(0, 230, 118, 0.10)');
      sprTrackAmber = bakeTrackingBand(256, 20, 'rgba(255, 145, 0, 0.38)', 'rgba(255, 145, 0, 0.08)');
      sprTrackViolet = bakeTrackingBand(256, 22, 'rgba(124, 77, 255, 0.42)', 'rgba(124, 77, 255, 0.10)');
      sprTrackMagenta = bakeTrackingBand(256, 22, 'rgba(213, 0, 249, 0.42)', 'rgba(213, 0, 249, 0.10)');

      // Pre-bake CRT phosphor & hub radial glow orbs
      sprGlowGreen = bakeRadialGlow(48, [
        [0.0, 'rgba(230, 255, 240, 1.0)'],
        [0.24, 'rgba(0, 230, 118, 0.90)'],
        [0.64, 'rgba(0, 230, 118, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowAmber = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 246, 224, 1.0)'],
        [0.26, 'rgba(255, 145, 0, 0.90)'],
        [0.64, 'rgba(255, 145, 0, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowViolet = bakeRadialGlow(48, [
        [0.0, 'rgba(238, 228, 255, 0.98)'],
        [0.26, 'rgba(124, 77, 255, 0.86)'],
        [0.64, 'rgba(124, 77, 255, 0.20)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowMagenta = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 228, 255, 1.0)'],
        [0.24, 'rgba(213, 0, 249, 0.90)'],
        [0.64, 'rgba(213, 0, 249, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);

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

      // Smooth dt-integrated analog playback -> fast-forward hover acceleration
      const ffMul = lerp(1.0, 3.35, hover) + (active ? 0.55 : 0);
      reelPhase += dt * 0.95 * ffMul;
      oscPhase += dt * lerp(0.95, 2.15, hover);
      trackPhase += dt * lerp(0.16, 0.42, hover);

      const minDim = Math.min(w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      ensureSizeCache(ctx, w, h);

      ctx.save();

      // 0. Velvet-black CRT glass chamber (#040308)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad || '#040308';
      ctx.fillRect(0, 0, w, h);

      // Subtle nostalgic CRT curved phosphor ambient glow behind cassette deck
      if (sprGlowViolet && sprGlowAmber) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const ambR = minDim * 0.44;
        ctx.globalAlpha = 0.14 + hover * 0.18;
        ctx.drawImage(sprGlowViolet, cx - minDim * 0.22 - ambR, cy - ambR, ambR * 2, ambR * 2);
        ctx.globalAlpha = 0.12 + hover * 0.16;
        ctx.drawImage(sprGlowAmber, cx + minDim * 0.22 - ambR, cy - ambR, ambR * 2, ambR * 2);
        ctx.restore();
      }

      // 1. LAYER 1: Dual Spinning Translucent 6-Spoke Cassette Reels & Taut Magnetic Tape Ribbons
      const reelOffX = minDim * 0.235;
      const reelY = cy - minDim * 0.025 + (ptrY - 0.5) * minDim * 0.02 * hover;
      const leftReelX = cx - reelOffX + (ptrX - 0.5) * minDim * 0.02 * hover;
      const rightReelX = cx + reelOffX + (ptrX - 0.5) * minDim * 0.02 * hover;

      // Subtle authentic winding breathing (supply reel slightly wider, take-up reel complements)
      const windWave = Math.sin(time * 0.18) * 0.014;
      const leftR = minDim * (0.172 + windWave + hover * 0.008);
      const rightR = minDim * (0.168 - windWave + hover * 0.008);

      // Taut curved magnetic tape path looping under both spools via twin guide rollers
      const guideLX = leftReelX - leftR * 0.36;
      const guideLY = reelY + leftR * 1.18;
      const guideRX = rightReelX + rightR * 0.36;
      const guideRY = reelY + rightR * 1.18;
      const tapeDropY = cy + minDim * 0.275;

      // Draw translucent magnetic tape ribbon linking the reels (top span + lower tensioned head path)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // Upper taut connecting magnetic bridge between reel crowns
      const topTapeAlpha = 0.26 + hover * 0.34;
      ctx.strokeStyle = `rgba(255, 145, 0, ${topTapeAlpha.toFixed(3)})`;
      ctx.lineWidth = (minDim / 320) * 2.2;
      ctx.beginPath();
      ctx.moveTo(leftReelX, reelY - leftR * 0.90);
      ctx.quadraticCurveTo(cx, reelY - leftR * 0.62, rightReelX, reelY - rightR * 0.90);
      ctx.stroke();

      // Lower taut tape loop wrapping around guide rollers across the read head
      const shimmerShift = (reelPhase * 0.55) % 1.0;
      for (let i = 0; i < TAPE_SEG_PTS; i++) {
        const f = i / (TAPE_SEG_PTS - 1);
        const inv = 1 - f;
        // Smooth cubic path from left guide roller -> dipped head guide -> right guide roller
        tapeX[i] =
          inv * inv * inv * guideLX +
          3 * inv * inv * f * (cx - minDim * 0.14) +
          3 * inv * f * f * (cx + minDim * 0.14) +
          f * f * f * guideRX;
        tapeY[i] =
          inv * inv * inv * guideLY +
          3 * inv * inv * f * tapeDropY +
          3 * inv * f * f * tapeDropY +
          f * f * f * guideRY;
      }

      // Draw spool-to-roller side legs
      ctx.strokeStyle = `rgba(124, 77, 255, ${(0.30 + hover * 0.36).toFixed(3)})`;
      ctx.lineWidth = (minDim / 320) * 2.0;
      ctx.beginPath();
      ctx.moveTo(leftReelX - leftR * 0.86, reelY + leftR * 0.34);
      ctx.lineTo(guideLX, guideLY);
      ctx.moveTo(rightReelX + rightR * 0.86, reelY + rightR * 0.34);
      ctx.lineTo(guideRX, guideRY);
      ctx.stroke();

      // Draw lower curved magnetic tape ribbon with traveling specular shimmer highlight
      for (let i = 0; i < TAPE_SEG_PTS - 1; i++) {
        const f = (i + 0.5) / (TAPE_SEG_PTS - 1);
        // Moving specular highlight band sliding smoothly along tape ribbon
        let dShim = Math.abs(f - shimmerShift);
        if (dShim > 0.5) dShim = 1.0 - dShim;
        const spec = 1.0 - smoothstep(0.0, 0.22, dShim);
        const a = 0.24 + hover * 0.28 + spec * (0.48 + hover * 0.24);
        ctx.strokeStyle = spec > 0.45
          ? `rgba(255, 224, 170, ${clamp(a, 0, 0.96).toFixed(3)})`
          : `rgba(255, 145, 0, ${clamp(a, 0, 0.88).toFixed(3)})`;
        ctx.lineWidth = (minDim / 320) * (1.8 + spec * 1.6);
        ctx.beginPath();
        ctx.moveTo(tapeX[i], tapeY[i]);
        ctx.lineTo(tapeX[i + 1], tapeY[i + 1]);
        ctx.stroke();
      }

      // Twin glowing analog tension guide roller pins
      const pinR = (minDim / 320) * 3.0;
      ctx.strokeStyle = `rgba(0, 230, 118, ${(0.45 + hover * 0.40).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(guideLX, guideLY, pinR, 0, TAU);
      ctx.arc(guideRX, guideRY, pinR, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // Render left & right spinning 6-spoke translucent cassette reels in sync
      if (sprReelAmber) {
        ctx.save();
        ctx.translate(leftReelX, reelY);
        ctx.rotate(reelPhase);
        ctx.globalAlpha = 0.92;
        ctx.drawImage(sprReelAmber, -leftR, -leftR, leftR * 2, leftR * 2);
        ctx.restore();
      }
      if (sprReelGreen) {
        ctx.save();
        ctx.translate(rightReelX, reelY);
        ctx.rotate(reelPhase * 1.04 + 0.52);
        ctx.globalAlpha = 0.92;
        ctx.drawImage(sprReelGreen, -rightR, -rightR, rightR * 2, rightR * 2);
        ctx.restore();
      }

      // Fast-forward warm amber / retro magenta spool hub glow blooms on hover
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (sprGlowAmber) {
        const hR = leftR * (0.48 + hover * 0.34);
        ctx.globalAlpha = clamp(0.24 + hover * 0.46, 0, 0.82);
        ctx.drawImage(sprGlowAmber, leftReelX - hR, reelY - hR, hR * 2, hR * 2);
      }
      if (sprGlowGreen) {
        const hR = rightR * (0.48 + hover * 0.32);
        ctx.globalAlpha = clamp(0.22 + hover * 0.42, 0, 0.80);
        ctx.drawImage(sprGlowGreen, rightReelX - hR, reelY - hR, hR * 2, hR * 2);
      }
      if (hover > 0.05 && sprGlowMagenta) {
        const mR = leftR * 0.62 * hover;
        ctx.globalAlpha = hover * 0.38;
        ctx.drawImage(sprGlowMagenta, leftReelX - mR, reelY - mR, mR * 2, mR * 2);
        ctx.drawImage(sprGlowMagenta, rightReelX - mR, reelY - mR, mR * 2, mR * 2);
      }
      ctx.restore();

      // 2. LAYER 2: Phosphor Oscilloscope Lissajous Curves (CRT green, warm amber + hover magenta/violet overtones)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const oscTilt = (ptrX - 0.5) * (0.08 + 0.24 * hover) + Math.sin(time * 0.35) * 0.05;
      const oscAmpX = minDim * (0.38 + hover * 0.04);
      const oscAmpY = minDim * (0.22 + hover * 0.05);

      // Primary silky CRT Phosphor Green (#00e676) harmonic Lissajous trace
      drawOscilloscopeTrace(ctx, cx, cy, minDim, oscPhase, 3.0, 2.0, oscAmpX, oscAmpY, oscTilt, hover, 0);

      // Secondary Warm Analog Amber (#ff9100) harmonic trace counter-phased
      drawOscilloscopeTrace(ctx, cx, cy, minDim, oscPhase * 0.86 + 1.4, 2.0, 3.0, oscAmpX * 0.88, oscAmpY * 0.92, -oscTilt * 0.8, hover, 1);

      // Tertiary Retro Magenta (#d500f9) & VHS Violet (#7c4dff) overtone blooms richly on hover
      if (hover > 0.04) {
        drawOscilloscopeTrace(ctx, cx, cy, minDim, oscPhase * 1.24 + 2.6, 5.0, 4.0, oscAmpX * 0.94, oscAmpY * 1.06, oscTilt * 1.3, hover, 2);
      }
      ctx.restore();

      // 4. LAYER 4: Chromatic VHS Tracking Shimmer (delicate horizontal RGB-split drifting bands)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 2; b++) {
        // Periodic slow descent down the CRT screen, mostly calm with intermittent shimmer bursts
        const cycle = (trackPhase + b * 0.53) % 1.0;
        const bandY = lerp(-0.12, 1.12, cycle) * h;
        // Occasional gentle visibility pulse so tracking shimmer feels authentic and un-noisy
        const gate = Math.pow(0.5 + 0.5 * Math.sin(time * (0.9 + b * 0.65) + b * 2.4), 2.0);
        const vis = (0.14 + gate * 0.34 + hover * 0.34) * smoothstep(0.0, 0.14, cycle) * (1.0 - smoothstep(0.86, 1.0, cycle));
        if (vis <= 0.02) continue;

        const bandH = minDim * (0.042 + hover * 0.022);
        const rgbSplitY = (minDim / 320) * (2.2 + hover * 2.8);
        const jitterX = Math.sin(time * 27.0 + b * 9.0) * (minDim / 320) * (1.0 + hover * 3.5);

        if (sprTrackGreen) {
          ctx.globalAlpha = clamp(vis * 0.72, 0, 0.75);
          ctx.drawImage(sprTrackGreen, jitterX, bandY - rgbSplitY - bandH * 0.5, w, bandH);
        }
        if (sprTrackAmber && b === 0) {
          ctx.globalAlpha = clamp(vis * 0.60, 0, 0.70);
          ctx.drawImage(sprTrackAmber, -jitterX * 0.8, bandY - bandH * 0.5, w, bandH * 0.85);
        }
        if (sprTrackViolet) {
          ctx.globalAlpha = clamp(vis * (0.55 + hover * 0.35), 0, 0.75);
          ctx.drawImage(sprTrackViolet, -jitterX, bandY + rgbSplitY - bandH * 0.5, w, bandH);
        }
        if (sprTrackMagenta && hover > 0.15) {
          ctx.globalAlpha = clamp(vis * hover * 0.72, 0, 0.75);
          ctx.drawImage(sprTrackMagenta, jitterX * 1.2, bandY + rgbSplitY * 1.6 - bandH * 0.5, w, bandH * 0.8);
        }
      }
      ctx.restore();

      // Subtle velvet-black center contrast shield guarantees crisp white NL icon & label legibility
      if (centerShieldGrad) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = centerShieldGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.225, 0, TAU);
        ctx.fill();
      }

      // 3. LAYER 3: Subtle Curved CRT Scanlines, Top-Left Glass Specular Reflection & Vignette
      if (sprScanlines) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = lerp(0.55, 0.78, hover);
        ctx.drawImage(sprScanlines, 0, 0, w, h);
      }

      // Curved CRT glass specular reflection shifting naturally with pointer on hover
      if (sprGlassGlare) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const glareOffX = (ptrX - 0.5) * minDim * (0.04 + 0.16 * hover);
        const glareOffY = (ptrY - 0.5) * minDim * (0.04 + 0.14 * hover);
        ctx.globalAlpha = clamp(0.46 + hover * 0.34, 0, 0.85);
        ctx.drawImage(sprGlassGlare, glareOffX, glareOffY, w, h);
        ctx.restore();
      }

      // Velvet-black CRT outer vignette (#040308)
      if (sprVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(sprVignette, 0, 0, w, h);
      }

      ctx.restore();
    }
  };
})();
