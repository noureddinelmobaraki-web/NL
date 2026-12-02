import type {
  StyleRenderContext,
  StyleRendererPlugin,
  WordTiming,
} from '../../types/editorial.types';
import { hasArabicText } from '../../utils/colorStudio';
import { buildUniformWords } from '../../utils/subtitleParser';
import { sampleStyleAudioReactive } from '../../engine/beatFxEngine';
import {
  computeStyleIntroWindow,
  drawStyleFullBackground,
  edClamp,
  edSmoothstep,
  edStyleHash01,
  getOrCreateCanvas,
} from '../../engine/compositor2D';

interface NebulaPoint {
  nx: number;
  ny: number;
  isRim: number;
  seed: number;
}

interface NebulaVolume {
  disp: string;
  aspect: number;
  pts: NebulaPoint[];
}

interface NebulaSwarmItem {
  x: number;
  y: number;
  z: number;
  hueU: number;
  phase: number;
}

function getNebulaWordPointVolume(
  wordText: string,
  isRtl: boolean,
  runtimeCache: Map<string, unknown>
): NebulaVolume | null {
  let cache = runtimeCache.get('nebula_pts:volCache') as Map<string, NebulaVolume> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('nebula_pts:volCache', cache);
  }
  const raw = String(wordText || '').trim();
  if (!raw) return null;
  const disp = isRtl ? raw : raw.toUpperCase();
  const key = `${isRtl ? 'rtl' : 'ltr'}_${disp}`;
  if (cache.has(key)) return cache.get(key)!;
  if (cache.size > 80) cache.clear();

  const gw = Math.min(260, Math.max(96, disp.length * 34));
  const gh = 86;
  const cv = document.createElement('canvas');
  cv.width = gw;
  cv.height = gh;
  const gctx = cv.getContext('2d');
  if (!gctx) return null;

  const fontPx = 62;
  gctx.font = isRtl
    ? `800 ${fontPx}px "EdArabicHeavy", "Noto Sans Arabic", "Cairo", sans-serif`
    : `800 ${fontPx}px "EdWideHeavy", "Montserrat", sans-serif`;
  gctx.fillStyle = '#FFFFFF';
  gctx.textAlign = 'center';
  gctx.textBaseline = 'middle';
  gctx.direction = isRtl ? 'rtl' : 'ltr';
  gctx.fillText(disp, gw * 0.5, gh * 0.52, gw * 0.92);

  const data = gctx.getImageData(0, 0, gw, gh).data;
  const pts: Array<{ gx: number; gy: number; isRim: number }> = [];
  let minX = gw;
  let maxX = 0;
  for (let x = 1; x < gw; x += 2) {
    for (let y = 1; y < gh; y += 2) {
      const a = data[(y * gw + x) * 4 + 3];
      if (a > 105) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        const aL = x >= 2 ? data[(y * gw + (x - 2)) * 4 + 3] : 0;
        const aR = x + 2 < gw ? data[(y * gw + (x + 2)) * 4 + 3] : 0;
        const isRim = aL < 90 || aR < 90 ? 1 : 0;
        pts.push({ gx: x, gy: y, isRim });
      }
    }
  }
  const spanX = Math.max(12, maxX - minX);
  const cx = (minX + maxX) * 0.5;
  const cy = gh * 0.5;
  const normPts: NebulaPoint[] = pts.map((p, idx) => ({
    nx: (p.gx - cx) / (spanX * 0.5),
    ny: (p.gy - cy) / (gh * 0.5),
    isRim: p.isRim,
    seed: edStyleHash01(idx * 59 + 17),
  }));

  const res: NebulaVolume = { disp, aspect: spanX / gh, pts: normPts };
  cache.set(key, res);
  return res;
}

function ensureNebulaAmbientSwarm(runtimeCache: Map<string, unknown>): NebulaSwarmItem[] {
  const existing = runtimeCache.get('nebula_pts:swarm') as NebulaSwarmItem[] | undefined;
  if (existing) return existing;
  const swarm: NebulaSwarmItem[] = [];
  for (let i = 0; i < 380; i++) {
    swarm.push({
      x: (edStyleHash01(i * 37 + 5) - 0.5) * 2.2,
      y: (edStyleHash01(i * 73 + 19) - 0.5) * 1.3,
      z: (edStyleHash01(i * 113 + 41) - 0.5) * 2.0,
      hueU: edStyleHash01(i * 157 + 7),
      phase: edStyleHash01(i * 199 + 23) * Math.PI * 2,
    });
  }
  runtimeCache.set('nebula_pts:swarm', swarm);
  return swarm;
}

function drawNebulaPlexusFloor(
  pctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  beatPulse: number,
  isCrimson: boolean,
  S: number
): void {
  const cols = 15;
  const rows = 6;
  const fov = 620 * S;
  const grid: Array<Array<{ x: number; y: number }>> = [];
  for (let r = 0; r < rows; r++) {
    const rowArr: Array<{ x: number; y: number }> = [];
    const z = (r / (rows - 1)) * 520 * S - 120 * S;
    const persp = fov / Math.max(90 * S, fov + z);
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1) - 0.5;
      const wx = u * W * 1.45;
      const waveY = Math.sin(u * 9.0 + t * 1.8 + r * 0.7) * (12 + beatPulse * 18) * S;
      const wy = H * 0.31 + waveY;
      rowArr.push({
        x: W * 0.5 + wx * persp,
        y: H * 0.54 + wy * persp,
      });
    }
    grid.push(rowArr);
  }
  pctx.save();
  pctx.strokeStyle = isCrimson ? 'rgba(255, 56, 180, 0.16)' : 'rgba(78, 124, 255, 0.16)';
  pctx.lineWidth = Math.max(0.9, 1.15 * S);
  pctx.beginPath();
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const p00 = grid[r][c];
      const p10 = grid[r][c + 1];
      const p01 = grid[r + 1][c];
      pctx.moveTo(p00.x, p00.y);
      pctx.lineTo(p10.x, p10.y);
      pctx.moveTo(p00.x, p00.y);
      pctx.lineTo(p01.x, p01.y);
      pctx.moveTo(p10.x, p10.y);
      pctx.lineTo(p01.x, p01.y);
    }
  }
  pctx.stroke();
  pctx.restore();
}

function drawNebulaSculptedWord(
  pctx: CanvasRenderingContext2D,
  vol: NebulaVolume | null,
  W: number,
  H: number,
  t: number,
  uMorphIn: number,
  uShockDisp: number,
  beatPulse: number,
  energy: number,
  isCrimson: boolean,
  S: number
): void {
  if (!vol || !vol.pts.length) return;
  const activeH = H * 0.76;
  const isGiantChar = vol.disp.length <= 2;
  let targetH = activeH * (isGiantChar ? 0.62 : 0.36);
  let targetW = targetH * vol.aspect;
  if (targetW > W * 0.8) {
    const f = (W * 0.8) / targetW;
    targetW *= f;
    targetH *= f;
  }

  const camYaw = Math.sin(t * 0.52) * 0.27;
  const camPitch = Math.cos(t * 0.37) * 0.11;
  const cyW = Math.cos(camYaw);
  const syW = Math.sin(camYaw);
  const cpW = Math.cos(camPitch);
  const spW = Math.sin(camPitch);
  const fov = 740 * S;
  const zFocus = Math.sin(t * 0.85) * 28 * S;

  const zLayers = [-2, -1, 0, 1, 2];
  const zThickness = (isGiantChar ? 32 : 22) * S;
  const subBassAmp = (10 + beatPulse * 30 + energy * 14) * S;

  pctx.save();
  pctx.globalCompositeOperation = 'lighter';

  const ptStep = vol.pts.length > 750 ? 2 : 1;

  for (let zi = 0; zi < zLayers.length; zi++) {
    const zSlice = zLayers[zi];
    const zNorm = zi / (zLayers.length - 1);

    let baseR: number;
    let baseG: number;
    let baseB: number;
    if (zSlice === 0) {
      baseR = 255;
      baseG = 232;
      baseB = 255;
    } else if (zNorm < 0.5) {
      baseR = isCrimson ? 185 : 46;
      baseG = isCrimson ? 24 : 92;
      baseB = 255;
    } else {
      baseR = 255;
      baseG = 30;
      baseB = 200;
    }

    for (let pi = 0; pi < vol.pts.length; pi += ptStep) {
      const p = vol.pts[pi];
      const wavePhase = (p.nx + 1.0) * 0.5;
      const uLocal = edClamp(uMorphIn * 1.55 - wavePhase * 0.52, 0, 1);
      if (uLocal <= 0.01) continue;

      const edgeMult = 0.75 + 1.45 * Math.abs(p.nx);
      const curlFreqX = p.nx * 3.8 + t * 2.1 + zSlice * 0.45;
      const curlFreqY = p.ny * 4.2 - t * 1.7 + p.seed * 2.0;
      const curlDx = Math.sin(curlFreqY) * subBassAmp * 0.65 * edgeMult;
      const curlDy = Math.cos(curlFreqX) * subBassAmp * 0.85 * edgeMult;
      const curlDz = Math.sin(curlFreqX + curlFreqY) * subBassAmp * 0.95 * edgeMult;

      let dispX = 0;
      let dispY = 0;
      let dispZ = 0;
      if (uShockDisp > 0.005) {
        const radLen = Math.hypot(p.nx, p.ny, zSlice * 0.35) + 0.15;
        const swirlA = uShockDisp * 3.8 + p.seed * 6.28;
        const burst = Math.pow(uShockDisp, 1.35) * 340 * S;
        dispX = ((p.nx / radLen) * Math.cos(swirlA) - (p.ny / radLen) * Math.sin(swirlA) * 0.5) * burst;
        dispY =
          ((p.ny / radLen) * Math.cos(swirlA) + (p.nx / radLen) * Math.sin(swirlA) * 0.5) * burst -
          uShockDisp * 55 * S;
        dispZ = (zSlice * 0.4 + Math.sin(swirlA)) * burst * 0.85;
      }

      const foldZ = (1.0 - edSmoothstep(0, 1, uLocal)) * 180 * S * (p.seed - 0.5);

      const x0 = p.nx * targetW * 0.5 + curlDx + dispX;
      const y0 = p.ny * targetH * 0.5 + curlDy + dispY;
      const z0 = zSlice * zThickness + curlDz + dispZ + foldZ;

      const x1 = x0 * cyW + z0 * syW;
      const z1 = -x0 * syW + z0 * cyW;
      const y2 = y0 * cpW - z1 * spW;
      const z2 = y0 * spW + z1 * cpW;

      if (z2 > fov * 0.86) continue;
      const persp = fov / Math.max(60 * S, fov - z2);
      const sx = W * 0.5 + x1 * persp;
      const sy = H * 0.5 + y2 * persp;

      const coc = Math.abs(z2 - zFocus) / (95 * S);
      const fadeDisp = (1.0 - edSmoothstep(0.55, 1.0, uShockDisp)) * uLocal;
      if (coc > 0.85 && (pi + zi) % 4 === 0) {
        const bokehR = edClamp((2.6 + coc * 4.8) * S * persp, 2.2 * S, 15.0 * S);
        const ba = edClamp((0.16 / (0.6 + coc * 0.7)) * fadeDisp, 0.02, 0.24);
        pctx.fillStyle = `rgba(${baseR},${baseG},${baseB},${ba.toFixed(3)})`;
        pctx.beginPath();
        pctx.arc(sx, sy, bokehR, 0, Math.PI * 2);
        pctx.fill();
      } else {
        const ptSize = Math.max(1.3, (zSlice === 0 ? 2.3 : 1.75) * S * persp);
        const pa = edClamp((zSlice === 0 ? 0.88 : 0.46) * fadeDisp, 0.04, 0.95);
        if (zSlice === 0 && p.isRim) {
          pctx.fillStyle = `rgba(255,255,255,${pa.toFixed(3)})`;
        } else {
          pctx.fillStyle = `rgba(${baseR},${baseG},${baseB},${pa.toFixed(3)})`;
        }
        pctx.fillRect(sx - ptSize * 0.5, sy - ptSize * 0.5, ptSize, ptSize);
      }
    }
  }
  pctx.restore();
}

export const nebulaPtsStylePlugin: StyleRendererPlugin = {
  id: 'nebula_pts',
  name: 'Volumetric Nebula 2.39:1',
  arabicLabel: 'سديم نقطي ثلاثي الأبعاد',
  category: 'cinematic',
  usesWebGL: false,

  render(params: StyleRenderContext): void {
    const { ctx, width: W, height: H, timeSec: t, durationSec, config: cfg, lines: cues, runtimeCache } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);
    const songProg = edClamp(t / totalDur, 0, 1);
    const ar = sampleStyleAudioReactive(params);
    const beatPulse = ar.pulse;

    const barH = Math.round(H * 0.12);
    const isCrimsonClimax = songProg >= 0.68;

    // 1. Deep Cosmic Indigo -> Climax Crimson Backdrop
    drawStyleFullBackground(ctx, params, 0, barH, W, H - barH * 2, 'nebula_pts');
    if (isCrimsonClimax) {
      const wCrim = edSmoothstep(0.68, 0.78, songProg);
      const cg = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.08, W * 0.5, H * 0.5, W * 0.68);
      cg.addColorStop(0.0, `rgba(89, 8, 34, ${(0.62 * wCrim).toFixed(3)})`);
      cg.addColorStop(1.0, `rgba(46, 4, 18, ${(0.72 * wCrim).toFixed(3)})`);
      ctx.fillStyle = cg;
      ctx.fillRect(0, barH, W, H - barH * 2);
    }

    const pCv = getOrCreateCanvas(runtimeCache, 'nebula_pts:bufCv', W, H);
    const pctx = pCv.getContext('2d')!;
    pctx.clearRect(0, 0, W, H);

    // 2. 3D Delaunay / Plexus Horizon Wireframe Floor
    drawNebulaPlexusFloor(pctx, W, H, t, beatPulse, isCrimsonClimax, S);

    // 3. Ambient Curl-Noise Fluid Nebula Swarm
    const swarm = ensureNebulaAmbientSwarm(runtimeCache);
    pctx.save();
    pctx.globalCompositeOperation = 'lighter';
    const fov = 700 * S;
    for (let i = 0; i < swarm.length; i++) {
      const sp = swarm[i];
      const ang = t * 0.28 + sp.phase;
      const wx = (sp.x * Math.cos(ang * 0.4) + Math.sin(t * 0.7 + sp.y * 3.0) * 0.18) * W * 0.52;
      const wy = (sp.y + Math.cos(t * 0.55 + sp.x * 2.6) * 0.14) * H * 0.38;
      const wz = ((((sp.z + t * 0.16) % 2.0) + 2.0) % 2.0 - 1.0) * 480 * S;
      const persp = fov / Math.max(65 * S, fov - wz);
      const px = W * 0.5 + wx * persp;
      const py = H * 0.5 + wy * persp;
      if (py < barH - 20 * S || py > H - barH + 20 * S) continue;

      const rC = sp.hueU < 0.45 ? 46 : sp.hueU < 0.78 ? 140 : 255;
      const gC = sp.hueU < 0.45 ? 92 : sp.hueU < 0.78 ? 43 : 30;
      const bC = sp.hueU < 0.45 ? 255 : sp.hueU < 0.78 ? 255 : 200;
      if (wz > 210 * S) {
        const br = edClamp((5 + (wz - 210 * S) * 0.045) * S, 4 * S, 18 * S);
        pctx.fillStyle = `rgba(${rC},${gC},${bC},0.11)`;
        pctx.beginPath();
        pctx.arc(px, py, br, 0, Math.PI * 2);
        pctx.fill();
      } else {
        const sz = Math.max(1.2, 2.1 * S * persp);
        pctx.fillStyle = `rgba(${rC},${gC},${bC},0.48)`;
        pctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
      }
    }
    pctx.restore();

    let activeCue = null;
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start - 0.04 && t <= cues[i].end + 0.36) {
        activeCue = cues[i];
        break;
      }
    }

    let activePhase = isCrimsonClimax
      ? 'Ch.3 • Crimson Fluid Point-Sculpture'
      : '3D Extruded Dotted Strands + Curl-Noise';
    let activeWordHud = '--';

    const fOut = cfg.fade.enabled ? Math.max(1.4, Number(cfg.fade.fadeOutSec) || 3.0) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const introWin = computeStyleIntroWindow(cfg, cues);

    // 4. Sculpted 3D Point-Strand Word Rendering
    if (introWin && t >= introWin.start && t <= introWin.end + 0.35) {
      const uIn = edClamp((t - introWin.start) / 0.55, 0, 1);
      const uShock = edClamp((t - (introWin.end - 0.25)) / 0.55, 0, 1);
      const vol = getNebulaWordPointVolume(introWin.title, hasArabicText(introWin.title), runtimeCache);
      drawNebulaSculptedWord(pctx, vol, W, H, t, uIn, uShock, beatPulse, ar.energy, isCrimsonClimax, S);
      activePhase = 'Intro • 3D Volumetric Point-Cloud Ribbon';
      activeWordHud = introWin.title;
    }

    if (activeCue && !inOutro) {
      const rawWords: WordTiming[] =
        activeCue.words && activeCue.words.length
          ? activeCue.words
          : buildUniformWords(activeCue.text, activeCue.start, activeCue.end);
      const isRtl = hasArabicText(activeCue.text);
      let curWordIdx = 0;
      for (let i = 0; i < rawWords.length; i++) {
        if (t >= Number(rawWords[i].start ?? activeCue.start) - 0.04) curWordIdx = i;
      }
      const curW = rawWords[curWordIdx] || {
        text: activeCue.text,
        word: activeCue.text,
        start: activeCue.start,
        end: activeCue.end,
      };
      const wStart = Number(curW.start ?? activeCue.start);
      const wEnd = Number(curW.end ?? activeCue.end);
      const wDur = Math.max(0.22, wEnd - wStart);
      const uMorphIn = edClamp((t - (wStart - 0.04)) / Math.min(0.28, wDur * 0.45), 0, 1);
      const isCueEndWord = curWordIdx === rawWords.length - 1;
      const uShock = isCueEndWord ? edClamp((t - (activeCue.end - 0.16)) / 0.5, 0, 1) : 0.0;

      if (curWordIdx > 0) {
        const prevW = rawWords[curWordIdx - 1];
        const dtPrev = t - Number(prevW.end ?? wStart);
        if (dtPrev >= -0.08 && dtPrev <= 0.34) {
          const uPrevShock = edClamp((dtPrev + 0.08) / 0.42, 0, 1);
          const prevVol = getNebulaWordPointVolume(
            String(prevW.text ?? prevW.word ?? ''),
            isRtl,
            runtimeCache
          );
          drawNebulaSculptedWord(
            pctx,
            prevVol,
            W,
            H,
            t,
            1.0,
            uPrevShock,
            beatPulse,
            ar.energy,
            isCrimsonClimax,
            S
          );
        }
      }

      const curTxt = String(curW.text ?? curW.word ?? '');
      const curVol = getNebulaWordPointVolume(curTxt, isRtl, runtimeCache);
      drawNebulaSculptedWord(pctx, curVol, W, H, t, uMorphIn, uShock, beatPulse, ar.energy, isCrimsonClimax, S);
      activeWordHud = curVol ? curVol.disp : curTxt;
      if (uShock > 0.15) activePhase = 'Spherical Shockwave -> Fluid Dispersion';
    }

    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const vol = getNebulaWordPointVolume(sigText, hasArabicText(sigText), runtimeCache);
      const uCollapse = edClamp((uOut - 0.45) / 0.5, 0, 1);
      pctx.save();
      const shrink = 1.0 - edSmoothstep(0, 1, uCollapse) * 0.92;
      pctx.translate(W * 0.5, H * 0.5);
      pctx.scale(shrink, shrink);
      pctx.translate(-W * 0.5, -H * 0.5);
      drawNebulaSculptedWord(pctx, vol, W, H, t, 1.0, uCollapse * 0.65, beatPulse, ar.energy, true, S);
      pctx.restore();
      activePhase = `Outro • Nebula Singularity Collapse (${Math.round(uOut * 100)}%)`;
      activeWordHud = sigText;
    }

    // 5. Composite Volumetric Particle Buffer with Chromatic Dispersion
    const dispShift = (2.8 + beatPulse * 5.2) * S;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34;
    ctx.drawImage(pCv, -dispShift, -dispShift * 0.25);
    ctx.globalAlpha = 0.34;
    ctx.drawImage(pCv, dispShift, dispShift * 0.25);
    ctx.globalAlpha = 1.0;
    ctx.drawImage(pCv, 0, 0);
    ctx.globalAlpha = 0.28 + beatPulse * 0.18;
    ctx.filter = `blur(${Math.max(2, 5.5 * S).toFixed(1)}px)`;
    ctx.drawImage(pCv, 0, 0);
    ctx.restore();

    // 6. Strict 2.39:1 CinemaScope Black Letterbox Matte Bars
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, barH);
    ctx.fillRect(0, H - barH, W, barH);

    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin ? Math.min(0.45, cfg.fade.fadeInSec * 0.35) : Math.min(1.0, cfg.fade.fadeInSec);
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

    runtimeCache.set('last:activePhase', `${activePhase} • 2.39:1 Volumetric Nebula`);
    runtimeCache.set('last:activeWord', activeWordHud);
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('nebula_pts:')) runtimeCache.delete(k);
    }
  },
};
