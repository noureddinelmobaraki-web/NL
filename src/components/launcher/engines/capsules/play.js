window.NL_ANIMATIONS = window.NL_ANIMATIONS || {};
window.NL_ANIMATIONS['play'] = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const PI = Math.PI;
  const PHI = (1 + Math.sqrt(5)) * 0.5;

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

  function bakeHorizonGlow(w, h) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const cx = w * 0.5;
    const cy = h * 0.5;

    g.save();
    g.translate(cx, cy);
    g.scale(1, h / w);
    const rad = g.createRadialGradient(0, 0, 0, 0, 0, cx);
    rad.addColorStop(0.0, 'rgba(124, 77, 255, 0.72)');
    rad.addColorStop(0.28, 'rgba(255, 64, 129, 0.36)');
    rad.addColorStop(0.62, 'rgba(0, 229, 255, 0.16)');
    rad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = rad;
    g.beginPath();
    g.arc(0, 0, cx, 0, TAU);
    g.fill();
    g.restore();

    const line = g.createLinearGradient(0, cy, w, cy);
    line.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    line.addColorStop(0.22, 'rgba(124, 77, 255, 0.42)');
    line.addColorStop(0.50, 'rgba(0, 229, 255, 0.85)');
    line.addColorStop(0.78, 'rgba(255, 64, 129, 0.42)');
    line.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = line;
    g.fillRect(0, cy - 1.4, w, 2.8);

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
    grad.addColorStop(0.60, 'rgba(3, 2, 10, 0.20)');
    grad.addColorStop(0.84, 'rgba(3, 2, 10, 0.70)');
    grad.addColorStop(1.0, 'rgba(1, 0, 5, 0.96)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  let initialized = false;

  // Smooth dt-integrated overdrive phase clocks (zero visual jumps on hover ramp)
  let lastT = -1;
  let gridPhase = 0;
  let polyPhase = 0;
  let gyroPhase = 0;
  let shardPhase = 0;

  // Offscreen sprites
  let sprHorizonGlow = null;
  let sprNodeCyan = null;
  let sprNodeMagenta = null;
  let sprNodeViolet = null;
  let sprNodeWhite = null;
  let sprVignette = null;

  // Cached size-dependent gradients
  let cachedW = -1;
  let cachedH = -1;
  let bgGrad = null;
  let coreShieldGrad = null;

  // Icosahedron geometry (12 vertices, 30 edges)
  const ICO_VERTS = 12;
  const ICO_EDGES = 30;
  const icoBX = new Float32Array(ICO_VERTS);
  const icoBY = new Float32Array(ICO_VERTS);
  const icoBZ = new Float32Array(ICO_VERTS);
  const icoPX = new Float32Array(ICO_VERTS);
  const icoPY = new Float32Array(ICO_VERTS);
  const icoPZ = new Float32Array(ICO_VERTS);
  const icoPScale = new Float32Array(ICO_VERTS);
  const icoEdgeA = new Uint8Array(ICO_EDGES);
  const icoEdgeB = new Uint8Array(ICO_EDGES);
  const icoEdgeZ = new Float32Array(ICO_EDGES);
  const icoEdgeOrder = new Uint8Array(ICO_EDGES);

  // Inner counter-rotating Octahedron geometry (6 vertices, 12 edges)
  const OCT_VERTS = 6;
  const OCT_EDGES = 12;
  const octBX = new Float32Array(OCT_VERTS);
  const octBY = new Float32Array(OCT_VERTS);
  const octBZ = new Float32Array(OCT_VERTS);
  const octPX = new Float32Array(OCT_VERTS);
  const octPY = new Float32Array(OCT_VERTS);
  const octPZ = new Float32Array(OCT_VERTS);
  const octEdgeA = new Uint8Array(OCT_EDGES);
  const octEdgeB = new Uint8Array(OCT_EDGES);

  // Dual 3D gyroscopic orbit ring buffers (48 segments each)
  const RING_SEGS = 48;
  const ringCos = new Float32Array(RING_SEGS);
  const ringSin = new Float32Array(RING_SEGS);
  const ringAX = new Float32Array(RING_SEGS);
  const ringAY = new Float32Array(RING_SEGS);
  const ringAZ = new Float32Array(RING_SEGS);
  const ringBX = new Float32Array(RING_SEGS);
  const ringBY = new Float32Array(RING_SEGS);
  const ringBZ = new Float32Array(RING_SEGS);

  // 36 Kinetic Voxel Shards & Warp Speed Streaks
  const SHARD_COUNT = 36;
  const shAngle = new Float32Array(SHARD_COUNT);
  const shRadius = new Float32Array(SHARD_COUNT);
  const shZSeed = new Float32Array(SHARD_COUNT);
  const shSpeed = new Float32Array(SHARD_COUNT);
  const shSize = new Float32Array(SHARD_COUNT);
  const shSpin = new Float32Array(SHARD_COUNT);
  const shTint = new Uint8Array(SHARD_COUNT); // 0: cyan, 1: magenta, 2: violet, 3: white

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  function ensureSizeCache(ctx, w, h) {
    if (w === cachedW && h === cachedH && bgGrad && coreShieldGrad) return;
    cachedW = w;
    cachedH = h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.max(w, h) * 0.64;

    bgGrad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
    bgGrad.addColorStop(0.0, '#100829');
    bgGrad.addColorStop(0.42, '#060314');
    bgGrad.addColorStop(0.80, '#03020a');
    bgGrad.addColorStop(1.0, '#010004');

    const cR = Math.min(w, h) * 0.24;
    coreShieldGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cR);
    coreShieldGrad.addColorStop(0.0, 'rgba(3, 2, 10, 0.72)');
    coreShieldGrad.addColorStop(0.62, 'rgba(4, 2, 14, 0.34)');
    coreShieldGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }

  function drawCyberGridPlane(ctx, w, h, vpX, vpY, roll, scrollFrac, hover, isCeiling) {
    const sign = isCeiling ? -1 : 1;
    const minDim = Math.min(w, h);
    const fov = minDim * 0.68;
    const planeHeight = minDim * 0.44;
    const zMin = 0.38;
    const zMax = 6.2;
    const zRows = 12;

    ctx.save();
    ctx.translate(vpX, vpY);
    ctx.rotate(roll);

    // 1. Perspective depth horizontal grid lines scrolling smoothly toward viewer
    for (let r = 0; r < zRows; r++) {
      // Exponential-like inverse spacing so rows crowd gracefully toward horizon
      let f = (r + 1 - scrollFrac) / zRows; // 0 = near viewer, 1 = horizon
      if (f <= 0.005 || f >= 1.0) continue;
      const z = zMin + f * f * (zMax - zMin);
      const yScreen = sign * (planeHeight * fov) / (z * minDim * 0.72);
      if (Math.abs(yScreen) > Math.max(w, h) * 0.85) continue;

      const depthFade = Math.pow(1.0 - f, 1.35) * smoothstep(0.02, 0.14, f);
      const halfSpan = (minDim * 2.4 * fov) / (z * minDim * 0.72);
      const alpha = depthFade * (isCeiling ? lerp(0.18, 0.42, hover) : lerp(0.28, 0.62, hover));
      if (alpha <= 0.01) continue;

      // Near lines shimmer cyan/magenta, far lines fade into electric arcade violet
      const nearMix = smoothstep(0.45, 0.05, f);
      if (isCeiling) {
        const rr = Math.round(lerp(124, 255, nearMix * (0.45 + 0.55 * hover)));
        const gg = Math.round(lerp(77, 64, nearMix));
        const bb = Math.round(lerp(255, 129, nearMix * (0.45 + 0.55 * hover)));
        ctx.strokeStyle = `rgba(${rr}, ${gg}, ${bb}, ${alpha.toFixed(3)})`;
      } else {
        const rr = Math.round(lerp(124, 0, nearMix));
        const gg = Math.round(lerp(77, 229, nearMix));
        const bb = 255;
        ctx.strokeStyle = `rgba(${rr}, ${gg}, ${bb}, ${alpha.toFixed(3)})`;
      }
      ctx.lineWidth = Math.max(0.65, (1.0 - f) * (1.55 + hover * 0.45));
      ctx.beginPath();
      ctx.moveTo(-halfSpan, yScreen);
      ctx.lineTo(halfSpan, yScreen);
      ctx.stroke();
    }

    // 2. Perspective longitudinal rails converging seamlessly into horizon fog
    const railCount = 15;
    const halfCount = (railCount - 1) * 0.5;
    const yFar = sign * (planeHeight * fov) / (zMax * minDim * 0.72);
    const yNear = sign * (planeHeight * fov) / (zMin * minDim * 0.72);

    for (let c = 0; c < railCount; c++) {
      const xWorld = (c - halfCount) * 0.58;
      const xFar = (xWorld * minDim * 0.78 * fov) / (zMax * minDim * 0.72);
      const xNear = (xWorld * minDim * 0.78 * fov) / (zMin * minDim * 0.72);
      const edgeFade = 1.0 - smoothstep(0.55, 1.0, Math.abs(c - halfCount) / halfCount);
      const alpha = (0.14 + edgeFade * 0.24) * (isCeiling ? lerp(0.55, 0.95, hover) : lerp(0.75, 1.15, hover));

      // Split each rail into far dim violet segment and near luminous cyan/magenta segment for depth fog
      const xMid = lerp(xFar, xNear, 0.28);
      const yMid = lerp(yFar, yNear, 0.28);

      ctx.strokeStyle = `rgba(124, 77, 255, ${(alpha * 0.42).toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(xFar, yFar);
      ctx.lineTo(xMid, yMid);
      ctx.stroke();

      ctx.strokeStyle = isCeiling
        ? `rgba(255, 64, 129, ${(alpha * 0.85).toFixed(3)})`
        : `rgba(0, 229, 255, ${(alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.05 + hover * 0.35;
      ctx.beginPath();
      ctx.moveTo(xMid, yMid);
      ctx.lineTo(xNear, yNear);
      ctx.stroke();
    }

    ctx.restore();
  }

  function projectGyroRing(outX, outY, outZ, cx, cy, ringR, spin, tiltX, tiltY, tiltZ, focal) {
    const cS = Math.cos(spin), sS = Math.sin(spin);
    const cX = Math.cos(tiltX), sX = Math.sin(tiltX);
    const cY = Math.cos(tiltY), sY = Math.sin(tiltY);
    const cZ = Math.cos(tiltZ), sZ = Math.sin(tiltZ);

    for (let i = 0; i < RING_SEGS; i++) {
      // Rotate ring point around its own axis
      const lx = ringCos[i] * cS - ringSin[i] * sS;
      const ly = ringSin[i] * cS + ringCos[i] * sS;
      const lz = 0;

      // Tilt X
      const y1 = ly * cX - lz * sX;
      const z1 = ly * sX + lz * cX;
      const x1 = lx;

      // Tilt Y
      const x2 = x1 * cY + z1 * sY;
      const z2 = -x1 * sY + z1 * cY;
      const y2 = y1;

      // Tilt Z
      const x3 = x2 * cZ - y2 * sZ;
      const y3 = x2 * sZ + y2 * cZ;

      const persp = focal / (focal - z2 * 0.55);
      outX[i] = cx + x3 * ringR * persp;
      outY[i] = cy + y3 * ringR * persp;
      outZ[i] = z2;
    }
  }

  function drawGyroRingPass(ctx, rx, ry, rz, minDim, hover, isCyan, drawBackPass, sparkFrac) {
    const baseW = (minDim / 320) * (1.35 + hover * 0.55);
    const sparkIdxA = Math.floor(sparkFrac * RING_SEGS) % RING_SEGS;
    const sparkIdxB = (sparkIdxA + (RING_SEGS >> 1)) % RING_SEGS;

    for (let i = 0; i < RING_SEGS; i++) {
      const next = (i + 1) % RING_SEGS;
      const zMid = (rz[i] + rz[next]) * 0.5;
      const isBack = zMid < 0;
      if (isBack !== drawBackPass) continue;

      const depthBoost = clamp(0.45 + (zMid + 1.0) * 0.35, 0.25, 1.0);
      // Distance along ring behind the two traveling spark pulses for bright chasing tail
      let dA = (sparkIdxA - i + RING_SEGS) % RING_SEGS;
      let dB = (sparkIdxB - i + RING_SEGS) % RING_SEGS;
      const trailA = dA < 9 ? 1.0 - dA / 9 : 0;
      const trailB = dB < 9 ? 1.0 - dB / 9 : 0;
      const trail = trailA > trailB ? trailA : trailB;

      const alpha = (0.20 + depthBoost * (0.28 + hover * 0.24) + trail * (0.45 + hover * 0.25));
      if (isCyan) {
        ctx.strokeStyle = trail > 0.55
          ? `rgba(220, 255, 255, ${clamp(alpha, 0, 0.98).toFixed(3)})`
          : `rgba(0, 229, 255, ${clamp(alpha, 0, 0.92).toFixed(3)})`;
      } else {
        ctx.strokeStyle = trail > 0.55
          ? `rgba(255, 224, 240, ${clamp(alpha, 0, 0.98).toFixed(3)})`
          : `rgba(255, 64, 129, ${clamp(alpha, 0, 0.92).toFixed(3)})`;
      }
      ctx.lineWidth = baseW * (0.75 + depthBoost * 0.45 + trail * 0.75);
      ctx.beginPath();
      ctx.moveTo(rx[i], ry[i]);
      ctx.lineTo(rx[next], ry[next]);
      ctx.stroke();
    }

    // Draw traveling spark pulse orbs when on the matching depth pass
    const sparkSpr = isCyan ? sprNodeCyan : sprNodeMagenta;
    if (sparkSpr) {
      for (let s = 0; s < 2; s++) {
        const idx = s === 0 ? sparkIdxA : sparkIdxB;
        const isBack = rz[idx] < 0;
        if (isBack !== drawBackPass) continue;
        const spR = (minDim / 320) * (7.5 + hover * 6.0) * (0.8 + (rz[idx] + 1) * 0.22);
        ctx.globalAlpha = clamp(0.68 + hover * 0.30, 0, 1);
        ctx.drawImage(sparkSpr, rx[idx] - spR, ry[idx] - spR, spR * 2, spR * 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  return {
    id: 'play',

    init() {
      if (initialized) return;
      initialized = true;

      const rng = createRng(0x1337c0de);

      // Build unit icosahedron (12 vertices normalized to unit sphere)
      const invLen = 1 / Math.sqrt(1 + PHI * PHI);
      const a = 1 * invLen;
      const b = PHI * invLen;
      const rawIco = [
        -a, b, 0, a, b, 0, -a, -b, 0, a, -b, 0,
        0, -a, b, 0, a, b, 0, -a, -b, 0, a, -b,
        b, 0, -a, b, 0, a, -b, 0, -a, -b, 0, a
      ];
      for (let i = 0; i < ICO_VERTS; i++) {
        icoBX[i] = rawIco[i * 3];
        icoBY[i] = rawIco[i * 3 + 1];
        icoBZ[i] = rawIco[i * 3 + 2];
      }

      // Compute exact 30 icosahedron edges by Euclidean distance threshold
      let eCount = 0;
      const edgeThreshSq = (2 * a * 1.06) * (2 * a * 1.06);
      for (let i = 0; i < ICO_VERTS; i++) {
        for (let j = i + 1; j < ICO_VERTS; j++) {
          const dx = icoBX[i] - icoBX[j];
          const dy = icoBY[i] - icoBY[j];
          const dz = icoBZ[i] - icoBZ[j];
          if (dx * dx + dy * dy + dz * dz < edgeThreshSq && eCount < ICO_EDGES) {
            icoEdgeA[eCount] = i;
            icoEdgeB[eCount] = j;
            eCount++;
          }
        }
      }

      // Build nested unit octahedron (6 vertices, 12 edges)
      const rawOct = [
        1, 0, 0, -1, 0, 0,
        0, 1, 0, 0, -1, 0,
        0, 0, 1, 0, 0, -1
      ];
      for (let i = 0; i < OCT_VERTS; i++) {
        octBX[i] = rawOct[i * 3] * 0.56;
        octBY[i] = rawOct[i * 3 + 1] * 0.56;
        octBZ[i] = rawOct[i * 3 + 2] * 0.56;
      }
      const octEdges = [
        0, 2, 0, 3, 0, 4, 0, 5,
        1, 2, 1, 3, 1, 4, 1, 5,
        2, 4, 4, 3, 3, 5, 5, 2
      ];
      for (let i = 0; i < OCT_EDGES; i++) {
        octEdgeA[i] = octEdges[i * 2];
        octEdgeB[i] = octEdges[i * 2 + 1];
      }

      // Precompute ring unit circle LUT
      for (let i = 0; i < RING_SEGS; i++) {
        const ang = (i / RING_SEGS) * TAU;
        ringCos[i] = Math.cos(ang);
        ringSin[i] = Math.sin(ang);
      }

      // Initialize 36 kinetic depth-projected voxel shards
      for (let i = 0; i < SHARD_COUNT; i++) {
        shAngle[i] = rng() * TAU;
        shRadius[i] = 0.24 + rng() * 0.85;
        shZSeed[i] = rng();
        shSpeed[i] = 0.32 + rng() * 0.42;
        shSize[i] = 2.0 + rng() * 3.8;
        shSpin[i] = (rng() - 0.5) * 4.5;
        const p = rng();
        if (p < 0.40) shTint[i] = 0; // cyber cyan
        else if (p < 0.72) shTint[i] = 1; // neon pulse magenta
        else if (p < 0.90) shTint[i] = 2; // arcade violet
        else shTint[i] = 3; // specular white
      }

      // Pre-bake offscreen sprites
      sprHorizonGlow = bakeHorizonGlow(256, 72);
      sprNodeCyan = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 255, 255, 1.0)'],
        [0.22, 'rgba(0, 229, 255, 0.90)'],
        [0.60, 'rgba(0, 229, 255, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprNodeMagenta = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 240, 248, 1.0)'],
        [0.24, 'rgba(255, 64, 129, 0.90)'],
        [0.62, 'rgba(124, 77, 255, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprNodeViolet = bakeRadialGlow(48, [
        [0.0, 'rgba(235, 225, 255, 0.98)'],
        [0.26, 'rgba(124, 77, 255, 0.84)'],
        [0.64, 'rgba(124, 77, 255, 0.20)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprNodeWhite = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 255, 255, 1.0)'],
        [0.22, 'rgba(200, 245, 255, 0.78)'],
        [0.58, 'rgba(124, 77, 255, 0.16)'],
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

      // Smooth dt-integrated clocks so overdrive speed doubles cleanly without phase jumps
      let dt = 0.016;
      if (lastT >= 0 && time >= lastT) {
        dt = clamp(time - lastT, 0, 0.08);
      }
      lastT = time;

      const overdrive = lerp(1.0, 2.08, hover) + (active ? 0.22 : 0);
      gridPhase += dt * 0.95 * overdrive;
      polyPhase += dt * lerp(0.55, 1.25, hover);
      gyroPhase += dt * lerp(0.75, 1.75, hover);
      shardPhase += dt * overdrive;

      const minDim = Math.min(w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      ensureSizeCache(ctx, w, h);

      // 3D camera vanishing point & roll banking tilt toward pointer on hover
      const camX = (ptrX - 0.5) * minDim * (0.04 + 0.16 * hover);
      const camY = (ptrY - 0.5) * minDim * (0.04 + 0.14 * hover);
      const vpX = cx - camX * 0.75;
      const vpY = cy - camY * 0.65;
      const camRoll = (ptrX - 0.5) * (0.04 + 0.15 * hover) + Math.sin(time * 0.35) * 0.025;

      ctx.save();

      // 0. Cosmic arcade void backdrop (#03020a)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad || '#03020a';
      ctx.fillRect(0, 0, w, h);

      // 1. LAYER 1: 3D Perspective Scrolling Cyber Grid (floor + ceiling + horizon fog glow)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const scrollFrac = gridPhase - Math.floor(gridPhase);
      drawCyberGridPlane(ctx, w, h, vpX, vpY, camRoll, scrollFrac, hover, false);
      drawCyberGridPlane(ctx, w, h, vpX, vpY, camRoll, scrollFrac, hover, true);

      // Horizon atmospheric neon bloom band masking vanishing point seamlessly
      if (sprHorizonGlow) {
        ctx.save();
        ctx.translate(vpX, vpY);
        ctx.rotate(camRoll);
        const hw = minDim * 1.18;
        const hh = minDim * lerp(0.24, 0.34, hover);
        ctx.globalAlpha = clamp(0.42 + hover * 0.36, 0, 0.88);
        ctx.drawImage(sprHorizonGlow, -hw * 0.5, -hh * 0.5, hw, hh);
        ctx.restore();
      }
      ctx.restore();

      // 4. LAYER 4: 36 Kinetic Voxel Shards & Hyperspace Speed Streaks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const warpFactor = lerp(0.035, 0.145, hover) + (active ? 0.03 : 0);

      for (let i = 0; i < SHARD_COUNT; i++) {
        // Continuous z depth moving from 1.0 (horizon) -> 0.04 (past camera)
        let zNorm = 1.0 - ((shZSeed[i] + shardPhase * shSpeed[i]) % 1.0);
        const z = 0.06 + zNorm * 1.85;
        const zPrev = z + warpFactor * (0.65 + shSpeed[i]);

        const ang = shAngle[i] + camRoll;
        const radWorld = shRadius[i] * minDim * 0.55;
        const wx = Math.cos(ang) * radWorld;
        const wy = Math.sin(ang) * radWorld;

        const sx = vpX + wx / z;
        const sy = vpY + wy / z;
        const px = vpX + wx / zPrev;
        const py = vpY + wy / zPrev;

        // Cull off-canvas shards cheaply
        if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

        const fadeIn = smoothstep(1.0, 0.72, zNorm);
        const fadeNear = smoothstep(0.01, 0.14, zNorm);
        const alpha = fadeIn * fadeNear * lerp(0.45, 0.92, hover);
        if (alpha <= 0.02) continue;

        const tint = shTint[i];
        // Elongated hyperspace warp streak
        if (tint === 0) ctx.strokeStyle = `rgba(0, 229, 255, ${(alpha * 0.72).toFixed(3)})`;
        else if (tint === 1) ctx.strokeStyle = `rgba(255, 64, 129, ${(alpha * 0.72).toFixed(3)})`;
        else if (tint === 2) ctx.strokeStyle = `rgba(124, 77, 255, ${(alpha * 0.75).toFixed(3)})`;
        else ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.80).toFixed(3)})`;

        const sz = (shSize[i] * (minDim / 320)) / (z * 1.2 + 0.35);
        ctx.lineWidth = Math.max(0.8, sz * 0.48);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        // Rotating diamond voxel micro-shard head
        const spinA = time * shSpin[i] + i;
        const cSp = Math.cos(spinA) * sz;
        const sSp = Math.sin(spinA) * sz;
        ctx.beginPath();
        ctx.moveTo(sx + cSp, sy + sSp);
        ctx.lineTo(sx - sSp * 0.65, sy + cSp * 0.65);
        ctx.lineTo(sx - cSp, sy - sSp);
        ctx.lineTo(sx + sSp * 0.65, sy - cSp * 0.65);
        ctx.closePath();

        if (tint === 0) ctx.fillStyle = `rgba(160, 248, 255, ${(alpha * 0.85).toFixed(3)})`;
        else if (tint === 1) ctx.fillStyle = `rgba(255, 165, 200, ${(alpha * 0.85).toFixed(3)})`;
        else if (tint === 2) ctx.fillStyle = `rgba(195, 168, 255, ${(alpha * 0.85).toFixed(3)})`;
        else ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.90).toFixed(3)})`;
        ctx.fill();
      }
      ctx.restore();

      // Compute 3D Gyroscopic Orbit Rings (two counter-rotating oblique planes)
      const polyCx = cx + camX * 0.22;
      const polyCy = cy + camY * 0.22;
      const focal = 2.85;
      const ringARad = minDim * (0.315 + hover * 0.032);
      const ringBRad = minDim * (0.285 + hover * 0.036);

      projectGyroRing(
        ringAX, ringAY, ringAZ,
        polyCx, polyCy, ringARad,
        gyroPhase,
        1.08 + (ptrY - 0.5) * 0.45 * hover,
        0.38 + Math.sin(time * 0.4) * 0.25 + (ptrX - 0.5) * 0.55 * hover,
        0.42 + camRoll,
        focal
      );
      projectGyroRing(
        ringBX, ringBY, ringBZ,
        polyCx, polyCy, ringBRad,
        -gyroPhase * 1.18,
        1.14 - (ptrY - 0.5) * 0.45 * hover,
        -0.46 + Math.cos(time * 0.36) * 0.24 - (ptrX - 0.5) * 0.55 * hover,
        -0.54 + camRoll,
        focal
      );

      const sparkFracA = (gyroPhase * 0.42) % 1;
      const sparkFracB = (gyroPhase * 0.52 + 0.35) % 1;

      // 3. LAYER 3 (Back Pass): Far halves of Dual Gyroscopic Orbit Rings
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGyroRingPass(ctx, ringAX, ringAY, ringAZ, minDim, hover, true, true, sparkFracA);
      drawGyroRingPass(ctx, ringBX, ringBY, ringBZ, minDim, hover, false, true, sparkFracB);
      ctx.restore();

      // Dark smoked cosmic-glass core shield behind polyhedron for centered white text legibility
      if (coreShieldGrad) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = coreShieldGrad;
        ctx.beginPath();
        ctx.arc(polyCx, polyCy, minDim * 0.24, 0, TAU);
        ctx.fill();
      }

      // 2. LAYER 2: Rotating 3D Wireframe Icosahedron + Nested Counter-Rotating Octahedron
      const energyPulse = 0.5 + 0.5 * Math.sin(time * lerp(2.2, 5.4, hover));
      const icoRad = minDim * (0.205 + hover * 0.032 + energyPulse * (0.005 + 0.009 * hover));
      const rxA = polyPhase * 0.72 + (ptrY - 0.5) * (0.35 + 0.85 * hover);
      const ryA = polyPhase * 1.05 + (ptrX - 0.5) * (0.45 + 1.05 * hover);
      const rzA = polyPhase * 0.38 + camRoll;

      const cRx = Math.cos(rxA), sRx = Math.sin(rxA);
      const cRy = Math.cos(ryA), sRy = Math.sin(ryA);
      const cRz = Math.cos(rzA), sRz = Math.sin(rzA);

      for (let i = 0; i < ICO_VERTS; i++) {
        const vx = icoBX[i], vy = icoBY[i], vz = icoBZ[i];
        // Rotate X -> Y -> Z
        const y1 = vy * cRx - vz * sRx;
        const z1 = vy * sRx + vz * cRx;
        const x2 = vx * cRy + z1 * sRy;
        const z2 = -vx * sRy + z1 * cRy;
        const x3 = x2 * cRz - y1 * sRz;
        const y3 = x2 * sRz + y1 * cRz;

        const persp = focal / (focal - z2 * 0.65);
        icoPX[i] = polyCx + x3 * icoRad * persp;
        icoPY[i] = polyCy + y3 * icoRad * persp;
        icoPZ[i] = z2;
        icoPScale[i] = persp;
      }

      // Nested inner octahedron counter-rotating
      const oRx = -rxA * 1.35;
      const oRy = -ryA * 1.15;
      const cORx = Math.cos(oRx), sORx = Math.sin(oRx);
      const cORy = Math.cos(oRy), sORy = Math.sin(oRy);
      for (let i = 0; i < OCT_VERTS; i++) {
        const vx = octBX[i], vy = octBY[i], vz = octBZ[i];
        const y1 = vy * cORx - vz * sORx;
        const z1 = vy * sORx + vz * cORx;
        const x2 = vx * cORy + z1 * sORy;
        const z2 = -vx * sORy + z1 * cORy;
        const persp = focal / (focal - z2 * 0.65);
        octPX[i] = polyCx + x2 * icoRad * persp;
        octPY[i] = polyCy + y1 * icoRad * persp;
        octPZ[i] = z2;
      }

      // Depth-sort all 30 icosahedron edges back-to-front (insertion sort on pre-allocated buffers)
      for (let e = 0; e < ICO_EDGES; e++) {
        icoEdgeOrder[e] = e;
        icoEdgeZ[e] = (icoPZ[icoEdgeA[e]] + icoPZ[icoEdgeB[e]]) * 0.5;
      }
      for (let i = 1; i < ICO_EDGES; i++) {
        const keyE = icoEdgeOrder[i];
        const keyZ = icoEdgeZ[keyE];
        let j = i - 1;
        while (j >= 0 && icoEdgeZ[icoEdgeOrder[j]] > keyZ) {
          icoEdgeOrder[j + 1] = icoEdgeOrder[j];
          j--;
        }
        icoEdgeOrder[j + 1] = keyE;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // Inner nested octahedron wireframe (electric violet / magenta energy core)
      ctx.lineWidth = (minDim / 320) * (1.0 + hover * 0.45);
      for (let e = 0; e < OCT_EDGES; e++) {
        const aIdx = octEdgeA[e];
        const bIdx = octEdgeB[e];
        const zAvg = (octPZ[aIdx] + octPZ[bIdx]) * 0.5;
        const dNorm = clamp((zAvg + 0.7) / 1.4, 0.2, 1.0);
        ctx.strokeStyle = hover > 0.35
          ? `rgba(255, 64, 129, ${(dNorm * (0.24 + 0.42 * hover)).toFixed(3)})`
          : `rgba(124, 77, 255, ${(dNorm * (0.28 + 0.34 * hover)).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(octPX[aIdx], octPY[aIdx]);
        ctx.lineTo(octPX[bIdx], octPY[bIdx]);
        ctx.stroke();
      }

      // Depth-sorted icosahedron edges (far violet -> front cyan/magenta + hover white core)
      for (let ei = 0; ei < ICO_EDGES; ei++) {
        const e = icoEdgeOrder[ei];
        const aIdx = icoEdgeA[e];
        const bIdx = icoEdgeB[e];
        const zAvg = icoEdgeZ[e];
        const front = clamp((zAvg + 1.0) * 0.5, 0, 1);
        const pulseWave = 0.5 + 0.5 * Math.sin(time * 3.8 + e * 0.45);
        const magMix = hover * (0.35 + 0.65 * pulseWave);

        const rr = Math.round(lerp(124, lerp(0, 255, magMix), front));
        const gg = Math.round(lerp(77, lerp(229, 64, magMix), front));
        const bb = Math.round(lerp(255, lerp(255, 129, magMix), front));
        const alpha = lerp(0.18, 0.72 + hover * 0.24, front);

        ctx.strokeStyle = `rgba(${rr}, ${gg}, ${bb}, ${clamp(alpha, 0, 0.96).toFixed(3)})`;
        ctx.lineWidth = (minDim / 320) * lerp(0.85, 1.9 + hover * 0.65, front);
        ctx.beginPath();
        ctx.moveTo(icoPX[aIdx], icoPY[aIdx]);
        ctx.lineTo(icoPX[bIdx], icoPY[bIdx]);
        ctx.stroke();

        // Specular razor filament on closest front edges
        if (front > 0.68) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${((front - 0.68) * (0.85 + hover * 0.9)).toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
      }

      // Bright vertex energy nodes at all 12 icosahedron vertices
      for (let i = 0; i < ICO_VERTS; i++) {
        const front = clamp((icoPZ[i] + 1.0) * 0.5, 0, 1);
        const spr = (i % 3 === 0 && hover > 0.2)
          ? sprNodeMagenta
          : front > 0.72
            ? sprNodeCyan
            : sprNodeViolet;
        if (!spr) continue;
        const rNode = (minDim / 320) * lerp(3.8, 8.8 + hover * 4.2, front) * icoPScale[i];
        ctx.globalAlpha = clamp(lerp(0.28, 0.92, front) * (0.82 + 0.18 * energyPulse), 0, 0.98);
        ctx.drawImage(spr, icoPX[i] - rNode, icoPY[i] - rNode, rNode * 2, rNode * 2);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // 3. LAYER 3 (Front Pass): Foreground halves of Dual Gyroscopic Orbit Rings
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGyroRingPass(ctx, ringAX, ringAY, ringAZ, minDim, hover, true, false, sparkFracA);
      drawGyroRingPass(ctx, ringBX, ringBY, ringBZ, minDim, hover, false, false, sparkFracB);
      ctx.restore();

      // 5. Deep Cosmic Void Outer Vignette
      if (sprVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(sprVignette, 0, 0, w, h);
      }

      ctx.restore();
    }
  };
})();
