window.NL_ANIMATIONS = window.NL_ANIMATIONS || {};
window.NL_ANIMATIONS['browser-tools'] = (() => {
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

  // Asymmetric optical cutout laser blade: razor bright leading edge on right (x = 0.84*w), feathered wake trailing left
  function bakeLaserBlade(w, h) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    // Horizontal wake profile (trailing wake from x=0 -> sharp leading laser line at x=0.84*w -> slight forward bloom)
    const wake = g.createLinearGradient(0, 0, w, 0);
    wake.addColorStop(0.0, 'rgba(0, 176, 255, 0)');
    wake.addColorStop(0.32, 'rgba(213, 0, 249, 0.08)');
    wake.addColorStop(0.64, 'rgba(0, 176, 255, 0.24)');
    wake.addColorStop(0.80, 'rgba(0, 176, 255, 0.65)');
    wake.addColorStop(0.84, 'rgba(225, 250, 255, 0.98)');
    wake.addColorStop(0.87, 'rgba(0, 176, 255, 0.42)');
    wake.addColorStop(1.0, 'rgba(0, 176, 255, 0)');

    g.fillStyle = wake;
    g.fillRect(0, 0, w, h);

    // Mask top & bottom ends smoothly with vertical soft taper
    g.globalCompositeOperation = 'destination-in';
    const vMask = g.createLinearGradient(0, 0, 0, h);
    vMask.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    vMask.addColorStop(0.14, 'rgba(255, 255, 255, 1)');
    vMask.addColorStop(0.86, 'rgba(255, 255, 255, 1)');
    vMask.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    g.fillStyle = vMask;
    g.fillRect(0, 0, w, h);

    // Razor core laser filament along x = 0.84 * w
    g.globalCompositeOperation = 'source-over';
    const edgeX = w * 0.84;
    const core = g.createLinearGradient(0, 0, 0, h);
    core.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    core.addColorStop(0.18, 'rgba(210, 246, 255, 0.92)');
    core.addColorStop(0.50, 'rgba(255, 255, 255, 1.0)');
    core.addColorStop(0.82, 'rgba(210, 246, 255, 0.92)');
    core.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    g.fillStyle = core;
    g.fillRect(edgeX - 1.2, 0, 2.4, h);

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
    grad.addColorStop(0.62, 'rgba(3, 5, 10, 0.18)');
    grad.addColorStop(0.86, 'rgba(2, 4, 9, 0.66)');
    grad.addColorStop(1.0, 'rgba(1, 2, 5, 0.95)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  let initialized = false;
  let lastT = -1;
  let scanPhase = 0;
  let morphPhase = 0;
  let playheadPhase = 0;

  // Offscreen sprites
  let sprLaserBlade = null;
  let sprGlowBlue = null;
  let sprGlowPink = null;
  let sprGlowOrange = null;
  let sprGlowPurple = null;
  let sprVignette = null;

  // Cached size-dependent gradients
  let cachedW = -1;
  let cachedH = -1;
  let bgGrad = null;
  let centerShieldGrad = null;

  // Dynamic Optical Blueprint Grid (11x11 = 121 points in normalized [-0.46, 0.46])
  const GRID_N = 11;
  const GRID_TOTAL = GRID_N * GRID_N;
  const gridNX = new Float32Array(GRID_TOTAL);
  const gridNY = new Float32Array(GRID_TOTAL);
  const gridAxis = new Float32Array(GRID_N);

  // 72 Kinetic Timeline Micro-Tick LUTs
  const TICK_COUNT = 72;
  const tickCos = new Float32Array(TICK_COUNT);
  const tickSin = new Float32Array(TICK_COUNT);

  // Timeline clip block metadata (8 stylized editing blocks along circular tracks)
  const CLIP_COUNT = 8;
  const clipStart = new Float32Array(CLIP_COUNT);
  const clipLen = new Float32Array(CLIP_COUNT);
  const clipTrack = new Uint8Array(CLIP_COUNT); // 0: outer, 1: inner
  const clipColor = new Uint8Array(CLIP_COUNT); // 0: blue, 1: purple, 2: pink, 3: orange

  // 3 Morphing Cubic Bezier Vector Splines (each morphs smoothly across 3 geometric pose keyframes)
  // Layout per spline per pose: 8 floats [ax0, ay0, cx0, cy0, cx1, cy1, ax1, ay1]
  // 3 splines x 3 poses x 8 floats = 72 floats
  const SPLINE_COUNT = 3;
  const POSE_COUNT = 3;
  const splinePoses = new Float32Array(SPLINE_COUNT * POSE_COUNT * 8);
  // Per-frame interpolated active spline coordinates (3 splines x 8 floats)
  const curSpline = new Float32Array(SPLINE_COUNT * 8);

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  function ensureSizeCache(ctx, w, h) {
    if (w === cachedW && h === cachedH && bgGrad && centerShieldGrad) return;
    cachedW = w;
    cachedH = h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.max(w, h) * 0.64;

    bgGrad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
    bgGrad.addColorStop(0.0, '#071121');
    bgGrad.addColorStop(0.45, '#040812');
    bgGrad.addColorStop(0.80, '#03050a');
    bgGrad.addColorStop(1.0, '#010205');

    const shieldR = Math.min(w, h) * 0.23;
    centerShieldGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, shieldR);
    centerShieldGrad.addColorStop(0.0, 'rgba(3, 5, 10, 0.72)');
    centerShieldGrad.addColorStop(0.64, 'rgba(3, 5, 10, 0.30)');
    centerShieldGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }

  function drawVectorSplines(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, scanDistFnCx, scanDistFnCy, scanNx, scanNy, scanPos) {
    const scale = minDim;
    const ptrBiasX = (ptrX - 0.5) * (0.015 + 0.045 * hover);
    const ptrBiasY = (ptrY - 0.5) * (0.015 + 0.045 * hover);

    // Smooth continuous cyclic blend across 3 curated studio design forms
    const cycle = morphPhase % POSE_COUNT;
    const poseA = Math.floor(cycle);
    const poseB = (poseA + 1) % POSE_COUNT;
    const rawFrac = cycle - poseA;
    // Dwell briefly on clean studio forms, then glide swiftly to next form
    const blend = smoothstep(0.12, 0.88, rawFrac);

    for (let s = 0; s < SPLINE_COUNT; s++) {
      const idxA = (s * POSE_COUNT + poseA) * 8;
      const idxB = (s * POSE_COUNT + poseB) * 8;
      const outBase = s * 8;
      const breath = Math.sin(time * (1.2 + s * 0.35) + s * 2.1) * 0.018;

      for (let k = 0; k < 8; k++) {
        let v = lerp(splinePoses[idxA + k], splinePoses[idxB + k], blend);
        // Subtle organic studio oscillation + pointer influence on control handles
        if (k === 2 || k === 4) v += ptrBiasX * (k === 2 ? 1.2 : -1.2) + breath;
        if (k === 3 || k === 5) v += ptrBiasY * (k === 3 ? 1.2 : -1.2) - breath;
        curSpline[outBase + k] = (k % 2 === 0 ? cx : cy) + v * scale;
      }

      const ax0 = curSpline[outBase + 0], ay0 = curSpline[outBase + 1];
      const cx0 = curSpline[outBase + 2], cy0 = curSpline[outBase + 3];
      const cx1 = curSpline[outBase + 4], cy1 = curSpline[outBase + 5];
      const ax1 = curSpline[outBase + 6], ay1 = curSpline[outBase + 7];

      // Check how closely the sweeping laser scanner illuminates this spline's midpoint
      const midX = (ax0 + ax1) * 0.5;
      const midY = (ay0 + ay1) * 0.5;
      const dScan = Math.abs((midX - scanDistFnCx) * scanNx + (midY - scanDistFnCy) * scanNy - scanPos);
      const scanBoost = 1.0 - smoothstep(0, minDim * 0.24, dScan);

      // 1. Wide luminous translucent curve body
      ctx.beginPath();
      ctx.moveTo(ax0, ay0);
      ctx.bezierCurveTo(cx0, cy0, cx1, cy1, ax1, ay1);

      const glowA = (0.16 + hover * 0.20 + scanBoost * 0.16);
      ctx.lineCap = 'round';
      ctx.lineWidth = (minDim / 320) * (5.2 + hover * 1.8);
      if (s === 0) ctx.strokeStyle = `rgba(0, 176, 255, ${glowA.toFixed(3)})`;
      else if (s === 1) ctx.strokeStyle = `rgba(213, 0, 249, ${glowA.toFixed(3)})`;
      else ctx.strokeStyle = `rgba(255, 64, 129, ${glowA.toFixed(3)})`;
      ctx.stroke();

      // 2. Crisp precision vector spline stroke
      const coreA = clamp(0.54 + hover * 0.34 + scanBoost * 0.16, 0, 0.96);
      ctx.lineWidth = (minDim / 320) * (1.45 + hover * 0.45);
      if (s === 0) ctx.strokeStyle = `rgba(110, 222, 255, ${coreA.toFixed(3)})`;
      else if (s === 1) ctx.strokeStyle = `rgba(234, 130, 255, ${coreA.toFixed(3)})`;
      else ctx.strokeStyle = `rgba(255, 132, 176, ${coreA.toFixed(3)})`;
      ctx.stroke();

      // 3. Bezier tangent handle lines (precision vector pen UI look, zero text)
      const handleA = clamp(0.28 + hover * 0.44 + scanBoost * 0.20, 0, 0.88);
      ctx.strokeStyle = `rgba(255, 64, 129, ${handleA.toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(ax0, ay0);
      ctx.lineTo(cx0, cy0);
      ctx.moveTo(ax1, ay1);
      ctx.lineTo(cx1, cy1);
      ctx.stroke();

      // 4. Glowing circular Bezier control handles (#ff4081 Vector Handle Pink)
      const hR = (minDim / 320) * (2.6 + hover * 0.9);
      ctx.fillStyle = `rgba(255, 64, 129, ${clamp(0.70 + hover * 0.28, 0, 1).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cx0, cy0, hR, 0, TAU);
      ctx.arc(cx1, cy1, hR, 0, TAU);
      ctx.fill();

      if (sprGlowPink) {
        const gR = hR * 3.2;
        ctx.globalAlpha = clamp(0.45 + hover * 0.42 + scanBoost * 0.22, 0, 0.95);
        ctx.drawImage(sprGlowPink, cx0 - gR, cy0 - gR, gR * 2, gR * 2);
        ctx.drawImage(sprGlowPink, cx1 - gR, cy1 - gR, gR * 2, gR * 2);
        ctx.globalAlpha = 1;
      }

      // 5. Anchor vertices (crisp diamond/square nodes in Studio Purple / Blueprint Blue + white core)
      const aR = (minDim / 320) * (3.4 + hover * 0.9);
      const ancSpr = s === 0 ? sprGlowBlue : sprGlowPurple;
      if (ancSpr) {
        const gA = aR * 3.1;
        ctx.globalAlpha = clamp(0.50 + hover * 0.40 + scanBoost * 0.22, 0, 0.96);
        ctx.drawImage(ancSpr, ax0 - gA, ay0 - gA, gA * 2, gA * 2);
        ctx.drawImage(ancSpr, ax1 - gA, ay1 - gA, gA * 2, gA * 2);
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = '#03050a';
      ctx.strokeStyle = s === 0 ? 'rgba(0, 176, 255, 0.95)' : 'rgba(213, 0, 249, 0.95)';
      ctx.lineWidth = 1.3;
      // Anchor 0 square
      ctx.beginPath();
      ctx.rect(ax0 - aR, ay0 - aR, aR * 2, aR * 2);
      ctx.fill();
      ctx.stroke();
      // Anchor 1 square
      ctx.beginPath();
      ctx.rect(ax1 - aR, ay1 - aR, aR * 2, aR * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawTimelineArc(ctx, cx, cy, minDim, time, hover, active) {
    const outerTrackR = minDim * 0.415;
    const innerTrackR = minDim * 0.375;
    const playheadAng = (playheadPhase * TAU) - PI * 0.5;

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle circular timeline rail rings
    ctx.strokeStyle = `rgba(0, 176, 255, ${(0.18 + 0.20 * hover).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, outerTrackR, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = `rgba(213, 0, 249, ${(0.14 + 0.18 * hover).toFixed(3)})`;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(0, 0, innerTrackR, 0, TAU);
    ctx.stroke();

    // 72 circular micro-tick frame markers (brighten briefly as orange playhead sweeps past!)
    for (let i = 0; i < TICK_COUNT; i++) {
      const tickAng = (i / TICK_COUNT) * TAU - PI * 0.5;
      // Angular distance from playhead wrapped to [-PI, PI]
      let dAng = (tickAng - playheadAng) % TAU;
      if (dAng > PI) dAng -= TAU;
      if (dAng < -PI) dAng += TAU;
      const nearHead = 1.0 - smoothstep(0.0, 0.45, Math.abs(dAng));

      const isMajor = (i % 6) === 0;
      const r0 = outerTrackR - (isMajor ? minDim * 0.020 : minDim * 0.011);
      const r1 = outerTrackR + (isMajor ? minDim * 0.012 : minDim * 0.005);

      const alpha = (isMajor ? 0.32 : 0.15) + hover * 0.20 + nearHead * 0.55;
      if (nearHead > 0.32) {
        ctx.strokeStyle = `rgba(255, 109, 0, ${clamp(alpha, 0, 0.95).toFixed(3)})`;
      } else {
        ctx.strokeStyle = `rgba(0, 176, 255, ${clamp(alpha, 0, 0.85).toFixed(3)})`;
      }
      ctx.lineWidth = isMajor ? 1.25 : 0.75;
      ctx.beginPath();
      ctx.moveTo(tickCos[i] * r0, tickSin[i] * r0);
      ctx.lineTo(tickCos[i] * r1, tickSin[i] * r1);
      ctx.stroke();
    }

    // Translucent curved video-editor timeline clip blocks sliding slowly along dual tracks
    const clipDrift = time * 0.04;
    ctx.lineCap = 'round';
    for (let c = 0; c < CLIP_COUNT; c++) {
      const r = clipTrack[c] === 0 ? lerp(innerTrackR, outerTrackR, 0.68) : lerp(innerTrackR, outerTrackR, 0.28);
      const a0 = clipStart[c] + (clipTrack[c] === 0 ? clipDrift : -clipDrift * 0.7);
      const a1 = a0 + clipLen[c];

      // Check if playhead overlaps clip block to highlight active clip
      let pRel = (playheadAng - a0) % TAU;
      if (pRel < 0) pRel += TAU;
      const isPlaying = pRel <= clipLen[c];

      const col = clipColor[c];
      const baseA = (isPlaying ? 0.46 : 0.20) + hover * 0.24;
      if (col === 0) ctx.strokeStyle = `rgba(0, 176, 255, ${clamp(baseA, 0, 0.88).toFixed(3)})`;
      else if (col === 1) ctx.strokeStyle = `rgba(213, 0, 249, ${clamp(baseA, 0, 0.88).toFixed(3)})`;
      else if (col === 2) ctx.strokeStyle = `rgba(255, 64, 129, ${clamp(baseA, 0, 0.88).toFixed(3)})`;
      else ctx.strokeStyle = `rgba(255, 109, 0, ${clamp(baseA, 0, 0.88).toFixed(3)})`;

      ctx.lineWidth = (minDim / 320) * (isPlaying ? 4.4 : 3.0);
      ctx.beginPath();
      ctx.arc(0, 0, r, a0, a1);
      ctx.stroke();
    }

    // Trailing orange motion arc behind playhead needle
    const trailSpan = lerp(0.28, 0.56, hover);
    ctx.strokeStyle = `rgba(255, 109, 0, ${(0.24 + 0.34 * hover).toFixed(3)})`;
    ctx.lineWidth = (minDim / 320) * 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, outerTrackR, playheadAng - trailSpan, playheadAng);
    ctx.stroke();

    // Animated Timeline Orange (#ff6d00) playhead needle
    const phCos = Math.cos(playheadAng);
    const phSin = Math.sin(playheadAng);
    const phIn = innerTrackR - minDim * 0.022;
    const phOut = outerTrackR + minDim * 0.030;

    ctx.strokeStyle = `rgba(255, 109, 0, ${(0.86 + (active ? 0.14 : 0)).toFixed(3)})`;
    ctx.lineWidth = (minDim / 320) * (2.0 + hover * 0.6);
    ctx.beginPath();
    ctx.moveTo(phCos * phIn, phSin * phIn);
    ctx.lineTo(phCos * phOut, phSin * phOut);
    ctx.stroke();

    // Specular white needle spine
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.90)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(phCos * (phIn + 2), phSin * (phIn + 2));
    ctx.lineTo(phCos * (phOut - 1), phSin * (phOut - 1));
    ctx.stroke();

    // Glowing playhead cap orb
    if (sprGlowOrange) {
      const capX = phCos * outerTrackR;
      const capY = phSin * outerTrackR;
      const capR = (minDim / 320) * (9.5 + hover * 5.5);
      ctx.globalAlpha = clamp(0.76 + hover * 0.24, 0, 1);
      ctx.drawImage(sprGlowOrange, capX - capR, capY - capR, capR * 2, capR * 2);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  return {
    id: 'browser-tools',

    init() {
      if (initialized) return;
      initialized = true;

      // Precompute 11x11 optical blueprint grid coordinates normalized to [-0.45, +0.45]
      let gIdx = 0;
      for (let row = 0; row < GRID_N; row++) {
        const ny = -0.45 + (row / (GRID_N - 1)) * 0.90;
        gridAxis[row] = ny;
        for (let col = 0; col < GRID_N; col++) {
          const nx = -0.45 + (col / (GRID_N - 1)) * 0.90;
          gridNX[gIdx] = nx;
          gridNY[gIdx] = ny;
          gIdx++;
        }
      }

      // Precompute 72 timeline radial tick cos/sin LUT
      for (let i = 0; i < TICK_COUNT; i++) {
        const a = (i / TICK_COUNT) * TAU - PI * 0.5;
        tickCos[i] = Math.cos(a);
        tickSin[i] = Math.sin(a);
      }

      // Precompute 8 stylized video-editor timeline clip arcs
      const cStarts = [0.10, 0.92, 1.85, 2.74, 3.62, 4.48, 5.20, 5.82];
      const cLens = [0.52, 0.64, 0.44, 0.58, 0.50, 0.46, 0.38, 0.34];
      const cTracks = [0, 1, 0, 1, 0, 1, 0, 1];
      const cCols = [0, 1, 2, 0, 3, 1, 0, 2];
      for (let i = 0; i < CLIP_COUNT; i++) {
        clipStart[i] = cStarts[i];
        clipLen[i] = cLens[i];
        clipTrack[i] = cTracks[i];
        clipColor[i] = cCols[i];
      }

      // Curated 3 morphing studio vector spline poses (3 splines x 3 poses x 8 coords)
      // Designed to frame the studio capsule gracefully with classic Bezier geometry
      const poseData = [
        // SPLINE 0 (Blueprint Blue): Upper sweeping studio arch -> Diagonal S-ribbon -> Crisp lens arc
        -0.31, -0.08, -0.18, -0.35, 0.18, -0.35, 0.31, -0.08,
        -0.30, 0.14, -0.26, -0.34, 0.24, 0.26, 0.30, -0.18,
        -0.26, -0.24, 0.02, -0.34, 0.34, -0.10, 0.26, 0.22,

        // SPLINE 1 (Studio Purple): Lower cradling studio curve -> Inverse S-ribbon -> Asymmetric vector loop
        0.31, 0.10, 0.18, 0.36, -0.18, 0.36, -0.31, 0.10,
        0.28, -0.16, 0.26, 0.32, -0.24, -0.28, -0.28, 0.18,
        0.24, 0.26, -0.06, 0.36, -0.34, 0.08, -0.24, -0.22,

        // SPLINE 2 (Vector Handle Pink): Framing vertical-diagonal design spline
        -0.24, -0.26, -0.36, 0.04, 0.36, -0.04, 0.24, 0.26,
        -0.16, -0.32, 0.30, -0.26, -0.30, 0.26, 0.16, 0.32,
        -0.32, 0.04, -0.12, -0.32, 0.14, 0.32, 0.32, -0.04
      ];
      for (let i = 0; i < poseData.length; i++) {
        splinePoses[i] = poseData[i];
      }

      // Pre-bake offscreen sprites
      sprLaserBlade = bakeLaserBlade(256, 160);
      sprGlowBlue = bakeRadialGlow(48, [
        [0.0, 'rgba(235, 252, 255, 1.0)'],
        [0.24, 'rgba(0, 176, 255, 0.90)'],
        [0.64, 'rgba(0, 176, 255, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowPink = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 232, 242, 1.0)'],
        [0.24, 'rgba(255, 64, 129, 0.90)'],
        [0.64, 'rgba(255, 64, 129, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowOrange = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 244, 214, 1.0)'],
        [0.26, 'rgba(255, 109, 0, 0.92)'],
        [0.64, 'rgba(255, 109, 0, 0.24)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprGlowPurple = bakeRadialGlow(48, [
        [0.0, 'rgba(252, 224, 255, 1.0)'],
        [0.26, 'rgba(213, 0, 249, 0.88)'],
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

      // Smooth dt-integrated studio clocks (brisk sweeps on hover, zero phase jumps)
      scanPhase += dt * lerp(0.32, 0.78, hover);
      morphPhase += dt * lerp(0.18, 0.44, hover);
      playheadPhase += dt * lerp(0.11, 0.28, hover) + (active ? dt * 0.06 : 0);

      const minDim = Math.min(w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      ensureSizeCache(ctx, w, h);

      // Diagonal sweeping laser cutout scanner kinematics (-36 deg studio diagonal)
      const scanAngle = -0.62 + (ptrX - 0.5) * 0.14 * hover;
      const scanNx = Math.cos(scanAngle); // normal perpendicular to laser edge (direction of travel)
      const scanNy = Math.sin(scanAngle);
      // Smooth continuous sweep back and forth across capsule [-0.58 .. +0.58] * minDim
      const scanCycle = scanPhase % 1.0;
      // Forward pass 0 -> 1 with crisp optical ease, sweeping left-to-right repeatedly
      const scanPos = lerp(-0.62, 0.62, smoothstep(0.0, 1.0, scanCycle)) * minDim;

      // Pointer & nearest blueprint grid magnetic snapping coordinates (for hover smart guides)
      const ptrScreenX = ptrX * w;
      const ptrScreenY = ptrY * h;
      const ptrNormX = (ptrScreenX - cx) / minDim;
      const ptrNormY = (ptrScreenY - cy) / minDim;

      // Find nearest blueprint grid row & column index
      const gridStep = 0.90 / (GRID_N - 1);
      const snapCol = clamp(Math.round((ptrNormX + 0.45) / gridStep), 0, GRID_N - 1);
      const snapRow = clamp(Math.round((ptrNormY + 0.45) / gridStep), 0, GRID_N - 1);
      const snapGridX = cx + gridAxis[snapCol] * minDim;
      const snapGridY = cy + gridAxis[snapRow] * minDim;

      // Magnetic crosshair smoothly pulls toward nearest blueprint grid intersection
      const distToSnap = Math.sqrt((ptrScreenX - snapGridX) * (ptrScreenX - snapGridX) + (ptrScreenY - snapGridY) * (ptrScreenY - snapGridY));
      const magPull = (1.0 - smoothstep(0, minDim * 0.075, distToSnap)) * hover * 0.68;
      const crossX = lerp(ptrScreenX, snapGridX, magPull);
      const crossY = lerp(ptrScreenY, snapGridY, magPull);

      ctx.save();

      // 0. Dark-glass studio void (#03050a)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad || '#03050a';
      ctx.fillRect(0, 0, w, h);

      // 1. LAYER 1: Dynamic Optical Blueprint Grid (dot/crosshair matrix revealed near scanner & magnetic crosshair)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const scanBand = minDim * lerp(0.19, 0.25, hover);
      const ptrBand = minDim * 0.24;
      const cellPx = gridStep * minDim;

      for (let i = 0; i < GRID_TOTAL; i++) {
        const gx = cx + gridNX[i] * minDim;
        const gy = cy + gridNY[i] * minDim;

        // Signed distance relative to moving diagonal laser blade (negative = behind blade in its luminous wake!)
        const proj = (gx - cx) * scanNx + (gy - cy) * scanNy;
        const delta = proj - scanPos;
        let scanReveal = 0;
        if (delta <= 0 && delta > -scanBand * 1.35) {
          // Trailing illuminated wake behind the blade
          scanReveal = 1.0 - (-delta) / (scanBand * 1.35);
          scanReveal = scanReveal * scanReveal;
        } else if (delta > 0 && delta < scanBand * 0.25) {
          // Subtle leading anticipation glow ahead of blade
          scanReveal = (1.0 - delta / (scanBand * 0.25)) * 0.55;
        }

        // Secondary reveal around magnetic hover crosshair
        let ptrReveal = 0;
        if (hover > 0.02) {
          const dxP = gx - crossX;
          const dyP = gy - crossY;
          const dP = Math.sqrt(dxP * dxP + dyP * dyP);
          if (dP < ptrBand) {
            ptrReveal = (1.0 - dP / ptrBand) * hover * 0.72;
          }
        }

        const reveal = Math.max(scanReveal, ptrReveal);
        const baseA = 0.045 + reveal * (0.62 + hover * 0.24);
        if (baseA <= 0.02) continue;

        // Subtle connecting micro-blueprint hairline segments right in the scanner's wake
        if (reveal > 0.38) {
          const col = i % GRID_N;
          const row = (i / GRID_N) | 0;
          const lineA = (reveal - 0.38) * 0.34;
          ctx.strokeStyle = `rgba(0, 176, 255, ${lineA.toFixed(3)})`;
          ctx.lineWidth = 0.65;
          ctx.beginPath();
          if (col < GRID_N - 1) {
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx + cellPx, gy);
          }
          if (row < GRID_N - 1) {
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx, gy + cellPx);
          }
          ctx.stroke();
        }

        // Precision dot or illuminated micro-crosshair
        if (reveal > 0.22) {
          const arm = (minDim / 320) * (2.0 + reveal * 2.8);
          ctx.strokeStyle = reveal > 0.68
            ? `rgba(195, 244, 255, ${clamp(baseA, 0, 0.96).toFixed(3)})`
            : `rgba(0, 176, 255, ${clamp(baseA, 0, 0.88).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(gx - arm, gy);
          ctx.lineTo(gx + arm, gy);
          ctx.moveTo(gx, gy - arm);
          ctx.lineTo(gx, gy + arm);
          ctx.stroke();

          // Additive blue/purple bloom on strongly intersected points
          if (reveal > 0.62 && sprGlowBlue) {
            const spR = (minDim / 320) * (5.2 + reveal * 4.2);
            ctx.globalAlpha = clamp((reveal - 0.5) * 1.15, 0, 0.88);
            ctx.drawImage(sprGlowBlue, gx - spR, gy - spR, spR * 2, spR * 2);
            ctx.globalAlpha = 1;
          }
        } else {
          ctx.fillStyle = `rgba(0, 176, 255, ${baseA.toFixed(3)})`;
          ctx.fillRect(gx - 0.8, gy - 0.8, 1.6, 1.6);
        }
      }
      ctx.restore();

      // 3. LAYER 3: Sweeping Diagonal Laser Cutout Scanner Blade (#00b0ff)
      if (sprLaserBlade) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(cx + scanNx * scanPos, cy + scanNy * scanPos);
        ctx.rotate(scanAngle);

        const bladeW = minDim * lerp(0.36, 0.48, hover);
        const bladeH = minDim * 1.18;
        // Fade cleanly at start & end of sweep cycle
        const sweepFade = smoothstep(0.0, 0.14, scanCycle) * (1.0 - smoothstep(0.86, 1.0, scanCycle));
        ctx.globalAlpha = clamp(sweepFade * lerp(0.56, 0.88, hover), 0, 0.92);
        // Align laser leading edge (0.84 * bladeW inside sprite) directly with x = 0
        ctx.drawImage(sprLaserBlade, -bladeW * 0.84, -bladeH * 0.5, bladeW, bladeH);
        ctx.restore();
      }

      // 2. LAYER 2: Three Morphing Studio Vector Bezier Splines with tangent handles & pink/purple vertices
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawVectorSplines(ctx, cx, cy, minDim, time, hover, ptrX, ptrY, cx, cy, scanNx, scanNy, scanPos);
      ctx.restore();

      // 4. LAYER 4: Kinetic Video-Editor Timeline Arc & Animated Orange Playhead Needle
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawTimelineArc(ctx, cx, cy, minDim, time, hover, active);
      ctx.restore();

      // 5. LAYER 5 (Hover Smart Alignment Guides & Magnetic Precision Crosshair)
      if (hover > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const guideA = hover * 0.44;

        // Snapping horizontal & vertical alignment smart-guides (classic vector design snap lines)
        ctx.strokeStyle = `rgba(255, 64, 129, ${(guideA * (0.45 + 0.55 * magPull)).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(cx - minDim * 0.44, snapGridY);
        ctx.lineTo(cx + minDim * 0.44, snapGridY);
        ctx.moveTo(snapGridX, cy - minDim * 0.44);
        ctx.lineTo(snapGridX, cy + minDim * 0.44);
        ctx.stroke();

        // Magnetic studio reticle ring + precision gap crosshair at (crossX, crossY)
        const retR = (minDim / 320) * lerp(14, 9.5, magPull);
        const gap = (minDim / 320) * 4.5;
        const arm = (minDim / 320) * 15.0;

        ctx.strokeStyle = `rgba(0, 176, 255, ${(hover * 0.78).toFixed(3)})`;
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(crossX, crossY, retR, 0, TAU);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${(hover * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(crossX - arm, crossY);
        ctx.lineTo(crossX - gap, crossY);
        ctx.moveTo(crossX + gap, crossY);
        ctx.lineTo(crossX + arm, crossY);
        ctx.moveTo(crossX, crossY - arm);
        ctx.lineTo(crossX, crossY - gap);
        ctx.moveTo(crossX, crossY + gap);
        ctx.lineTo(crossX, crossY + arm);
        ctx.stroke();

        // Snap lock diamond flash when magnetically locked onto a grid point
        if (magPull > 0.25 && sprGlowPink) {
          const sR = (minDim / 320) * (7.5 + magPull * 6.0);
          ctx.globalAlpha = clamp(magPull * 0.85, 0, 0.9);
          ctx.drawImage(sprGlowPink, snapGridX - sR, snapGridY - sR, sR * 2, sR * 2);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      // Subtle dark-glass center shield preserves razor legibility behind white icon & label
      if (centerShieldGrad) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = centerShieldGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.23, 0, TAU);
        ctx.fill();
      }

      // Sculptural Dark-Glass Studio Vignette
      if (sprVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(sprVignette, 0, 0, w, h);
      }

      ctx.restore();
    }
  };
})();
