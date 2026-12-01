window.NL_VERSE_MANUSCRIPT = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const PI = Math.PI;
  const TEX_SIZE = 384;
  const GLOW_SIZE = 256;
  const STRIP_COUNT = 12;

  // Deterministic Mulberry32 PRNG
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

  function sanitizeAttrId(id) {
    if (typeof id !== 'string' || id.trim().length === 0) {
      return 'nl-verse-shuffle-btn';
    }
    return id.replace(/[^a-zA-Z0-9_-]/g, '');
  }

  // Fast 2D periodic value noise backed by pre-seeded permutation table
  const perm = new Uint8Array(512);
  const permVal = new Float32Array(256);

  function initNoiseTable(rng) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      p[i] = i;
      permVal[i] = rng();
    }
    for (let i = 255; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      perm[i] = p[i & 255];
    }
  }

  function noise2D(x, y) {
    const xi = x >= 0 ? (x | 0) : ((x | 0) - 1);
    const yi = y >= 0 ? (y | 0) : ((y | 0) - 1);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);

    const X = xi & 255;
    const Y = yi & 255;
    const pX = perm[X];
    const pX1 = perm[X + 1];
    const aa = perm[pX + Y];
    const ba = perm[pX1 + Y];
    const ab = perm[pX + Y + 1];
    const bb = perm[pX1 + Y + 1];

    const x1 = permVal[aa] + (permVal[ba] - permVal[aa]) * u;
    const x2 = permVal[ab] + (permVal[bb] - permVal[ab]) * u;
    return x1 + (x2 - x1) * v;
  }

  function fbm3(x, y) {
    return (
      noise2D(x, y) * 0.56 +
      noise2D(x * 2.07, y * 2.07) * 0.29 +
      noise2D(x * 4.28, y * 4.28) * 0.15
    );
  }

  function fbm2(x, y) {
    return noise2D(x, y) * 0.66 + noise2D(x * 2.11, y * 2.11) * 0.34;
  }

  // Multi-stop aged walnut / sandalwood / honeyed ochre / roasted umber color ramp LUT
  // Exact palette: #e6cfa3, #d4b17b, #b68952, #875c30, #4b2f16, #26160a
  const PAL_T = new Float32Array([0.00, 0.24, 0.48, 0.70, 0.87, 1.00]);
  const PAL_R = new Float32Array([230, 212, 182, 135, 75, 38]);
  const PAL_G = new Float32Array([207, 177, 137, 92, 47, 22]);
  const PAL_B = new Float32Array([163, 123, 82, 48, 22, 10]);
  const rampR = new Uint8Array(256);
  const rampG = new Uint8Array(256);
  const rampB = new Uint8Array(256);

  function initParchmentRampLut() {
    for (let i = 0; i < 256; i++) {
      const tc = i / 255;
      let idx = 0;
      while (idx < 4 && tc > PAL_T[idx + 1]) idx++;
      const span = PAL_T[idx + 1] - PAL_T[idx];
      const f = span > 1e-6 ? (tc - PAL_T[idx]) / span : 0;
      rampR[i] = (PAL_R[idx] + (PAL_R[idx + 1] - PAL_R[idx]) * f) | 0;
      rampG[i] = (PAL_G[idx] + (PAL_G[idx + 1] - PAL_G[idx]) * f) | 0;
      rampB[i] = (PAL_B[idx] + (PAL_B[idx + 1] - PAL_B[idx]) * f) | 0;
    }
  }

  // Bake photorealistic aged parchment albedo + 4 directional shaded-relief maps (light L/R, shadow L/R)
  function bakeParchmentAndReliefMaps() {
    const rng = createRng(0x7a2b91e5);
    initNoiseTable(rng);
    initParchmentRampLut();

    const baseC = makeCanvas(TEX_SIZE, TEX_SIZE);
    const lightRC = makeCanvas(TEX_SIZE, TEX_SIZE);
    const lightLC = makeCanvas(TEX_SIZE, TEX_SIZE);
    const shadowRC = makeCanvas(TEX_SIZE, TEX_SIZE);
    const shadowLC = makeCanvas(TEX_SIZE, TEX_SIZE);

    if (!baseC || !lightRC || !lightLC || !shadowRC || !shadowLC) {
      return { baseC, lightRC, lightLC, shadowRC, shadowLC };
    }

    const baseG = baseC.getContext('2d');
    const lightRG = lightRC.getContext('2d');
    const lightLG = lightLC.getContext('2d');
    const shadowRG = shadowRC.getContext('2d');
    const shadowLG = shadowLC.getContext('2d');

    if (!baseG || !lightRG || !lightLG || !shadowRG || !shadowLG) {
      return { baseC, lightRC, lightLC, shadowRC, shadowLC };
    }

    const totalPx = TEX_SIZE * TEX_SIZE;
    const heightMap = new Float32Array(totalPx);
    const creaseMap = new Float32Array(totalPx);

    // 8 organic antique manuscript fold creases & corner crinkles
    // Each crease: [x0, y0, dirX, dirY, width, strength, wobbleFreq, wobbleAmp, sign]
    const creaseCount = 8;
    const crData = new Float32Array([
      // Sweeping subtle vertical-diagonal manuscript center-left fold
      0.34, 0.50, 0.16, 0.987, 0.030, 0.62, 5.2, 0.032, 1.0,
      // Delicate diagonal upper-right corner crinkle
      0.74, 0.24, 0.72, 0.694, 0.024, 0.72, 7.1, 0.026, -1.0,
      // Lower-left antique fold crease
      0.22, 0.76, 0.78, -0.625, 0.026, 0.68, 6.4, 0.028, 1.0,
      // Soft horizontal spine relaxation fold near upper third
      0.50, 0.29, 0.992, 0.125, 0.034, 0.44, 4.6, 0.025, -1.0,
      // Soft horizontal relaxation fold near lower third
      0.50, 0.73, 0.988, -0.154, 0.032, 0.46, 4.9, 0.024, 1.0,
      // Crisp micro-crinkle upper-left margin
      0.19, 0.26, -0.64, 0.768, 0.019, 0.76, 8.2, 0.022, 1.0,
      // Crisp micro-crinkle lower-right margin
      0.80, 0.75, -0.68, -0.733, 0.020, 0.74, 8.6, 0.021, -1.0,
      // Fine gentle S-undulation right flank
      0.69, 0.54, -0.18, 0.983, 0.028, 0.52, 5.8, 0.030, -1.0
    ]);

    // Water-tide / age stain blotch centers (4 organic antique patina stains near outer periphery)
    const stainX = new Float32Array([0.16, 0.85, 0.22, 0.79]);
    const stainY = new Float32Array([0.22, 0.20, 0.82, 0.78]);
    const stainR = new Float32Array([0.24, 0.22, 0.26, 0.23]);

    const invN = 1 / TEX_SIZE;

    const hasPixelApi =
      typeof baseG.createImageData === 'function' &&
      typeof baseG.putImageData === 'function';

    if (hasPixelApi) {
      const baseImg = baseG.createImageData(TEX_SIZE, TEX_SIZE);
      const lightRImg = lightRG.createImageData(TEX_SIZE, TEX_SIZE);
      const lightLImg = lightLG.createImageData(TEX_SIZE, TEX_SIZE);
      const shadowRImg = shadowRG.createImageData(TEX_SIZE, TEX_SIZE);
      const shadowLImg = shadowLG.createImageData(TEX_SIZE, TEX_SIZE);

      const bd = baseImg.data;
      const lrd = lightRImg.data;
      const lld = lightLImg.data;
      const srd = shadowRImg.data;
      const sld = shadowLImg.data;

      // Pass 1: Synthesize continuous multi-octave vellum heightfield + organic ridged fold creases
      for (let py = 0; py < TEX_SIZE; py++) {
        const v = py * invN;
        const rowOff = py * TEX_SIZE;
        for (let px = 0; px < TEX_SIZE; px++) {
          const u = px * invN;
          const idx = rowOff + px;

          // Broad organic vellum billow + mid parchment crinkle + fine anisotropic pulp grain
          const macroWarp = fbm3(u * 3.2 + 1.7, v * 3.2 + 4.3);
          const midCrinkle = fbm2(u * 9.5 + macroWarp * 1.4, v * 9.5 - macroWarp * 1.1);
          // Subtle horizontal wood-pulp / rag-linen grain anisotropy
          const fiberGrain = noise2D(u * 26.0, v * 68.0) * 0.55 + noise2D(u * 54.0, v * 19.0) * 0.45;
          const microTooth = noise2D(u * 92.0 + 13.1, v * 92.0 + 7.4);

          // Ridged antique paper fold creases with fast bounding early-out
          let creaseH = 0;
          let creaseVal = 0;
          for (let c = 0; c < creaseCount; c++) {
            const b = c * 9;
            const dx = u - crData[b + 0];
            const dy = v - crData[b + 1];
            const dirX = crData[b + 2];
            const dirY = crData[b + 3];
            const perp = -dx * dirY + dy * dirX;
            const wCrease = crData[b + 4];
            const wobAmp = crData[b + 7];
            const perpCut = wCrease * 3.6 + wobAmp * 1.5;
            if (perp > perpCut || perp < -perpCut) continue;

            const along = dx * dirX + dy * dirY;
            if (along > 0.78 || along < -0.78) continue;

            // Organic meander along fold line
            const wobble =
              (noise2D(along * crData[b + 6] + c * 3.7, c * 11.3) - 0.5) * wobAmp +
              Math.sin(along * 7.5 + c * 1.9) * wobAmp * 0.35;
            const dist = Math.abs(perp + wobble);
            if (dist > wCrease * 3.4) continue;

            // Soft taper at ends of fold so creases fade organically into the sheet
            const endFade = Math.exp(-(along * along) * 4.8);
            const invW = 1 / wCrease;
            const dNorm = dist * invW;
            const ridge = Math.exp(-(dNorm * dNorm)) * endFade;
            // Sharp folded-paper peak profile (sharp ridge crease + soft adjacent valley)
            const sharpPeak = Math.exp(-dNorm * 1.61) * endFade;

            const contrib = (sharpPeak * 0.65 + ridge * 0.35) * crData[b + 5];
            creaseH += contrib * crData[b + 8];
            const peakStr = sharpPeak * crData[b + 5];
            if (peakStr > creaseVal) {
              creaseVal = peakStr;
            }
          }

          const hVal =
            macroWarp * 0.46 +
            midCrinkle * 0.24 +
            fiberGrain * 0.14 +
            microTooth * 0.06 +
            creaseH * 0.48;

          heightMap[idx] = hVal;
          creaseMap[idx] = clamp(creaseVal, 0, 1);

          // Compute rich centuries-old parchment color tone parameter (0 = illuminated ivory-ochre center, 1 = roasted umber edge)
          const cxD = (u - 0.5) * 2.0;
          const cyD = (v - 0.5) * 2.0;
          const radial = Math.sqrt(cxD * cxD + cyD * cyD);
          // Organic edge aging modulation (non-uniform antique browning around margins)
          const edgeNoise = (macroWarp - 0.5) * 0.32 + (midCrinkle - 0.5) * 0.16;
          const rBase = clamp(radial * 0.94 + edgeNoise * 0.45, 0, 1.15);
          const radialAge = rBase * rBase * 0.68 + rBase * 0.32;

          // Water-tide / tea-wash stain darkening around perimeter stains (squared-distance early-out)
          let stainDark = 0;
          for (let s = 0; s < 4; s++) {
            const sdx = u - stainX[s];
            const sdy = v - stainY[s];
            const rMax = stainR[s] * 1.25;
            const dSq = sdx * sdx + sdy * sdy;
            if (dSq < rMax * rMax) {
              const sd = Math.sqrt(dSq) / stainR[s];
              const body = Math.max(0, 1.0 - sd) * 0.14;
              // Authentic darker dried water-tide ring around stain rim
              const ring = Math.exp(-((sd - 0.88) * (sd - 0.88)) / 0.018) * 0.16;
              stainDark += body + ring;
            }
          }

          // Keep central poetry reading zone softly luminous & warm for crisp dark-sepia calligraphy contrast
          const centerProtect = 1.0 - smoothstep(0.18, 0.62, radial);
          const mottle = (macroWarp - 0.48) * 0.22 + (midCrinkle - 0.48) * 0.12 + (fiberGrain - 0.5) * 0.09;
          const creaseAO = creaseVal * lerp(0.16, 0.07, centerProtect);

          const toneT = clamp(
            0.09 +
              radialAge * 0.72 +
              mottle * lerp(1.0, 0.52, centerProtect) +
              stainDark * (1.0 - centerProtect * 0.75) +
              creaseAO,
            0,
            1
          );

          const lutIdx = (toneT * 255) | 0;

          // Subtle microscopic pulp luminance variation
          const grainMod = 1.0 + (microTooth - 0.5) * 0.065 + (fiberGrain - 0.5) * 0.055;
          const p4 = idx * 4;
          bd[p4] = clamp(rampR[lutIdx] * grainMod, 0, 255) | 0;
          bd[p4 + 1] = clamp(rampG[lutIdx] * grainMod, 0, 255) | 0;
          bd[p4 + 2] = clamp(rampB[lutIdx] * grainMod, 0, 255) | 0;
          bd[p4 + 3] = 255;
        }
      }

      // Pass 2: Compute surface normal gradients (dH/dx, dH/dy) -> bake 4 directional shaded-relief maps!
      const bumpStrength = 10.5;
      for (let py = 0; py < TEX_SIZE; py++) {
        const yUp = py > 0 ? py - 1 : 0;
        const yDn = py < TEX_SIZE - 1 ? py + 1 : TEX_SIZE - 1;
        const rowOff = py * TEX_SIZE;
        const upOff = yUp * TEX_SIZE;
        const dnOff = yDn * TEX_SIZE;

        for (let px = 0; px < TEX_SIZE; px++) {
          const xL = px > 0 ? px - 1 : 0;
          const xR = px < TEX_SIZE - 1 ? px + 1 : TEX_SIZE - 1;
          const idx = rowOff + px;
          const p4 = idx * 4;

          const dhdx = (heightMap[rowOff + xR] - heightMap[rowOff + xL]) * bumpStrength;
          const dhdy = (heightMap[dnOff + px] - heightMap[upOff + px]) * bumpStrength;
          const invLen = 1 / Math.sqrt(dhdx * dhdx + dhdy * dhdy + 1.0);
          const nx = -dhdx * invLen;
          const ny = -dhdy * invLen;

          // Directional projections along diagonal warm candlelight axes
          // Axis A: light coming from upper-left (-0.78, -0.62) -> illuminates slopes facing upper-left
          const dotA = nx * -0.78 + ny * -0.62;
          // Axis B: light coming from lower-right / upper-right (+0.78, -0.62) -> illuminates opposite fold slopes
          const dotB = nx * 0.78 + ny * -0.62;

          // Emphasize crease ridges slightly so living folds feel genuinely sculptural
          const crBoost = 1.0 + creaseMap[idx] * 0.85;

          const litL = clamp(dotA * 1.45 * crBoost, 0, 1);
          const shdL = clamp((-dotA * 1.55 + creaseMap[idx] * 0.20) * crBoost, 0, 1);
          const litR = clamp(dotB * 1.45 * crBoost, 0, 1);
          const shdR = clamp((-dotB * 1.55 + creaseMap[idx] * 0.20) * crBoost, 0, 1);

          // Warm candlelight parchment highlight pixels (golden ivory-honey)
          lld[p4] = 255;
          lld[p4 + 1] = 232;
          lld[p4 + 2] = 182;
          lld[p4 + 3] = (litL * 210) | 0;

          lrd[p4] = 255;
          lrd[p4 + 1] = 226;
          lrd[p4 + 2] = 170;
          lrd[p4 + 3] = (litR * 210) | 0;

          // Deep roasted-umber crease shadow pixels (#26160a)
          sld[p4] = 38;
          sld[p4 + 1] = 20;
          sld[p4 + 2] = 9;
          sld[p4 + 3] = (shdL * 220) | 0;

          srd[p4] = 38;
          srd[p4 + 1] = 20;
          srd[p4 + 2] = 9;
          srd[p4 + 3] = (shdR * 220) | 0;
        }
      }

      baseG.putImageData(baseImg, 0, 0);
      lightLG.putImageData(lightLImg, 0, 0);
      lightRG.putImageData(lightRImg, 0, 0);
      shadowLG.putImageData(shadowLImg, 0, 0);
      shadowRG.putImageData(shadowRImg, 0, 0);
    } else {
      // Graceful fallback for bare canvas environments lacking ImageData
      const fb = baseG.createRadialGradient(
        TEX_SIZE * 0.5, TEX_SIZE * 0.48, TEX_SIZE * 0.06,
        TEX_SIZE * 0.5, TEX_SIZE * 0.5, TEX_SIZE * 0.55
      );
      fb.addColorStop(0.0, '#e6cfa3');
      fb.addColorStop(0.35, '#d4b17b');
      fb.addColorStop(0.65, '#b68952');
      fb.addColorStop(0.84, '#875c30');
      fb.addColorStop(0.95, '#4b2f16');
      fb.addColorStop(1.0, '#26160a');
      baseG.fillStyle = fb;
      baseG.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    }

    // Pass 3: Paint microscopic vellum rag fibers, subtle antique foxing spots, faint ruled guide lines,
    // and delicate burnished-gold Islamic geometric illumination directly onto baseParchmentCanvas (ONCE!)
    bakeParchmentFineDetails(baseG, TEX_SIZE, rng);

    return { baseC, lightRC, lightLC, shadowRC, shadowLC };
  }

  function bakeParchmentFineDetails(g, size, rng) {
    const half = size * 0.5;

    // 1. Microscopic curved rag-paper & sandalwood fibers embedded across the vellum
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < 340; i++) {
      const fx = rng() * size;
      const fy = rng() * size;
      const len = 3.5 + rng() * 11.5;
      const ang = (rng() - 0.5) * 0.65 + (i % 5 === 0 ? PI * 0.5 : 0);
      const bend = (rng() - 0.5) * 3.8;
      const ex = fx + Math.cos(ang) * len;
      const ey = fy + Math.sin(ang) * len;
      const cx = (fx + ex) * 0.5 - Math.sin(ang) * bend;
      const cy = (fy + ey) * 0.5 + Math.cos(ang) * bend;

      const isLight = i % 3 === 0;
      g.strokeStyle = isLight
        ? `rgba(248, 232, 198, ${(0.05 + rng() * 0.08).toFixed(3)})`
        : `rgba(75, 47, 22, ${(0.04 + rng() * 0.08).toFixed(3)})`;
      g.lineWidth = 0.45 + rng() * 0.55;
      g.beginPath();
      g.moveTo(fx, fy);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke();
    }

    // 2. Authentic antique foxing specks (warm burnt-sienna age dots clustered near outer margins)
    for (let i = 0; i < 85; i++) {
      const ang = rng() * TAU;
      const rNorm = 0.36 + Math.pow(rng(), 0.72) * 0.60;
      const sx = half + Math.cos(ang) * half * rNorm;
      const sy = half + Math.sin(ang) * half * rNorm;
      const sr = 0.7 + rng() * 2.4;
      const alpha = (0.06 + rng() * 0.14) * smoothstep(0.32, 0.75, rNorm);
      g.fillStyle = i % 2 === 0
        ? `rgba(116, 62, 24, ${alpha.toFixed(3)})`
        : `rgba(72, 38, 16, ${alpha.toFixed(3)})`;
      g.beginPath();
      g.arc(sx, sy, sr, 0, TAU);
      g.fill();
    }

    // 3. Faint hand-impressed horizontal manuscript ruling guide lines (mastara lines in center reading zone)
    const ruleYs = [0.36, 0.455, 0.55, 0.645];
    for (let r = 0; r < ruleYs.length; r++) {
      const y = size * ruleYs[r];
      const ruleGrad = g.createLinearGradient(size * 0.16, y, size * 0.84, y);
      ruleGrad.addColorStop(0.0, 'rgba(92, 58, 26, 0)');
      ruleGrad.addColorStop(0.20, 'rgba(92, 58, 26, 0.11)');
      ruleGrad.addColorStop(0.50, 'rgba(104, 66, 28, 0.15)');
      ruleGrad.addColorStop(0.80, 'rgba(92, 58, 26, 0.11)');
      ruleGrad.addColorStop(1.0, 'rgba(92, 58, 26, 0)');
      g.strokeStyle = ruleGrad;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(size * 0.16, y);
      g.lineTo(size * 0.84, y);
      g.stroke();
    }

    // 4. Delicate antique burnished-gold Islamic geometric illumination framing outer elliptical perimeter
    // Muted aged gold-leaf & sepia hairline filigree (keeps central verse reading field uncluttered!)
    const ringOuter = half * 0.895;
    const ringInner = half * 0.855;

    // Fine double antique gold & umber framing rings
    g.strokeStyle = 'rgba(184, 134, 45, 0.30)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(half, half, ringOuter, 0, TAU);
    g.stroke();

    g.strokeStyle = 'rgba(75, 47, 22, 0.24)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.arc(half, half, ringInner, 0, TAU);
    g.stroke();

    // Subtle scalloped Islamic Arabesque lacework band tucked cleanly between ringInner and ringOuter
    const petalCount = 36;
    g.strokeStyle = 'rgba(184, 134, 45, 0.24)';
    g.lineWidth = 0.75;
    for (let p = 0; p < petalCount; p++) {
      const a0 = (p / petalCount) * TAU;
      const aMid = ((p + 0.5) / petalCount) * TAU;
      const a1 = ((p + 1) / petalCount) * TAU;
      g.beginPath();
      g.moveTo(half + Math.cos(a0) * ringInner, half + Math.sin(a0) * ringInner);
      g.quadraticCurveTo(
        half + Math.cos(aMid) * (ringOuter + 4),
        half + Math.sin(aMid) * (ringOuter + 4),
        half + Math.cos(a1) * ringInner,
        half + Math.sin(a1) * ringInner
      );
      g.stroke();
    }

    // 4 delicate antique burnished-gold 8-point Khatam geometric medallions at the 4 diagonal corners
    // (positioned along outer margins so top cartouche, center poetry, and bottom poet signature stay clean)
    for (let k = 0; k < 4; k++) {
      const ang = PI * 0.25 + k * PI * 0.5;
      const mx = half + Math.cos(ang) * half * 0.765;
      const my = half + Math.sin(ang) * half * 0.765;
      const mRad = size * 0.036;

      g.save();
      g.translate(mx, my);
      g.rotate(ang);

      // Interlocking rotated squares forming classic 8-pointed Islamic Khatam star
      g.strokeStyle = 'rgba(184, 134, 45, 0.34)';
      g.fillStyle = 'rgba(184, 134, 45, 0.08)';
      g.lineWidth = 0.85;
      for (let sq = 0; sq < 2; sq++) {
        g.save();
        g.rotate(sq * PI * 0.25);
        g.beginPath();
        g.rect(-mRad * 0.68, -mRad * 0.68, mRad * 1.36, mRad * 1.36);
        g.fill();
        g.stroke();
        g.restore();
      }
      // Tiny sepia center jewel dot
      g.fillStyle = 'rgba(92, 48, 20, 0.30)';
      g.beginPath();
      g.arc(0, 0, mRad * 0.20, 0, TAU);
      g.fill();
      g.restore();
    }

    // Subtle delicate flanking arabesque brackets along far left & far right edges
    for (let side = -1; side <= 1; side += 2) {
      const bx = half + side * half * 0.82;
      g.strokeStyle = 'rgba(184, 134, 45, 0.28)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(bx, half - size * 0.10);
      g.quadraticCurveTo(bx - side * size * 0.032, half, bx, half + size * 0.10);
      g.stroke();
    }

    g.restore();
  }

  // Pre-bake warm brass oil-lamp radial candlelight bloom sprite
  function bakeLampGlow(size, stops) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const h = size * 0.5;
    const grad = g.createRadialGradient(h, h, 0, h, h, h);
    for (let i = 0; i < stops.length; i++) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  // Pre-bake sculptural warm roasted-umber perimeter vignette (#4b2f16 -> #26160a)
  function bakeParchmentVignette(size) {
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const h = size * 0.5;
    const grad = g.createRadialGradient(h, h * 0.96, h * 0.34, h, h, h * 1.02);
    grad.addColorStop(0.00, 'rgba(38, 22, 10, 0.00)');
    grad.addColorStop(0.55, 'rgba(75, 47, 22, 0.12)');
    grad.addColorStop(0.80, 'rgba(52, 30, 14, 0.44)');
    grad.addColorStop(0.94, 'rgba(38, 22, 10, 0.74)');
    grad.addColorStop(1.00, 'rgba(24, 13, 6, 0.88)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  // Pre-bake tactile parchment ripple band (warm highlight crest + trailing roasted-umber trough shadow)
  function bakeRippleWave(w, h) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0.00, 'rgba(38, 22, 10, 0.00)');
    grad.addColorStop(0.24, 'rgba(38, 22, 10, 0.34)');
    grad.addColorStop(0.42, 'rgba(62, 36, 16, 0.12)');
    grad.addColorStop(0.54, 'rgba(255, 236, 194, 0.52)');
    grad.addColorStop(0.66, 'rgba(242, 208, 144, 0.24)');
    grad.addColorStop(0.82, 'rgba(38, 22, 10, 0.14)');
    grad.addColorStop(1.00, 'rgba(0, 0, 0, 0.00)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    return c;
  }

  // Private pre-allocated state
  let initialized = false;
  let lastT = -1;
  let rippleActive = false;
  let rippleAge = 0;
  const RIPPLE_DURATION = 1.18;

  // Pre-baked offscreen textures (baked ONCE inside init())
  let baseParchmentCanvas = null;
  let reliefLightR = null;
  let reliefLightL = null;
  let reliefShadowR = null;
  let reliefShadowL = null;
  let lampWarmGlow = null;
  let lampGoldFlicker = null;
  let edgeVignette = null;
  let rippleWaveSprite = null;

  const DEFAULT_STATE = { hover: 0, pointerX: 0.5, pointerY: 0.5, active: false };

  // Helper to composite a pre-baked parchment/relief layer in gentle living horizontal wave strips
  function drawWavedSheet(ctx, sprite, w, h, time, rippleNorm, rippleEnv, hover, extraShiftX, extraShiftY) {
    if (!sprite) return;
    const srcStripH = TEX_SIZE / STRIP_COUNT;
    const bleed = 6;
    const dstStripH = (h + bleed * 2) / STRIP_COUNT;
    const overlap = 1.2; // prevents any fractional subpixel seam between adjacent wave strips

    // Subtle organic vellum breathing amplitude + tactile wave displacement during shuffle ripple
    const breathAmp = (w / 320) * (0.65 + hover * 0.45);
    const ripAmp = rippleEnv * (w / 320) * 4.8;

    for (let s = 0; s < STRIP_COUNT; s++) {
      const f = (s + 0.5) / STRIP_COUNT; // 0..1 top to bottom
      // Gentle living parchment breathing sway
      const breathDx = Math.sin(time * 0.85 + f * 3.4) * breathAmp;
      const breathDy = Math.cos(time * 0.68 + f * 2.6) * breathAmp * 0.55;

      // Traveling tactile parchment wave triggered by triggerPageRipple()
      let ripDx = 0;
      let ripDy = 0;
      if (rippleEnv > 0.002) {
        const waveDist = f - rippleNorm;
        const localEnv = Math.exp(-(waveDist * waveDist) * 18.0);
        const waveSin = Math.sin(waveDist * 14.0);
        ripDx = waveSin * ripAmp * localEnv;
        ripDy = -localEnv * ripAmp * 0.38;
      }

      const sy = s * srcStripH;
      const dy = -bleed + s * dstStripH + breathDy + ripDy + extraShiftY;
      const dx = -bleed + breathDx + ripDx + extraShiftX;
      const dw = w + bleed * 2;
      const dh = dstStripH + overlap;

      ctx.drawImage(sprite, 0, sy, TEX_SIZE, srcStripH, dx, dy, dw, dh);
    }
  }

  return {
    id: 'verse-manuscript',

    /** Pre-bakes photorealistic aged parchment base, fiber grain, crease relief layers & candlelight sprites ONCE */
    init() {
      if (initialized) return;
      initialized = true;

      const maps = bakeParchmentAndReliefMaps();
      baseParchmentCanvas = maps.baseC;
      reliefLightR = maps.lightRC;
      reliefLightL = maps.lightLC;
      reliefShadowR = maps.shadowRC;
      reliefShadowL = maps.shadowLC;

      lampWarmGlow = bakeLampGlow(GLOW_SIZE, [
        [0.00, 'rgba(255, 244, 212, 0.54)'],
        [0.24, 'rgba(255, 218, 152, 0.32)'],
        [0.54, 'rgba(218, 158, 76, 0.12)'],
        [0.82, 'rgba(155, 96, 38, 0.03)'],
        [1.00, 'rgba(0, 0, 0, 0.00)']
      ]);

      lampGoldFlicker = bakeLampGlow(GLOW_SIZE, [
        [0.00, 'rgba(255, 224, 146, 0.42)'],
        [0.32, 'rgba(212, 148, 58, 0.20)'],
        [0.68, 'rgba(135, 92, 48, 0.05)'],
        [1.00, 'rgba(0, 0, 0, 0.00)']
      ]);

      edgeVignette = bakeParchmentVignette(GLOW_SIZE);
      rippleWaveSprite = bakeRippleWave(256, 256);
    },

    /** Triggers a tactile parchment ripple + warm lamp flicker when the user clicks the antique shuffle seal */
    triggerPageRipple() {
      rippleActive = true;
      rippleAge = 0;
    },

    /**
     * Renders one frame of the living aged parchment & animated wrinkle/crease shading.
     */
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

      // Advance tactile parchment ripple envelope if triggered
      let rippleNorm = -0.35;
      let rippleEnv = 0;
      if (rippleActive) {
        rippleAge += dt;
        if (rippleAge >= RIPPLE_DURATION) {
          rippleActive = false;
          rippleAge = 0;
        } else {
          const p = rippleAge / RIPPLE_DURATION;
          rippleNorm = lerp(-0.18, 1.18, smoothstep(0.0, 1.0, p));
          rippleEnv = Math.sin(p * PI) * Math.pow(1.0 - p * 0.45, 0.8);
        }
      }

      // Warm brass oil-lamp drift & natural multi-frequency candle flame flicker
      const driftLampX = 0.50 + Math.sin(time * 0.46) * 0.22 + Math.cos(time * 0.21) * 0.08;
      const driftLampY = 0.44 + Math.cos(time * 0.37) * 0.16 + Math.sin(time * 0.29) * 0.06;
      const lampX = lerp(driftLampX, ptrX, hover * 0.78);
      const lampY = lerp(driftLampY, ptrY, hover * 0.72);

      // Authentic warm oil-lamp candle micro-flicker + gentle surge during page ripple
      const candleFlicker =
        0.92 +
        0.045 * Math.sin(time * 6.3) +
        0.028 * Math.sin(time * 11.7 + 1.3) +
        0.018 * Math.cos(time * 19.4) +
        rippleEnv * 0.22;

      // Directional lighting blend weights across the pre-baked crease & wrinkle normal relief maps
      // When lamp is on the left (lampX < 0.5), left-facing fold slopes catch warm light and right slopes cast shadow
      const lightBias = clamp((0.5 - lampX) * 2.1 + (0.45 - lampY) * 0.45, -1, 1);
      const leftLightWeight = clamp(0.5 + lightBias * 0.5, 0, 1);
      const rightLightWeight = 1.0 - leftLightWeight;

      // Subtle depth parallax of relief shadows relative to lamp angle
      const parallaxX = (lampX - 0.5) * (w / 320) * (1.2 + hover * 1.4);
      const parallaxY = (lampY - 0.5) * (h / 320) * (0.9 + hover * 1.1);

      ctx.save();

      // 1. Base Photorealistic Aged Vellum Parchment (living subtle wave undulation)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (baseParchmentCanvas) {
        drawWavedSheet(ctx, baseParchmentCanvas, w, h, time, rippleNorm, rippleEnv, hover, 0, 0);
      } else {
        ctx.fillStyle = '#d4b17b';
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Real-Time Directional Crease & Wrinkle Shadows (roasted umber #26160a shifting with lamp angle)
      const shadowStrength = (0.34 + hover * 0.18 + rippleEnv * 0.14) * (1.06 - candleFlicker * 0.08);
      if (reliefShadowL && leftLightWeight > 0.01) {
        ctx.globalAlpha = clamp(leftLightWeight * shadowStrength, 0, 0.75);
        drawWavedSheet(ctx, reliefShadowL, w, h, time, rippleNorm, rippleEnv, hover, -parallaxX, -parallaxY);
      }
      if (reliefShadowR && rightLightWeight > 0.01) {
        ctx.globalAlpha = clamp(rightLightWeight * shadowStrength, 0, 0.75);
        drawWavedSheet(ctx, reliefShadowR, w, h, time, rippleNorm, rippleEnv, hover, parallaxX, parallaxY);
      }

      // 3. Real-Time Directional Crease & Wrinkle Candlelight Highlights (warm honeyed-gold relief)
      ctx.globalCompositeOperation = 'lighter';
      const highlightStrength = (0.24 + hover * 0.16 + rippleEnv * 0.18 + (active ? 0.06 : 0)) * candleFlicker;
      if (reliefLightL && leftLightWeight > 0.01) {
        ctx.globalAlpha = clamp(leftLightWeight * highlightStrength, 0, 0.65);
        drawWavedSheet(ctx, reliefLightL, w, h, time, rippleNorm, rippleEnv, hover, parallaxX * 0.6, parallaxY * 0.6);
      }
      if (reliefLightR && rightLightWeight > 0.01) {
        ctx.globalAlpha = clamp(rightLightWeight * highlightStrength, 0, 0.65);
        drawWavedSheet(ctx, reliefLightR, w, h, time, rippleNorm, rippleEnv, hover, -parallaxX * 0.6, -parallaxY * 0.6);
      }

      // 4. Warm Brass Oil-Lamp Candlelight Pool breathing across the manuscript
      const minDim = Math.min(w, h);
      const lxPx = lampX * w;
      const lyPx = lampY * h;

      if (lampWarmGlow) {
        const glowR = minDim * (0.64 + hover * 0.10 + rippleEnv * 0.08);
        ctx.globalAlpha = clamp((0.36 + hover * 0.18 + rippleEnv * 0.18) * candleFlicker, 0, 0.72);
        ctx.drawImage(lampWarmGlow, lxPx - glowR, lyPx - glowR, glowR * 2, glowR * 2);
      }
      if (lampGoldFlicker) {
        const secX = w * (0.5 + (0.5 - lampX) * 0.35);
        const secY = h * (0.48 + Math.sin(time * 0.7) * 0.06);
        const secR = minDim * 0.52;
        ctx.globalAlpha = clamp((0.18 + hover * 0.12) * candleFlicker, 0, 0.45);
        ctx.drawImage(lampGoldFlicker, secX - secR, secY - secR, secR * 2, secR * 2);
      }

      // 5. Tactile Page Ripple Shimmer Band (sweeps smoothly across manuscript on shuffle seal click)
      if (rippleEnv > 0.004 && rippleWaveSprite) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.translate(w * 0.5, rippleNorm * h);
        ctx.rotate(-0.18);
        const waveW = Math.max(w, h) * 1.45;
        const waveH = minDim * 0.38;
        ctx.globalAlpha = clamp(rippleEnv * 0.72, 0, 0.80);
        ctx.drawImage(rippleWaveSprite, -waveW * 0.5, -waveH * 0.5, waveW, waveH);
        ctx.restore();
      }

      // 6. Warm Roasted-Umber Antique Perimeter Vignette (blends seamlessly into elliptical glass cavity)
      if (edgeVignette) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.92;
        ctx.drawImage(edgeVignette, 0, 0, w, h);
      }

      ctx.restore();
    },

    /** Antique calligraphic shuffle seal button markup (replaces the old refresh icon button) */
    getShuffleSealHtml(buttonId) {
      const safeId = sanitizeAttrId(buttonId);
      return (
        '<button type="button" id="' + safeId + '" class="nl-vm-shuffle-seal" data-nl-verse-shuffle="true" aria-label="تبديل بيت اليوم" title="تبديل بيت اليوم">' +
          '<svg class="nl-vm-seal-frame" viewBox="0 0 188 44" fill="none" aria-hidden="true">' +
            '<path class="nl-vm-seal-fill" d="M22 6 H166 C172 6 175 11 182 22 C175 33 172 38 166 38 H22 C16 38 13 33 6 22 C13 11 16 6 22 6 Z"/>' +
            '<path class="nl-vm-seal-outer" d="M22 5.5 H166 C172.5 5.5 175.5 11 183 22 C175.5 33 172.5 38.5 166 38.5 H22 C15.5 38.5 12.5 33 5 22 C12.5 11 15.5 5.5 22 5.5 Z"/>' +
            '<path class="nl-vm-seal-inner" d="M25 9.2 H163 C168 9.2 171 13.4 176.8 22 C171 30.6 168 34.8 163 34.8 H25 C20 34.8 17 30.6 11.2 22 C17 13.4 20 9.2 25 9.2 Z"/>' +
            '<path class="nl-vm-seal-finial" d="M2.2 22 L6.5 18.8 L10.2 22 L6.5 25.2 Z M185.8 22 L181.5 18.8 L177.8 22 L181.5 25.2 Z"/>' +
            '<circle class="nl-vm-seal-wax" cx="26" cy="22" r="7.2"/>' +
            '<path class="nl-vm-seal-star" d="M26 16.5 L27.3 20.1 L31 20.1 L28 22.3 L29.1 25.9 L26 23.7 L22.9 25.9 L24 22.3 L21 20.1 L24.7 20.1 Z"/>' +
            '<path class="nl-vm-seal-ornament" d="M156 22 C158.5 18.5 162.5 18.5 165 22 C162.5 25.5 158.5 25.5 156 22 Z"/>' +
            '<circle class="nl-vm-seal-dot" cx="160.5" cy="22" r="1.4"/>' +
          '</svg>' +
          '<span class="nl-vm-seal-text" dir="rtl">' +
            '<span class="nl-vm-seal-title">بيت اليوم</span>' +
            '<span class="nl-vm-seal-sep" aria-hidden="true">✦</span>' +
            '<span class="nl-vm-seal-action">تبديل</span>' +
          '</span>' +
        '</button>'
      );
    },

    /** Miniature antique quill feather & inkwell SVG markup placed beside the poet's name */
    getPoetQuillHtml() {
      return (
        '<span class="nl-vm-poet-quill" aria-hidden="true">' +
          '<svg class="nl-vm-quill-svg" width="28" height="24" viewBox="0 0 28 24" fill="none">' +
            '<ellipse cx="10.2" cy="21.4" rx="6.6" ry="1.6" fill="rgba(38,22,10,0.28)"/>' +
            '<path d="M5.4 14.2 C5.0 16.2 4.8 18.8 5.8 20.2 C6.9 21.4 13.5 21.4 14.6 20.2 C15.6 18.8 15.4 16.2 15.0 14.2 Z" fill="#26160a" stroke="#4b2f16" stroke-width="0.8"/>' +
            '<path d="M6.4 15.0 C6.2 17.0 6.3 18.8 7.0 19.6 C8.4 20.2 11.8 20.2 13.3 19.6 C14.0 18.8 14.1 17.0 13.9 15.0 Z" fill="#3b1f0d"/>' +
            '<path d="M7.0 15.6 C7.1 17.2 7.3 18.4 8.0 19.0" stroke="#d4b17b" stroke-width="0.7" stroke-linecap="round" opacity="0.58"/>' +
            '<rect x="6.5" y="11.6" width="7.4" height="2.7" rx="0.9" fill="#b8862d" stroke="#4b2f16" stroke-width="0.7"/>' +
            '<line x1="7.4" y1="12.6" x2="13.0" y2="12.6" stroke="#f2dca8" stroke-width="0.55" opacity="0.75"/>' +
            '<path d="M10.4 13.0 C12.4 9.5 16.4 5.2 24.4 2.1 C23.2 6.0 20.6 9.8 16.6 11.9 C14.6 12.9 12.6 13.4 10.9 13.5 Z" fill="#5e3a1b" stroke="#2f1a0a" stroke-width="0.65" stroke-linejoin="round"/>' +
            '<path d="M12.2 12.0 C15.0 8.8 18.8 5.4 23.6 2.8 C21.2 6.0 18.5 8.8 15.4 10.7 Z" fill="#d4b17b" opacity="0.45"/>' +
            '<path d="M16.2 7.8 L14.4 7.0 M18.6 5.9 L16.9 5.3 M20.9 4.3 L19.4 3.9 M18.4 9.6 L19.8 8.3 M15.6 11.3 L16.8 10.2" stroke="#26160a" stroke-width="0.55" stroke-linecap="round" opacity="0.65"/>' +
            '<path d="M10.1 13.6 C13.2 9.8 17.8 5.8 24.6 2.0" stroke="#e6cfa3" stroke-width="0.95" stroke-linecap="round"/>' +
            '<path d="M9.6 14.1 L11.1 12.3 L11.6 12.8 L10.0 14.3 Z" fill="#1e1107"/>' +
            '<circle cx="9.8" cy="14.5" r="0.95" fill="#1e1107"/>' +
            '<circle cx="9.5" cy="14.2" r="0.35" fill="#f7e7c2"/>' +
          '</svg>' +
        '</span>'
      );
    },

    /** Scoped CSS string styling the antique ink typography, calligraphic shuffle seal, and quill widget */
    getStylesCss() {
      return [
        '.nl-vm-content {',
        '  position: relative;',
        '  z-index: 2;',
        '  display: flex;',
        '  flex-direction: column;',
        '  align-items: center;',
        '  justify-content: center;',
        '  width: 100%;',
        '  height: 100%;',
        '  padding: 18px 28px 20px;',
        '  text-align: center;',
        '  direction: rtl;',
        '  color: #1e1107;',
        '  font-family: "Amiri", "Traditional Arabic", "Arabic Typesetting", "Geeza Pro", "Noto Naskh Arabic", Georgia, serif;',
        '}',
        '',
        '.nl-vm-shuffle-seal {',
        '  position: relative;',
        '  display: inline-flex;',
        '  align-items: center;',
        '  justify-content: center;',
        '  width: 176px;',
        '  height: 40px;',
        '  padding: 0;',
        '  margin: 0 0 12px;',
        '  border: 0;',
        '  background: transparent;',
        '  cursor: pointer;',
        '  outline: none;',
        '  user-select: none;',
        '  -webkit-tap-highlight-color: transparent;',
        '  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), filter 220ms ease;',
        '}',
        '',
        '.nl-vm-seal-frame {',
        '  position: absolute;',
        '  inset: 0;',
        '  width: 100%;',
        '  height: 100%;',
        '  pointer-events: none;',
        '}',
        '',
        '.nl-vm-seal-fill {',
        '  fill: rgba(135, 92, 48, 0.14);',
        '  transition: fill 220ms ease;',
        '}',
        '',
        '.nl-vm-seal-outer {',
        '  stroke: #3b1f0d;',
        '  stroke-width: 1.25;',
        '  stroke-opacity: 0.78;',
        '  transition: stroke 220ms ease, stroke-opacity 220ms ease;',
        '}',
        '',
        '.nl-vm-seal-inner {',
        '  stroke: #b8862d;',
        '  stroke-width: 0.9;',
        '  stroke-opacity: 0.85;',
        '  transition: stroke 220ms ease, stroke-opacity 220ms ease;',
        '}',
        '',
        '.nl-vm-seal-finial {',
        '  fill: #8c2d19;',
        '  opacity: 0.86;',
        '  transition: fill 220ms ease;',
        '}',
        '',
        '.nl-vm-seal-wax {',
        '  fill: #8c2d19;',
        '  stroke: #3b1f0d;',
        '  stroke-width: 0.85;',
        '  transition: fill 220ms ease;',
        '}',
        '',
        '.nl-vm-seal-star {',
        '  fill: #e6cfa3;',
        '  transition: fill 220ms ease, transform 320ms ease;',
        '  transform-origin: 26px 22px;',
        '}',
        '',
        '.nl-vm-seal-ornament {',
        '  stroke: #8c2d19;',
        '  stroke-width: 0.9;',
        '  fill: rgba(184, 134, 45, 0.25);',
        '}',
        '',
        '.nl-vm-seal-dot {',
        '  fill: #3b1f0d;',
        '}',
        '',
        '.nl-vm-seal-text {',
        '  position: relative;',
        '  z-index: 1;',
        '  display: inline-flex;',
        '  align-items: center;',
        '  gap: 6px;',
        '  padding-inline-end: 14px;',
        '  font-family: "Amiri", "Traditional Arabic", "Arabic Typesetting", "Geeza Pro", Georgia, serif;',
        '  font-size: 13.5px;',
        '  font-weight: 700;',
        '  line-height: 1;',
        '  color: #3b1f0d;',
        '  text-shadow: 0 1px 0 rgba(246, 232, 198, 0.62);',
        '  transition: color 220ms ease, text-shadow 220ms ease;',
        '}',
        '',
        '.nl-vm-seal-sep {',
        '  font-size: 9px;',
        '  color: #b8862d;',
        '}',
        '',
        '.nl-vm-seal-action {',
        '  color: #8c2d19;',
        '  transition: color 220ms ease;',
        '}',
        '',
        '.nl-vm-shuffle-seal:hover,',
        '.nl-vm-shuffle-seal:focus-visible {',
        '  transform: translateY(-1px) scale(1.03);',
        '  filter: drop-shadow(0 0 8px rgba(212, 168, 75, 0.48));',
        '}',
        '',
        '.nl-vm-shuffle-seal:hover .nl-vm-seal-fill,',
        '.nl-vm-shuffle-seal:focus-visible .nl-vm-seal-fill {',
        '  fill: rgba(184, 134, 45, 0.26);',
        '}',
        '',
        '.nl-vm-shuffle-seal:hover .nl-vm-seal-inner,',
        '.nl-vm-shuffle-seal:focus-visible .nl-vm-seal-inner {',
        '  stroke: #d8a944;',
        '  stroke-opacity: 1;',
        '}',
        '',
        '.nl-vm-shuffle-seal:hover .nl-vm-seal-wax,',
        '.nl-vm-shuffle-seal:focus-visible .nl-vm-seal-wax {',
        '  fill: #a8361e;',
        '}',
        '',
        '.nl-vm-shuffle-seal:hover .nl-vm-seal-star,',
        '.nl-vm-shuffle-seal:focus-visible .nl-vm-seal-star {',
        '  fill: #fff3d2;',
        '  transform: rotate(36deg);',
        '}',
        '',
        '.nl-vm-shuffle-seal:hover .nl-vm-seal-text,',
        '.nl-vm-shuffle-seal:focus-visible .nl-vm-seal-text {',
        '  color: #261206;',
        '  text-shadow: 0 0 6px rgba(255, 224, 146, 0.65), 0 1px 0 rgba(250, 238, 208, 0.72);',
        '}',
        '',
        '.nl-vm-shuffle-seal:active {',
        '  transform: translateY(0.5px) scale(0.975);',
        '}',
        '',
        '.nl-vm-verse-block {',
        '  margin: 0;',
        '  padding: 0 8px;',
        '  max-width: 92%;',
        '  transition: opacity 280ms ease, transform 320ms cubic-bezier(0.22, 1, 0.36, 1);',
        '}',
        '',
        '.nl-vm-verse-block.is-turning {',
        '  opacity: 0.14;',
        '  transform: translateY(3px) scale(0.985);',
        '}',
        '',
        '.nl-vm-verse-line {',
        '  margin: 0;',
        '  font-size: 20px;',
        '  font-weight: 700;',
        '  line-height: 1.72;',
        '  color: #1e1107;',
        '  text-shadow: 0 1px 0 rgba(244, 226, 188, 0.62), 0 0 12px rgba(230, 207, 163, 0.35);',
        '}',
        '',
        '.nl-vm-verse-line + .nl-vm-verse-line {',
        '  margin-top: 2px;',
        '}',
        '',
        '.nl-vm-poet-row {',
        '  display: inline-flex;',
        '  align-items: center;',
        '  justify-content: center;',
        '  gap: 7px;',
        '  margin-top: 12px;',
        '  padding: 2px 12px;',
        '  border-top: 1px solid rgba(135, 92, 48, 0.30);',
        '}',
        '',
        '.nl-vm-poet-name {',
        '  font-size: 14.5px;',
        '  font-weight: 700;',
        '  color: #4b2f16;',
        '  letter-spacing: 0.01em;',
        '  text-shadow: 0 1px 0 rgba(244, 226, 188, 0.56);',
        '}',
        '',
        '.nl-vm-poet-quill {',
        '  display: inline-flex;',
        '  align-items: center;',
        '  justify-content: center;',
        '  width: 28px;',
        '  height: 24px;',
        '  flex-shrink: 0;',
        '  transform: translateY(-1px);',
        '  filter: drop-shadow(0 1px 1px rgba(38, 22, 10, 0.25));',
        '}',
        '',
        '.nl-vm-quill-svg {',
        '  display: block;',
        '  width: 28px;',
        '  height: 24px;',
        '}'
      ].join('\n');
    }
  };
})();
