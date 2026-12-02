import type {
  LineMode,
  StyleRenderContext,
  StyleRendererPlugin,
} from '../../types/editorial.types';
import { hasArabicText } from '../../utils/colorStudio';
import {
  computeStyleIntroWindow,
  drawStyleFullBackground,
  edClamp,
  edDrawWordText,
  edLerp,
  edMeasureWordWidth,
  edSmoothstep,
  edStyleHash01,
  getOrCreateCanvas,
} from '../../engine/compositor2D';

interface KinescopeLineSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  tw: number;
  disp: string;
  isShout: boolean;
}

interface KinescopeTitleSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  disp: string;
}

function getMeasureCtx(runtimeCache: Map<string, unknown>): CanvasRenderingContext2D {
  const cv = getOrCreateCanvas(runtimeCache, 'kinescope:measureCv', 64, 64);
  return cv.getContext('2d')!;
}

function kinescopeSubFont(isRtl: boolean, fontSize: number): string {
  return isRtl
    ? `700 ${fontSize.toFixed(2)}px "EdArabicCondBold", "Cairo", "Noto Naskh Arabic", sans-serif`
    : `700 ${fontSize.toFixed(2)}px "EdCondensedBold", "Roboto Condensed", "Arial Narrow", sans-serif`;
}

function kinescopeTitleFont(isRtl: boolean, fontSize: number): string {
  return isRtl
    ? `800 ${fontSize.toFixed(2)}px "EdArabicHeavy", "Cairo", "Noto Naskh Arabic", sans-serif`
    : `400 ${fontSize.toFixed(2)}px "EdBebasNeue", "Bebas Neue", Impact, sans-serif`;
}

function formatKinescopeLine(
  rawText: string,
  cueMode: LineMode
): { text: string; isShout: boolean } {
  const s = String(rawText || '').trim();
  if (!s || hasArabicText(s)) {
    return { text: s, isShout: cueMode === 'interrupt' || s.endsWith('!') };
  }
  const isShout = cueMode === 'interrupt' || /!$/.test(s);
  return { text: isShout ? s.toUpperCase() : s.toLowerCase(), isShout };
}

function getKinescopeLineSprite(
  rawText: string,
  cueMode: LineMode,
  maxW: number,
  H: number,
  runtimeCache: Map<string, unknown>
): KinescopeLineSprite {
  let cache = runtimeCache.get('kinescope:wordCache') as
    | Map<string, KinescopeLineSprite>
    | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('kinescope:wordCache', cache);
  }

  const isRtl = hasArabicText(rawText);
  const { text: disp, isShout } = formatKinescopeLine(rawText, cueMode);
  const S = H / 1080.0;
  const key = `kinL|${disp}|${isShout ? 1 : 0}|${isRtl ? 1 : 0}|${Math.round(maxW)}|${H}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const capH = (isShout ? 0.05 : 0.045) * H;
  let fs = capH * (isRtl ? 1.3 : 1.36);
  const slantShear = isRtl ? 0.0 : Math.tan((11.0 * Math.PI) / 180.0);
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = kinescopeSubFont(isRtl, fs);
  let tw = Math.max(
    12,
    isRtl ? edMeasureWordWidth(mctx, disp, true, 0) : mctx.measureText(disp).width
  );
  if (tw > maxW) {
    const sc = maxW / tw;
    fs *= sc;
    tw *= sc;
    mctx.font = kinescopeSubFont(isRtl, fs);
  }
  const padX = Math.ceil(fs * 0.45 + 14 * S);
  const padY = Math.ceil(fs * 0.45 + 12 * S);
  const cw = Math.max(24, Math.ceil(tw + padX * 2));
  const ch = Math.max(24, Math.ceil(fs * 1.42 + padY * 2));

  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;
  cctx.font = kinescopeSubFont(isRtl, fs);
  cctx.textAlign = 'center';
  cctx.textBaseline = 'middle';

  cctx.save();
  cctx.translate(cw * 0.5, ch * 0.52);
  if (!isRtl) cctx.transform(1, 0, -slantShear, 1, 0, 0);
  if (isRtl) cctx.direction = 'rtl';
  cctx.shadowColor = 'rgba(0, 0, 0, 0.76)';
  cctx.shadowBlur = 7.5 * S;
  cctx.shadowOffsetX = 2.0 * S;
  cctx.shadowOffsetY = 3.0 * S;
  cctx.fillStyle = '#F4F4F2';
  cctx.fillText(disp, 0, 0);
  cctx.restore();

  const entry: KinescopeLineSprite = { cv, w: cw, h: ch, tw, disp, isShout };
  cache.set(key, entry);
  if (cache.size > 260) {
    const fk = cache.keys().next().value;
    if (fk !== undefined) cache.delete(fk);
  }
  return entry;
}

function getKinescopeBroadcastTitleSprite(
  rawTitle: string,
  capH: number,
  maxW: number,
  bouncy: boolean,
  H: number,
  runtimeCache: Map<string, unknown>
): KinescopeTitleSprite {
  let cache = runtimeCache.get('kinescope:titleCache') as
    | Map<string, KinescopeTitleSprite>
    | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('kinescope:titleCache', cache);
  }

  const isRtl = hasArabicText(rawTitle);
  const disp = isRtl ? String(rawTitle || '').trim() : String(rawTitle || '').trim().toUpperCase();
  const S = H / 1080.0;
  const key = `kinT|${disp}|${Math.round(capH)}|${Math.round(maxW)}|${bouncy ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;

  let fs = capH * (isRtl ? 1.24 : 1.38);
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = kinescopeTitleFont(isRtl, fs);
  const lsPx = isRtl ? 0 : fs * 0.045;
  let tw = Math.max(16, edMeasureWordWidth(mctx, disp, isRtl, lsPx));
  if (tw > maxW) {
    const sc = maxW / tw;
    fs *= sc;
    tw *= sc;
    mctx.font = kinescopeTitleFont(isRtl, fs);
  }
  const cw = Math.max(32, Math.ceil(tw + fs * 0.8 + 20 * S));
  const ch = Math.max(32, Math.ceil(fs * 1.55 + 20 * S));
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;
  cctx.font = kinescopeTitleFont(isRtl, fs);
  cctx.textBaseline = 'middle';

  const drawPass = (ox: number, oy: number, fillCol: string, blurPx: number) => {
    cctx.save();
    if (blurPx > 0.2) cctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    cctx.fillStyle = fillCol;
    if (isRtl || !bouncy) {
      cctx.textAlign = 'center';
      if (isRtl) cctx.direction = 'rtl';
      edDrawWordText(
        cctx,
        disp,
        cw * 0.5 + ox,
        ch * 0.52 + oy,
        isRtl,
        isRtl ? 0 : fs * 0.045
      );
    } else {
      const chars = [...disp];
      const advs = chars.map((c) => Math.max(3, cctx.measureText(c).width));
      const sp = fs * 0.045;
      const tot = advs.reduce((a, b) => a + b, 0) + sp * Math.max(0, chars.length - 1);
      let xCur = cw * 0.5 - tot * 0.5 + ox;
      for (let i = 0; i < chars.length; i++) {
        const by = (edStyleHash01(i * 193 + 31) * 2 - 1) * (fs * 0.032);
        const br = ((edStyleHash01(i * 277 + 13) * 2 - 1) * 2.2 * Math.PI) / 180.0;
        cctx.save();
        cctx.translate(xCur + advs[i] * 0.5, ch * 0.52 + oy + by);
        cctx.rotate(br);
        cctx.textAlign = 'center';
        cctx.fillText(chars[i], 0, 0);
        cctx.restore();
        xCur += advs[i] + sp;
      }
    }
    cctx.restore();
  };

  drawPass(5.5 * S, 5.5 * S, 'rgba(0, 0, 0, 0.55)', 2.0 * S);
  drawPass(2.5 * S, 2.8 * S, 'rgba(210, 210, 208, 0.22)', 0.5 * S);
  drawPass(0, 0, '#F3F3F0', 0);

  const entry: KinescopeTitleSprite = { cv, w: cw, h: ch, disp };
  cache.set(key, entry);
  if (cache.size > 48) {
    const fk = cache.keys().next().value;
    if (fk !== undefined) cache.delete(fk);
  }
  return entry;
}

function ensureKinescopeBezelMatte(
  W: number,
  H: number,
  runtimeCache: Map<string, unknown>
): HTMLCanvasElement {
  const key = `${W}x${H}`;
  const prev = runtimeCache.get('kinescope:bezel') as
    | { key: string; cv: HTMLCanvasElement }
    | undefined;
  if (prev && prev.key === key) return prev.cv;

  const gw = Math.max(240, Math.round(W * 0.5));
  const gh = Math.max(135, Math.round(H * 0.5));
  const cv = document.createElement('canvas');
  cv.width = gw;
  cv.height = gh;
  const gctx = cv.getContext('2d')!;
  const id = gctx.createImageData(gw, gh);
  const d = id.data;

  const cx = gw * 0.5;
  const cy = gh * 0.5;
  const a = gw * 0.372;
  const b = gh * 0.462;
  for (let y = 0; y < gh; y++) {
    const ny = Math.abs((y - cy) / b);
    const py5 = Math.pow(ny, 5.0);
    for (let x = 0; x < gw; x++) {
      const nx = Math.abs((x - cx) / a);
      const r = Math.pow(Math.pow(nx, 5.0) + py5, 0.2);
      const bezelBlack = edSmoothstep(0.955, 1.015, r);
      const innerTubeVig = edSmoothstep(0.62, 0.98, r) * 0.34;
      const darkA = Math.min(1.0, bezelBlack + (1.0 - bezelBlack) * innerTubeVig);
      const o = (y * gw + x) * 4;
      d[o] = 0;
      d[o + 1] = 0;
      d[o + 2] = 0;
      d[o + 3] = Math.round(darkA * 255);
    }
  }
  gctx.putImageData(id, 0, 0);
  runtimeCache.set('kinescope:bezel', { key, cv });
  return cv;
}

function ensureKinescopeGrain(runtimeCache: Map<string, unknown>): HTMLCanvasElement {
  const cached = runtimeCache.get('kinescope:grainCv') as HTMLCanvasElement | undefined;
  if (cached) return cached;
  const gc = document.createElement('canvas');
  gc.width = 256;
  gc.height = 192;
  const gctx2 = gc.getContext('2d')!;
  const gid = gctx2.createImageData(256, 192);
  const gd = gid.data;
  for (let i = 0; i < 256 * 192; i++) {
    const r = (edStyleHash01(i * 265443 + 17) + edStyleHash01(i * 97431 + 83)) * 0.5;
    const v = Math.round(r * 255);
    const o = i * 4;
    gd[o] = v;
    gd[o + 1] = v;
    gd[o + 2] = v;
    gd[o + 3] = 255;
  }
  gctx2.putImageData(gid, 0, 0);
  runtimeCache.set('kinescope:grainCv', gc);
  return gc;
}

export const kinescopeStylePlugin: StyleRendererPlugin = {
  id: 'kinescope',
  name: '1950s Kinescope',
  arabicLabel: 'تلفاز الخمسينات الأبيض والأسود (Kinescope)',
  category: 'retro',
  render(params: StyleRenderContext) {
    const {
      ctx,
      canvas,
      width: W,
      height: H,
      timeSec: t,
      durationSec,
      config: cfg,
      lines,
      runtimeCache,
    } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);

    // 24fps Analog Film-Gate Weave + Tube Luminance Flicker
    const f24 = Math.floor(Math.max(0, t) * 24.0);
    const gateDx = ((edStyleHash01(f24 * 173 + 7) * 2 - 1) * 0.9 + Math.sin(t * 5.2) * 0.5) * S;
    const gateDy = ((edStyleHash01(f24 * 257 + 19) * 2 - 1) * 0.9 + Math.cos(t * 4.1) * 0.45) * S;
    const flicker = 1.0 + (edStyleHash01(f24 * 389 + 41) * 2 - 1) * 0.022;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    const barW = Math.round(W * 0.122);
    drawStyleFullBackground(ctx, params, barW, 0, W - barW * 2, H, 'kinescope', gateDx, gateDy);

    let activePhase = '50s Kinescope • Standby';
    let activeWord = '—';

    const fOut = cfg.fade.enabled ? Math.max(1.8, Number(cfg.fade.fadeOutSec) || 3.4) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const lyricOutroGate = inOutro ? 1.0 - edSmoothstep(tOutroStart, tOutroStart + 0.25, t) : 1.0;

    // 1. Broadcast Title Card
    const introWin = computeStyleIntroWindow(cfg, lines);
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const sp = getKinescopeBroadcastTitleSprite(
        introWin.title,
        0.175 * H,
        0.6 * W,
        true,
        H,
        runtimeCache
      );
      const fi = edSmoothstep(introWin.start, introWin.start + 0.35, t);
      const fo = 1.0 - edSmoothstep(introWin.end - 0.35, introWin.end, t);
      ctx.save();
      ctx.globalAlpha = fi * fo;
      ctx.drawImage(
        sp.cv,
        W * 0.5 - sp.w * 0.5 + gateDx,
        H * 0.38 - sp.h * 0.5 + gateDy,
        sp.w,
        sp.h
      );
      ctx.restore();
      activePhase = 'Broadcast Title Card (Mid-Century Display)';
      activeWord = sp.disp;
    }

    // 2. Vertical Roll-Up Teleprompter Window (CEA-608 Roll-Up Captions)
    if (lyricOutroGate > 0.005 && lines.length > 0) {
      const winTop = Math.round(H * 0.785);
      const winBot = Math.round(H * 0.955);
      const winH = Math.max(24, winBot - winTop);
      const rcv = getOrCreateCanvas(runtimeCache, 'kinescope:rollCv', W, winH);
      const rctx = rcv.getContext('2d')!;
      rctx.clearRect(0, 0, W, winH);

      const maxSubW = 0.64 * W;
      const holdY = H * 0.875 - winTop;
      const rollDist = 0.056 * H;
      const rollDur = 0.2;
      let drewAny = false;

      for (let ci = 0; ci < lines.length; ci++) {
        const cue = lines[ci];
        const cStart = Number(cue.start);
        const nextCue = ci + 1 < lines.length ? lines[ci + 1] : null;
        const cHoldEnd =
          nextCue && Number(nextCue.start) - Number(cue.end) < 1.2
            ? Number(nextCue.start)
            : Number(cue.end);
        if (t < cStart - 0.02 || t > cHoldEnd + rollDur + 0.02) continue;

        const uIn = edClamp((t - cStart) / rollDur, 0, 1);
        const eIn = edSmoothstep(0, 1, uIn);
        const uOut = t > cHoldEnd ? edClamp((t - cHoldEnd) / rollDur, 0, 1) : 0.0;
        const eOut = edSmoothstep(0, 1, uOut);

        const yLocal = holdY + (1.0 - eIn) * rollDist - eOut * rollDist;
        const alpha = eIn * (1.0 - eOut) * lyricOutroGate;
        if (alpha <= 0.004) continue;

        const sp = getKinescopeLineSprite(cue.text, cue.mode, maxSubW, H, runtimeCache);
        rctx.save();
        rctx.globalAlpha = alpha;
        rctx.drawImage(
          sp.cv,
          W * 0.5 - sp.w * 0.5 + gateDx,
          yLocal - sp.h * 0.5 + gateDy,
          sp.w,
          sp.h
        );
        rctx.restore();
        drewAny = true;

        if (uOut < 0.5) {
          activePhase = sp.isShout
            ? 'CEA-608 Roll-Up (ALL-CAPS Chorus Shout!)'
            : 'CEA-608 Roll-Up (Lowercase Oblique Hold)';
          activeWord = sp.disp;
        }
      }

      if (drewAny) {
        const mKey = `${W}x${winH}`;
        const prevMask = runtimeCache.get('kinescope:mask') as
          | { key: string; cv: HTMLCanvasElement }
          | undefined;
        let maskCv: HTMLCanvasElement;
        if (prevMask && prevMask.key === mKey) {
          maskCv = prevMask.cv;
        } else {
          maskCv = document.createElement('canvas');
          maskCv.width = 16;
          maskCv.height = winH;
          const mctx2 = maskCv.getContext('2d')!;
          const g = mctx2.createLinearGradient(0, 0, 0, winH);
          const fFrac = edClamp((24.0 * S) / winH, 0.08, 0.28);
          g.addColorStop(0.0, 'rgba(255,255,255,0)');
          g.addColorStop(fFrac, 'rgba(255,255,255,1)');
          g.addColorStop(1.0 - fFrac, 'rgba(255,255,255,1)');
          g.addColorStop(1.0, 'rgba(255,255,255,0)');
          mctx2.clearRect(0, 0, 16, winH);
          mctx2.fillStyle = g;
          mctx2.fillRect(0, 0, 16, winH);
          runtimeCache.set('kinescope:mask', { key: mKey, cv: maskCv });
        }
        rctx.save();
        rctx.globalCompositeOperation = 'destination-in';
        rctx.drawImage(maskCv, 0, 0, W, winH);
        rctx.restore();

        ctx.drawImage(rcv, 0, winTop);
      }
    }

    // 3. Constant-Velocity End Credits Roll + Closing Title Card
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const songLbl = String(cfg.cover.songTitleBelow || '').trim();
      const creditLines = [
        'BROADCAST TELEVISION TRANSCRIPTION',
        songLbl ? `FEATURE PRESENTATION — ${songLbl.toUpperCase()}` : 'KINESCOPE ARCHIVE RECORDING',
        `DIRECTED & PRESENTED BY ${sigText.toUpperCase()}`,
      ];
      if (uOut < 0.62) {
        const rollU = uOut / 0.62;
        const baseRollY = edLerp(0.92 * H, 0.18 * H, rollU);
        const rollA = edSmoothstep(0.0, 0.14, rollU) * (1.0 - edSmoothstep(0.78, 1.0, rollU));
        for (let i = 0; i < creditLines.length; i++) {
          const csp = getKinescopeBroadcastTitleSprite(
            creditLines[i],
            0.048 * H,
            0.6 * W,
            false,
            H,
            runtimeCache
          );
          ctx.save();
          ctx.globalAlpha = rollA;
          ctx.drawImage(
            csp.cv,
            W * 0.5 - csp.w * 0.5 + gateDx,
            baseRollY + i * (0.078 * H) - csp.h * 0.5 + gateDy
          );
          ctx.restore();
        }
      } else {
        const cardU = (uOut - 0.62) / 0.38;
        const finSp = getKinescopeBroadcastTitleSprite(
          sigText,
          0.14 * H,
          0.6 * W,
          false,
          H,
          runtimeCache
        );
        const cardA = edSmoothstep(0.0, 0.22, cardU) * (1.0 - edSmoothstep(0.72, 1.0, cardU));
        ctx.save();
        ctx.globalAlpha = cardA;
        ctx.drawImage(
          finSp.cv,
          W * 0.5 - finSp.w * 0.5 + gateDx,
          H * 0.5 - finSp.h * 0.5 + gateDy
        );
        ctx.restore();
      }
      const endBlk = edSmoothstep(0.8, 1.0, uOut);
      if (endBlk > 0.003) {
        ctx.fillStyle = `rgba(0,0,0,${endBlk.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      activePhase = `Kinescope End Credits Roll (${Math.round(uOut * 100)}%)`;
      activeWord = sigText.toUpperCase();
    }

    // 4. POST-COMPOSITE KINESCOPE OPTICAL PASS
    // 4a. Subtle cathode phosphor halation
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.14;
    ctx.filter = `blur(${(8.0 * S).toFixed(1)}px) grayscale(1)`;
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();

    // 4b. 24fps Monochrome Archival Grain
    const grainCv = ensureKinescopeGrain(runtimeCache);
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.11;
    const gox = (f24 * 67) % 96;
    const goy = (f24 * 43) % 72;
    ctx.drawImage(grainCv, -gox, -goy, W + 128, H + 96);
    ctx.restore();

    // Subtle horizontal CRT raster lines + occasional vertical silver scratch + tube flicker
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.11)';
    const scanStep = Math.max(2, Math.round(3.0 * S));
    for (let y = 0; y < H; y += scanStep) {
      ctx.fillRect(barW, y, W - barW * 2, 1);
    }
    if (edStyleHash01(f24 * 521 + 9) > 0.76) {
      const sx = barW + edStyleHash01(f24 * 613 + 31) * (W - barW * 2);
      ctx.fillStyle = 'rgba(235, 235, 232, 0.13)';
      ctx.fillRect(sx, 0, Math.max(1, 1.1 * S), H);
    }
    if (Math.abs(flicker - 1.0) > 0.003) {
      ctx.fillStyle =
        flicker > 1.0
          ? `rgba(255,255,255,${(flicker - 1.0).toFixed(3)})`
          : `rgba(0,0,0,${(1.0 - flicker).toFixed(3)})`;
      ctx.fillRect(barW, 0, W - barW * 2, H);
    }
    ctx.restore();

    // Enforce strict monochrome (U=128, V=128)
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = 'hsl(0, 0%, 50%)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // 5. Superellipse 4:3 CRT Bezel Vignette Matte + Intro Black Fade
    const bezelCv = ensureKinescopeBezelMatte(W, H, runtimeCache);
    ctx.drawImage(bezelCv, 0, 0, W, H);

    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin
        ? Math.min(0.45, cfg.fade.fadeInSec * 0.35)
        : Math.min(1.3, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    return {
      activePhaseLabel: `${activePhase} • 1950s Monochrome Kinescope CRT`,
      activeWord,
    };
  },
  dispose(runtimeCache) {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('kinescope:')) runtimeCache.delete(k);
    }
  },
};
