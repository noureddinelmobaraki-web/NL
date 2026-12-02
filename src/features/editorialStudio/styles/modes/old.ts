import type {
  StyleRenderContext,
  StyleRendererPlugin,
  TimedLine,
  WordTiming,
} from '../../types/editorial.types';
import {
  computeCharXBounds,
  hasArabicText,
  sanitizeCharColors,
} from '../../utils/colorStudio';
import { buildUniformWords } from '../../utils/subtitleParser';
import {
  computeStyleIntroWindow,
  drawStyleFullBackground,
  edClamp,
  edMeasureWordWidth,
  getOrCreateCanvas,
  splitWordsBalanced,
} from '../../engine/compositor2D';

const OLD_CRIMSON = '#E52D3D';

interface OldPlacedWord {
  disp: string;
  isRtl: boolean;
  start: number;
  end: number;
  fadeDur: number;
  char_colors: Array<string | null> | null;
  xLeft: number;
  baselineY: number;
  fontSize: number;
}

interface OldBlock {
  start: number;
  end: number;
  exitDur: number;
  lineCount: number;
  words: OldPlacedWord[];
}

interface OldLayout {
  key: string;
  blocks: OldBlock[];
}

function getMeasureCtx(runtimeCache: Map<string, unknown>): CanvasRenderingContext2D {
  const cv = getOrCreateCanvas(runtimeCache, 'old:measureCv', 64, 64);
  return cv.getContext('2d')!;
}

function oldFont(isRtl: boolean, fontSize: number): string {
  return isRtl
    ? `400 ${fontSize.toFixed(2)}px "EdArefRuqaa", "Aref Ruqaa", "Amiri", serif`
    : `400 ${fontSize.toFixed(2)}px "EdDawning", "Dawning of a New Day", "Playfair Display", cursive`;
}

function formatOldPhraseWords(
  words: Array<{ text?: string; word?: string }>,
  isRtl: boolean
): string[] {
  if (isRtl) return words.map((w) => String(w.text ?? w.word ?? '').trim());
  const joined = words.map((w) => String(w.text ?? w.word ?? '').trim()).join(' ');
  const letters = joined.replace(/[^A-Za-z]/g, '');
  const isAllCaps =
    letters.length >= 2 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  if (!isAllCaps) return words.map((w) => String(w.text ?? w.word ?? '').trim());
  return words.map((w, idx) => {
    let s = String(w.text ?? w.word ?? '')
      .trim()
      .toLowerCase();
    if (/^i($|['’](m|ll|ve|d)\b)/i.test(s)) {
      s = 'I' + s.slice(1);
    } else if (idx === 0 && s.length > 0) {
      s = s.replace(/^([^a-z]*)([a-z])/, (_, pre: string, ch: string) => pre + ch.toUpperCase());
    }
    return s;
  });
}

function drawOldFlatWord(
  ctx: CanvasRenderingContext2D,
  disp: string,
  isRtl: boolean,
  xLeft: number,
  baselineY: number,
  fontSize: number,
  charColors: Array<string | null> | null
): void {
  ctx.save();
  ctx.font = oldFont(isRtl, fontSize);
  ctx.textBaseline = 'alphabetic';
  const normCc = sanitizeCharColors(charColors, disp.length, '');
  if (!normCc || !normCc.some(Boolean)) {
    ctx.fillStyle = OLD_CRIMSON;
    ctx.textAlign = 'left';
    if (isRtl) {
      ctx.direction = 'rtl';
      const w = edMeasureWordWidth(ctx, disp, true, 0);
      ctx.textAlign = 'right';
      ctx.fillText(disp, xLeft + w, baselineY);
    } else {
      ctx.fillText(disp, xLeft, baselineY);
    }
    ctx.restore();
    return;
  }
  const eff = normCc.map((c) => c || OLD_CRIMSON);
  if (isRtl) {
    const w = Math.max(8, edMeasureWordWidth(ctx, disp, true, 0));
    const cum = computeCharXBounds(ctx, disp, true, w);
    const grad = ctx.createLinearGradient(xLeft + w, 0, xLeft, 0);
    for (let i = 0; i < disp.length; i++) {
      grad.addColorStop(edClamp(cum[i] / w, 0, 1), eff[i]);
      grad.addColorStop(edClamp(cum[i + 1] / w, 0, 1), eff[i]);
    }
    ctx.fillStyle = grad;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillText(disp, xLeft + w, baselineY);
  } else {
    ctx.textAlign = 'left';
    let xc = xLeft;
    for (let i = 0; i < disp.length; i++) {
      ctx.fillStyle = eff[i];
      ctx.fillText(disp[i], xc, baselineY);
      xc += ctx.measureText(disp[i]).width;
    }
  }
  ctx.restore();
}

function computeOldLayout(
  W: number,
  H: number,
  lines: TimedLine[],
  runtimeCache: Map<string, unknown>
): OldLayout {
  const colorSig = lines
    .map((c) => (c.words || []).map((w) => (w.char_colors || []).join(',')).join(';'))
    .join('|');
  const key = `old|${W}x${H}|${lines
    .map((c) => `${c.line_id}:${c.mode}:${c.start}:${c.end}:${c.text}`)
    .join('|')}|${colorSig}`;
  const prev = runtimeCache.get('old:layout') as OldLayout | undefined;
  if (prev && prev.key === key) return prev;

  const mctx = getMeasureCtx(runtimeCache);
  const rawGroups: Array<{
    lines: Array<{ words: WordTiming[]; isRtl: boolean }>;
    start: number;
    end: number;
    isRtl: boolean;
  }> = [];

  let ci = 0;
  while (ci < lines.length) {
    const c1 = lines[ci];
    const w1 =
      c1.words && c1.words.length ? c1.words : buildUniformWords(c1.text, c1.start, c1.end);
    if (!w1.length) {
      ci++;
      continue;
    }
    const rtl1 = hasArabicText(c1.text);

    if (c1.mode !== 'interrupt' && w1.length >= 6) {
      const pair = splitWordsBalanced(w1, 2);
      rawGroups.push({
        lines: pair.map((ln) => ({ words: ln, isRtl: rtl1 })),
        start: Number(c1.start),
        end: Number(c1.end),
        isRtl: rtl1,
      });
      ci++;
      continue;
    }

    if (c1.mode !== 'interrupt' && w1.length <= 5 && ci + 1 < lines.length) {
      const c2 = lines[ci + 1];
      const w2 =
        c2.words && c2.words.length ? c2.words : buildUniformWords(c2.text, c2.start, c2.end);
      const rtl2 = hasArabicText(c2.text);
      const gap = Number(c2.start) - Number(c1.end);
      if (
        w2.length > 0 &&
        c2.mode !== 'interrupt' &&
        w2.length <= 5 &&
        rtl1 === rtl2 &&
        gap <= 2.2
      ) {
        rawGroups.push({
          lines: [
            { words: w1, isRtl: rtl1 },
            { words: w2, isRtl: rtl2 },
          ],
          start: Number(c1.start),
          end: Math.max(Number(c1.end), Number(c2.end)),
          isRtl: rtl1,
        });
        ci += 2;
        continue;
      }
    }

    rawGroups.push({
      lines: [{ words: w1, isRtl: rtl1 }],
      start: Number(c1.start),
      end: Number(c1.end),
      isRtl: rtl1,
    });
    ci++;
  }

  const blocks: OldBlock[] = [];
  const activeLeftSafe = 0.088 * W;
  const activeRightSafe = 0.912 * W;
  const maxAllowedW = 0.78 * W;

  for (let gi = 0; gi < rawGroups.length; gi++) {
    const grp = rawGroups[gi];
    const nextGrp = gi + 1 < rawGroups.length ? rawGroups[gi + 1] : null;
    const gapNext = nextGrp ? Math.max(0.0, nextGrp.start - grp.end) : 1.0;
    const exitDur = Math.min(0.07, Math.max(0.025, gapNext * 0.45));

    let capH = 0.142 * H;
    const fsRatio = grp.isRtl ? 1.18 : 1.15;

    const lineFormatted = grp.lines.map((ln) => ({
      isRtl: ln.isRtl,
      words: ln.words,
      disps: formatOldPhraseWords(ln.words, ln.isRtl),
    }));

    const measureAll = (cH: number) => {
      const fs = cH * fsRatio;
      const spW = fs * (grp.isRtl ? 0.28 : 0.24);
      mctx.font = oldFont(grp.isRtl, fs);
      return lineFormatted.map((lf) => {
        const ws = lf.disps.map((d) =>
          Math.max(6, lf.isRtl ? edMeasureWordWidth(mctx, d, true, 0) : mctx.measureText(d).width)
        );
        const totalW = ws.reduce((a, b) => a + b, 0) + spW * Math.max(0, ws.length - 1);
        return { ws, totalW, spW, fs };
      });
    };

    let meas = measureAll(capH);
    const maxLineW = Math.max(...meas.map((m) => m.totalW), 1);
    if (maxLineW > maxAllowedW) {
      capH *= maxAllowedW / maxLineW;
      meas = measureAll(capH);
    }

    const finalMaxW = Math.max(...meas.map((m) => m.totalW), 1);
    let anchorLeft = 0.26 * W;
    if (!grp.isRtl && anchorLeft + finalMaxW > activeRightSafe) {
      anchorLeft = Math.max(activeLeftSafe, activeRightSafe - finalMaxW);
    }
    let anchorRight = 0.74 * W;
    if (grp.isRtl && anchorRight - finalMaxW < activeLeftSafe) {
      anchorRight = Math.min(activeRightSafe, activeLeftSafe + finalMaxW);
    }

    const baselines = lineFormatted.length >= 2 ? [0.43 * H, 0.64 * H] : [0.54 * H];
    const placedWords: OldPlacedWord[] = [];

    for (let li = 0; li < lineFormatted.length; li++) {
      const lf = lineFormatted[li];
      const lm = meas[li];
      const baseY = baselines[li];
      if (lf.isRtl) {
        const lineRight = anchorRight - (li === 1 ? 0.005 * W : 0);
        let xCur = lineRight;
        for (let wi = 0; wi < lf.words.length; wi++) {
          const wObj = lf.words[wi];
          const ww = lm.ws[wi];
          xCur -= ww;
          const wDur = Math.max(0.08, (wObj.end || grp.end) - (wObj.start || grp.start));
          placedWords.push({
            disp: lf.disps[wi],
            isRtl: true,
            start: Number(wObj.start ?? grp.start),
            end: Number(wObj.end ?? grp.end),
            fadeDur: edClamp(wDur * 0.55, 0.12, 0.24),
            char_colors: wObj.char_colors || null,
            xLeft: xCur,
            baselineY: baseY,
            fontSize: lm.fs,
          });
          xCur -= lm.spW;
        }
      } else {
        let xCur = anchorLeft + (li === 1 ? 0.005 * W : 0);
        for (let wi = 0; wi < lf.words.length; wi++) {
          const wObj = lf.words[wi];
          const ww = lm.ws[wi];
          const wDur = Math.max(0.08, (wObj.end || grp.end) - (wObj.start || grp.start));
          placedWords.push({
            disp: lf.disps[wi],
            isRtl: false,
            start: Number(wObj.start ?? grp.start),
            end: Number(wObj.end ?? grp.end),
            fadeDur: edClamp(wDur * 0.55, 0.12, 0.24),
            char_colors: wObj.char_colors || null,
            xLeft: xCur,
            baselineY: baseY,
            fontSize: lm.fs,
          });
          xCur += ww + lm.spW;
        }
      }
    }

    blocks.push({
      start: grp.start,
      end: grp.end,
      exitDur,
      lineCount: lineFormatted.length,
      words: placedWords,
    });
  }

  const out: OldLayout = { key, blocks };
  runtimeCache.set('old:layout', out);
  return out;
}

export const oldStylePlugin: StyleRendererPlugin = {
  id: 'old',
  name: 'Old Crimson Script',
  arabicLabel: 'خط يدوي قرمزي كلاسيكي (Old)',
  category: 'cinematic',
  render(params: StyleRenderContext) {
    const {
      ctx,
      width: W,
      height: H,
      timeSec: t,
      durationSec,
      config: cfg,
      lines,
      runtimeCache,
    } = params;
    const totalDur = Math.max(1.0, durationSec || 18.2);

    // Symmetrical 5.8% pure black horizontal pillarboxes -> ~88.4% active compositing canvas
    const barW = Math.round(W * 0.058);
    const activeW = W - barW * 2;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // 1. Full-Frame Background inside the active 88.4% viewport
    drawStyleFullBackground(ctx, params, barW, 0, activeW, H, 'old');

    let activePhase = 'Old Crimson Script • Standby';
    let activeWord = '—';

    const fOut = cfg.fade.enabled ? Math.max(1.0, Number(cfg.fade.fadeOutSec) || 3.0) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const lyricOutroGate = inOutro ? edClamp(1.0 - (t - tOutroStart) / 0.22, 0, 1) : 1.0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(barW, 0, activeW, H);
    ctx.clip();

    // 2. Opening Title (crimson #E52D3D, 2-line upper-left block)
    const introWin = computeStyleIntroWindow(cfg, lines);
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const tWords = introWin.title
        .split(/\s+/)
        .filter(Boolean)
        .map((s) => ({ text: s }));
      const isRtl = hasArabicText(introWin.title);
      const tLines = tWords.length >= 2 ? splitWordsBalanced(tWords, 2) : [tWords];
      const lineStrs = tLines.map((ln) => formatOldPhraseWords(ln, isRtl).join(' '));
      let capH = 0.122 * H;
      let fs = capH * (isRtl ? 1.18 : 1.15);
      ctx.font = oldFont(isRtl, fs);
      const maxTW = Math.max(
        ...lineStrs.map((s) =>
          isRtl ? edMeasureWordWidth(ctx, s, true, 0) : ctx.measureText(s).width
        ),
        1
      );
      if (maxTW > 0.62 * W) {
        const sc = (0.62 * W) / maxTW;
        capH *= sc;
        fs *= sc;
        ctx.font = oldFont(isRtl, fs);
      }
      const fadeInD = Math.min(0.45, (introWin.end - introWin.start) * 0.28);
      const fadeOutD = Math.min(0.4, (introWin.end - introWin.start) * 0.28);
      const linIn = edClamp((t - introWin.start) / Math.max(0.05, fadeInD), 0, 1);
      const linOut = edClamp((introWin.end - t) / Math.max(0.05, fadeOutD), 0, 1);
      const titleAlpha = Math.min(linIn, linOut);

      if (titleAlpha > 0.004) {
        ctx.save();
        ctx.globalAlpha = titleAlpha;
        ctx.fillStyle = OLD_CRIMSON;
        ctx.textBaseline = 'alphabetic';
        const yBase = lineStrs.length >= 2 ? [0.37 * H, 0.54 * H] : [0.46 * H];
        for (let li = 0; li < lineStrs.length; li++) {
          if (isRtl) {
            ctx.direction = 'rtl';
            ctx.textAlign = 'right';
            ctx.fillText(lineStrs[li], (0.83 - li * 0.012) * W, yBase[li]);
          } else {
            ctx.textAlign = 'left';
            ctx.fillText(lineStrs[li], (0.17 + li * 0.012) * W, yBase[li]);
          }
        }
        ctx.restore();
      }
      activePhase = 'Opening Title (Linear Opacity • Upper-Left)';
      activeWord = lineStrs.join(' / ');
    }

    // 3. Pre-Allocated Static 2-Line Flush-Left Grid (Zero Reflow)
    const layout = computeOldLayout(W, H, lines, runtimeCache);
    if (lyricOutroGate > 0.004) {
      for (const blk of layout.blocks) {
        if (t < blk.start - 0.005 || t > blk.end + blk.exitDur + 0.01) continue;
        let exitAlpha = 1.0;
        if (t > blk.end) {
          exitAlpha = edClamp(1.0 - (t - blk.end) / Math.max(0.015, blk.exitDur), 0, 1);
        }
        exitAlpha *= lyricOutroGate;
        if (exitAlpha <= 0.004) continue;

        activePhase =
          blk.lineCount >= 2
            ? 'Two-Line Accumulation (Flush-Left 26% • Zero Reflow)'
            : 'Single-Line Flush-Left (Zero Reflow)';

        for (const w of blk.words) {
          if (t < w.start) continue;
          const linIn = edClamp((t - w.start) / Math.max(0.04, w.fadeDur), 0, 1);
          const wAlpha = linIn * exitAlpha;
          if (wAlpha <= 0.004) continue;
          if (t >= w.start && t <= w.end + 0.05) activeWord = w.disp;

          ctx.save();
          ctx.globalAlpha = wAlpha;
          drawOldFlatWord(ctx, w.disp, w.isRtl, w.xLeft, w.baselineY, w.fontSize, w.char_colors);
          ctx.restore();
        }
      }
    }

    // 4. Closing Signature (pure linear alpha, crimson #E52D3D)
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const bgDim = edClamp((uOut - 0.5) / 0.5, 0, 1) * 0.85;
      if (bgDim > 0.002) {
        ctx.fillStyle = `rgba(0,0,0,${bgDim.toFixed(3)})`;
        ctx.fillRect(barW, 0, activeW, H);
      }
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const isRtl = hasArabicText(sigText);
      let fs = 0.132 * H * (isRtl ? 1.18 : 1.15);
      ctx.font = oldFont(isRtl, fs);
      const sw = isRtl ? edMeasureWordWidth(ctx, sigText, true, 0) : ctx.measureText(sigText).width;
      if (sw > 0.62 * W && sw > 1) {
        fs *= (0.62 * W) / sw;
        ctx.font = oldFont(isRtl, fs);
      }
      const sigIn = edClamp(uOut / 0.28, 0, 1);
      const sigOut = edClamp((1.0 - uOut) / 0.22, 0, 1);
      const sigA = Math.min(sigIn, sigOut);
      if (sigA > 0.004) {
        ctx.save();
        ctx.globalAlpha = sigA;
        ctx.fillStyle = OLD_CRIMSON;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        if (isRtl) ctx.direction = 'rtl';
        ctx.fillText(sigText, W * 0.5, H * 0.54);
        ctx.restore();
      }
      activePhase = `Outro Crimson Signature (${Math.round(uOut * 100)}%)`;
      activeWord = sigText;
    }

    // Clean linear intro fade-in from black (no blur)
    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFadeIn = introWin
        ? Math.min(0.45, cfg.fade.fadeInSec * 0.3)
        : Math.min(1.2, cfg.fade.fadeInSec);
      if (t < effFadeIn) {
        const aBlack = edClamp(1.0 - t / effFadeIn, 0, 1);
        ctx.fillStyle = `rgba(0,0,0,${aBlack.toFixed(3)})`;
        ctx.fillRect(barW, 0, activeW, H);
      }
    }
    ctx.restore();

    // 5. Pure #000000 Symmetrical 5.8% Pillarboxes painted last
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, barW, H);
    ctx.fillRect(W - barW, 0, barW, H);

    return {
      activePhaseLabel: `${activePhase} • Old Monoline Crimson`,
      activeWord,
    };
  },
  dispose(runtimeCache) {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('old:')) runtimeCache.delete(k);
    }
  },
};
