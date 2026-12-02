import type { StyleRenderContext, StyleRendererPlugin, TimedLine } from '../../types/editorial.types';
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
import { getOrganicLensWebGL, type OrganicLensParams } from '../../engine/shaders/organicLensWebGL';

function findActiveInterrupt(lines: TimedLine[], t: number): TimedLine | null {
  for (let i = 0; i < lines.length; i++) {
    const c = lines[i];
    if (c.mode === 'interrupt' && t >= c.start && t <= c.end) {
      return c;
    }
  }
  return null;
}

export const organicStylePlugin: StyleRendererPlugin = {
  id: 'organic',
  name: 'Liquid Glass (Organic Lens)',
  arabicLabel: 'عدسة زجاج عضوية سائلة',
  category: 'glass',
  usesWebGL: true,
  render(params: StyleRenderContext) {
    const { ctx, width: W, height: H, timeSec: t, durationSec, config: cfg, lines, runtimeCache } =
      params;
    const S = H / 1080.0;

    const { sm } = renderEditorialSplitScreenBase(ctx, W, H, params);
    let activePhase = sm.phaseLabel;
    let activeWord = '—';

    if (sm.lyricAlpha > 0.005 && lines.length) {
      const halfW = Math.max(4, Math.round(W * 0.5));
      const ss = 2;
      const ocv = getOrCreateCanvas(runtimeCache, 'organic:textCv', halfW * ss, H * ss);
      const octx = ocv.getContext('2d');

      if (octx) {
        octx.setTransform(ss, 0, 0, ss, 0, 0);
        octx.clearRect(0, 0, halfW, H);

        const activeInterrupt = findActiveInterrupt(lines, t);
        const effectiveFs = cfg.typography.fontSizePx * (cfg.typography.fontSizeScale || 1.0);
        const radiusScale = (cfg.liquidGlass.radius || 0.48) / 0.48;

        let lensParams: OrganicLensParams = {
          active: 0.0,
          lensCenterX: 0.5,
          lensCenterY: 0.5,
          lensRadiusX: 0.14,
          lensRadiusY: 0.06,
          envelope: 0.0,
          isInterrupt: 0.0,
          time: t,
        };

        if (activeInterrupt) {
          activePhase = '⚡ HARD CUT INTERRUPT (1.6x)';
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
          const envInt = Math.sin(pInt * Math.PI);
          activeWord = `${disp} (${Math.round(pInt * 100)}% • Organic Lens)`;

          const sp = getWordSprite2x(disp, intRtl, intFs, cfg, runtimeCache, intCc);
          const maxColW = halfW * 0.84;
          const fitScale = sp.tw > maxColW ? maxColW / sp.tw : 1.0;
          const dw = sp.w1 * fitScale;
          const dh = sp.h1 * fitScale;
          const cx = halfW * 0.5;
          const cy = H * 0.5;
          let spanW = sp.tw * fitScale;

          octx.save();
          octx.globalAlpha = 1.0;
          octx.drawImage(sp.canvas, cx - dw * 0.5, cy - dh * 0.5, dw, dh);

          if (marker) {
            octx.font = edFontCss(false, Math.max(14, intFs * 0.42), cfg);
            octx.fillStyle = cfg.typography.textColor;
            octx.globalAlpha = 0.62;
            const mW = edMeasureWordWidth(octx, marker, false, intFs * 0.08);
            const gap = intFs * 0.45;
            if (sp.tw * fitScale + 2 * (mW + gap) <= maxColW) {
              spanW = sp.tw * fitScale + 2 * (mW + gap);
              edDrawWordText(
                octx,
                marker,
                cx - sp.tw * fitScale * 0.5 - gap - mW * 0.5,
                cy + intFs * 0.05,
                false,
                intFs * 0.08
              );
              edDrawWordText(
                octx,
                marker,
                cx + sp.tw * fitScale * 0.5 + gap + mW * 0.5,
                cy + intFs * 0.05,
                false,
                intFs * 0.08
              );
            } else {
              edDrawWordText(octx, marker, cx, cy - intFs * 0.92, false, intFs * 0.12);
              edDrawWordText(octx, marker, cx, cy + intFs * 0.98, false, intFs * 0.12);
            }
          }
          octx.restore();

          const startX = cx - spanW * 0.5;
          const sweepP = intRtl ? 0.8 - 0.6 * pInt : 0.2 + 0.6 * pInt;
          lensParams = {
            active: cfg.liquidGlass.enabled ? 1.0 : 0.0,
            lensCenterX: (startX + spanW * sweepP) / halfW,
            lensCenterY: 0.5,
            lensRadiusX: ((spanW * 0.34) / halfW) * radiusScale,
            lensRadiusY: ((intFs * 1.45) / H) * radiusScale,
            envelope: envInt,
            isInterrupt: 1.0,
            time: t,
          };
        } else {
          const layout = computeRollLayout(W, H, lines, cfg, runtimeCache);
          const scrollY = getScrollYAt(t, durationSec, layout, cfg, runtimeCache);
          const fs = layout.fs;
          const opScale = (cfg.typography.dimWordOpacity || 0.35) / 0.35;
          let bestEnv = -1.0;

          for (const L of layout.rollLines) {
            const isLineActive = t >= L.start - 0.05 && t <= L.end + 0.15;
            for (const w of L.words) {
              const sy = H * 0.5 + (w.docY - scrollY);
              if (sy < -fs * 2.5 || sy > H + fs * 2.5) continue;
              const isSpoken = t >= w.start && t <= w.end;
              const isPast = t > w.end;
              if (isSpoken) {
                const p = edClamp((t - w.start) / Math.max(0.04, w.end - w.start), 0, 1);
                const env = Math.sin(p * Math.PI);
                activeWord = `${w.disp} (${Math.round(p * 100)}% • Organic Lens)`;
                const sp = getWordSprite2x(w.disp, w.isRtl, fs, cfg, runtimeCache, w.char_colors);
                const s = cfg.liquidGlass.enabled ? 1.0 + 0.055 * env : 1.0;
                const dw = sp.w1 * s;
                const dh = sp.h1 * s;
                octx.save();
                octx.globalAlpha = 1.0;
                octx.drawImage(sp.canvas, w.xCenter - dw * 0.5, sy - dh * 0.5, dw, dh);
                octx.restore();

                if (env >= bestEnv) {
                  bestEnv = env;
                  const sweepP = w.isRtl ? 0.85 - 0.7 * p : 0.15 + 0.7 * p;
                  const wordLeft = w.xCenter - w.width * 0.5;
                  lensParams = {
                    active: cfg.liquidGlass.enabled ? 1.0 : 0.0,
                    lensCenterX: (wordLeft + w.width * sweepP) / halfW,
                    lensCenterY: sy / H,
                    lensRadiusX: (Math.max(w.width * 0.62, fs * 1.8) / halfW) * radiusScale,
                    lensRadiusY: ((fs * 1.35) / H) * radiusScale,
                    envelope: env,
                    isInterrupt: 0.0,
                    time: t,
                  };
                }
              } else {
                const wordAlpha = isLineActive
                  ? isPast
                    ? edClamp(0.62 * opScale, 0.1, 0.95)
                    : edClamp(0.42 * opScale, 0.08, 0.92)
                  : edClamp(0.28 * opScale, 0.05, 0.9);
                octx.save();
                octx.globalAlpha = wordAlpha;
                drawWordOrColoredSprite(
                  octx,
                  w.disp,
                  w.xCenter,
                  sy,
                  w.isRtl,
                  fs,
                  cfg,
                  runtimeCache,
                  w.char_colors
                );
                octx.restore();
              }
            }
          }
        }

        const organicGl = getOrganicLensWebGL(runtimeCache);
        const glOut = organicGl.renderViewport(ocv, lensParams, cfg);
        ctx.save();
        ctx.globalAlpha = sm.lyricAlpha;
        ctx.drawImage(glOut, 0, 0, halfW, H);
        ctx.restore();
      }
    }

    return { activePhaseLabel: activePhase, activeWord };
  },
};
