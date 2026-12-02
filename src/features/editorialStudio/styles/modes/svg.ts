import type {
  EditorialStudioConfig,
  StyleRenderContext,
  StyleRendererPlugin,
  TimedLine,
} from '../../types/editorial.types';
import { getInterruptCharColors, hasArabicText } from '../../utils/colorStudio';
import {
  computeRollLayout,
  drawWordOrColoredSprite,
  edClamp,
  edDrawWordText,
  edFontCss,
  edFormatWordText,
  edMeasureWordWidth,
  getOrCreateCanvas,
  getScrollYAt,
  getWordSprite2x,
  renderEditorialSplitScreenBase,
} from '../../engine/compositor2D';

function findActiveInterrupt(lines: TimedLine[], t: number): TimedLine | null {
  for (let i = 0; i < lines.length; i++) {
    const c = lines[i];
    if (c.mode === 'interrupt' && t >= c.start && t <= c.end) {
      return c;
    }
  }
  return null;
}

/**
 * Pure Canvas 2D turbulent displacement pass that matches SVG feTurbulence + feDisplacementMap
 * so Live Preview and MP4/WebM Export produce identical pixels without DOM foreignObject tainting.
 */
function drawTurbulentDisplacedWord(
  targetCtx: CanvasRenderingContext2D,
  sprite2x: HTMLCanvasElement,
  cx: number,
  cy: number,
  dw: number,
  dh: number,
  p: number,
  t: number,
  cfg: EditorialStudioConfig,
  runtimeCache: Map<string, unknown>
): void {
  const lg = cfg.liquidGlass;
  const env = Math.sin(edClamp(p, 0, 1) * Math.PI);
  if (!lg.enabled || env <= 0.01) {
    targetCtx.drawImage(sprite2x, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
    return;
  }

  const w = Math.max(8, Math.round(dw));
  const h = Math.max(8, Math.round(dh));
  const scratch = getOrCreateCanvas(runtimeCache, 'svg:turbScratch', w, h);
  const sctx = scratch.getContext('2d');
  if (!sctx) {
    targetCtx.drawImage(sprite2x, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
    return;
  }
  sctx.clearRect(0, 0, w, h);

  const flow = t * Math.max(0.2, lg.flowSpeed || 1.0);
  const dispScale = Math.min(18, (lg.bulge * 26 + lg.noiseAmp * 45) * env);
  const bandH = Math.max(1, Math.round(h / 42));
  const srcW = sprite2x.width;
  const srcH = sprite2x.height;

  // Multi-octave turbulent scanline wave (feTurbulence-like organic liquid wobble)
  for (let y = 0; y < h; y += bandH) {
    const yn = y / Math.max(1, h);
    const wave =
      Math.sin(yn * 18.0 + flow * 4.2) * 0.55 +
      Math.sin(yn * 37.0 - flow * 2.9 + 1.3) * 0.3 +
      Math.cos(yn * 9.5 + flow * 1.8) * 0.15;
    const dx = wave * dispScale;
    const dy = Math.sin(yn * 12.0 + flow * 3.1) * dispScale * 0.22;
    const sy = Math.floor(yn * srcH);
    const sh = Math.max(1, Math.ceil((bandH / Math.max(1, h)) * srcH));
    sctx.drawImage(sprite2x, 0, sy, srcW, sh, dx, y + dy, w, bandH + 0.5);
  }

  const scaleBoost = 1.0 + 0.045 * env * (lg.bulge / 0.18);
  const outW = dw * scaleBoost;
  const outH = dh * scaleBoost;
  const x0 = cx - outW * 0.5;
  const y0 = cy - outH * 0.5;

  // Subtle chromatic dispersion edge
  const caPx = Math.min(5, lg.chromaticAberration * 700 * env);
  targetCtx.save();
  if (caPx > 0.35) {
    targetCtx.globalAlpha = 0.24 * env;
    targetCtx.drawImage(scratch, x0 - caPx, y0, outW, outH);
    targetCtx.drawImage(scratch, x0 + caPx, y0, outW, outH);
  }
  targetCtx.globalAlpha = 1.0;
  if (lg.specularIntensity > 0.02) {
    targetCtx.shadowColor = `rgba(255, 250, 242, ${(0.38 * env * (lg.specularIntensity / 0.15)).toFixed(3)})`;
    targetCtx.shadowBlur = Math.max(4, dh * 0.16 * env);
  }
  targetCtx.drawImage(scratch, x0, y0, outW, outH);
  targetCtx.restore();
}

export const svgStylePlugin: StyleRendererPlugin = {
  id: 'svg',
  name: 'SVG Filter DOM',
  arabicLabel: 'تموج SVG Turbulence',
  category: 'glass',
  usesWebGL: false,
  render(params: StyleRenderContext) {
    const { ctx, width: W, height: H, timeSec: t, durationSec, config: cfg, lines, runtimeCache } =
      params;
    const S = H / 1080.0;

    const { sm } = renderEditorialSplitScreenBase(ctx, W, H, params);
    let activePhase = sm.phaseLabel;
    let activeWord = '—';

    if (sm.lyricAlpha > 0.005 && lines.length) {
      const halfW = Math.max(4, Math.round(W * 0.5));
      const lyricCv = getOrCreateCanvas(runtimeCache, 'svg:lyricCv', halfW, H);
      const lctx = lyricCv.getContext('2d');
      if (lctx) {
        lctx.clearRect(0, 0, halfW, H);
        const activeInterrupt = findActiveInterrupt(lines, t);
        const effectiveFs = cfg.typography.fontSizePx * (cfg.typography.fontSizeScale || 1.0);

        if (activeInterrupt) {
          activePhase = '⚡ HARD CUT INTERRUPT (SVG Turbulence)';
          const intRtl = hasArabicText(activeInterrupt.text);
          const intFs = effectiveFs * S * (cfg.typography.interruptScale || 1.6);
          const disp = edFormatWordText(activeInterrupt.text, intRtl, cfg);
          const intCc = getInterruptCharColors(activeInterrupt, disp, cfg.typography.textColor);
          const marker = String(cfg.typography.interruptMarker || '*******').trim();
          const pInt = edClamp(
            (t - activeInterrupt.start) / Math.max(0.05, activeInterrupt.end - activeInterrupt.start),
            0,
            1
          );
          activeWord = `${disp} (${Math.round(pInt * 100)}% • SVG)`;

          const sp = getWordSprite2x(disp, intRtl, intFs, cfg, runtimeCache, intCc);
          const maxColW = halfW * 0.84;
          const fitScale = sp.tw > maxColW ? maxColW / sp.tw : 1.0;
          const dw = sp.w1 * fitScale;
          const dh = sp.h1 * fitScale;
          const cx = halfW * 0.5;
          const cy = H * 0.5;

          lctx.save();
          lctx.globalAlpha = 1.0;
          drawTurbulentDisplacedWord(lctx, sp.canvas, cx, cy, dw, dh, pInt, t, cfg, runtimeCache);

          if (marker) {
            lctx.font = edFontCss(false, Math.max(14, intFs * 0.42), cfg);
            lctx.fillStyle = cfg.typography.textColor;
            lctx.globalAlpha = 0.62;
            const mW = edMeasureWordWidth(lctx, marker, false, intFs * 0.08);
            const gap = intFs * 0.45;
            if (sp.tw * fitScale + 2 * (mW + gap) <= maxColW) {
              edDrawWordText(
                lctx,
                marker,
                cx - sp.tw * fitScale * 0.5 - gap - mW * 0.5,
                cy + intFs * 0.05,
                false,
                intFs * 0.08
              );
              edDrawWordText(
                lctx,
                marker,
                cx + sp.tw * fitScale * 0.5 + gap + mW * 0.5,
                cy + intFs * 0.05,
                false,
                intFs * 0.08
              );
            } else {
              edDrawWordText(lctx, marker, cx, cy - intFs * 0.92, false, intFs * 0.12);
              edDrawWordText(lctx, marker, cx, cy + intFs * 0.98, false, intFs * 0.12);
            }
          }
          lctx.restore();
        } else {
          const layout = computeRollLayout(W, H, lines, cfg, runtimeCache);
          const scrollY = getScrollYAt(t, durationSec, layout, cfg, runtimeCache);
          const fs = layout.fs;

          for (const L of layout.rollLines) {
            for (const w of L.words) {
              const sy = H * 0.5 + (w.docY - scrollY);
              if (sy < -fs * 2.5 || sy > H + fs * 2.5) continue;
              const isActive = t >= w.start && t <= w.end;
              if (isActive) {
                const p = edClamp((t - w.start) / Math.max(0.04, w.end - w.start), 0, 1);
                activeWord = `${w.disp} (${Math.round(p * 100)}% • SVG)`;
                const sp = getWordSprite2x(w.disp, w.isRtl, fs, cfg, runtimeCache, w.char_colors);
                lctx.save();
                lctx.globalAlpha = 1.0;
                drawTurbulentDisplacedWord(
                  lctx,
                  sp.canvas,
                  w.xCenter,
                  sy,
                  sp.w1,
                  sp.h1,
                  p,
                  t,
                  cfg,
                  runtimeCache
                );
                lctx.restore();
              } else {
                lctx.save();
                lctx.globalAlpha = cfg.typography.dimWordOpacity;
                drawWordOrColoredSprite(
                  lctx,
                  w.disp,
                  w.xCenter,
                  sy,
                  w.isRtl,
                  fs,
                  cfg,
                  runtimeCache,
                  w.char_colors
                );
                lctx.restore();
              }
            }
          }

          lctx.save();
          lctx.globalCompositeOperation = 'destination-in';
          const mg = lctx.createLinearGradient(0, 0, 0, H);
          mg.addColorStop(0.0, 'rgba(0,0,0,0)');
          mg.addColorStop(0.18, 'rgba(0,0,0,1)');
          mg.addColorStop(0.82, 'rgba(0,0,0,1)');
          mg.addColorStop(1.0, 'rgba(0,0,0,0)');
          lctx.fillStyle = mg;
          lctx.fillRect(0, 0, halfW, H);
          lctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = sm.lyricAlpha;
        ctx.drawImage(lyricCv, 0, 0, halfW, H);
        ctx.restore();
      }
    }

    return { activePhaseLabel: activePhase, activeWord };
  },
};
