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
import { getLiquidGlassWebGL } from '../../engine/shaders/liquidGlassWebGL';

function findActiveInterrupt(lines: TimedLine[], t: number): TimedLine | null {
  for (let i = 0; i < lines.length; i++) {
    const c = lines[i];
    if (c.mode === 'interrupt' && t >= c.start && t <= c.end) {
      return c;
    }
  }
  return null;
}

export const webglStylePlugin: StyleRendererPlugin = {
  id: 'webgl',
  name: 'WebGL GLSL 2x',
  arabicLabel: 'الزجاج السائل WebGL 2x',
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
      const lyricCv = getOrCreateCanvas(runtimeCache, 'webgl:lyricCv', halfW, H);
      const lctx = lyricCv.getContext('2d');
      if (lctx) {
        lctx.clearRect(0, 0, halfW, H);
        const activeInterrupt = findActiveInterrupt(lines, t);
        const liquidGl = getLiquidGlassWebGL(runtimeCache);
        const effectiveFs = cfg.typography.fontSizePx * (cfg.typography.fontSizeScale || 1.0);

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
          activeWord = `${disp} (${Math.round(pInt * 100)}% • INTERRUPT)`;

          const sp = getWordSprite2x(disp, intRtl, intFs, cfg, runtimeCache, intCc);
          let drawn: HTMLCanvasElement = sp.canvas;
          if (cfg.liquidGlass.enabled) {
            drawn = liquidGl.renderWord(sp.canvas, pInt, t, intRtl, cfg);
          }
          const maxColW = halfW * 0.84;
          const fitScale = sp.tw > maxColW ? maxColW / sp.tw : 1.0;
          const dw = sp.w1 * fitScale;
          const dh = sp.h1 * fitScale;
          const cx = halfW * 0.5;
          const cy = H * 0.5;

          lctx.save();
          lctx.globalAlpha = 1.0;
          lctx.drawImage(drawn, cx - dw * 0.5, cy - dh * 0.5, dw, dh);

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
                activeWord = `${w.disp} (${Math.round(p * 100)}%)`;
                const sp = getWordSprite2x(w.disp, w.isRtl, fs, cfg, runtimeCache, w.char_colors);
                const drawn = cfg.liquidGlass.enabled
                  ? liquidGl.renderWord(sp.canvas, p, t, w.isRtl, cfg)
                  : sp.canvas;
                lctx.save();
                lctx.globalAlpha = 1.0;
                lctx.drawImage(drawn, w.xCenter - sp.w1 * 0.5, sy - sp.h1 * 0.5, sp.w1, sp.h1);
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

          // Vertical Alpha Gradient Mask: 0%->18% (0->1), 18%->82% (1), 82%->100% (1->0)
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
