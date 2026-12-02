import type { StyleRenderContext, StyleRendererPlugin, TimedLine } from '../../types/editorial.types';
import { getInterruptCharColors, hasArabicText } from '../../utils/colorStudio';
import {
  computeRollLayout,
  drawWordOrColoredSprite,
  edClamp,
  edDrawWordText,
  edFontCss,
  edFormatWordText,
  edLerp,
  edMeasureWordWidth,
  edSmoothstep,
  getOrCreateCanvas,
  getScrollYAt,
  getWordSprite2x,
  renderEditorialSplitScreenBase,
} from '../../engine/compositor2D';
import {
  getCrystalMeniscusWebGL,
  type CrystalMeniscusParams,
} from '../../engine/shaders/crystalMeniscusWebGL';

function findActiveInterrupt(lines: TimedLine[], t: number): TimedLine | null {
  for (let i = 0; i < lines.length; i++) {
    const c = lines[i];
    if (c.mode === 'interrupt' && t >= c.start && t <= c.end) {
      return c;
    }
  }
  return null;
}

interface CrystalWordBox {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  leftU: number;
  rightU: number;
  start: number;
  end: number;
  isRtl: boolean;
  disp: string;
}

export const crystalStylePlugin: StyleRendererPlugin = {
  id: 'crystal',
  name: 'Crystal Meniscus (Drop)',
  arabicLabel: 'قطرة الكريستال السائل',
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
      const ccv = getOrCreateCanvas(runtimeCache, 'crystal:textCv', halfW * ss, H * ss);
      const cctx = ccv.getContext('2d');

      if (cctx) {
        cctx.setTransform(ss, 0, 0, ss, 0, 0);
        cctx.clearRect(0, 0, halfW, H);

        const activeInterrupt = findActiveInterrupt(lines, t);
        const effectiveFs = cfg.typography.fontSizePx * (cfg.typography.fontSizeScale || 1.0);
        const radiusScale = (cfg.liquidGlass.radius || 0.48) / 0.48;

        let crystalParams: CrystalMeniscusParams = {
          envelope: 0.0,
          lensCX: 0.5,
          lensCY: 0.5,
          lensHW: 0.14,
          lensHH: 0.05,
          sweepX: 0.5,
          sweepY: 0.5,
          wordProgress: 0.0,
          isInterrupt: 0.0,
          velStretch: 0.0,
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
            (t - activeInterrupt.start) / Math.max(0.01, activeInterrupt.end - activeInterrupt.start),
            0,
            1
          );
          const inEnv = edSmoothstep(activeInterrupt.start, activeInterrupt.start + 0.09, t);
          const outEnv = 1.0 - edSmoothstep(activeInterrupt.end - 0.1, activeInterrupt.end, t);
          const envInt = inEnv * outEnv;
          activeWord = `${disp} (${Math.round(pInt * 100)}% • Crystal Meniscus)`;

          const sp = getWordSprite2x(disp, intRtl, intFs, cfg, runtimeCache, intCc);
          const maxColW = halfW * 0.84;
          const fitScale = sp.tw > maxColW ? maxColW / sp.tw : 1.0;
          const dw = sp.w1 * fitScale;
          const dh = sp.h1 * fitScale;
          const cx = halfW * 0.5;
          const cy = H * 0.5;
          let spanW = sp.tw * fitScale;

          cctx.save();
          cctx.globalAlpha = 1.0;
          cctx.drawImage(sp.canvas, cx - dw * 0.5, cy - dh * 0.5, dw, dh);

          if (marker) {
            cctx.font = edFontCss(false, Math.max(14, intFs * 0.42), cfg);
            cctx.fillStyle = cfg.typography.textColor;
            cctx.globalAlpha = 0.62;
            const mW = edMeasureWordWidth(cctx, marker, false, intFs * 0.08);
            const gap = intFs * 0.45;
            if (sp.tw * fitScale + 2 * (mW + gap) <= maxColW) {
              spanW = sp.tw * fitScale + 2 * (mW + gap);
              edDrawWordText(
                cctx,
                marker,
                cx - sp.tw * fitScale * 0.5 - gap - mW * 0.5,
                cy + intFs * 0.05,
                false,
                intFs * 0.08
              );
              edDrawWordText(
                cctx,
                marker,
                cx + sp.tw * fitScale * 0.5 + gap + mW * 0.5,
                cy + intFs * 0.05,
                false,
                intFs * 0.08
              );
            } else {
              edDrawWordText(cctx, marker, cx, cy - intFs * 0.92, false, intFs * 0.12);
              edDrawWordText(cctx, marker, cx, cy + intFs * 0.98, false, intFs * 0.12);
            }
          }
          cctx.restore();

          const startX = cx - spanW * 0.5;
          const sweepP = intRtl ? 0.88 - 0.76 * pInt : 0.12 + 0.76 * pInt;
          crystalParams = {
            envelope: cfg.liquidGlass.enabled ? envInt : 0.0,
            lensCX: 0.5,
            lensCY: 0.5,
            lensHW: Math.min(0.47, ((spanW * 0.5 + intFs * 0.85 * fitScale) / halfW) * radiusScale),
            lensHH: ((intFs * 1.25 * fitScale) / H) * radiusScale,
            sweepX: (startX + spanW * sweepP) / halfW,
            sweepY: 0.5,
            wordProgress: pInt,
            isInterrupt: 1.0,
            velStretch: Math.sin(pInt * Math.PI) * 0.5,
            time: t,
          };
        } else {
          const layout = computeRollLayout(W, H, lines, cfg, runtimeCache);
          const scrollY = getScrollYAt(t, durationSec, layout, cfg, runtimeCache);
          const fs = layout.fs;
          const opScale = (cfg.typography.dimWordOpacity || 0.35) / 0.35;
          let activeLineBoxes: CrystalWordBox[] | null = null;

          for (const L of layout.rollLines) {
            const isLineInWindow = t >= L.start - 0.15 && t <= L.end + 0.22;
            const boxes: CrystalWordBox[] = [];

            for (const w of L.words) {
              const sy = H * 0.5 + (w.docY - scrollY);
              if (sy < -fs * 2.5 || sy > H + fs * 2.5) continue;

              boxes.push({
                cx: w.xCenter / halfW,
                cy: sy / H,
                hw: ((w.width * 0.5 + fs * 0.9) / halfW) * radiusScale,
                hh: ((fs * 1.12) / H) * radiusScale,
                leftU: (w.xCenter - w.width * 0.5) / halfW,
                rightU: (w.xCenter + w.width * 0.5) / halfW,
                start: w.start,
                end: w.end,
                isRtl: w.isRtl,
                disp: w.disp,
              });

              const spokenIn = edSmoothstep(w.start - 0.05, w.start + 0.06, t);
              const spokenOut = 1.0 - edSmoothstep(w.end - 0.04, w.end + 0.1, t);
              const spokenWeight = spokenIn * spokenOut;
              const isPast = t > w.end;

              const baseAlpha = isLineInWindow
                ? isPast
                  ? edClamp(0.62 * opScale, 0.1, 0.95)
                  : edClamp(0.4 * opScale, 0.08, 0.92)
                : edClamp(0.26 * opScale, 0.05, 0.9);
              const finalAlpha = edLerp(baseAlpha, 1.0, spokenWeight);

              cctx.save();
              cctx.globalAlpha = finalAlpha;
              drawWordOrColoredSprite(
                cctx,
                w.disp,
                w.xCenter,
                sy,
                w.isRtl,
                fs,
                cfg,
                runtimeCache,
                w.char_colors
              );
              cctx.restore();
            }

            if (isLineInWindow && boxes.length > 0) {
              activeLineBoxes = boxes;
            }
          }

          if (activeLineBoxes && activeLineBoxes.length > 0) {
            activeLineBoxes.sort((a, b) => a.start - b.start);
            const firstW = activeLineBoxes[0];
            const lastW = activeLineBoxes[activeLineBoxes.length - 1];

            const lineIn = edSmoothstep(firstW.start - 0.12, firstW.start + 0.08, t);
            const lineOut = 1.0 - edSmoothstep(lastW.end - 0.05, lastW.end + 0.18, t);
            const env = lineIn * lineOut;

            let currIdx = 0;
            for (let k = 0; k < activeLineBoxes.length; k++) {
              if (t >= activeLineBoxes[k].start - 0.04) currIdx = k;
            }
            const curr = activeLineBoxes[currIdx];
            const prev = currIdx > 0 ? activeLineBoxes[currIdx - 1] : null;

            let glideU = 1.0;
            if (prev && curr.start - prev.end < 0.45) {
              const glideStart = Math.max(
                prev.start + (prev.end - prev.start) * 0.62,
                curr.start - 0.05
              );
              const glideEnd = Math.min(curr.end, curr.start + 0.13);
              const uG = edClamp((t - glideStart) / Math.max(glideEnd - glideStart, 0.01), 0, 1);
              glideU = uG < 0.5 ? 4 * uG * uG * uG : 1 - Math.pow(-2 * uG + 2, 3) / 2;
            }

            const stretchCurve = Math.sin(glideU * Math.PI);
            const velStretch = prev ? stretchCurve : 0.0;
            let lensCX = curr.cx;
            let lensCY = curr.cy;
            let lensHW = curr.hw;
            let lensHH = curr.hh;
            if (prev && glideU < 1.0) {
              lensCX = edLerp(prev.cx, curr.cx, glideU);
              lensCY = edLerp(prev.cy, curr.cy, glideU);
              lensHW = edLerp(prev.hw, curr.hw, glideU) + stretchCurve * Math.abs(curr.cx - prev.cx) * 0.2;
              lensHH = edLerp(prev.hh, curr.hh, glideU) * (1.0 - 0.08 * stretchCurve);
            }

            const wordProgress = edClamp(
              (t - curr.start) / Math.max(curr.end - curr.start, 0.01),
              0,
              1
            );
            const sweepX = curr.isRtl
              ? edLerp(curr.rightU, curr.leftU, wordProgress)
              : edLerp(curr.leftU, curr.rightU, wordProgress);
            const sweepY = lensCY;

            activeWord = `${curr.disp} (${Math.round(wordProgress * 100)}% • Crystal)`;
            crystalParams = {
              envelope: cfg.liquidGlass.enabled ? env : 0.0,
              lensCX,
              lensCY,
              lensHW,
              lensHH,
              sweepX,
              sweepY,
              wordProgress,
              isInterrupt: 0.0,
              velStretch,
              time: t,
            };
          }
        }

        const crystalGl = getCrystalMeniscusWebGL(runtimeCache);
        const glOut = crystalGl.renderViewport(ccv, crystalParams, cfg);
        ctx.save();
        ctx.globalAlpha = sm.lyricAlpha;
        ctx.drawImage(glOut, 0, 0, halfW, H);
        ctx.restore();
      }
    }

    return { activePhaseLabel: activePhase, activeWord };
  },
};
