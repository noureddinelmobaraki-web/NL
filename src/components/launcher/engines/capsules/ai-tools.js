window.NL_ANIMATIONS = window.NL_ANIMATIONS || {};
window.NL_ANIMATIONS['ai-tools'] = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const PI = Math.PI;
  const GOLDEN_ANGLE = PI * (3 - Math.sqrt(5));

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

  function bakeSynapseFlare(size, coreCol, midCol, ringCol) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const half = size * 0.5;

    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, coreCol);
    grad.addColorStop(0.24, midCol);
    grad.addColorStop(0.58, ringCol);
    grad.addColorStop(0.76, 'rgba(0,0,0,0)');
    grad.addColorStop(1.0, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);

    // Subtle crisp synaptic ring pulse
    g.strokeStyle = midCol;
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(half, half, half * 0.54, 0, TAU);
    g.stroke();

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
    grad.addColorStop(0.60, 'rgba(1, 6, 11, 0.22)');
    grad.addColorStop(0.84, 'rgba(1, 5, 10, 0.68)');
    grad.addColorStop(1.0, 'rgba(0, 2, 5, 0.96)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  let initialized = false;
  let lastT = -1;
  let rotPhase = 0;
  let helixPhase = 0;
  let rngStep = 0x9e3779b9;

  function fastRand() {
    rngStep = (rngStep + 0x6d2b79f5) | 0;
    let t = Math.imul(rngStep ^ (rngStep >>> 15), 1 | rngStep);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Offscreen sprites
  let sprNodeCyan = null;
  let sprNodeMint = null;
  let sprNodeGreen = null;
  let sprNodeGold = null;
  let sprNodeCrimson = null;
  let sprFlareCyan = null;
  let sprFlareGold = null;
  let sprFlareCrimson = null;
  let sprCoreAura = null;
  let sprVignette = null;

  // Cached size-dependent gradients
  let cachedW = -1;
  let cachedH = -1;
  let bgGrad = null;
  let centerShieldGrad = null;

  // 42 3D neural constellation nodes (pre-allocated typed arrays)
  const NODE_COUNT = 42;
  const nodeBX = new Float32Array(NODE_COUNT);
  const nodeBY = new Float32Array(NODE_COUNT);
  const nodeBZ = new Float32Array(NODE_COUNT);
  const nodePhase = new Float32Array(NODE_COUNT);
  const nodeShell = new Float32Array(NODE_COUNT);
  const nodeTint = new Uint8Array(NODE_COUNT); // 0: cyan, 1: bio-mint, 2: signal-green

  // Per-frame transformed 3D coordinates & projected 2D screen positions
  const nodeWX = new Float32Array(NODE_COUNT);
  const nodeWY = new Float32Array(NODE_COUNT);
  const nodeWZ = new Float32Array(NODE_COUNT);
  const nodePX = new Float32Array(NODE_COUNT);
  const nodePY = new Float32Array(NODE_COUNT);
  const nodePScale = new Float32Array(NODE_COUNT);
  const nodeOrder = new Uint8Array(NODE_COUNT);

  // Arrival micro-flare state per node
  const nodeFlare = new Float32Array(NODE_COUNT);
  const nodeFlareColor = new Uint8Array(NODE_COUNT); // 0: cyan, 1: gold, 2: crimson

  // Dynamic curved synaptic edges (pre-allocated capacity, zero GC)
  const MAX_EDGES = 96;
  const edgeA = new Uint8Array(MAX_EDGES);
  const edgeB = new Uint8Array(MAX_EDGES);
  const edgeWeight = new Float32Array(MAX_EDGES);
  const edgeCtrlX = new Float32Array(MAX_EDGES);
  const edgeCtrlY = new Float32Array(MAX_EDGES);
  let activeEdgeCount = 0;

  // Traveling data-impulse packets racing along active synaptic edges
  const PACKET_COUNT = 26;
  const pktEdge = new Uint8Array(PACKET_COUNT);
  const pktT = new Float32Array(PACKET_COUNT);
  const pktSpeed = new Float32Array(PACKET_COUNT);
  const pktDir = new Int8Array(PACKET_COUNT);
  const pktColor = new Uint8Array(PACKET_COUNT); // 0: cyan, 1: mint, 2: green, 3: gold, 4: crimson

  // Central Quantum Double-Helix Plasma Ring buffers (56 toroidal samples)
  const HELIX_PTS = 56;
  const helCos = new Float32Array(HELIX_PTS);
  const helSin = new Float32Array(HELIX_PTS);
  const hAX = new Float32Array(HELIX_PTS);
  const hAY = new Float32Array(HELIX_PTS);
  const hAZ = new Float32Array(HELIX_PTS);
  const hBX = new Float32Array(HELIX_PTS);
  const hBY = new Float32Array(HELIX_PTS);
  const hBZ = new Float32Array(HELIX_PTS);

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  function ensureSizeCache(ctx, w, h) {
    if (w === cachedW && h === cachedH && bgGrad && centerShieldGrad) return;
    cachedW = w;
    cachedH = h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.max(w, h) * 0.64;

    bgGrad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
    bgGrad.addColorStop(0.0, '#041a24');
    bgGrad.addColorStop(0.42, '#020e16');
    bgGrad.addColorStop(0.80, '#01060b');
    bgGrad.addColorStop(1.0, '#000205');

    const shieldR = Math.min(w, h) * 0.23;
    centerShieldGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, shieldR);
    centerShieldGrad.addColorStop(0.0, 'rgba(1, 6, 11, 0.74)');
    centerShieldGrad.addColorStop(0.64, 'rgba(1, 7, 13, 0.34)');
    centerShieldGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }

  function evalQuad(p0, pc, p1, u) {
    const inv = 1 - u;
    return inv * inv * p0 + 2 * inv * u * pc + u * u * p1;
  }

  function computeQuantumHelix(cx, cy, minDim, time, hover, ptrX, ptrY) {
    const majorR = minDim * (0.215 + hover * 0.025);
    const minorR = minDim * (0.026 + hover * 0.014);
    const twistCount = 6.0;
    const tiltX = 0.62 + Math.sin(time * 0.45) * 0.16 + (ptrY - 0.5) * (0.18 + 0.42 * hover);
    const tiltY = -0.34 + Math.cos(time * 0.38) * 0.18 + (ptrX - 0.5) * (0.20 + 0.46 * hover);
    const cX = Math.cos(tiltX), sX = Math.sin(tiltX);
    const cY = Math.cos(tiltY), sY = Math.sin(tiltY);
    const focal = 2.8;

    for (let i = 0; i < HELIX_PTS; i++) {
      const f = i / HELIX_PTS;
      const u = f * TAU + helixPhase * 0.42;
      const cu = Math.cos(u);
      const su = Math.sin(u);
      const twist = f * TAU * twistCount + helixPhase * 2.2;

      for (let strand = 0; strand < 2; strand++) {
        const ang = twist + strand * PI;
        const radialOff = Math.cos(ang) * minorR;
        const zOff = Math.sin(ang) * minorR;

        const lx = (majorR + radialOff) * cu;
        const ly = (majorR + radialOff) * su;
        const lz = zOff;

        // 3D tilt X -> Y
        const y1 = ly * cX - lz * sX;
        const z1 = ly * sX + lz * cX;
        const x2 = lx * cY + z1 * sY;
        const z2 = -lx * sY + z1 * cY;

        const zNorm = z2 / (minDim * 0.45);
        const persp = focal / (focal - zNorm * 0.6);
        const sx = cx + x2 * persp;
        const sy = cy + y1 * persp;

        if (strand === 0) {
          hAX[i] = sx;
          hAY[i] = sy;
          hAZ[i] = zNorm;
        } else {
          hBX[i] = sx;
          hBY[i] = sy;
          hBZ[i] = zNorm;
        }
      }
    }
  }

  function drawQuantumHelixPass(ctx, minDim, time, hover, drawBackPass) {
    const baseW = (minDim / 320) * (1.25 + hover * 0.48);

    // Subtle generative base-pair cross-rungs linking strand A & B every 4th sample
    for (let i = 0; i < HELIX_PTS; i += 4) {
      const zAvg = (hAZ[i] + hBZ[i]) * 0.5;
      const isBack = zAvg < 0;
      if (isBack !== drawBackPass) continue;

      const depthA = clamp(0.35 + (zAvg + 0.6) * 0.55, 0.16, 0.92);
      const shimmer = 0.5 + 0.5 * Math.sin(time * 3.5 + i * 0.7);
      const isGold = hover > 0.35 && shimmer > 0.72;
      ctx.strokeStyle = isGold
        ? `rgba(255, 214, 0, ${(depthA * (0.28 + 0.45 * hover)).toFixed(3)})`
        : `rgba(0, 230, 118, ${(depthA * (0.22 + 0.32 * hover)).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.7, baseW * 0.62);
      ctx.beginPath();
      ctx.moveTo(hAX[i], hAY[i]);
      ctx.lineTo(hBX[i], hBY[i]);
      ctx.stroke();
    }

    // Dual intertwined plasma helix strands (Neural Cyan & Bio-Mint with hover Gold/Crimson shimmer)
    for (let i = 0; i < HELIX_PTS; i++) {
      const next = (i + 1) % HELIX_PTS;

      // Strand A (Neural Cyan)
      const zA = (hAZ[i] + hAZ[next]) * 0.5;
      if ((zA < 0) === drawBackPass) {
        const dA = clamp(0.40 + (zA + 0.65) * 0.55, 0.18, 1.0);
        ctx.strokeStyle = `rgba(0, 229, 255, ${(dA * lerp(0.34, 0.78, hover)).toFixed(3)})`;
        ctx.lineWidth = baseW * (0.72 + dA * 0.52);
        ctx.beginPath();
        ctx.moveTo(hAX[i], hAY[i]);
        ctx.lineTo(hAX[next], hAY[next]);
        ctx.stroke();
      }

      // Strand B (Bio-Mint shifting toward Spark Gold pulse on hover)
      const zB = (hBZ[i] + hBZ[next]) * 0.5;
      if ((zB < 0) === drawBackPass) {
        const dB = clamp(0.40 + (zB + 0.65) * 0.55, 0.18, 1.0);
        const pulse = 0.5 + 0.5 * Math.sin(time * 4.0 + i * 0.35);
        const gMix = hover * pulse * 0.68;
        const rr = Math.round(lerp(29, 255, gMix));
        const gg = Math.round(lerp(233, 214, gMix));
        const bb = Math.round(lerp(182, 0, gMix));
        ctx.strokeStyle = `rgba(${rr}, ${gg}, ${bb}, ${(dB * lerp(0.32, 0.76, hover)).toFixed(3)})`;
        ctx.lineWidth = baseW * (0.70 + dB * 0.50);
        ctx.beginPath();
        ctx.moveTo(hBX[i], hBY[i]);
        ctx.lineTo(hBX[next], hBY[next]);
        ctx.stroke();
      }
    }
  }

  return {
    id: 'ai-tools',

    init() {
      if (initialized) return;
      initialized = true;

      const rng = createRng(0xa170015e);

      // Build 42 3D neural constellation nodes via Fibonacci spherical lattice (two nested shells)
      for (let i = 0; i < NODE_COUNT; i++) {
        const y = 1 - (i / (NODE_COUNT - 1)) * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = GOLDEN_ANGLE * i;
        // Alternate outer cortical shell (~0.94) & mid sub-cortical shell (~0.68)
        const shellR = i % 3 === 0 ? 0.66 + rng() * 0.14 : 0.86 + rng() * 0.14;

        nodeBX[i] = Math.cos(theta) * radiusAtY * shellR;
        nodeBY[i] = y * shellR;
        nodeBZ[i] = Math.sin(theta) * radiusAtY * shellR;
        nodePhase[i] = rng() * TAU;
        nodeShell[i] = shellR;
        const pick = rng();
        if (pick < 0.52) nodeTint[i] = 0; // neural cyan
        else if (pick < 0.84) nodeTint[i] = 1; // bio-mint
        else nodeTint[i] = 2; // active signal green

        nodeFlare[i] = 0;
        nodeFlareColor[i] = 0;
      }

      // Initialize 26 traveling synaptic data-impulse packets
      for (let p = 0; p < PACKET_COUNT; p++) {
        pktEdge[p] = p % MAX_EDGES;
        pktT[p] = rng();
        pktSpeed[p] = 0.55 + rng() * 0.85;
        pktDir[p] = rng() < 0.5 ? 1 : -1;
        const cPick = rng();
        if (cPick < 0.42) pktColor[p] = 0; // cyan
        else if (cPick < 0.72) pktColor[p] = 1; // mint
        else if (cPick < 0.88) pktColor[p] = 2; // active green
        else pktColor[p] = 3; // gold
      }

      // Precompute helix circle LUT
      for (let i = 0; i < HELIX_PTS; i++) {
        const a = (i / HELIX_PTS) * TAU;
        helCos[i] = Math.cos(a);
        helSin[i] = Math.sin(a);
      }

      // Pre-bake offscreen node & packet glow sprites
      sprNodeCyan = bakeRadialGlow(48, [
        [0.0, 'rgba(240, 255, 255, 1.0)'],
        [0.24, 'rgba(0, 229, 255, 0.90)'],
        [0.62, 'rgba(0, 229, 255, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprNodeMint = bakeRadialGlow(48, [
        [0.0, 'rgba(235, 255, 248, 1.0)'],
        [0.26, 'rgba(29, 233, 182, 0.88)'],
        [0.64, 'rgba(29, 233, 182, 0.20)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprNodeGreen = bakeRadialGlow(48, [
        [0.0, 'rgba(230, 255, 238, 1.0)'],
        [0.24, 'rgba(0, 230, 118, 0.90)'],
        [0.62, 'rgba(0, 230, 118, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprNodeGold = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 254, 230, 1.0)'],
        [0.24, 'rgba(255, 214, 0, 0.92)'],
        [0.62, 'rgba(255, 180, 0, 0.24)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);
      sprNodeCrimson = bakeRadialGlow(48, [
        [0.0, 'rgba(255, 226, 232, 1.0)'],
        [0.24, 'rgba(255, 23, 68, 0.92)'],
        [0.64, 'rgba(255, 23, 68, 0.24)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]);

      // Pre-bake synaptic arrival micro-flare halos
      sprFlareCyan = bakeSynapseFlare(
        72,
        'rgba(240, 255, 255, 0.98)',
        'rgba(0, 229, 255, 0.72)',
        'rgba(29, 233, 182, 0.16)'
      );
      sprFlareGold = bakeSynapseFlare(
        72,
        'rgba(255, 252, 220, 0.98)',
        'rgba(255, 214, 0, 0.78)',
        'rgba(255, 180, 0, 0.18)'
      );
      sprFlareCrimson = bakeSynapseFlare(
        72,
        'rgba(255, 220, 228, 0.98)',
        'rgba(255, 23, 68, 0.78)',
        'rgba(255, 23, 68, 0.18)'
      );

      sprCoreAura = bakeRadialGlow(192, [
        [0.0, 'rgba(0, 229, 255, 0.34)'],
        [0.36, 'rgba(29, 233, 182, 0.22)'],
        [0.70, 'rgba(0, 230, 118, 0.08)'],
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

      // Smooth dt-integrated neural rotation & quantum helix clocks
      rotPhase += dt * lerp(0.24, 0.74, hover);
      helixPhase += dt * lerp(0.65, 1.65, hover);

      const minDim = Math.min(w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      ensureSizeCache(ctx, w, h);

      ctx.save();

      // 0. Deep obsidian glass neural chamber (#01060b)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad || '#01060b';
      ctx.fillRect(0, 0, w, h);

      // Subtle atmospheric bio-mint / neural-cyan quantum core haze
      if (sprCoreAura) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const auraR = minDim * (0.48 + hover * 0.10 + Math.sin(time * 1.4) * 0.02);
        ctx.globalAlpha = clamp(0.32 + hover * 0.28 + (active ? 0.08 : 0), 0, 0.72);
        ctx.drawImage(sprCoreAura, cx - auraR, cy - auraR, auraR * 2, auraR * 2);
        ctx.restore();
      }

      // 1. Transform & project all 42 3D neural constellation nodes
      const sphereR = minDim * (0.375 + hover * 0.022);
      const yaw = rotPhase + (ptrX - 0.5) * (0.16 + 0.55 * hover);
      const pitch = Math.sin(rotPhase * 0.55) * 0.28 + (ptrY - 0.5) * (0.14 + 0.48 * hover);
      const cY = Math.cos(yaw), sY = Math.sin(yaw);
      const cP = Math.cos(pitch), sP = Math.sin(pitch);
      const focal = 2.75;

      const ptrScreenX = ptrX * w;
      const ptrScreenY = ptrY * h;
      const attractRadius = minDim * 0.42;

      for (let i = 0; i < NODE_COUNT; i++) {
        // Gentle organic contemplative neural breathing per node
        const breath = 1.0 + Math.sin(time * (1.25 + hover * 0.9) + nodePhase[i]) * (0.045 + 0.03 * hover);
        const bx = nodeBX[i] * breath;
        const by = nodeBY[i] * breath;
        const bz = nodeBZ[i] * breath;

        // Rotate Y -> X
        const x1 = bx * cY + bz * sY;
        const z1 = -bx * sY + bz * cY;
        const y2 = by * cP - z1 * sP;
        const z2 = by * sP + z1 * cP;

        nodeWX[i] = x1;
        nodeWY[i] = y2;
        nodeWZ[i] = z2;

        const persp = focal / (focal - z2 * 0.72);
        let sx = cx + x1 * sphereR * persp;
        let sy = cy + y2 * sphereR * persp;

        // Gentle magnetic node attraction toward pointer on hover
        if (hover > 0.02) {
          const dxP = ptrScreenX - sx;
          const dyP = ptrScreenY - sy;
          const distP = Math.sqrt(dxP * dxP + dyP * dyP) + 1e-4;
          if (distP < attractRadius) {
            const pull = (1.0 - distP / attractRadius);
            const strength = pull * pull * hover * 0.24 * (0.55 + 0.45 * clamp(z2 + 0.5, 0, 1));
            sx += dxP * strength;
            sy += dyP * strength;
          }
        }

        nodePX[i] = sx;
        nodePY[i] = sy;
        nodePScale[i] = persp;
        nodeOrder[i] = i;

        // Decay arrival micro-flare smoothly
        if (nodeFlare[i] > 0.001) {
          nodeFlare[i] = Math.max(0, nodeFlare[i] - dt * 2.6);
        }
      }

      // 2. Build dynamic 3D curved synaptic edges between nearby nodes (zero allocations)
      const connectThresh = lerp(0.58, 0.64, hover);
      const connectThreshSq = connectThresh * connectThresh;
      activeEdgeCount = 0;

      for (let i = 0; i < NODE_COUNT && activeEdgeCount < MAX_EDGES; i++) {
        const xi = nodeWX[i], yi = nodeWY[i], zi = nodeWZ[i];
        for (let j = i + 1; j < NODE_COUNT && activeEdgeCount < MAX_EDGES; j++) {
          const dx = xi - nodeWX[j];
          const dy = yi - nodeWY[j];
          const dz = zi - nodeWZ[j];
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq < connectThreshSq) {
            const dist = Math.sqrt(dSq);
            const weight = 1.0 - dist / connectThresh;
            edgeA[activeEdgeCount] = i;
            edgeB[activeEdgeCount] = j;
            edgeWeight[activeEdgeCount] = weight;

            // Curvature bows outward from capsule center along organic spherical dome tangent
            const mx = (nodePX[i] + nodePX[j]) * 0.5;
            const my = (nodePY[i] + nodePY[j]) * 0.5;
            const outX = mx - cx;
            const outY = my - cy;
            const bow = 0.18 + 0.08 * Math.sin(time * 0.9 + (i + j) * 0.4);
            edgeCtrlX[activeEdgeCount] = mx + outX * bow;
            edgeCtrlY[activeEdgeCount] = my + outY * bow;
            activeEdgeCount++;
          }
        }
      }

      // Prepare central quantum double-helix 3D coordinates
      computeQuantumHelix(cx, cy, minDim, time, hover, ptrX, ptrY);

      // 4. LAYER 4 (Back Pass): Far half of Central Quantum Double-Helix Plasma Ring
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawQuantumHelixPass(ctx, minDim, time, hover, true);
      ctx.restore();

      // 2. LAYER 2: Curved Synaptic Bezier Arcs (cyan/mint distance-faded filaments)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let e = 0; e < activeEdgeCount; e++) {
        const a = edgeA[e];
        const b = edgeB[e];
        const zAvg = (nodeWZ[a] + nodeWZ[b]) * 0.5;
        const depthFade = clamp(0.32 + (zAvg + 1.0) * 0.42, 0.14, 1.0);
        const wFactor = edgeWeight[e];
        const alpha = wFactor * depthFade * lerp(0.24, 0.48, hover);
        if (alpha <= 0.015) continue;

        const isMint = ((a + b) & 1) === 1;
        ctx.strokeStyle = isMint
          ? `rgba(29, 233, 182, ${alpha.toFixed(3)})`
          : `rgba(0, 229, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = (minDim / 320) * lerp(0.55, 1.25 + hover * 0.35, depthFade * wFactor);
        ctx.beginPath();
        ctx.moveTo(nodePX[a], nodePY[a]);
        ctx.quadraticCurveTo(edgeCtrlX[e], edgeCtrlY[e], nodePX[b], nodePY[b]);
        ctx.stroke();
      }
      ctx.restore();

      // 3. LAYER 3: Traveling Data-Impulse Packets racing along curved synaptic edges
      if (activeEdgeCount > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';

        const speedBoost = lerp(1.0, 2.35, hover) + (active ? 0.35 : 0);
        for (let p = 0; p < PACKET_COUNT; p++) {
          let eIdx = pktEdge[p];
          if (eIdx >= activeEdgeCount) {
            eIdx = p % activeEdgeCount;
            pktEdge[p] = eIdx;
          }

          pktT[p] += dt * pktSpeed[p] * speedBoost;
          if (pktT[p] >= 1.0) {
            // Packet arrived! Trigger micro-flare on destination node & cascade onto next edge
            const destNode = pktDir[p] > 0 ? edgeB[eIdx] : edgeA[eIdx];
            nodeFlare[destNode] = 1.0;
            const c = pktColor[p];
            nodeFlareColor[destNode] = c === 4 ? 2 : c === 3 ? 1 : 0;

            pktT[p] -= Math.floor(pktT[p]);
            // Search for a connected outgoing edge from destNode to create authentic neural cascade
            let nextEdge = Math.floor(fastRand() * activeEdgeCount);
            let nextDir = fastRand() < 0.5 ? 1 : -1;
            for (let tries = 0; tries < 8; tries++) {
              const cand = (eIdx + 1 + Math.floor(fastRand() * activeEdgeCount)) % activeEdgeCount;
              if (edgeA[cand] === destNode) {
                nextEdge = cand;
                nextDir = 1;
                break;
              }
              if (edgeB[cand] === destNode) {
                nextEdge = cand;
                nextDir = -1;
                break;
              }
            }
            pktEdge[p] = nextEdge;
            pktDir[p] = nextDir;

            // On hover, ignite cascade bursts of Spark Gold & Pulse Crimson impulses
            const roll = fastRand();
            if (hover > 0.25 && roll < hover * 0.62) {
              pktColor[p] = roll < hover * 0.34 ? 3 : 4; // 3: gold, 4: crimson
            } else if (roll < 0.45) {
              pktColor[p] = 0; // cyan
            } else if (roll < 0.78) {
              pktColor[p] = 1; // mint
            } else {
              pktColor[p] = 2; // active signal green
            }
            eIdx = nextEdge;
          }

          const a = edgeA[eIdx];
          const b = edgeB[eIdx];
          const ax = nodePX[a], ay = nodePY[a];
          const bx = nodePX[b], by = nodePY[b];
          const cxE = edgeCtrlX[eIdx], cyE = edgeCtrlY[eIdx];

          const uHead = pktDir[p] > 0 ? pktT[p] : 1.0 - pktT[p];
          const tailLen = lerp(0.14, 0.24, hover);
          const uTail = pktDir[p] > 0 ? Math.max(0, uHead - tailLen) : Math.min(1, uHead + tailLen);
          const uMid = (uHead + uTail) * 0.5;

          const hx = evalQuad(ax, cxE, bx, uHead);
          const hy = evalQuad(ay, cyE, by, uHead);
          const mx = evalQuad(ax, cxE, bx, uMid);
          const my = evalQuad(ay, cyE, by, uMid);
          const tx = evalQuad(ax, cxE, bx, uTail);
          const ty = evalQuad(ay, cyE, by, uTail);

          const zAvg = (nodeWZ[a] + nodeWZ[b]) * 0.5;
          const depthA = clamp(0.45 + (zAvg + 1.0) * 0.40, 0.22, 1.0);
          const c = pktColor[p];

          // Luminous synaptic spark comet wake
          const wakeAlpha = depthA * lerp(0.50, 0.88, hover);
          if (c === 3) ctx.strokeStyle = `rgba(255, 214, 0, ${wakeAlpha.toFixed(3)})`;
          else if (c === 4) ctx.strokeStyle = `rgba(255, 23, 68, ${wakeAlpha.toFixed(3)})`;
          else if (c === 2) ctx.strokeStyle = `rgba(0, 230, 118, ${wakeAlpha.toFixed(3)})`;
          else if (c === 1) ctx.strokeStyle = `rgba(29, 233, 182, ${wakeAlpha.toFixed(3)})`;
          else ctx.strokeStyle = `rgba(0, 229, 255, ${wakeAlpha.toFixed(3)})`;

          ctx.lineWidth = (minDim / 320) * (1.35 + hover * 0.65) * depthA;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.quadraticCurveTo(mx, my, hx, hy);
          ctx.stroke();

          // Glowing impulse packet head orb
          const spr =
            c === 3 ? sprNodeGold
              : c === 4 ? sprNodeCrimson
                : c === 2 ? sprNodeGreen
                  : c === 1 ? sprNodeMint
                    : sprNodeCyan;
          if (spr) {
            const pRad = (minDim / 320) * (4.6 + hover * 3.8) * depthA;
            ctx.globalAlpha = clamp(depthA * (0.72 + hover * 0.26), 0, 1);
            ctx.drawImage(spr, hx - pRad, hy - pRad, pRad * 2, pRad * 2);
            ctx.globalAlpha = 1;
          }
        }
        ctx.restore();
      }

      // Depth-sort all 42 nodes back-to-front (insertion sort on pre-allocated nodeOrder)
      for (let i = 1; i < NODE_COUNT; i++) {
        const keyN = nodeOrder[i];
        const keyZ = nodeWZ[keyN];
        let j = i - 1;
        while (j >= 0 && nodeWZ[nodeOrder[j]] > keyZ) {
          nodeOrder[j + 1] = nodeOrder[j];
          j--;
        }
        nodeOrder[j + 1] = keyN;
      }

      // Center obsidian-glass shield before foreground nodes & helix (keeps white text razor-sharp)
      if (centerShieldGrad) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = centerShieldGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.23, 0, TAU);
        ctx.fill();
      }

      // 4. LAYER 4 (Front Pass): Near half of Central Quantum Double-Helix Plasma Ring
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawQuantumHelixPass(ctx, minDim, time, hover, false);
      ctx.restore();

      // 1. LAYER 1: Render 42 depth-sorted 3D Neural Constellation Nodes & Arrival Micro-Flares
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let ni = 0; ni < NODE_COUNT; ni++) {
        const i = nodeOrder[ni];
        const front = clamp((nodeWZ[i] + 1.0) * 0.5, 0, 1);
        const sx = nodePX[i];
        const sy = nodePY[i];
        const flare = nodeFlare[i];
        const pulse = 0.78 + 0.22 * Math.sin(time * 2.2 + nodePhase[i]);

        const tint = nodeTint[i];
        const baseSpr =
          tint === 0 ? sprNodeCyan : tint === 1 ? sprNodeMint : sprNodeGreen;
        if (baseSpr) {
          const r = (minDim / 320) * lerp(3.4, 7.6 + hover * 2.4, front) * nodePScale[i];
          ctx.globalAlpha = clamp(lerp(0.24, 0.90, front) * pulse, 0, 0.98);
          ctx.drawImage(baseSpr, sx - r, sy - r, r * 2, r * 2);
        }

        // Brief arrival micro-flare burst when a data impulse reaches this synapse
        if (flare > 0.02) {
          const fCol = nodeFlareColor[i];
          const fSpr = fCol === 2 ? sprFlareCrimson : fCol === 1 ? sprFlareGold : sprFlareCyan;
          if (fSpr) {
            const expand = 1.0 + (1.0 - flare) * 0.9;
            const fr = (minDim / 320) * (10.5 + hover * 6.5) * expand * nodePScale[i];
            ctx.globalAlpha = clamp(flare * lerp(0.55, 0.95, front), 0, 0.96);
            ctx.drawImage(fSpr, sx - fr, sy - fr, fr * 2, fr * 2);
          }
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // 5. Sculptural Obsidian-Glass Outer Vignette (#01060b)
      if (sprVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(sprVignette, 0, 0, w, h);
      }

      ctx.restore();
    }
  };
})();
