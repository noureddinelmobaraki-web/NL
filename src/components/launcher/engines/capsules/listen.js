window.NL_ANIMATIONS = window.NL_ANIMATIONS || {};
window.NL_ANIMATIONS['listen'] = (() => {
  'use strict';

  const TAU = Math.PI * 2;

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

  function bakeVinylDisc(size) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const half = size * 0.5;
    const outerR = half * 0.96;
    const labelR = half * 0.34;

    // Dark obsidian-emerald glass disc base
    const base = g.createRadialGradient(half, half, labelR * 0.4, half, half, outerR);
    base.addColorStop(0.0, '#020605');
    base.addColorStop(0.32, '#05100c');
    base.addColorStop(0.68, '#081712');
    base.addColorStop(0.92, '#040d0a');
    base.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = base;
    g.beginPath();
    g.arc(half, half, outerR, 0, TAU);
    g.fill();

    // 54 fine concentric micro-grooves with subtle track-band variation
    const grooveCount = 54;
    for (let i = 0; i < grooveCount; i++) {
      const f = i / (grooveCount - 1);
      const r = lerp(labelR * 1.08, outerR * 0.955, f);
      // Track break bands at two radial positions for authentic vinyl realism
      const isLeadGap = Math.abs(f - 0.34) < 0.022 || Math.abs(f - 0.71) < 0.022;
      if (isLeadGap) {
        g.strokeStyle = 'rgba(0, 230, 118, 0.16)';
        g.lineWidth = 1.2;
      } else {
        const mod = 0.5 + 0.5 * Math.sin(i * 1.9 + f * 9.0);
        const alpha = 0.045 + mod * 0.085;
        g.strokeStyle = i % 3 === 0
          ? `rgba(29, 233, 182, ${alpha.toFixed(3)})`
          : `rgba(180, 255, 226, ${(alpha * 0.72).toFixed(3)})`;
        g.lineWidth = 0.65;
      }
      g.beginPath();
      g.arc(half, half, r, 0, TAU);
      g.stroke();
    }

    // Center obsidian label recess (keeps white icon/text high-contrast)
    const hub = g.createRadialGradient(half, half, 0, half, half, labelR);
    hub.addColorStop(0.0, 'rgba(1, 5, 4, 0.96)');
    hub.addColorStop(0.74, 'rgba(3, 12, 9, 0.92)');
    hub.addColorStop(0.94, 'rgba(0, 230, 118, 0.24)');
    hub.addColorStop(1.0, 'rgba(29, 233, 182, 0.0)');
    g.fillStyle = hub;
    g.beginPath();
    g.arc(half, half, labelR, 0, TAU);
    g.fill();

    // Center label bevel & spindle ring
    g.strokeStyle = 'rgba(29, 233, 182, 0.32)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(half, half, labelR * 0.96, 0, TAU);
    g.stroke();

    // Outer glass rim bevel
    g.strokeStyle = 'rgba(0, 230, 118, 0.34)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(half, half, outerR * 0.975, 0, TAU);
    g.stroke();

    return c;
  }

  function bakeVinylSheen(size) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const half = size * 0.5;
    const outerR = half * 0.95;
    const innerR = half * 0.35;

    // Clip to annular groove ring so center stays dark and legible
    g.save();
    g.beginPath();
    g.arc(half, half, outerR, 0, TAU);
    g.arc(half, half, innerR, 0, TAU, true);
    g.clip();

    // Dual opposing anisotropic specular wedges (classic vinyl groove light reflection)
    for (let side = 0; side < 2; side++) {
      const baseAngle = side * Math.PI - 0.58;
      // Soft emerald/mint outer sheen wedge
      const slices = 11;
      for (let s = 0; s < slices; s++) {
        const f = s / (slices - 1); // 0..1
        const spread = lerp(0.56, 0.055, f);
        const alpha = lerp(0.028, 0.16, f * f);
        const grad = g.createRadialGradient(half, half, innerR, half, half, outerR);
        if (f < 0.45) {
          grad.addColorStop(0.0, 'rgba(0, 230, 118, 0.0)');
          grad.addColorStop(0.35, 'rgba(29, 233, 182, 0.85)');
          grad.addColorStop(0.75, 'rgba(224, 64, 251, 0.55)');
          grad.addColorStop(1.0, 'rgba(0, 230, 118, 0.0)');
        } else {
          grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
          grad.addColorStop(0.38, 'rgba(220, 255, 245, 0.95)');
          grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.90)');
          grad.addColorStop(1.0, 'rgba(29, 233, 182, 0.0)');
        }
        g.save();
        g.globalAlpha = alpha;
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(half, half);
        g.arc(half, half, outerR, baseAngle - spread, baseAngle + spread);
        g.closePath();
        g.fill();
        g.restore();
      }
    }

    g.restore();
    return c;
  }

  function bakePressureRing(size, colInner, colMid, colOuter) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;
    const grad = g.createRadialGradient(half, half, half * 0.62, half, half, half);
    grad.addColorStop(0.0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.55, colInner);
    grad.addColorStop(0.78, colMid);
    grad.addColorStop(0.90, colOuter);
    grad.addColorStop(1.0, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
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
    grad.addColorStop(0.60, 'rgba(1, 7, 5, 0.16)');
    grad.addColorStop(0.84, 'rgba(1, 5, 4, 0.64)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.94)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  // Private pre-allocated state
  let initialized = false;
  let lastT = -1;
  let beatClock = 0;
  let vinylClock = 0;
  let ringClock = 0;
  let sheenClock = 0;
  let waveClock = 0;
  let specClock = 0;

  // Offscreen pre-baked sprites
  let sprVinylDisc = null;
  let sprVinylSheen = null;
  let sprGlowEmerald = null;
  let sprGlowMint = null;
  let sprGlowOrchid = null;
  let sprGlowWhite = null;
  let sprRingEmerald = null;
  let sprRingMint = null;
  let sprRingOrchid = null;
  let sprVignette = null;

  // Cached size-dependent gradients
  let cachedW = -1;
  let cachedH = -1;
  let bgGrad = null;
  let centerShieldGrad = null;

  // 64-bar harmonic circular audio spectrum buffers
  const BAR_COUNT = 64;
  const barAngle = new Float32Array(BAR_COUNT);
  const barCos = new Float32Array(BAR_COUNT);
  const barSin = new Float32Array(BAR_COUNT);
  const barBandWeight = new Float32Array(BAR_COUNT);
  const barPhaseSeed = new Float32Array(BAR_COUNT);
  const barValues = new Float32Array(BAR_COUNT);

  // 3 flowing Lissajous acoustic ribbon buffers (72 samples each)
  const WAVE_PTS = 72;
  const waveX = new Float32Array(WAVE_PTS);
  const waveY = new Float32Array(WAVE_PTS);

  // Acoustic pressure wave ring count
  const RING_COUNT = 5;

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  function ensureSizeCache(ctx, w, h) {
    if (w === cachedW && h === cachedH && bgGrad && centerShieldGrad) return;
    cachedW = w;
    cachedH = h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.max(w, h) * 0.64;

    bgGrad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
    bgGrad.addColorStop(0.0, '#061611');
    bgGrad.addColorStop(0.42, '#040d0a');
    bgGrad.addColorStop(0.76, '#020605');
    bgGrad.addColorStop(1.0, '#000000');

    const shieldR = Math.min(w, h) * 0.25;
    centerShieldGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, shieldR);
    centerShieldGrad.addColorStop(0.0, 'rgba(1, 5, 4, 0.72)');
    centerShieldGrad.addColorStop(0.62, 'rgba(2, 9, 7, 0.36)');
    centerShieldGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }

  function computeBeatPulse(phase) {
    // Sharp punchy kick envelope with exponential decay
    const frac = phase - Math.floor(phase);
    const attack = smoothstep(0.0, 0.055, frac);
    const decay = Math.exp(-frac * 5.2);
    return attack * decay;
  }

  function drawLissajousRibbon(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, idx, beatKick) {
    // Distinct harmonic frequency ratios per ribbon
    const freqX = idx === 0 ? 2.0 : idx === 1 ? 3.0 : 4.0;
    const freqY = idx === 0 ? 3.0 : idx === 1 ? 2.0 : 3.0;
    const speedSign = idx === 0 ? 0.58 : idx === 1 ? -0.46 : 0.72;
    const phaseShift = waveClock * speedSign + idx * 2.094 + (ptrX - 0.5) * (0.45 + 1.15 * hover);
    const tiltShift = (ptrY - 0.5) * (0.28 + 0.72 * hover);

    const ampBase = minDim * (idx === 0 ? 0.38 : idx === 1 ? 0.34 : 0.30);
    const ampScale = ampBase * (1.0 + hover * 0.12 + beatKick * (0.045 + 0.055 * hover));
    const ySquash = lerp(0.56, 0.68, idx / 2) + tiltShift * 0.12;

    // Compute smooth Lissajous closed harmonic orbit with acoustic modulation
    for (let i = 0; i < WAVE_PTS; i++) {
      const f = i / (WAVE_PTS - 1);
      const u = f * TAU;
      const harmonicRipple =
        Math.sin(u * 5.0 - waveClock * 2.6 + idx) * (0.028 + 0.045 * hover + beatKick * 0.03);
      const rMod = 1.0 + harmonicRipple;

      const lx = Math.sin(freqX * u + phaseShift) * ampScale * rMod;
      const ly = Math.sin(freqY * u + phaseShift * 0.7 + tiltShift) * ampScale * ySquash * rMod;

      // Rotate each ribbon slightly for lush 3D acoustic weaving
      const rot = (idx - 1) * 0.52 + time * 0.09 * (idx === 1 ? -1 : 1);
      const cr = Math.cos(rot);
      const sr = Math.sin(rot);
      waveX[i] = cx + lx * cr - ly * sr;
      waveY[i] = cy + lx * sr + ly * cr;
    }

    // Build smooth quadratic midpoint spline path once, stroke twice (glow ribbon + razor core)
    ctx.beginPath();
    ctx.moveTo(waveX[0], waveY[0]);
    for (let i = 1; i < WAVE_PTS - 1; i++) {
      const mx = (waveX[i] + waveX[i + 1]) * 0.5;
      const my = (waveY[i] + waveY[i + 1]) * 0.5;
      ctx.quadraticCurveTo(waveX[i], waveY[i], mx, my);
    }
    ctx.lineTo(waveX[WAVE_PTS - 1], waveY[WAVE_PTS - 1]);

    // Soft additive ribbon body
    const bodyAlpha = idx === 2
      ? lerp(0.10, 0.36, hover) + beatKick * 0.10 // Orchid ignites strongly on hover
      : lerp(0.16, 0.32, hover) + beatKick * 0.08;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = (minDim / 320) * (idx === 0 ? 5.2 : idx === 1 ? 4.4 : 4.0) * (1.0 + hover * 0.25);
    if (idx === 0) {
      ctx.strokeStyle = `rgba(0, 230, 118, ${bodyAlpha.toFixed(3)})`;
    } else if (idx === 1) {
      ctx.strokeStyle = `rgba(29, 233, 182, ${bodyAlpha.toFixed(3)})`;
    } else {
      ctx.strokeStyle = `rgba(224, 64, 251, ${bodyAlpha.toFixed(3)})`;
    }
    ctx.stroke();

    // Crisp luminous acoustic filament core
    const coreAlpha = idx === 2
      ? lerp(0.24, 0.78, hover) + beatKick * 0.14
      : lerp(0.42, 0.80, hover) + beatKick * 0.12;
    ctx.lineWidth = (minDim / 320) * (1.15 + hover * 0.45);
    if (idx === 0) {
      ctx.strokeStyle = `rgba(120, 255, 190, ${clamp(coreAlpha, 0, 1).toFixed(3)})`;
    } else if (idx === 1) {
      ctx.strokeStyle = `rgba(195, 255, 245, ${clamp(coreAlpha, 0, 1).toFixed(3)})`;
    } else {
      ctx.strokeStyle = `rgba(244, 170, 255, ${clamp(coreAlpha, 0, 1).toFixed(3)})`;
    }
    ctx.stroke();
  }

  return {
    id: 'listen',

    init() {
      if (initialized) return;
      initialized = true;

      // Precompute 64 circular spectrum bin trig & musical formant weights
      for (let i = 0; i < BAR_COUNT; i++) {
        const a = (i / BAR_COUNT) * TAU - Math.PI * 0.5;
        barAngle[i] = a;
        barCos[i] = Math.cos(a);
        barSin[i] = Math.sin(a);
        // Symmetric spectrum curve: bass anchors at 4 cardinal lobes, vocals mid, crisp treble between
        const norm = (i % 16) / 16;
        barBandWeight[i] = 0.65 + 0.35 * Math.cos(norm * TAU);
        barPhaseSeed[i] = ((i * 2654435761) >>> 0) / 4294967296 * TAU;
      }

      // Pre-bake dark-glass vinyl disc & dual-wedge specular sheen
      sprVinylDisc = bakeVinylDisc(256);
      sprVinylSheen = bakeVinylSheen(256);

      // Pre-bake additive radial glows
      sprGlowEmerald = bakeRadialGlow(48, [
        [0.0, 'rgba(220, 255, 236, 0.98)'],
        [0.25, 'rgba(0, 230, 118, 0.85)'],
        [0.62, 'rgba(0, 230, 118, 0.20)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowMint = bakeRadialGlow(48, [
        [0.0, 'rgba(235, 255, 252, 0.98)'],
        [0.26, 'rgba(29, 233, 182, 0.82)'],
        [0.64, 'rgba(0, 230, 118, 0.18)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowOrchid = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 228, 255, 0.98)'],
        [0.26, 'rgba(224, 64, 251, 0.85)'],
        [0.64, 'rgba(224, 64, 251, 0.20)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowWhite = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 255, 255, 1.0)'],
        [0.24, 'rgba(210, 255, 240, 0.72)'],
        [0.60, 'rgba(29, 233, 182, 0.14)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);

      // Pre-bake expanding acoustic pressure rings
      sprRingEmerald = bakePressureRing(
        256,
        'rgba(0, 230, 118, 0.08)',
        'rgba(0, 230, 118, 0.54)',
        'rgba(29, 233, 182, 0.16)'
      );
      sprRingMint = bakePressureRing(
        256,
        'rgba(29, 233, 182, 0.06)',
        'rgba(29, 233, 182, 0.48)',
        'rgba(255, 255, 255, 0.14)'
      );
      sprRingOrchid = bakePressureRing(
        256,
        'rgba(224, 64, 251, 0.07)',
        'rgba(224, 64, 251, 0.56)',
        'rgba(255, 210, 255, 0.14)'
      );

      // Pre-bake dark obsidian-emerald vignette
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

      // Procedural musical beat clock (meditative ~96 BPM at rest -> energized ~134 BPM on hover)
      beatClock += dt * lerp(1.6, 2.25, hover);
      vinylClock += dt * lerp(0.42, 1.35, hover);
      ringClock += dt * lerp(0.32, 0.58, hover);
      sheenClock += dt * lerp(0.18, 0.65, hover);
      waveClock += dt * lerp(1.0, 1.85, hover);
      specClock += dt * lerp(0.08, 0.22, hover);

      const minDim = Math.min(w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      ensureSizeCache(ctx, w, h);

      const beatPhase = beatClock;
      const beatKick = computeBeatPulse(beatPhase) + 0.35 * computeBeatPulse(beatPhase * 0.5 + 0.25);
      const energyBoost = 1.0 + hover * 0.72 + (active ? 0.14 : 0);

      // 3D vinyl disc perspective tilt responds smoothly to pointer
      const tiltX = (ptrX - 0.5) * (0.06 + 0.16 * hover);
      const tiltY = (ptrY - 0.5) * (0.05 + 0.14 * hover);
      const discTiltAngle = -0.14 + tiltX * 1.1 + Math.sin(time * 0.45) * 0.04;
      const discScaleY = clamp(0.84 - Math.abs(tiltY) * 0.25 + tiltY * 0.18, 0.68, 0.94);

      ctx.save();

      // 0. Deep obsidian-emerald audio void
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad || '#020806';
      ctx.fillRect(0, 0, w, h);

      // 4. LAYER 4: Expanding Acoustic Pressure Rings pulsing on procedural beats
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < RING_COUNT; r++) {
        const life = (ringClock + r / RING_COUNT) % 1;
        const easeOut = 1.0 - (1.0 - life) * (1.0 - life);
        const radius = minDim * lerp(0.18, 0.56, easeOut);
        // Smooth fade in from vinyl core, fade out completely into dark outer vignette
        const fadeIn = smoothstep(0.0, 0.14, life);
        const fadeOut = 1.0 - smoothstep(0.45, 1.0, life);
        const pulseMod = 0.78 + 0.42 * beatKick;
        const isOrchid = r === 1 || r === 3;
        const alpha = fadeIn * fadeOut * pulseMod * (isOrchid ? lerp(0.12, 0.52, hover) : lerp(0.28, 0.54, hover));

        const spr = isOrchid ? sprRingOrchid : r % 2 === 0 ? sprRingEmerald : sprRingMint;
        if (spr && alpha > 0.01) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(discTiltAngle * 0.5);
          ctx.scale(1, lerp(0.92, discScaleY, 0.5));
          ctx.globalAlpha = clamp(alpha, 0, 0.85);
          ctx.drawImage(spr, -radius, -radius, radius * 2, radius * 2);
          ctx.restore();
        }
      }
      ctx.restore();

      // 1. LAYER 1: 3D Dark-Glass Vinyl Disc with micro-grooves & dual-wedge specular sheen
      const discR = minDim * (0.33 + beatKick * (0.008 + 0.010 * hover));
      const vinylSpin = vinylClock;
      const sheenSweep =
        -0.45 + Math.sin(sheenClock * 2.4) * 0.38 + (ptrX - 0.5) * (0.55 + 0.85 * hover) + sheenClock;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(discTiltAngle);
      ctx.scale(1, discScaleY);

      // Rotating dark-glass micro-groove platter
      if (sprVinylDisc) {
        ctx.save();
        ctx.rotate(vinylSpin);
        ctx.globalAlpha = 0.96;
        ctx.drawImage(sprVinylDisc, -discR, -discR, discR * 2, discR * 2);
        ctx.restore();
      }

      // Subtle glowing emerald rim highlight on platter outer glass bevel
      ctx.strokeStyle = `rgba(0, 230, 118, ${(0.22 + hover * 0.34 + beatKick * 0.14).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, discR * 0.94, 0, TAU);
      ctx.stroke();

      // Dual-wedge specular glass sheen sweeping across the micro-grooves
      if (sprVinylSheen) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.rotate(sheenSweep);
        ctx.globalAlpha = clamp(0.44 + hover * 0.42 + beatKick * 0.10, 0, 0.95);
        ctx.drawImage(sprVinylSheen, -discR, -discR, discR * 2, discR * 2);

        // Counter-sheen orchid refraction wedge ignites on hover
        if (hover > 0.04) {
          ctx.rotate(Math.PI * 0.52);
          ctx.globalAlpha = hover * 0.38;
          ctx.drawImage(sprVinylSheen, -discR * 0.96, -discR * 0.96, discR * 1.92, discR * 1.92);
        }
        ctx.restore();
      }

      // Delicate rotating vinyl stylus light glint orbiting outer groove track
      const glintAng = vinylSpin * 1.5;
      const gx = Math.cos(glintAng) * discR * 0.72;
      const gy = Math.sin(glintAng) * discR * 0.72;
      if (sprGlowWhite) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.32 + hover * 0.38;
        const gs = discR * 0.24;
        ctx.drawImage(sprGlowWhite, gx - gs * 0.5, gy - gs * 0.5, gs, gs);
        ctx.restore();
      }
      ctx.restore();

      // 3. LAYER 3: Three Flowing Lissajous Sound Ribbons (emerald, aqua mint, orchid)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawLissajousRibbon(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, 0, beatKick);
      drawLissajousRibbon(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, 1, beatKick);
      drawLissajousRibbon(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, 2, beatKick);
      ctx.restore();

      // 2. LAYER 2: 64-Bar Harmonic Circular Audio Spectrum
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(discTiltAngle * 0.65);
      ctx.scale(1, lerp(0.92, discScaleY, 0.55));
      ctx.globalCompositeOperation = 'lighter';

      const baseRingR = minDim * 0.315;
      const maxBarLen = minDim * lerp(0.088, 0.148, hover);
      const specSpin = specClock;
      const ptrPhaseBias = (ptrX - 0.5) * 2.2 * hover + (ptrY - 0.5) * 1.4 * hover;

      // Pass 1: Evaluate multi-octave procedural sine harmonics for all 64 bars
      for (let i = 0; i < BAR_COUNT; i++) {
        const a = barAngle[i];
        // Bass kick octave (4-fold low harmonic)
        const bass =
          (0.5 + 0.5 * Math.cos(a * 4.0 - waveClock * 1.6 + ptrPhaseBias)) *
          (0.32 + beatKick * 0.68);
        // Vocal mid formant sweeping wave (6-fold & 9-fold)
        const mid =
          (0.5 + 0.5 * Math.sin(a * 6.0 + waveClock * 2.5 + barPhaseSeed[i] * 0.25)) *
          (0.5 + 0.5 * Math.cos(a * 3.0 - waveClock * 1.9));
        // Treble crisp high-frequency shimmer (13-fold & 19-fold)
        const treble =
          (0.5 + 0.5 * Math.sin(a * 13.0 - waveClock * 5.2 + barPhaseSeed[i])) *
          (0.45 + 0.55 * Math.sin(a * 19.0 + waveClock * 4.1));

        const raw = (bass * 0.48 + mid * 0.34 + treble * 0.18) * barBandWeight[i];
        barValues[i] = clamp(raw * energyBoost * 0.78 + 0.10, 0.08, 1.15);
      }

      // Pass 2: Render 64 liquid-glass frequency bars + glowing harmonic tip beads
      const cosSpin = Math.cos(specSpin);
      const sinSpin = Math.sin(specSpin);
      const barWidth = Math.max(1.6, (minDim / 320) * 2.5);
      ctx.lineCap = 'round';

      for (let i = 0; i < BAR_COUNT; i++) {
        const val = barValues[i];
        const c = barCos[i] * cosSpin - barSin[i] * sinSpin;
        const sVal = barSin[i] * cosSpin + barCos[i] * sinSpin;

        const r0 = baseRingR - maxBarLen * 0.12 * val;
        const r1 = baseRingR + maxBarLen * val;
        const x0 = c * r0;
        const y0 = sVal * r0;
        const x1 = c * r1;
        const y1 = sVal * r1;

        // Smooth color choreography: NL Emerald base -> Aqua Mint mid -> Orchid/White peaks on hover
        const orchidMix = smoothstep(0.55, 1.05, val) * (0.15 + 0.85 * hover);
        const mintMix = smoothstep(0.25, 0.75, val);
        const rr = Math.round(lerp(lerp(0, 29, mintMix), 224, orchidMix));
        const gg = Math.round(lerp(lerp(230, 233, mintMix), 64, orchidMix));
        const bb = Math.round(lerp(lerp(118, 182, mintMix), 251, orchidMix));
        const barAlpha = clamp(0.32 + val * (0.46 + hover * 0.22), 0.2, 0.94);

        ctx.strokeStyle = `rgba(${rr}, ${gg}, ${bb}, ${barAlpha.toFixed(3)})`;
        ctx.lineWidth = barWidth;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // Specular white highlight cap on strong peaks
        if (val > 0.62) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${clamp((val - 0.55) * 1.1, 0, 0.88).toFixed(3)})`;
          ctx.lineWidth = barWidth * 0.65;
          ctx.beginPath();
          ctx.moveTo(c * lerp(r0, r1, 0.78), sVal * lerp(r0, r1, 0.78));
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }

        // Pre-baked additive glow bead at bar tips (every other bar or high peak for crisp clarity)
        if ((i & 1) === 0 || val > 0.68) {
          const tipSpr = orchidMix > 0.42
            ? sprGlowOrchid
            : val > 0.78
              ? sprGlowWhite
              : (i & 3) === 0
                ? sprGlowMint
                : sprGlowEmerald;
          if (tipSpr) {
            const beadR = (minDim / 320) * (4.5 + val * (5.5 + hover * 4.0));
            ctx.globalAlpha = clamp(0.26 + val * (0.48 + hover * 0.24), 0, 0.95);
            ctx.drawImage(tipSpr, x1 - beadR, y1 - beadR, beadR * 2, beadR * 2);
            ctx.globalAlpha = 1;
          }
        }
      }

      // Smooth connecting harmonic envelope contour wrapping the spectrum tips
      ctx.beginPath();
      for (let i = 0; i <= BAR_COUNT; i++) {
        const idx = i % BAR_COUNT;
        const val = barValues[idx];
        const c = barCos[idx] * cosSpin - barSin[idx] * sinSpin;
        const sVal = barSin[idx] * cosSpin + barCos[idx] * sinSpin;
        const r = baseRingR + maxBarLen * val;
        const px = c * r;
        const py = sVal * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(29, 233, 182, ${(0.22 + hover * 0.26).toFixed(3)})`;
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();

      // Subtle dark glass optical shield at exact center to guarantee crisp white icon & label legibility
      if (centerShieldGrad) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = centerShieldGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.25, 0, TAU);
        ctx.fill();
      }

      // 5. Sculptural obsidian-emerald outer vignette
      if (sprVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(sprVignette, 0, 0, w, h);
      }

      ctx.restore();
    }
  };
})();
