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
  edLerp,
  edSmoothstep,
  edStyleHash01,
  getOrCreateCanvas,
  splitWordsBalanced,
} from '../../engine/compositor2D';

interface VoidShard {
  verts: Array<{ x: number; y: number; z: number }>;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  vz: number;
  rx0: number;
  ry0: number;
  rz0: number;
  wrx: number;
  wry: number;
  wrz: number;
}

function ensureVoidShatterShards(runtimeCache: Map<string, unknown>): VoidShard[] {
  const existing = runtimeCache.get('void_shatter:shards') as VoidShard[] | undefined;
  if (existing) return existing;

  const shards: VoidShard[] = [];
  for (let i = 0; i < 115; i++) {
    const vCount = 3 + (i % 3);
    const verts: Array<{ x: number; y: number; z: number }> = [];
    const baseR = 6.0 + edStyleHash01(i * 41 + 7) * 20.0;
    const stretchX = 0.65 + edStyleHash01(i * 73 + 19) * 1.15;
    for (let v = 0; v < vCount; v++) {
      const a = (v / vCount) * Math.PI * 2.0 + (edStyleHash01(i * 113 + v * 29) - 0.5) * 0.55;
      const r = baseR * (0.62 + edStyleHash01(i * 157 + v * 43) * 0.68);
      verts.push({ x: Math.cos(a) * r * stretchX, y: Math.sin(a) * r, z: 0 });
    }
    const theta = (edStyleHash01(i * 199 + 11) - 0.5) * Math.PI * 2.0;
    const spreadY = (edStyleHash01(i * 233 + 37) - 0.5) * 2.0;
    shards.push({
      verts,
      ox: (edStyleHash01(i * 53 + 3) - 0.5) * 2.0,
      oy: (edStyleHash01(i * 89 + 17) - 0.5) * 2.0,
      vx: Math.cos(theta) * (240 + edStyleHash01(i * 271 + 5) * 580) * (i % 2 === 0 ? 1.25 : 0.85),
      vy: spreadY * (130 + edStyleHash01(i * 311 + 23) * 290),
      vz: 180 + edStyleHash01(i * 353 + 41) * 560,
      rx0: edStyleHash01(i * 397 + 7) * Math.PI * 2,
      ry0: edStyleHash01(i * 431 + 13) * Math.PI * 2,
      rz0: edStyleHash01(i * 467 + 29) * Math.PI * 2,
      wrx: (edStyleHash01(i * 503 + 3) - 0.5) * 11.5,
      wry: (edStyleHash01(i * 547 + 19) - 0.5) * 13.0,
      wrz: (edStyleHash01(i * 587 + 31) - 0.5) * 9.5,
    });
  }
  runtimeCache.set('void_shatter:shards', shards);
  return shards;
}

function drawVoidShatter3DExplosion(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  originX: number,
  originY: number,
  spanW: number,
  spanH: number,
  dtBurst: number,
  burstSeed: number,
  tintBlue: number,
  S: number,
  runtimeCache: Map<string, unknown>
): void {
  if (dtBurst <= 0.002 || dtBurst > 1.65) return;
  const shards = ensureVoidShatterShards(runtimeCache);
  const fov = 760 * S;
  const dragK = 2.35;
  const dispFactor = (1.0 - Math.exp(-dragK * dtBurst)) / dragK;
  const fadeOut = 1.0 - edSmoothstep(0.95, 1.62, dtBurst);
  if (fadeOut <= 0.005) return;

  const lx = 0.22;
  const ly = -0.45;
  const lz = 0.865;

  const drawList: Array<{ pz: number; projVerts: Array<{ x: number; y: number }>; lum: number }> = [];
  for (let i = 0; i < shards.length; i++) {
    const sh = shards[(i + burstSeed * 7) % shards.length];
    const px = originX + sh.ox * spanW * 0.5 + sh.vx * S * dispFactor;
    const py = originY + sh.oy * spanH * 0.5 + sh.vy * S * dispFactor;
    const pz = sh.vz * S * dispFactor;
    if (pz > fov * 0.88) continue;

    const persp = fov / Math.max(45 * S, fov - pz);
    const rx = sh.rx0 + sh.wrx * dtBurst;
    const ry = sh.ry0 + sh.wry * dtBurst;
    const rz = sh.rz0 + sh.wrz * dtBurst;
    const cxR = Math.cos(rx);
    const sxR = Math.sin(rx);
    const cyR = Math.cos(ry);
    const syR = Math.sin(ry);
    const czR = Math.cos(rz);
    const szR = Math.sin(rz);

    const nx0 = syR * cxR;
    const ny0 = -sxR;
    const nz0 = cyR * cxR;
    const nx = nx0 * czR - ny0 * szR;
    const ny = nx0 * szR + ny0 * czR;
    const nz = nz0;
    const ndotl = Math.abs(nx * lx + ny * ly + nz * lz);
    const lum = Math.min(255, Math.round(52 + Math.pow(ndotl, 1.35) * 208));

    const projVerts: Array<{ x: number; y: number }> = [];
    for (let v = 0; v < sh.verts.length; v++) {
      const vx0 = sh.verts[v].x * S;
      const vy0 = sh.verts[v].y * S;
      const x1 = vx0 * cyR + vy0 * sxR * syR;
      const y1 = vy0 * cxR;
      const x2 = x1 * czR - y1 * szR;
      const y2 = x1 * szR + y1 * czR;
      projVerts.push({
        x: W * 0.5 + (px + x2 - W * 0.5) * persp,
        y: H * 0.5 + (py + y2 - H * 0.5) * persp,
      });
    }
    drawList.push({ pz, projVerts, lum });
  }

  drawList.sort((a, b) => a.pz - b.pz);
  ctx.save();
  ctx.globalAlpha = fadeOut;
  for (let i = 0; i < drawList.length; i++) {
    const d = drawList[i];
    ctx.beginPath();
    ctx.moveTo(d.projVerts[0].x, d.projVerts[0].y);
    for (let v = 1; v < d.projVerts.length; v++) {
      ctx.lineTo(d.projVerts[v].x, d.projVerts[v].y);
    }
    ctx.closePath();
    if (tintBlue > 0.02) {
      const rC = Math.round(edLerp(d.lum, d.lum * 0.08, tintBlue));
      const gC = Math.round(edLerp(d.lum, d.lum * 0.66, tintBlue));
      const bC = Math.round(edLerp(d.lum, Math.min(255, 160 + d.lum * 0.4), tintBlue));
      ctx.fillStyle = `rgb(${rC},${gC},${bC})`;
    } else {
      ctx.fillStyle = `rgb(${d.lum},${d.lum},${d.lum})`;
    }
    ctx.fill();
  }
  ctx.restore();
}

function applyVoidPolygonalStencilErosion(
  tctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spanW: number,
  spanH: number,
  erosionAmt: number,
  seed: number,
  S: number
): void {
  if (erosionAmt <= 0.01) return;
  tctx.save();
  tctx.globalCompositeOperation = 'destination-out';
  tctx.fillStyle = '#000000';
  const holeCount = Math.round(10 + erosionAmt * 46);
  for (let i = 0; i < holeCount; i++) {
    const hx = cx + (edStyleHash01(seed * 67 + i * 29) - 0.5) * spanW * 1.04;
    const hy = cy + (edStyleHash01(seed * 103 + i * 47) - 0.5) * spanH * 1.12;
    const rad = (4.5 + edStyleHash01(seed * 139 + i * 61) * 26.0) * S * erosionAmt;
    const sides = 3 + (i % 2);
    const a0 = edStyleHash01(seed * 173 + i * 19) * Math.PI * 2;
    tctx.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = a0 + (k / sides) * Math.PI * 2 + (edStyleHash01(i * 31 + k * 7) - 0.5) * 0.45;
      const r = rad * (0.65 + edStyleHash01(i * 53 + k * 13) * 0.65);
      const px = hx + Math.cos(a) * r;
      const py = hy + Math.sin(a) * r;
      if (k === 0) tctx.moveTo(px, py);
      else tctx.lineTo(px, py);
    }
    tctx.closePath();
    tctx.fill();
  }
  tctx.restore();
}

export const voidShatterStylePlugin: StyleRendererPlugin = {
  id: 'void_shatter',
  name: 'Industrial Void Shatter',
  arabicLabel: 'فراغ صناعي وتحطم 3D',
  category: 'experimental',
  usesWebGL: false,

  render(params: StyleRenderContext): void {
    const { ctx, width: W, height: H, timeSec: t, durationSec, config: cfg, lines: cues, runtimeCache } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);
    const ar = sampleStyleAudioReactive(params);
    const beatPulse = ar.pulse;

    // 1. Absolute Industrial Void
    drawStyleFullBackground(ctx, params, 0, 0, W, H, 'void_shatter');

    let activeCue = null;
    let activeIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start - 0.03 && t <= cues[i].end + 0.04) {
        activeCue = cues[i];
        activeIdx = i;
        break;
      }
    }

    let activePhase = 'Monochrome Void • Luminance Hierarchy';
    let activeWordHud = '--';

    const fOut = cfg.fade.enabled ? Math.max(1.2, Number(cfg.fade.fadeOutSec) || 2.8) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const introWin = computeStyleIntroWindow(cfg, cues);

    const textCv = getOrCreateCanvas(runtimeCache, 'void_shatter:textCv', W, H);
    const tctx = textCv.getContext('2d')!;
    tctx.clearRect(0, 0, W, H);

    // 2. Opening Title + Voronoi shatter exit
    if (introWin && t >= introWin.start && t <= introWin.end + 1.45) {
      const dtOut = t - (introWin.end - 0.18);
      const isRtl = hasArabicText(introWin.title);
      const disp = isRtl ? introWin.title : introWin.title.toUpperCase();
      const fontPx = Math.round(112 * S * (isRtl ? 0.92 : 1.18));
      tctx.save();
      tctx.font = isRtl
        ? `800 ${fontPx}px "EdArabicCondBold", "Cairo", sans-serif`
        : `900 ${fontPx}px "EdUltraCondBlack", "EdBebasNeue", sans-serif`;
      if (!isRtl && 'letterSpacing' in tctx) {
        try {
          (tctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${(
            fontPx * 0.18
          ).toFixed(1)}px`;
        } catch {
          // ignore
        }
      }
      const tw = Math.min(W * 0.78, tctx.measureText(disp).width);
      if (dtOut <= 0.04) {
        const uIn = edClamp((t - introWin.start) / 0.16, 0, 1);
        const slideY = 22 * S * Math.pow(1.0 - uIn, 3);
        tctx.fillStyle = '#FFFFFF';
        tctx.textAlign = 'center';
        tctx.textBaseline = 'middle';
        tctx.globalAlpha = uIn;
        tctx.fillText(disp, W * 0.5, H * 0.5 + slideY, W * 0.78);
        const erode =
          edClamp((t - introWin.start) / Math.max(0.4, introWin.end - introWin.start), 0, 1) * 0.45 +
          beatPulse * 0.25;
        applyVoidPolygonalStencilErosion(tctx, W * 0.5, H * 0.5, tw, 115 * S, erode, 19, S);
        activePhase = 'Intro • Fractured Stencil Lockup';
        activeWordHud = disp;
      } else {
        drawVoidShatter3DExplosion(ctx, W, H, W * 0.5, H * 0.5, tw, 115 * S, dtOut, 19, 0, S, runtimeCache);
      }
      tctx.restore();
    }

    // 3. 3D Polygonal Shard Explosions from recently ended cues
    for (let ci = 0; ci < cues.length; ci++) {
      const c = cues[ci];
      const isBreakdownCue = c.mode === 'interrupt' || ci % 3 === 2 || ci === cues.length - 1;
      if (!isBreakdownCue) continue;
      const dtBurst = t - (c.end - 0.06);
      if (dtBurst > 0.0 && dtBurst <= 1.6) {
        const spanW = Math.min(W * 0.65, Math.max(180 * S, String(c.text || '').length * 26 * S));
        const wasBlue = ci === Math.floor(cues.length * 0.62) ? 0.85 : 0.0;
        drawVoidShatter3DExplosion(
          ctx,
          W,
          H,
          W * 0.5,
          H * 0.5,
          spanW,
          82 * S,
          dtBurst,
          ci + 31,
          wasBlue,
          S,
          runtimeCache
        );
        if (!activeCue) activePhase = '3D Voronoi Shard Explosion';
      }
    }

    // 4. Active Lyric Line
    if (activeCue && !inOutro) {
      const rawWords: WordTiming[] =
        activeCue.words && activeCue.words.length
          ? activeCue.words
          : buildUniformWords(activeCue.text, activeCue.start, activeCue.end);
      const isRtl = hasArabicText(activeCue.text);
      let curWordIdx = 0;
      for (let i = 0; i < rawWords.length; i++) {
        if (t >= Number(rawWords[i].start ?? activeCue.start) - 0.015) curWordIdx = i;
      }
      const curWordObj = rawWords[curWordIdx] || rawWords[0];
      activeWordHud = String(curWordObj?.text ?? curWordObj?.word ?? activeCue.text).trim();

      const isBreakdown = activeCue.mode === 'interrupt' || ar.energy > 0.64 || activeIdx % 3 === 2;
      const isAsymChant = !isBreakdown && rawWords.length <= 3 && activeIdx % 5 === 1;
      const isBluePunctuationCue = cues.length >= 3 && activeIdx === Math.floor(cues.length * 0.62);

      const capH = (isBreakdown ? 82 : isAsymChant ? 49 : 43) * S;
      const fontPx = Math.max(16, Math.round(capH * (isRtl ? 1.15 : 1.32)));
      const fontStr = isRtl
        ? `800 ${fontPx}px "EdArabicCondBold", "Cairo", sans-serif`
        : `900 ${fontPx}px "EdUltraCondBlack", "EdBebasNeue", sans-serif`;

      const anchorX = isAsymChant ? (isRtl ? W * 0.32 : W * 0.68) : W * 0.5;
      const subLines = !isBreakdown && rawWords.length > 6 ? splitWordsBalanced(rawWords, 2) : [rawWords];
      const lineLead = capH * 1.38;

      tctx.save();
      tctx.font = fontStr;
      tctx.textBaseline = 'middle';

      let wordGlobalIdx = 0;
      let totalSpanW = 160 * S;

      for (let li = 0; li < subLines.length; li++) {
        const lWords = subLines[li];
        const ly =
          H * 0.5 + (subLines.length === 1 ? 0 : li === 0 ? -lineLead * 0.5 : lineLead * 0.5);
        const gapW = Math.max(12 * S, fontPx * 0.28);
        const measured = lWords.map((w, idx) => {
          const wIdx = wordGlobalIdx + idx;
          const wt = String(w.text ?? w.word ?? '').trim();
          const disp = isRtl ? wt : wt.toUpperCase();
          return { w, wIdx, disp, width: tctx.measureText(disp).width };
        });
        wordGlobalIdx += lWords.length;

        const rawLineW =
          measured.reduce((a, b) => a + b.width, 0) + Math.max(0, measured.length - 1) * gapW;
        const maxW = isAsymChant ? W * 0.52 : W * 0.84;
        const fit = rawLineW > maxW ? maxW / rawLineW : 1.0;
        totalSpanW = Math.max(totalSpanW, rawLineW * fit);

        tctx.save();
        tctx.translate(anchorX, ly);
        tctx.scale(fit, fit);

        let xCur = isRtl ? rawLineW * 0.5 : -rawLineW * 0.5;
        for (let m = 0; m < measured.length; m++) {
          const item = measured[m];
          const wStart = Number(item.w.start ?? activeCue.start);
          const wEnd = Number(item.w.end ?? activeCue.end);
          const dtW = t - wStart;
          if (dtW < -0.02) {
            xCur += isRtl ? -(item.width + gapW) : item.width + gapW;
            continue;
          }
          const uSlide = edClamp(dtW / 0.135, 0, 1);
          const slideDy = 20.0 * S * Math.pow(1.0 - uSlide, 3);
          const isCurrent = item.wIdx === curWordIdx;

          let fillHex = isCurrent ? '#FFFFFF' : '#616161';
          if (isCurrent && isBluePunctuationCue) {
            const uBlue = edClamp(dtW / Math.max(0.22, wEnd - wStart), 0, 1);
            const rB = Math.round(edLerp(0, 24, uBlue));
            const gB = Math.round(edLerp(168, 34, uBlue));
            const bB = Math.round(edLerp(255, 196, uBlue));
            fillHex = `rgb(${rB},${gB},${bB})`;
            activePhase = 'Chromatic Punctuation (#00A8FF -> #1822C4)';
          }

          const wxCenter = isRtl ? xCur - item.width * 0.5 : xCur + item.width * 0.5;

          if (isCurrent && dtW >= 0 && dtW < 0.34) {
            const uGhost = dtW / 0.34;
            tctx.save();
            tctx.globalAlpha = (1.0 - uGhost) * 0.26;
            tctx.fillStyle = '#737373';
            tctx.textAlign = 'center';
            tctx.fillText(item.disp, wxCenter, (16 + uGhost * 22) * S);
            tctx.restore();
          }

          const useCharStrobe =
            !isRtl &&
            isCurrent &&
            !isBluePunctuationCue &&
            (rawWords.length <= 2 || isAsymChant) &&
            item.disp.length >= 3;
          if (useCharStrobe) {
            activePhase = 'Per-Character Strobe Highlight';
            const chars = Array.from(item.disp);
            const hotChar = Math.floor(t * 14.0) % chars.length;
            let cxChar = xCur;
            tctx.textAlign = 'left';
            for (let ci = 0; ci < chars.length; ci++) {
              const cw = tctx.measureText(chars[ci]).width;
              tctx.fillStyle =
                ci === hotChar || (ar.onBeat && ci === (hotChar + 1) % chars.length)
                  ? '#FFFFFF'
                  : '#4A4A4A';
              tctx.globalAlpha = uSlide;
              tctx.fillText(chars[ci], cxChar, slideDy);
              cxChar += cw;
            }
          } else {
            if (uSlide < 0.85) {
              tctx.save();
              tctx.globalAlpha = 0.28 * uSlide;
              tctx.fillStyle = fillHex;
              tctx.textAlign = 'center';
              tctx.fillText(item.disp, wxCenter, slideDy + 7 * S);
              tctx.restore();
            }
            tctx.save();
            tctx.globalAlpha = edClamp(uSlide * 1.35, 0, 1);
            tctx.fillStyle = fillHex;
            tctx.textAlign = 'center';
            tctx.fillText(item.disp, wxCenter, slideDy);
            tctx.restore();
          }

          xCur += isRtl ? -(item.width + gapW) : item.width + gapW;
        }
        tctx.restore();
      }
      tctx.restore();

      if (isBreakdown) {
        const cueU = edClamp((t - activeCue.start) / Math.max(0.25, activeCue.end - activeCue.start), 0, 1);
        const erodeAmt = edClamp(Math.pow(cueU, 1.45) * 0.72 + beatPulse * 0.26, 0, 0.92);
        applyVoidPolygonalStencilErosion(
          tctx,
          anchorX,
          H * 0.5,
          totalSpanW,
          capH * 1.4,
          erodeAmt,
          activeIdx * 23 + Math.floor(t * 8),
          S
        );
        if (!isBluePunctuationCue) activePhase = 'Fractured Stencil Erosion -> 3D Shatter';
      }
    }

    // 5. Outro Signature -> Full 3D Polygonal Voronoi Shatter into Absolute Void
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const isRtl = hasArabicText(sigText);
      const disp = isRtl ? sigText : sigText.toUpperCase();
      const fontPx = Math.round(96 * S);
      if (uOut < 0.46) {
        tctx.save();
        tctx.font = isRtl
          ? `800 ${fontPx}px "EdArabicCondBold", "Cairo", sans-serif`
          : `900 ${fontPx}px "EdUltraCondBlack", sans-serif`;
        tctx.fillStyle = '#FFFFFF';
        tctx.textAlign = 'center';
        tctx.textBaseline = 'middle';
        tctx.fillText(disp, W * 0.5, H * 0.5);
        const er = edClamp(uOut / 0.46, 0, 1) * 0.68;
        applyVoidPolygonalStencilErosion(tctx, W * 0.5, H * 0.5, W * 0.48, 100 * S, er, 777, S);
        tctx.restore();
      } else {
        const dtShatter = (uOut - 0.46) * Math.max(1.2, fOut);
        drawVoidShatter3DExplosion(ctx, W, H, W * 0.5, H * 0.5, W * 0.48, 100 * S, dtShatter, 777, 0, S, runtimeCache);
      }
      activePhase = `Outro • 3D Polygonal Void Shatter (${Math.round(uOut * 100)}%)`;
      activeWordHud = disp;
    }

    ctx.drawImage(textCv, 0, 0);

    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin ? Math.min(0.35, cfg.fade.fadeInSec * 0.3) : Math.min(0.85, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    runtimeCache.set('last:activePhase', `${activePhase} • Industrial Void Shatter`);
    runtimeCache.set('last:activeWord', activeWordHud);
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('void_shatter:')) runtimeCache.delete(k);
    }
  },
};
