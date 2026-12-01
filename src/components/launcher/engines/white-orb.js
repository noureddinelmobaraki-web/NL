window.NL_WHITE_ORB = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const PI = Math.PI;
  const SPRITE_SIZE = 256;
  const HALF = SPRITE_SIZE * 0.5;
  const MAX_TINT_CACHE = 48;

  // Deterministic PRNG (Mulberry32) for organic repeatable astronomical textures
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

  function makeCanvas(w, h) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function parseHexRgb(hex) {
    if (typeof hex !== 'string') return null;
    let s = hex.trim();
    if (s.charCodeAt(0) === 35) s = s.slice(1);
    if (s.length === 3) {
      const r = parseInt(s[0] + s[0], 16);
      const g = parseInt(s[1] + s[1], 16);
      const b = parseInt(s[2] + s[2], 16);
      if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
      return { r, g, b, key: '#' + s[0] + s[0] + s[1] + s[1] + s[2] + s[2] };
    }
    if (s.length === 6) {
      const r = parseInt(s.slice(0, 2), 16);
      const g = parseInt(s.slice(2, 4), 16);
      const b = parseInt(s.slice(4, 6), 16);
      if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
      return { r, g, b, key: '#' + s.toLowerCase() };
    }
    return null;
  }

  function rgba(r, g, b, a) {
    return `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${clamp(a, 0, 1).toFixed(4)})`;
  }

  // Smooth circular edge fade guaranteeing alpha = 0 well before the 256x256 border (zero square clipping)
  function applyCircularEdgeMask(g, size) {
    const half = size * 0.5;
    g.save();
    g.globalCompositeOperation = 'destination-in';
    const mask = g.createRadialGradient(half, half, half * 0.66, half, half, half * 0.96);
    mask.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    mask.addColorStop(0.45, 'rgba(255, 255, 255, 0.72)');
    mask.addColorStop(0.78, 'rgba(255, 255, 255, 0.18)');
    mask.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    g.fillStyle = mask;
    g.fillRect(0, 0, size, size);
    g.restore();
  }

  // Soft radial puff stamp used once during init/cache baking to paint feathery solar plasma wisps
  function bakePuffBrush(r, gCol, bCol, coreA, midA) {
    const sz = 64;
    const c = makeCanvas(sz, sz);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const h = sz * 0.5;
    const grad = g.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0.0, rgba(r, gCol, bCol, coreA));
    grad.addColorStop(0.32, rgba(r, gCol, bCol, midA));
    grad.addColorStop(0.70, rgba(r, gCol, bCol, midA * 0.24));
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, sz, sz);
    return c;
  }

  // LAYER 1: Velvet Photosphere Core (borderless Gaussian falloff; center 38% radius solid white alpha >= 0.94)
  function bakeVelvetCore(tintRgb) {
    const c = makeCanvas(SPRITE_SIZE, SPRITE_SIZE);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const grad = g.createRadialGradient(HALF, HALF, 0, HALF, HALF, HALF);
    if (!tintRgb) {
      // Pure celestial white velvet photosphere fading into soft starlight #e8f2ff -> transparent
      grad.addColorStop(0.00, 'rgba(255, 255, 255, 1.000)');
      grad.addColorStop(0.24, 'rgba(255, 255, 255, 0.996)');
      grad.addColorStop(0.38, 'rgba(253, 254, 255, 0.960)');
      grad.addColorStop(0.45, 'rgba(244, 249, 255, 0.780)');
      grad.addColorStop(0.55, 'rgba(232, 242, 255, 0.440)');
      grad.addColorStop(0.67, 'rgba(216, 234, 255, 0.175)');
      grad.addColorStop(0.80, 'rgba(198, 224, 255, 0.048)');
      grad.addColorStop(0.92, 'rgba(182, 214, 255, 0.007)');
      grad.addColorStop(0.97, 'rgba(0, 0, 0, 0.000)');
      grad.addColorStop(1.00, 'rgba(0, 0, 0, 0.000)');
    } else {
      // Dynamic jewel-tinted spotlight: crisp pure-white hot center blooming into rich colored photosphere
      const r = tintRgb.r;
      const gr = tintRgb.g;
      const b = tintRgb.b;
      const rHot = Math.round(lerp(255, r, 0.18));
      const gHot = Math.round(lerp(255, gr, 0.18));
      const bHot = Math.round(lerp(255, b, 0.18));
      const rMid = Math.round(lerp(255, r, 0.68));
      const gMid = Math.round(lerp(255, gr, 0.68));
      const bMid = Math.round(lerp(255, b, 0.68));

      grad.addColorStop(0.00, 'rgba(255, 255, 255, 1.000)');
      grad.addColorStop(0.26, 'rgba(255, 255, 255, 0.995)');
      grad.addColorStop(0.38, 'rgba(255, 255, 255, 0.955)');
      grad.addColorStop(0.45, rgba(rHot, gHot, bHot, 0.840));
      grad.addColorStop(0.54, rgba(rMid, gMid, bMid, 0.560));
      grad.addColorStop(0.66, rgba(r, gr, b, 0.280));
      grad.addColorStop(0.80, rgba(r, gr, b, 0.085));
      grad.addColorStop(0.92, rgba(r, gr, b, 0.012));
      grad.addColorStop(0.97, 'rgba(0, 0, 0, 0.000)');
      grad.addColorStop(1.00, 'rgba(0, 0, 0, 0.000)');
    }

    g.fillStyle = grad;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    return c;
  }

  // LAYER 2: Asymmetric Organic Solar Plasma Corona (feathery curved streamers + solar prominence arcs)
  function bakeSolarCorona(seed, streamerCount, curlDir, primaryRgb, secondaryRgb, baseOpacity) {
    const c = makeCanvas(SPRITE_SIZE, SPRITE_SIZE);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const rng = createRng(seed);
    const puffMain = bakePuffBrush(primaryRgb[0], primaryRgb[1], primaryRgb[2], 0.48, 0.22);
    const puffSub = bakePuffBrush(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2], 0.42, 0.18);
    if (!puffMain || !puffSub) return c;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // Soft asymmetrical atmospheric photosphere crown (no hard circular edge)
    const crown = g.createRadialGradient(HALF, HALF, HALF * 0.24, HALF, HALF, HALF * 0.88);
    crown.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    crown.addColorStop(0.28, rgba(primaryRgb[0], primaryRgb[1], primaryRgb[2], 0.16 * baseOpacity));
    crown.addColorStop(0.58, rgba(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2], 0.08 * baseOpacity));
    crown.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = crown;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

    // Sweeping organic curved solar plasma streamers (feathery multi-strand filaments)
    for (let s = 0; s < streamerCount; s++) {
      const baseAngle = (s / streamerCount) * TAU + (rng() - 0.5) * 0.52;
      const reach = lerp(0.70, 0.90, rng()) * HALF;
      const startR = lerp(0.32, 0.40, rng()) * HALF;
      const curveSweep = (0.48 + rng() * 0.65) * curlDir;
      const widthBase = lerp(11, 21, rng());
      const strandCount = 3;

      for (let st = 0; st < strandCount; st++) {
        const angJitter = (st - 1) * 0.095;
        const reachMul = st === 1 ? 1.0 : 0.86 + rng() * 0.12;
        const steps = 28;
        const brush = st === 1 ? puffMain : puffSub;

        for (let i = 0; i < steps; i++) {
          const u = i / (steps - 1); // 0 near photosphere limb -> 1 outer gossamer tip
          const r = lerp(startR, reach * reachMul, Math.pow(u, 0.88));
          // Organic sinusoidal S-bend along solar magnetic field line
          const theta =
            baseAngle +
            angJitter +
            curveSweep * u * u +
            Math.sin(u * PI * 1.45 + s * 1.7) * 0.14 * curlDir;
          const px = HALF + Math.cos(theta) * r;
          const py = HALF + Math.sin(theta) * r;

          // Smooth feathery taper: rises softly out of limb, dissolves cleanly at outer tip
          const taper = Math.sin(u * PI) * Math.pow(1 - u, 0.45);
          const puffR = widthBase * (0.45 + 0.95 * taper) * (st === 1 ? 1.0 : 0.72);
          const alpha = (0.20 + 0.34 * taper) * Math.exp(-1.55 * u) * baseOpacity * (st === 1 ? 1.0 : 0.68);
          if (alpha <= 0.004 || puffR <= 0.5) continue;

          g.globalAlpha = clamp(alpha, 0, 0.85);
          g.drawImage(brush, px - puffR, py - puffR, puffR * 2, puffR * 2);
        }
      }
    }

    // Delicate arched solar prominence loops rising off the limb and curving back
    const loopCount = 3;
    for (let l = 0; l < loopCount; l++) {
      const aStart = rng() * TAU;
      const span = 0.55 + rng() * 0.45;
      const apexR = HALF * lerp(0.56, 0.72, rng());
      const steps = 24;
      for (let i = 0; i < steps; i++) {
        const u = i / (steps - 1);
        const arch = Math.sin(u * PI);
        const ang = aStart + (u - 0.5) * span;
        const r = lerp(HALF * 0.37, apexR, arch);
        const px = HALF + Math.cos(ang) * r;
        const py = HALF + Math.sin(ang) * r;
        const puffR = lerp(5.5, 13.5, arch);
        const alpha = arch * 0.22 * baseOpacity;
        g.globalAlpha = clamp(alpha, 0, 0.75);
        g.drawImage(puffSub, px - puffR, py - puffR, puffR * 2, puffR * 2);
      }
    }

    g.restore();
    applyCircularEdgeMask(g, SPRITE_SIZE);
    return c;
  }

  // LAYER 3: Fine Astronomical Diffraction Filaments (razor 4-point + subtle diagonal 4-point + pearlescent sheen)
  function bakeDiffractionSpikes(tintRgb) {
    const c = makeCanvas(SPRITE_SIZE, SPRITE_SIZE);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const rEdge = tintRgb ? tintRgb.r : 223;
    const gEdge = tintRgb ? tintRgb.g : 244;
    const bEdge = tintRgb ? tintRgb.b : 255;

    const rPearl = tintRgb ? Math.round(lerp(255, tintRgb.r, 0.62)) : 238;
    const gPearl = tintRgb ? Math.round(lerp(255, tintRgb.g, 0.62)) : 234;
    const bPearl = tintRgb ? Math.round(lerp(255, tintRgb.b, 0.62)) : 255;

    function drawSpikePair(angle, maxLen, coreHalfW, bloomHalfW, strength) {
      g.save();
      g.translate(HALF, HALF);
      g.rotate(angle);
      g.globalCompositeOperation = 'lighter';

      // Chromatic pearlescent / cool-ice diffraction wings (microscopically offset along transverse axis)
      const wingGrad = g.createLinearGradient(-maxLen, 0, maxLen, 0);
      wingGrad.addColorStop(0.00, 'rgba(0, 0, 0, 0)');
      wingGrad.addColorStop(0.18, rgba(rEdge, gEdge, bEdge, 0.08 * strength));
      wingGrad.addColorStop(0.38, rgba(rEdge, gEdge, bEdge, 0.34 * strength));
      wingGrad.addColorStop(0.50, rgba(255, 255, 255, 0.55 * strength));
      wingGrad.addColorStop(0.62, rgba(rEdge, gEdge, bEdge, 0.34 * strength));
      wingGrad.addColorStop(0.82, rgba(rEdge, gEdge, bEdge, 0.08 * strength));
      wingGrad.addColorStop(1.00, 'rgba(0, 0, 0, 0)');

      g.fillStyle = wingGrad;
      g.beginPath();
      g.moveTo(-maxLen, 0);
      g.quadraticCurveTo(-maxLen * 0.28, -bloomHalfW * 0.38, 0, -bloomHalfW);
      g.quadraticCurveTo(maxLen * 0.28, -bloomHalfW * 0.38, maxLen, 0);
      g.quadraticCurveTo(maxLen * 0.28, bloomHalfW * 0.38, 0, bloomHalfW);
      g.quadraticCurveTo(-maxLen * 0.28, bloomHalfW * 0.38, -maxLen, 0);
      g.closePath();
      g.fill();

      // Microscopic pearlescent secondary chromatic edge shimmer offset +0.9px / -0.9px
      const pearlGrad = g.createLinearGradient(-maxLen * 0.88, 0, maxLen * 0.88, 0);
      pearlGrad.addColorStop(0.00, 'rgba(0, 0, 0, 0)');
      pearlGrad.addColorStop(0.28, rgba(rPearl, gPearl, bPearl, 0.16 * strength));
      pearlGrad.addColorStop(0.50, rgba(rPearl, gPearl, bPearl, 0.42 * strength));
      pearlGrad.addColorStop(0.72, rgba(rPearl, gPearl, bPearl, 0.16 * strength));
      pearlGrad.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
      g.fillStyle = pearlGrad;
      g.fillRect(-maxLen * 0.88, -1.15, maxLen * 1.76, 0.85);
      g.fillRect(-maxLen * 0.88, 0.30, maxLen * 1.76, 0.85);

      // Razor-thin pure-white optical needle filament core
      const coreGrad = g.createLinearGradient(-maxLen * 0.96, 0, maxLen * 0.96, 0);
      coreGrad.addColorStop(0.00, 'rgba(255, 255, 255, 0)');
      coreGrad.addColorStop(0.22, rgba(240, 249, 255, 0.26 * strength));
      coreGrad.addColorStop(0.42, rgba(255, 255, 255, 0.78 * strength));
      coreGrad.addColorStop(0.50, rgba(255, 255, 255, 0.98 * strength));
      coreGrad.addColorStop(0.58, rgba(255, 255, 255, 0.78 * strength));
      coreGrad.addColorStop(0.78, rgba(240, 249, 255, 0.26 * strength));
      coreGrad.addColorStop(1.00, 'rgba(255, 255, 255, 0)');

      g.fillStyle = coreGrad;
      g.beginPath();
      g.moveTo(-maxLen * 0.96, 0);
      g.quadraticCurveTo(-maxLen * 0.22, -coreHalfW * 0.32, 0, -coreHalfW);
      g.quadraticCurveTo(maxLen * 0.22, -coreHalfW * 0.32, maxLen * 0.96, 0);
      g.quadraticCurveTo(maxLen * 0.22, coreHalfW * 0.32, 0, coreHalfW);
      g.quadraticCurveTo(-maxLen * 0.22, coreHalfW * 0.32, -maxLen * 0.96, 0);
      g.closePath();
      g.fill();

      g.restore();
    }

    // Primary 4-point fine astronomical diffraction cross (0 deg & 90 deg)
    drawSpikePair(0, HALF * 0.95, 1.35, 4.8, 1.0);
    drawSpikePair(PI * 0.5, HALF * 0.95, 1.35, 4.8, 1.0);

    // Subtle secondary diagonal 4-point rays (45 deg & 135 deg)
    drawSpikePair(PI * 0.25, HALF * 0.66, 0.95, 3.2, 0.56);
    drawSpikePair(PI * 0.75, HALF * 0.66, 0.95, 3.2, 0.56);

    // Delicate Airy optical diffraction micro-halo ring just outside photosphere limb
    g.save();
    g.globalCompositeOperation = 'lighter';
    const airy = g.createRadialGradient(HALF, HALF, HALF * 0.42, HALF, HALF, HALF * 0.60);
    airy.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    airy.addColorStop(0.45, rgba(rEdge, gEdge, bEdge, 0.14));
    airy.addColorStop(0.60, rgba(255, 255, 255, 0.10));
    airy.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = airy;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    g.restore();

    applyCircularEdgeMask(g, SPRITE_SIZE);
    return c;
  }

  // LAYER 4: Orbital Starlight Micro-Halo (22 pre-baked optical starlight dust specks + fine caustic arcs)
  function bakeDustRing() {
    const c = makeCanvas(SPRITE_SIZE, SPRITE_SIZE);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const rng = createRng(0x4c31e57a);
    const speckWhite = bakePuffBrush(255, 255, 255, 0.95, 0.42);
    const speckIce = bakePuffBrush(215, 240, 255, 0.90, 0.38);
    if (!speckWhite || !speckIce) return c;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 7 ultra-fine wispy orbital caustic arcs precessing along the outer halo (zero hard full circles)
    for (let a = 0; a < 7; a++) {
      const baseA = (a / 7) * TAU + rng() * 0.4;
      const span = 0.42 + rng() * 0.55;
      const rad = HALF * lerp(0.50, 0.78, rng());
      const steps = 20;
      g.lineCap = 'round';
      for (let i = 0; i < steps - 1; i++) {
        const u0 = i / (steps - 1);
        const u1 = (i + 1) / (steps - 1);
        const env = Math.sin(((u0 + u1) * 0.5) * PI);
        const ang0 = baseA + u0 * span;
        const ang1 = baseA + u1 * span;
        g.strokeStyle = a % 2 === 0
          ? rgba(232, 244, 255, 0.24 * env)
          : rgba(255, 255, 255, 0.20 * env);
        g.lineWidth = 0.75 + env * 0.75;
        g.beginPath();
        g.moveTo(HALF + Math.cos(ang0) * rad, HALF + Math.sin(ang0) * rad);
        g.lineTo(HALF + Math.cos(ang1) * rad, HALF + Math.sin(ang1) * rad);
        g.stroke();
      }
    }

    // 22 delicate optical starlight micro-dust specks arranged around outer orbital halo
    const speckCount = 22;
    const goldenStep = PI * (3 - Math.sqrt(5));
    for (let i = 0; i < speckCount; i++) {
      const ang = i * goldenStep + (rng() - 0.5) * 0.28;
      const rNorm = lerp(0.50, 0.85, Math.pow(rng(), 0.78));
      const r = HALF * rNorm;
      const px = HALF + Math.cos(ang) * r;
      const py = HALF + Math.sin(ang) * r;

      const sz = lerp(2.2, 6.2, Math.pow(rng(), 1.4));
      const fadeOut = 1.0 - clamp((rNorm - 0.65) / 0.26, 0, 1);
      const alpha = lerp(0.32, 0.92, rng()) * (0.45 + 0.55 * fadeOut);
      const brush = i % 3 === 0 ? speckIce : speckWhite;

      g.globalAlpha = clamp(alpha, 0, 0.96);
      g.drawImage(brush, px - sz, py - sz, sz * 2, sz * 2);
    }

    g.restore();
    applyCircularEdgeMask(g, SPRITE_SIZE);
    return c;
  }

  // LAYER 5: Smoky Charcoal-Gray Mist State (borderless soft charcoal core + swirling smoky wisps)
  function bakeGrayCore() {
    const c = makeCanvas(SPRITE_SIZE, SPRITE_SIZE);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const grad = g.createRadialGradient(HALF, HALF, 0, HALF, HALF, HALF);
    grad.addColorStop(0.00, 'rgba(84, 90, 106, 0.760)');
    grad.addColorStop(0.24, 'rgba(78, 84, 98, 0.720)');
    grad.addColorStop(0.40, 'rgba(64, 70, 84, 0.560)');
    grad.addColorStop(0.56, 'rgba(42, 46, 58, 0.320)');
    grad.addColorStop(0.70, 'rgba(30, 34, 44, 0.145)');
    grad.addColorStop(0.84, 'rgba(18, 21, 28, 0.040)');
    grad.addColorStop(0.95, 'rgba(0, 0, 0, 0.000)');
    grad.addColorStop(1.00, 'rgba(0, 0, 0, 0.000)');

    g.fillStyle = grad;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    return c;
  }

  function bakeGrayCorona() {
    const c = makeCanvas(SPRITE_SIZE, SPRITE_SIZE);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const rng = createRng(0x69a7c0de);
    const smokeLight = bakePuffBrush(94, 102, 118, 0.34, 0.16);
    const smokeDeep = bakePuffBrush(46, 51, 64, 0.38, 0.18);
    if (!smokeLight || !smokeDeep) return c;

    g.save();
    g.globalCompositeOperation = 'source-over';

    // 6 billowing asymmetric charcoal-mist tendrils curling smoothly into dark space
    for (let s = 0; s < 6; s++) {
      const baseAngle = (s / 6) * TAU + (rng() - 0.5) * 0.45;
      const reach = lerp(0.68, 0.88, rng()) * HALF;
      const sweep = (0.55 + rng() * 0.55) * (s % 2 === 0 ? 1 : -1);
      const steps = 22;
      const brush = s % 2 === 0 ? smokeLight : smokeDeep;

      for (let i = 0; i < steps; i++) {
        const u = i / (steps - 1);
        const r = lerp(HALF * 0.24, reach, u);
        const theta = baseAngle + sweep * u * u + Math.sin(u * PI * 1.3 + s) * 0.18;
        const px = HALF + Math.cos(theta) * r;
        const py = HALF + Math.sin(theta) * r;
        const puffR = lerp(15, 28, Math.sin(u * PI * 0.85));
        const alpha = (1.0 - u) * Math.sin(clamp(u * 1.15, 0, 1) * PI * 0.88) * 0.44;
        if (alpha <= 0.005) continue;
        g.globalAlpha = clamp(alpha, 0, 0.65);
        g.drawImage(brush, px - puffR, py - puffR, puffR * 2, puffR * 2);
      }
    }

    g.restore();
    applyCircularEdgeMask(g, SPRITE_SIZE);
    return c;
  }

  // Soft atmospheric white-starlight halo behind the central 3D disc
  function bakeDiscHalo() {
    const c = makeCanvas(SPRITE_SIZE, SPRITE_SIZE);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const grad = g.createRadialGradient(HALF, HALF, HALF * 0.18, HALF, HALF, HALF * 0.96);
    grad.addColorStop(0.00, 'rgba(255, 255, 255, 0.520)');
    grad.addColorStop(0.32, 'rgba(238, 246, 255, 0.340)');
    grad.addColorStop(0.58, 'rgba(210, 232, 255, 0.140)');
    grad.addColorStop(0.80, 'rgba(185, 216, 255, 0.036)');
    grad.addColorStop(0.95, 'rgba(170, 205, 255, 0.004)');
    grad.addColorStop(1.00, 'rgba(0, 0, 0, 0.000)');
    g.fillStyle = grad;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

    // Subtle delicate atmospheric starlight caustics hugging the disc rim
    g.save();
    g.globalCompositeOperation = 'lighter';
    const rim = g.createRadialGradient(HALF, HALF, HALF * 0.56, HALF, HALF, HALF * 0.76);
    rim.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    rim.addColorStop(0.45, 'rgba(235, 245, 255, 0.14)');
    rim.addColorStop(0.72, 'rgba(205, 230, 255, 0.06)');
    rim.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = rim;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    g.restore();

    applyCircularEdgeMask(g, SPRITE_SIZE);
    return c;
  }

  // Private pre-baked sprite references
  let initialized = false;
  let coreSprite = null;
  let coronaA = null;
  let coronaB = null;
  let spikeSprite = null;
  let dustRingSprite = null;
  let grayCore = null;
  let grayCorona = null;
  let discHaloSprite = null;

  // Lazy per-hex tinted optical sprite cache (zero allocations on cache hit)
  const tintCache = new Map();

  function getTintedSprites(tintHex) {
    if (!tintHex || typeof tintHex !== 'string') return null;
    const direct = tintCache.get(tintHex);
    if (direct) return direct;

    const rgb = parseHexRgb(tintHex);
    if (!rgb) return null;

    const byNorm = tintCache.get(rgb.key);
    if (byNorm) {
      if (tintCache.size < MAX_TINT_CACHE) {
        tintCache.set(tintHex, byNorm);
      }
      return byNorm;
    }

    // Evict oldest cache entry if cache reaches cap
    if (tintCache.size >= MAX_TINT_CACHE) {
      const oldestKey = tintCache.keys().next().value;
      if (oldestKey !== undefined) tintCache.delete(oldestKey);
    }

    // Derive hot jewel-highlighted primary & harmonious secondary plasma colors
    const prim = [
      Math.round(lerp(rgb.r, 255, 0.28)),
      Math.round(lerp(rgb.g, 255, 0.28)),
      Math.round(lerp(rgb.b, 255, 0.28))
    ];
    const sec = [
      Math.round(clamp(rgb.r * 0.92 + 18, 0, 255)),
      Math.round(clamp(rgb.g * 0.92 + 18, 0, 255)),
      Math.round(clamp(rgb.b * 0.92 + 24, 0, 255))
    ];

    const pack = {
      core: bakeVelvetCore(rgb),
      coronaA: bakeSolarCorona(0x71a4f00d ^ (rgb.r << 16) ^ (rgb.g << 8) ^ rgb.b, 6, 1, prim, sec, 1.05),
      coronaB: bakeSolarCorona(0x52c8b137 ^ (rgb.b << 16) ^ (rgb.r << 8) ^ rgb.g, 7, -1, sec, prim, 0.95),
      spikes: bakeDiffractionSpikes(rgb)
    };

    tintCache.set(rgb.key, pack);
    if (tintHex !== rgb.key && tintCache.size < MAX_TINT_CACHE) {
      tintCache.set(tintHex, pack);
    }
    return pack;
  }

  // Helper drawing one counter-rotating 3D-tilted sprite layer around local origin
  function drawTiltedSprite(ctx, sprite, halfDraw, tilt, squash, spin, alpha) {
    if (!sprite || alpha <= 0.004 || halfDraw <= 0.25) return;
    ctx.save();
    ctx.rotate(tilt);
    ctx.scale(1, squash);
    ctx.rotate(spin);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(sprite, -halfDraw, -halfDraw, halfDraw * 2, halfDraw * 2);
    ctx.restore();
  }

  return {
    id: 'white-orb',

    init() {
      if (initialized) return;
      initialized = true;

      // Layer 1: Velvet Photosphere Core (pure luminous white center 38% >= 0.94 alpha)
      coreSprite = bakeVelvetCore(null);

      // Layer 2: Counter-Rotating Asymmetric Solar Plasma Coronae
      coronaA = bakeSolarCorona(0x1f83a9c5, 6, 1, [242, 249, 255], [202, 228, 255], 0.96);
      coronaB = bakeSolarCorona(0x9b2e74d1, 7, -1, [232, 245, 255], [220, 232, 255], 0.88);

      // Layer 3: Fine Astronomical Diffraction Filaments (pearlescent/cool-ice shimmer)
      spikeSprite = bakeDiffractionSpikes(null);

      // Layer 4: Orbital Starlight Micro-Halo (22 optical dust specks + caustic arcs)
      dustRingSprite = bakeDustRing();

      // Layer 5: Smoky Charcoal-Gray Mist State
      grayCore = bakeGrayCore();
      grayCorona = bakeGrayCorona();

      // Central 3D Disc Atmospheric Halo
      discHaloSprite = bakeDiscHalo();
    },

    /**
     * Stamps one next-gen celestial orb onto ctx at (x, y).
     * Preserves ctx state cleanly (balanced save/restore) with zero per-frame allocations.
     */
    stamp(
      ctx,
      x,
      y,
      scale,
      intensity,
      pulse,
      isHovered,
      spinAngle,
      tiltAngle,
      squashY,
      grayBlend = 0,
      tintHex = null,
      tintBlend = 0,
      timeSec = 0
    ) {
      if (!initialized) this.init();
      if (!ctx || !Number.isFinite(x) || !Number.isFinite(y)) return;

      const sc = Number.isFinite(scale) ? scale : 1;
      const inten = Number.isFinite(intensity) ? clamp(intensity, 0, 2.0) : 1;
      if (sc <= 0.001 || inten <= 0.001) return;

      const pVal = Number.isFinite(pulse) ? clamp(pulse, -1.5, 1.5) : 0;
      const hov = typeof isHovered === 'number'
        ? (Number.isFinite(isHovered) ? clamp(isHovered, 0, 1) : 0)
        : (isHovered ? 1 : 0);
      const spin = Number.isFinite(spinAngle) ? spinAngle : 0;
      const tilt = Number.isFinite(tiltAngle) ? tiltAngle : 0;
      const squash = Number.isFinite(squashY) && squashY > 0 ? clamp(squashY, 0.28, 1.15) : 0.82;
      const gBlend = Number.isFinite(grayBlend) ? clamp(grayBlend, 0, 1) : 0;
      const tBlendRaw = Number.isFinite(tintBlend) ? clamp(tintBlend, 0, 1) : 0;
      const tSec = Number.isFinite(timeSec) ? timeSec : 0;

      // Lazy lookup of color-tinted spotlight sprite set (zero allocation on cache hit)
      const tinted = (tBlendRaw > 0.004 && tintHex) ? getTintedSprites(tintHex) : null;
      const tBlend = tinted ? tBlendRaw : 0;

      // Smooth breathing & hover expansion kinematics
      const breathScale = 1.0 + pVal * 0.048 + hov * 0.065;
      const breathGlow = clamp(0.90 + pVal * 0.12 + hov * 0.16, 0.55, 1.32);

      const baseHalf = HALF * sc * breathScale;
      const coronaHalfA = baseHalf * (1.06 + hov * 0.12 + tBlend * 0.08);
      const coronaHalfB = baseHalf * (1.12 + hov * 0.16 + tBlend * 0.12);
      const dustHalf = baseHalf * (1.08 + hov * 0.10);
      const spikeHalf = baseHalf * (0.96 + hov * 0.24 + pVal * 0.04 + tBlend * 0.10);

      // Unique per-orb counter-rotating 3D plasma & orbital precession angles
      const spinA = spin + tSec * (0.22 + hov * 0.28);
      const spinB = -spin * 0.82 - tSec * (0.17 + hov * 0.22);
      const dustSpin = spin * 0.45 + tSec * (0.14 + hov * 0.18);
      const spikeRot = tilt * 0.25 + spin * 0.08 + Math.sin(tSec * 0.55 + spin) * 0.06;
      const squashB = lerp(squash, 1.0, 0.34);
      const dustSquash = lerp(squash, 1.0, 0.48);

      const lumWeight = 1.0 - gBlend;
      const whiteWeight = lumWeight * (1.0 - tBlend);
      const tintWeight = lumWeight * tBlend;

      ctx.save();
      ctx.translate(x, y);

      // 5. LAYER 5: Smoky Charcoal-Gray Mist State (unfocused spotlight state, zero hard borders)
      if (gBlend > 0.004) {
        const grayAlpha = clamp(gBlend * inten, 0, 1);
        const grayBackdrop = clamp(Math.min(1, gBlend * 1.35) * inten, 0, 1);
        ctx.globalCompositeOperation = 'source-over';
        if (grayCorona) {
          drawTiltedSprite(ctx, grayCorona, baseHalf * 1.12, tilt, squash, spinA * 0.55, grayAlpha * 0.76);
          drawTiltedSprite(ctx, grayCorona, baseHalf * 1.02, tilt + 0.9, squashB, spinB * 0.48, grayAlpha * 0.50);
        }
        if (grayCore) {
          ctx.globalAlpha = grayBackdrop;
          ctx.drawImage(grayCore, -baseHalf, -baseHalf, baseHalf * 2, baseHalf * 2);
        }
      }

      // Luminous celestial orb rendering (skipped completely when fully smoky-gray for peak 20-orb speed!)
      if (lumWeight > 0.004) {
        // 1. LAYER 1 (White & Tinted): Velvet Photosphere Core (clean solid pure-white center 38% for black text)
        ctx.globalCompositeOperation = 'source-over';
        if (coreSprite) {
          // Keep core at full lumWeight so center stays solid white with zero dip during tint crossfade
          ctx.globalAlpha = clamp(lumWeight * inten, 0, 1);
          ctx.drawImage(coreSprite, -baseHalf, -baseHalf, baseHalf * 2, baseHalf * 2);
        }
        if (tintWeight > 0.004 && tinted && tinted.core) {
          const tCoreHalf = baseHalf * (1.0 + tBlend * 0.07);
          ctx.globalAlpha = clamp(tintWeight * inten, 0, 1);
          ctx.drawImage(tinted.core, -tCoreHalf, -tCoreHalf, tCoreHalf * 2, tCoreHalf * 2);
        }

        // Additive celestial optics for outer coronae, micro-halo dust, and diffraction filaments
        ctx.globalCompositeOperation = 'lighter';

        // 4. LAYER 4: Orbital Starlight Micro-Halo (22 pre-baked optical specks + caustic arcs)
        if (dustRingSprite) {
          const dustAlpha = lumWeight * inten * (0.34 + hov * 0.42 + pVal * 0.08);
          drawTiltedSprite(ctx, dustRingSprite, dustHalf, tilt * 0.7, dustSquash, dustSpin, dustAlpha);
        }

        // 2. LAYER 2: Counter-Rotating 3D-Tilted Solar Plasma Corona (White Starlight)
        if (whiteWeight > 0.004) {
          const cAlphaA = whiteWeight * inten * breathGlow * (0.48 + hov * 0.34);
          const cAlphaB = whiteWeight * inten * breathGlow * (0.40 + hov * 0.30);
          drawTiltedSprite(ctx, coronaA, coronaHalfA, tilt, squash, spinA, cAlphaA);
          drawTiltedSprite(ctx, coronaB, coronaHalfB, tilt + 0.62, squashB, spinB, cAlphaB);
        }

        // 6. LAYER 6: Counter-Rotating Jewel-Tinted Solar Plasma Corona (Spotlight State)
        if (tintWeight > 0.004 && tinted) {
          const tcAlphaA = tintWeight * inten * breathGlow * (0.72 + hov * 0.30);
          const tcAlphaB = tintWeight * inten * breathGlow * (0.62 + hov * 0.28);
          drawTiltedSprite(ctx, tinted.coronaA, coronaHalfA * 1.05, tilt, squash, spinA * 1.15, tcAlphaA);
          drawTiltedSprite(ctx, tinted.coronaB, coronaHalfB * 1.06, tilt + 0.62, squashB, spinB * 1.12, tcAlphaB);
        }

        // 3. LAYER 3: Fine Astronomical Diffraction Filaments (blooms gracefully on hover)
        const spikeBase = lumWeight * inten * (0.28 + hov * 0.62 + Math.max(0, pVal) * 0.10);
        if (whiteWeight > 0.004 && spikeSprite && spikeBase > 0.005) {
          ctx.save();
          ctx.rotate(spikeRot);
          ctx.globalAlpha = clamp(spikeBase * (1.0 - tBlend * 0.72), 0, 1);
          ctx.drawImage(spikeSprite, -spikeHalf, -spikeHalf, spikeHalf * 2, spikeHalf * 2);
          ctx.restore();
        }
        if (tintWeight > 0.004 && tinted && tinted.spikes && spikeBase > 0.005) {
          const tSpikeHalf = spikeHalf * 1.08;
          ctx.save();
          ctx.rotate(spikeRot);
          ctx.globalAlpha = clamp(spikeBase * tBlend * 1.15, 0, 1);
          ctx.drawImage(tinted.spikes, -tSpikeHalf, -tSpikeHalf, tSpikeHalf * 2, tSpikeHalf * 2);
          ctx.restore();
        }
      }

      ctx.restore();
    },

    /**
     * Stamps the soft atmospheric white-starlight halo behind the central 3D disc.
     */
    stampDiscHalo(ctx, cx, cy, rOut, alpha) {
      if (!initialized) this.init();
      if (!ctx || !discHaloSprite) return;
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(rOut) || rOut <= 0) return;

      const a = Number.isFinite(alpha) ? clamp(alpha, 0, 1) : 0;
      if (a <= 0.001) return;

      const drawR = rOut * 1.48;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      ctx.drawImage(discHaloSprite, cx - drawR, cy - drawR, drawR * 2, drawR * 2);
      ctx.restore();
    }
  };
})();
