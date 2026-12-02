import type {
  StyleRenderContext,
  StyleRendererPlugin,
  TimedLine,
  WordTiming,
} from '../../types/editorial.types';
import { hasArabicText } from '../../utils/colorStudio';
import { buildUniformWords } from '../../utils/subtitleParser';
import { sampleStyleAudioReactive, type StyleAudioReactive } from '../../engine/beatFxEngine';
import {
  computeStyleIntroWindow,
  drawMediaAspectFill,
  drawStyleFullBackground,
  edClamp,
  edCubicBezier,
  edLerp,
  edSmoothstep,
  edStyleHash01,
  getFullFrameBgSource,
  getOrCreateCanvas,
} from '../../engine/compositor2D';

interface AlienPlasmaState {
  cv: HTMLCanvasElement;
  img: ImageData;
  size: number;
  lastBucket: number;
}

function drawAlienCalligraphicRune(
  ctx: CanvasRenderingContext2D,
  runeId: number,
  x: number,
  y: number,
  rad: number,
  coreHex = '#FFFFFF',
  glowHex = '#FF3CE8',
  alpha = 1.0
): void {
  if (alpha <= 0.01 || rad <= 1.0) return;
  const k = (((runeId | 0) % 12) + 12) % 12;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? glowHex : coreHex;
    ctx.lineWidth = pass === 0 ? Math.max(2.6, rad * 0.28) : Math.max(1.2, rad * 0.11);
    ctx.shadowColor = glowHex;
    ctx.shadowBlur = pass === 0 ? Math.max(4, rad * 0.65) : Math.max(2, rad * 0.22);

    ctx.beginPath();
    const a0 = (k * 0.52) % (Math.PI * 2);
    ctx.arc(0, 0, rad * 0.72, a0, a0 + Math.PI * (1.05 + (k % 3) * 0.22));

    if (k % 3 === 0) {
      ctx.moveTo(-rad * 0.55, -rad * 0.65);
      ctx.quadraticCurveTo(rad * 0.25, -rad * 0.05, -rad * 0.35, rad * 0.78);
      ctx.lineTo(rad * 0.48, rad * 0.42);
    } else if (k % 3 === 1) {
      ctx.moveTo(rad * 0.62, -rad * 0.58);
      ctx.bezierCurveTo(-rad * 0.55, -rad * 0.2, rad * 0.55, rad * 0.25, -rad * 0.48, rad * 0.72);
    } else {
      ctx.moveTo(0, -rad * 0.85);
      ctx.lineTo(rad * 0.36, rad * 0.15);
      ctx.lineTo(-rad * 0.42, rad * 0.15);
      ctx.quadraticCurveTo(0, rad * 0.82, rad * 0.62, rad * 0.55);
    }
    ctx.stroke();

    ctx.fillStyle = pass === 0 ? glowHex : coreHex;
    const dAng = a0 + Math.PI * 1.55;
    ctx.beginPath();
    ctx.arc(
      Math.cos(dAng) * rad * 0.42,
      Math.sin(dAng) * rad * 0.42,
      Math.max(1.2, rad * (pass === 0 ? 0.14 : 0.08)),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();
}

function drawAlienGyroRings(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseR: number,
  t: number,
  S: number,
  alpha = 1.0
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;

  const coreG = ctx.createRadialGradient(0, 0, baseR * 0.02, 0, 0, baseR * 0.38);
  coreG.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  coreG.addColorStop(0.32, 'rgba(255, 60, 232, 0.72)');
  coreG.addColorStop(1.0, 'rgba(255, 60, 232, 0.0)');
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(0, 0, baseR * 0.38, 0, Math.PI * 2);
  ctx.fill();

  const rings = [
    { rx: 1.0, tiltX: t * 1.45, tiltZ: t * 0.72, col: '#FF3CE8' },
    { rx: 0.88, tiltX: t * -1.18 + 1.05, tiltZ: t * -0.95 + 0.6, col: '#2DF5FF' },
    { rx: 0.76, tiltX: t * 1.82 + 2.1, tiltZ: t * 0.54 - 0.8, col: '#FFFFFF' },
  ];
  for (let i = 0; i < rings.length; i++) {
    const rg = rings[i];
    const rMaj = baseR * rg.rx;
    const rMin = Math.max(baseR * 0.12, Math.abs(Math.cos(rg.tiltX)) * rMaj);
    ctx.save();
    ctx.rotate(rg.tiltZ);
    ctx.strokeStyle = rg.col;
    ctx.lineWidth = Math.max(1.5, 3.0 * S);
    ctx.shadowColor = '#FF3CE8';
    ctx.shadowBlur = 14 * S;
    ctx.beginPath();
    ctx.ellipse(0, 0, rMaj, rMin, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function updateAlienPlasmaCanvas(
  t: number,
  ar: StyleAudioReactive,
  runtimeCache: Map<string, unknown>
): HTMLCanvasElement {
  const N = 136;
  let st = runtimeCache.get('alien_crt:plasma') as AlienPlasmaState | undefined;
  if (!st || st.size !== N) {
    const cv = document.createElement('canvas');
    cv.width = N;
    cv.height = N;
    const img = cv.getContext('2d')!.createImageData(N, N);
    st = { cv, img, size: N, lastBucket: -1 };
    runtimeCache.set('alien_crt:plasma', st);
  }

  const bucket = Math.floor(t * 30.0);
  if (st.lastBucket === bucket) return st.cv;
  st.lastBucket = bucket;

  const data = st.img.data;
  const invHalf = 2.0 / (N - 1);
  const tFlow = t * (0.95 + 0.25 * ar.energy);

  for (let y = 0; y < N; y++) {
    const ny = y * invHalf - 1.0;
    const ny2 = ny * ny;
    for (let x = 0; x < N; x++) {
      const nx = x * invHalf - 1.0;
      const r2 = nx * nx + ny2;
      const idx = (y * N + x) << 2;
      if (r2 > 1.0) {
        data[idx + 3] = 0;
        continue;
      }
      const nz = Math.sqrt(Math.max(0.0, 1.0 - r2));
      const rotLon = Math.atan2(nx, nz) + tFlow * 0.55;
      const radLat = Math.sqrt(Math.max(0.0, 1.0 - ny2));
      const u3 = Math.cos(rotLon) * radLat;
      const v3 = ny;
      const w3 = Math.sin(rotLon) * radLat;

      const q1 = Math.sin(u3 * 3.8 + tFlow * 1.1) + Math.cos(v3 * 4.2 - tFlow * 0.9);
      const q2 = Math.sin(v3 * 4.6 + w3 * 3.5 + tFlow * 1.3);
      const warp =
        Math.sin(u3 * 4.5 + q1 * 1.55 + tFlow * 0.7) *
        Math.cos(v3 * 4.8 + q2 * 1.45 - tFlow * 0.8);
      const swirl = 0.5 + 0.5 * Math.sin((warp + q1 * 0.42 - q2 * 0.35) * 2.65);
      const vein = Math.pow(0.5 + 0.5 * Math.cos(warp * 5.2 + q2 * 2.1), 2.4);

      let rr: number;
      let gg: number;
      let bb: number;
      if (swirl < 0.48) {
        const k = swirl / 0.48;
        rr = 66 + (255 - 66) * k;
        gg = 14 + (42 - 14) * k;
        bb = 120 + (216 - 120) * k;
      } else {
        const k = (swirl - 0.48) / 0.52;
        rr = 255 + (45 - 255) * k;
        gg = 42 + (245 - 42) * k;
        bb = 216 + (255 - 216) * k;
      }
      rr += vein * 72;
      gg += vein * 135;
      bb += vein * 155;

      const ndh = Math.max(0.0, nx * -0.36 + ny * -0.44 + nz * 0.822);
      const spec = Math.pow(ndh, 36.0) * 235.0 + Math.pow(ndh, 8.0) * 38.0;
      const fresnel = Math.pow(1.0 - nz, 2.85);
      rr += fresnel * 195.0 + spec;
      gg += fresnel * 165.0 + spec;
      bb += fresnel * 255.0 + spec;

      const edgeAa = edClamp((1.0 - Math.sqrt(r2)) * (N * 0.42), 0.0, 1.0);
      data[idx] = rr > 255 ? 255 : rr | 0;
      data[idx + 1] = gg > 255 ? 255 : gg | 0;
      data[idx + 2] = bb > 255 ? 255 : bb | 0;
      data[idx + 3] = Math.round(edgeAa * 255);
    }
  }
  st.cv.getContext('2d')!.putImageData(st.img, 0, 0);
  return st.cv;
}

function drawAlienRuneSwarm(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sphereR: number,
  t: number,
  S: number,
  ar: StyleAudioReactive,
  formationMode: number,
  morphU: number,
  alphaMul = 1.0
): void {
  if (alphaMul <= 0.01) return;
  const nRunes = 28;
  const goldenAng = Math.PI * (3.0 - Math.sqrt(5.0));
  const rotY = t * 0.78;
  const rotX = Math.sin(t * 0.42) * 0.28;
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);

  const items: Array<{ i: number; px: number; py: number; z3: number; persp: number }> = [];
  for (let i = 0; i < nRunes; i++) {
    const yFib = 1.0 - (i / (nRunes - 1)) * 2.0;
    const rFib = Math.sqrt(Math.max(0.0, 1.0 - yFib * yFib));
    const th = goldenAng * i;
    const sx0 = Math.cos(th) * rFib;
    const sy0 = yFib;
    const sz0 = Math.sin(th) * rFib;

    let x3 = sx0 * cosY + sz0 * sinY;
    const zTmp = -sx0 * sinY + sz0 * cosY;
    let y3 = sy0 * cosX - zTmp * sinX;
    let z3 = sy0 * sinX + zTmp * cosX;

    if (formationMode === 1 && morphU > 0.01) {
      const burst = 1.0 + morphU * (1.85 + 0.9 * edStyleHash01(i * 19 + 5));
      x3 *= burst;
      y3 *= burst;
      z3 = edLerp(z3, 1.25, morphU * 0.65);
    } else if (formationMode === 2 && morphU > 0.01) {
      const uH = (i / nRunes) * Math.PI * 2 + t * 0.55;
      const pulseH = 1.0 + 0.09 * Math.sin(t * 5.2) + 0.08 * ar.pulse;
      const hx = ((16 * Math.pow(Math.sin(uH), 3)) / 15.5) * pulseH;
      const hy =
        (-(13 * Math.cos(uH) - 5 * Math.cos(2 * uH) - 2 * Math.cos(3 * uH) - Math.cos(4 * uH)) /
          15.5) *
        pulseH;
      const hz = Math.sin(uH * 3.0 + t * 1.4) * 0.25;
      x3 = edLerp(x3, hx, morphU);
      y3 = edLerp(y3, hy, morphU);
      z3 = edLerp(z3, hz, morphU);
    } else if (formationMode === 3 && morphU > 0.01) {
      const uR = (i / nRunes) * Math.PI * 2 + t * 0.9;
      const ringScale = 1.18 + 0.55 * morphU;
      const rx = Math.cos(uR) * ringScale;
      const ry = Math.sin(uR) * ringScale * 0.86;
      const rz = Math.sin(uR * 2.0 + t * 1.5) * 0.3;
      x3 = edLerp(x3, rx, morphU);
      y3 = edLerp(y3, ry, morphU);
      z3 = edLerp(z3, rz, morphU);
    }

    const fov = 2.6;
    const denom = Math.max(0.45, fov - z3);
    const persp = fov / denom;
    items.push({
      i,
      px: cx + x3 * sphereR * persp * 0.86,
      py: cy + y3 * sphereR * persp * 0.86,
      z3,
      persp,
    });
  }

  items.sort((a, b) => a.z3 - b.z3);

  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    const depthAlpha = edClamp(0.28 + (it.z3 + 1.0) * 0.42, 0.18, 1.0) * alphaMul;
    const rGlyph = Math.max(7 * S, 22 * S * it.persp * (1.0 + 0.1 * ar.pulse));
    if (formationMode === 1 && morphU > 0.12) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 60, 232, 0.42)';
      ctx.lineWidth = Math.max(1.2, 2.4 * S);
      ctx.beginPath();
      ctx.moveTo(cx + (it.px - cx) * 0.62, cy + (it.py - cy) * 0.62);
      ctx.quadraticCurveTo(
        cx + (it.px - cx) * 0.82 + 16 * S,
        cy + (it.py - cy) * 0.82 - 12 * S,
        it.px,
        it.py
      );
      ctx.stroke();
      ctx.restore();
    }
    const glowHex = it.i % 5 === 0 ? '#2DF5FF' : '#FF3CE8';
    drawAlienCalligraphicRune(ctx, it.i, it.px, it.py, rGlyph, '#FFFFFF', glowHex, depthAlpha);
  }
}

function buildAlienAsciiArtLines(artKind: number, stepTick: number): string[] {
  const k = (((artKind | 0) % 4) + 4) % 4;
  if (k === 0) {
    const arm = stepTick & 1 ? '\\  (O)  /' : '/  (0)  \\';
    return ['   .---.   ', `  ${arm} `, '   |=+=|   ', '   | | |   ', '  /_\\ /_\\  '];
  } else if (k === 1) {
    const sh = stepTick % 3;
    const pad = ' '.repeat(sh);
    return [
      `${pad}  /////`,
      `${pad} ////  `,
      `${pad}  \\\\\\\\\\`,
      `${pad}    ///`,
      `${pad}   //* `,
    ];
  } else if (k === 2) {
    const rot = stepTick & 1;
    return rot
      ? [' .:*@@@*:. ', '.* (o.o) *.', ': @ ( ) @ :', "'* .:::. *'", "  ':***:'  "]
      : [' .:*000*:. ', '.* (=+=) *.', ': 0 (*) 0 :', "'* .---. *'", "  ':===:'  "];
  }
  const off = stepTick % 4;
  return [
    '///..///..///'.slice(off, off + 10),
    './//..///..//'.slice(off, off + 10),
    '..///..///../'.slice(off, off + 10),
    '\\\\\\..\\\\\\..\\\\\\'.slice(off, off + 10),
  ];
}

function drawAlienChorusAsciiBanner(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  text: string,
  isRtl: boolean,
  t: number,
  unfoldU: number,
  S: number,
  runtimeCache: Map<string, unknown>
): void {
  if (!text || unfoldU <= 0.02) return;
  const gw = 84;
  const gh = 22;
  const asciiCv = getOrCreateCanvas(runtimeCache, 'alien_crt:asciiCv', gw, gh);
  const actx = asciiCv.getContext('2d')!;
  actx.clearRect(0, 0, gw, gh);
  actx.fillStyle = '#FFFFFF';
  actx.textAlign = 'center';
  actx.textBaseline = 'middle';
  actx.direction = isRtl ? 'rtl' : 'ltr';
  const fitPx = Math.max(10, Math.min(18, Math.floor((gw * 1.15) / Math.max(3, text.length))));
  actx.font = isRtl
    ? `800 ${fitPx}px "EdArabicHeavy", "Cairo", sans-serif`
    : `800 ${fitPx}px "EdWideHeavy", "EdTechMono", sans-serif`;
  actx.fillText(text, gw * 0.5, gh * 0.52, gw * 0.96);

  const mask = actx.getImageData(0, 0, gw, gh).data;
  const bannerX = W * 0.13;
  const bannerW = W * 0.74;
  const fullBannerH = H * 0.23;
  const curBannerH = fullBannerH * (0.08 + 0.92 * edCubicBezier(0.18, 1.0, 0.32, 1.0, unfoldU));
  const bannerY = H * 0.5 - curBannerH * 0.5;
  const cellW = bannerW / gw;
  const cellH = curBannerH / gh;

  const charsA = ['=', '0', '-', '/', '\\', '|', '.', '*', 'O'];
  const charsB = ['O', '|', '-', '=', '*', ':', '0', '+'];
  const useAltSet = (Math.floor(t * 1.5) & 1) === 1;
  const charPool = useAltSet ? charsB : charsA;
  const frameTick = Math.floor(t * 18.0);

  ctx.save();
  const tileFontPx = Math.max(8, Math.round(Math.min(cellW * 1.25, (fullBannerH / gh) * 1.02)));
  ctx.font = `700 ${tileFontPx}px "EdTechMono", "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#FF3CE8';
  ctx.shadowBlur = 9 * S;

  for (let gy = 0; gy < gh; gy++) {
    const py = bannerY + (gy + 0.5) * cellH;
    const waveShift = Math.sin(gy * 0.55 - t * 9.0) * (3.0 * S * (1.0 - unfoldU * 0.65));
    for (let gx = 0; gx < gw; gx++) {
      const a = mask[((gy * gw + gx) << 2) + 3];
      if (a < 88) continue;
      const px = bannerX + (gx + 0.5) * cellW + waveShift;
      const cIdx = (gx * 3 + gy * 5 + frameTick) % charPool.length;
      const ch = charPool[cIdx];
      const isCyanEdge = a < 165 || (gx + gy + frameTick) % 9 === 0;
      ctx.fillStyle = isCyanEdge ? '#2DF5FF' : gy & 1 ? '#FFFFFF' : '#FFD4FA';
      ctx.fillText(ch, px, py);
    }
  }
  ctx.restore();
}

function drawAlienPipMonitor(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  params: StyleRenderContext,
  S: number,
  ar: StyleAudioReactive,
  glitchAmt = 0.0
): void {
  const jitX =
    glitchAmt > 0.01 ? Math.sin(t * 67.0) * 6.0 * glitchAmt * S : Math.sin(t * 19.0) * 0.8 * S;
  const px0 = W * 0.8 + jitX;
  const py0 = H * 0.08;
  const pw = W * 0.15;
  const ph = H * 0.11;

  ctx.save();
  ctx.fillStyle = '#05020A';
  ctx.fillRect(px0, py0, pw, ph);

  ctx.save();
  ctx.beginPath();
  ctx.rect(px0, py0, pw, ph);
  ctx.clip();

  const bgSrc = getFullFrameBgSource(params);
  if (bgSrc) {
    drawMediaAspectFill(
      ctx,
      bgSrc,
      px0,
      py0,
      pw,
      ph,
      0.92,
      'grayscale(1) contrast(1.45) brightness(0.95)'
    );
  } else {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.0, 1.4 * S);
    for (let r = 0; r < 5; r++) {
      const yy = py0 + ph * (0.36 + r * 0.14);
      ctx.globalAlpha = 0.35 + r * 0.12;
      ctx.beginPath();
      for (let s = 0; s <= 18; s++) {
        const u = s / 18;
        const wx = px0 + u * pw;
        const wy = yy - Math.sin(u * 8.0 + t * 3.5 + r) * (7.0 + 10.0 * ar.energy) * S;
        if (s === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(px0 + pw * 0.5, py0 + ph * 0.42, ph * (0.2 + 0.06 * ar.pulse), 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = '#FF55EB';
  ctx.fillRect(px0, py0, pw, ph);
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'rgba(255, 65, 230, 0.20)';
  ctx.fillRect(px0, py0, pw, ph);

  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  const stepScan = Math.max(2, Math.round(3 * S));
  for (let sy = py0; sy < py0 + ph; sy += stepScan * 2) {
    ctx.fillRect(px0, sy, pw, stepScan);
  }
  const barY = py0 + (((t * 48) % 100) / 100) * ph;
  ctx.fillStyle = 'rgba(255, 180, 250, 0.22)';
  ctx.fillRect(px0, barY, pw, Math.max(2, 4 * S));
  ctx.restore();

  ctx.strokeStyle = '#FF55EB';
  ctx.lineWidth = Math.max(1.2, 1.6 * S);
  ctx.shadowColor = '#FF3CE8';
  ctx.shadowBlur = 8 * S;
  ctx.strokeRect(px0, py0, pw, ph);

  ctx.shadowBlur = 4 * S;
  ctx.fillStyle = '#FFD8FA';
  ctx.font = `700 ${Math.max(9, Math.round(12 * S))}px "EdTechMono", "JetBrains Mono", monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('SAT-FEED // CH.88', px0 + 4 * S, py0 - 4 * S);
  ctx.restore();
}

export const alienCrtStylePlugin: StyleRendererPlugin = {
  id: 'alien_crt',
  name: 'Alien CRT, ASCII & Plasma',
  arabicLabel: 'بث فضائي CRT وكوكب بلازما',
  category: 'experimental',
  usesWebGL: false,

  render(params: StyleRenderContext): { activePhaseLabel?: string; activeWord?: string } {
    const {
      ctx,
      width: W,
      height: H,
      timeSec: t,
      durationSec,
      config: cfg,
      lines: cues,
      runtimeCache,
    } = params;
    const S = H / 1080.0;
    const ar = sampleStyleAudioReactive(params);
    const totalDur = Math.max(1.0, durationSec || 18.2);
    const fOut = cfg.fade.enabled ? Math.max(0.8, cfg.fade.fadeOutSec || 3.0) : 0.0;
    const tOutroStart = Math.max(0.5, totalDur - fOut);
    const inOutro = cfg.fade.enabled && fOut > 0.05 && t >= tOutroStart;

    const introWin = computeStyleIntroWindow(cfg, cues);
    const inIntro = Boolean(introWin && t >= introWin.start && t < introWin.end && !inOutro);

    // 1. Deep Cosmic Blue Gradient Backdrop
    drawStyleFullBackground(ctx, params, 0, 0, W, H, 'alien_crt');

    // 2. Parallax Stars & Horizontal Speed Star-Streaks
    ctx.save();
    for (let i = 0; i < 72; i++) {
      const h1 = edStyleHash01(i * 29 + 7);
      const h2 = edStyleHash01(i * 53 + 13);
      const speed = (18 + 95 * h1) * S;
      const sx = W - (((h2 * W + t * speed) % (W + 80 * S)) - 40 * S);
      const sy = edStyleHash01(i * 71 + 3) * H;
      const isStreak = i % 4 === 0;
      ctx.globalAlpha = 0.22 + 0.55 * h1;
      if (isStreak) {
        const len = (14 + 38 * h1 * (1.0 + ar.energy * 0.8)) * S;
        ctx.strokeStyle = i % 8 === 0 ? '#2DF5FF' : '#B8D4FF';
        ctx.lineWidth = Math.max(1.0, 1.4 * S);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + len, sy);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#E8F2FF';
        const rS = Math.max(0.8, (0.8 + 1.5 * h1) * S);
        ctx.fillRect(sx, sy, rS, rS);
      }
    }
    ctx.restore();

    let activeCue: TimedLine | null = null;
    let activeCueIdx = -1;
    const startedCues: Array<{ cue: TimedLine; idx: number }> = [];
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start - 0.03) startedCues.push({ cue: cues[i], idx: i });
      if (activeCue === null && t >= cues[i].start - 0.04 && t <= cues[i].end + 0.16) {
        activeCue = cues[i];
        activeCueIdx = i;
      }
    }

    let activePhase = 'Alien CRT Broadcast';
    let activeWordHud = '—';

    // 3. CENTRAL 3D FOCAL ENGINE
    const cx = W * 0.5;
    const cy = H * 0.5;
    const baseSphereR = H * 0.23 * (1.0 + 0.05 * ar.bass);

    if (inIntro && introWin) {
      const uI = edClamp((t - introWin.start) / Math.max(0.35, introWin.end - introWin.start), 0, 1);
      const gyroFade = 1.0 - edSmoothstep(0.55, 0.92, uI);
      const runeIn = edSmoothstep(0.35, 0.88, uI);
      drawAlienGyroRings(ctx, cx, cy, baseSphereR * (0.82 + 0.3 * uI), t, S, gyroFade);
      drawAlienRuneSwarm(ctx, cx, cy, baseSphereR, t, S, ar, 1, 1.0 - runeIn, runeIn);
      activePhase = 'Intro • 3D Neon Orbital Gyroscope Lock-In';
    } else if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const runeFade = 1.0 - edSmoothstep(0.15, 0.62, uOut);
      const gyroShrink = 1.0 - edSmoothstep(0.68, 0.96, uOut);
      drawAlienRuneSwarm(ctx, cx, cy, baseSphereR * (1.0 - 0.35 * uOut), t, S, ar, 0, 0, runeFade);
      drawAlienGyroRings(
        ctx,
        cx,
        cy,
        baseSphereR * 0.65 * gyroShrink,
        t,
        S,
        edSmoothstep(0.18, 0.45, uOut) * gyroShrink
      );
      activePhase = `Outro • Gyroscope Collapse (${Math.round(uOut * 100)}%)`;
    } else {
      const stageIdx = activeCueIdx >= 0 ? activeCueIdx % 6 : Math.floor(t / 3.5) % 6;
      const cueU = activeCue
        ? edClamp((t - activeCue.start) / Math.max(0.3, activeCue.end - activeCue.start), 0, 1)
        : (t % 3.5) / 3.5;

      if (stageIdx <= 3) {
        const morphU = Math.sin(cueU * Math.PI);
        drawAlienRuneSwarm(ctx, cx, cy, baseSphereR, t, S, ar, stageIdx, morphU, 1.0);
        if (stageIdx === 0) activePhase = '3D Alien-Rune Sphere Constellation';
        else if (stageIdx === 1) activePhase = 'Radial Rune Camera Burst';
        else if (stageIdx === 2) activePhase = '3D Neon Heart Rune Swarm';
        else activePhase = 'Expanding Alien Torus Portal';
      } else {
        const plasmaCv = updateAlienPlasmaCanvas(t, ar, runtimeCache);
        const isFlyIn = stageIdx === 5;
        const flyZoom = isFlyIn ? 1.0 + 2.35 * Math.sin(cueU * Math.PI) : 1.0;
        const pRad = baseSphereR * flyZoom;
        const wipeU = stageIdx === 4 ? edSmoothstep(0.0, 0.42, cueU) : 1.0;

        if (wipeU < 0.99) {
          drawAlienRuneSwarm(ctx, cx, cy, baseSphereR, t, S, ar, 0, 0, 1.0 - wipeU * 0.85);
        }
        ctx.save();
        const dBox = pRad * 2.08;
        ctx.beginPath();
        ctx.rect(cx - dBox * 0.5, cy - dBox * 0.5, dBox, dBox * wipeU);
        ctx.clip();

        const haloG = ctx.createRadialGradient(cx, cy, pRad * 0.72, cx, cy, pRad * 1.28);
        haloG.addColorStop(0.0, 'rgba(45, 245, 255, 0.42)');
        haloG.addColorStop(0.48, 'rgba(255, 42, 216, 0.32)');
        haloG.addColorStop(1.0, 'rgba(66, 14, 120, 0.0)');
        ctx.fillStyle = haloG;
        ctx.beginPath();
        ctx.arc(cx, cy, pRad * 1.28, 0, Math.PI * 2);
        ctx.fill();

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(plasmaCv, cx - pRad, cy - pRad, pRad * 2, pRad * 2);
        ctx.restore();

        activePhase = isFlyIn ? 'Macro Liquid-Plasma Fly-In (>300%)' : '3D Glossy Fluid-Plasma Planet';
      }
    }

    // 4. SLANTED TRAPEZOID ALIEN BROADCAST HEADER + LEFT TELEMETRY COLUMN
    const colX = W * 0.13;
    const colY = H * 0.22;
    const colW = W * 0.24;
    const colH = H * 0.53;

    ctx.save();
    const hY = colY - 40 * S;
    const hH = 30 * S;
    ctx.strokeStyle = '#FF4BE8';
    ctx.fillStyle = 'rgba(18, 6, 44, 0.72)';
    ctx.lineWidth = Math.max(1.2, 1.8 * S);
    ctx.shadowColor = '#FF3CE8';
    ctx.shadowBlur = 10 * S;
    ctx.beginPath();
    ctx.moveTo(colX, hY + hH);
    ctx.lineTo(colX + 12 * S, hY);
    ctx.lineTo(colX + colW * 0.82, hY);
    ctx.lineTo(colX + colW * 0.76, hY + hH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (let r = 0; r < 6; r++) {
      drawAlienCalligraphicRune(
        ctx,
        r + 2,
        colX + (28 + r * 32) * S,
        hY + hH * 0.5,
        9.5 * S,
        '#FFFFFF',
        '#FF4BE8',
        0.92
      );
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(colX - 6 * S, colY, colW + 12 * S, colH);
    ctx.clip();

    const monoPx = Math.max(12, Math.round(19 * S));
    const rowStep = Math.round(25 * S);
    ctx.textBaseline = 'top';
    ctx.shadowColor = '#FF4BE8';
    ctx.shadowBlur = 8 * S;

    let curY = colY + 6 * S;
    const recentFeed = startedCues.slice(-4);
    if (inIntro && introWin && introWin.title) {
      const tStr = String(introWin.title).trim();
      const isRtlT = hasArabicText(tStr);
      ctx.font = isRtlT
        ? `700 ${monoPx}px "EdArabicCondBold", "Cairo", sans-serif`
        : `700 ${monoPx}px "EdTechMono", "JetBrains Mono", monospace`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(isRtlT ? tStr : `// SIGNAL LOCK: ${tStr.toUpperCase()}`, colX, curY, colW);
      curY += rowStep * 1.3;
      activeWordHud = tStr;
    }

    for (let hi = 0; hi < recentFeed.length; hi++) {
      const entry = recentFeed[hi];
      const c = entry.cue;
      const isCur = Boolean(activeCue && c === activeCue);
      const isRtl = hasArabicText(c.text);
      const rawStr = isRtl ? String(c.text || '').trim() : String(c.text || '').trim().toUpperCase();
      const cDur = Math.max(0.25, c.end - c.start);
      const uT = isCur ? edClamp((t - c.start) / (cDur * 0.68), 0, 1) : 1.0;
      const shownChars = isCur ? Math.max(1, Math.floor(uT * rawStr.length)) : rawStr.length;
      const dispStr = isRtl ? rawStr : rawStr.slice(0, shownChars);
      const showMirror = !isRtl && entry.idx % 3 === 1;

      ctx.globalAlpha = isCur ? 1.0 : Math.max(0.4, 0.82 - (recentFeed.length - 1 - hi) * 0.16);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = isRtl
        ? `700 ${monoPx}px "EdArabicCondBold", "Cairo", sans-serif`
        : `700 ${monoPx}px "EdTechMono", "JetBrains Mono", monospace`;
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = isRtl ? 'right' : 'left';
      const xAnchor = isRtl ? colX + colW : colX;
      const cursor = isCur && Math.floor(t * 6.0) % 2 === 0 ? '█' : '';
      ctx.fillText(isRtl ? dispStr : `${dispStr}${cursor}`, xAnchor, curY, colW);
      curY += rowStep;

      if (showMirror && curY < colY + colH - rowStep) {
        const rev = dispStr.split('').reverse().join('');
        ctx.globalAlpha *= 0.58;
        ctx.fillStyle = '#FFB8F6';
        ctx.fillText(`« ${rev}`, colX, curY, colW);
        curY += rowStep;
      }
      if (!isCur && curY < colY + colH - rowStep) {
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#2DF5FF';
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
        ctx.fillText('... ---- ...', colX, curY, colW);
        curY += rowStep * 0.85;
      }
    }

    const asciiLines = buildAlienAsciiArtLines(
      activeCueIdx >= 0 ? activeCueIdx : Math.floor(t * 0.8),
      Math.floor(t * 5.0)
    );
    const artStartY = Math.max(curY + 6 * S, colY + colH - asciiLines.length * (monoPx * 1.08) - 6 * S);
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = `700 ${Math.max(11, Math.round(16 * S))}px "EdTechMono", "JetBrains Mono", monospace`;
    ctx.fillStyle = '#FF94F2';
    ctx.globalAlpha = 0.88;
    for (let ai = 0; ai < asciiLines.length; ai++) {
      const ay = artStartY + ai * (monoPx * 1.05);
      if (ay < colY + colH) ctx.fillText(asciiLines[ai], colX + 8 * S, ay);
    }
    ctx.restore();

    // 5. FULL-WIDTH CHORUS ASCII / DOT-MATRIX BANNER
    if (!inIntro && !inOutro && activeCue) {
      const rawWords: WordTiming[] =
        activeCue.words && activeCue.words.length
          ? activeCue.words
          : buildUniformWords(activeCue.text, activeCue.start, activeCue.end);
      const isRtl = hasArabicText(activeCue.text);
      let curWordIdx = 0;
      for (let i = 0; i < rawWords.length; i++) {
        if (t >= Number(rawWords[i].start ?? activeCue.start) - 0.02) curWordIdx = i;
      }
      const curW = rawWords[curWordIdx] || {
        word: activeCue.text,
        text: activeCue.text,
        start: activeCue.start,
        end: activeCue.end,
      };
      const wRaw = String(curW.text || curW.word || activeCue.text || '').trim();
      activeWordHud = wRaw;

      const showBanner = activeCue.mode === 'interrupt' || ar.energy > 0.38 || activeCueIdx % 2 === 0;
      if (showBanner && wRaw) {
        const wDur = Math.max(
          0.18,
          Number(curW.end ?? activeCue.end) - Number(curW.start ?? activeCue.start)
        );
        const uW = edClamp((t - Number(curW.start ?? activeCue.start)) / (wDur * 0.42), 0, 1);
        const bannerTxt = isRtl ? wRaw : wRaw.toUpperCase();
        drawAlienChorusAsciiBanner(ctx, W, H, bannerTxt, isRtl, t, uW, S, runtimeCache);
      }
    } else if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const isRtl = hasArabicText(sigText);
      const unfoldSig = 1.0 - edSmoothstep(0.65, 0.94, uOut);
      drawAlienChorusAsciiBanner(
        ctx,
        W,
        H,
        isRtl ? sigText : sigText.toUpperCase(),
        isRtl,
        t,
        unfoldSig,
        S,
        runtimeCache
      );
      activeWordHud = sigText;
    }

    // 6. TOP-RIGHT MONOCHROME PINK-TINTED PiP CRT MONITOR
    const lockStatic =
      t < 0.55
        ? 1.0 - t / 0.55
        : inOutro
          ? edSmoothstep(0.72, 1.0, (t - tOutroStart) / Math.max(0.1, fOut))
          : 0.0;
    drawAlienPipMonitor(ctx, W, H, t, params, S, ar, lockStatic);

    // 7. GLOBAL 1980s CRT SIMULATION OVERLAY
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    const scanStep = Math.max(2, Math.round(3 * S));
    for (let sy = 0; sy < H; sy += scanStep * 2) {
      ctx.fillRect(0, sy, W, scanStep);
    }
    const trackY = ((t * 62 * S) % (H + 120 * S)) - 60 * S;
    const trkG = ctx.createLinearGradient(0, trackY, 0, trackY + 26 * S);
    trkG.addColorStop(0.0, 'rgba(255, 75, 232, 0.0)');
    trkG.addColorStop(0.5, 'rgba(255, 75, 232, 0.08)');
    trkG.addColorStop(1.0, 'rgba(45, 245, 255, 0.0)');
    ctx.fillStyle = trkG;
    ctx.fillRect(0, trackY, W, 26 * S);

    if (lockStatic > 0.02) {
      const nBands = 28;
      for (let b = 0; b < nBands; b++) {
        const by = edStyleHash01(Math.floor(t * 45) * 31 + b * 17) * H;
        const bh = (2 + 12 * edStyleHash01(b * 43 + 9)) * S;
        ctx.fillStyle =
          b & 1
            ? `rgba(255, 255, 255, ${(0.34 * lockStatic).toFixed(3)})`
            : `rgba(255, 60, 232, ${(0.28 * lockStatic).toFixed(3)})`;
        ctx.fillRect(0, by, W, bh);
      }
    }
    ctx.restore();

    // 8. Master Fade-In & Fade-Out
    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin
        ? Math.min(0.38, cfg.fade.fadeInSec * 0.3)
        : Math.min(0.9, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const blk = edSmoothstep(0.84, 1.0, uOut);
      if (blk > 0.003) {
        ctx.fillStyle = `rgba(0,0,0,${blk.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    const activePhaseLabel = `${activePhase} • Alien CRT, ASCII & Plasma Sphere`;
    runtimeCache.set('last:activePhase', activePhaseLabel);
    runtimeCache.set('last:activeWord', activeWordHud);
    return { activePhaseLabel, activeWord: activeWordHud };
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('alien_crt:')) runtimeCache.delete(k);
    }
  },
};
