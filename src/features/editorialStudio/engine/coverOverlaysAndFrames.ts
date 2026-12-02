import type { StyleRenderContext } from '../types/editorial.types';
import { clampNum, hexToRgb, normalizeHex } from '../utils/colorStudio';

export const ANIMATED_PHYSICS_FRAME_IDS = new Set<string>([
  'anim_black_mercury',
  'anim_crimson_blood',
  'anim_molten_gold',
  'anim_neon_plasma',
  'anim_electric_arc',
  'anim_luminous_prism',
]);

export const LIQUID_PHYSICS_FRAME_IDS = new Set<string>([
  'anim_black_mercury',
  'anim_crimson_blood',
  'anim_molten_gold',
]);

const FRAME_ALIAS_MAP: Record<string, string> = {
  mercury_liquid: 'anim_black_mercury',
  crimson_blood: 'anim_crimson_blood',
  gold_embers: 'anim_molten_gold',
  electric_arc: 'anim_electric_arc',
  prism_light: 'anim_luminous_prism',
  ccd_viewfinder: 'anim_neon_plasma',
  gold_hairline: 'luxury_gold',
  double_museum: 'editorial_double',
  art_deco_brass: 'luxury_gold',
  platinum_bevel: 'liquid_chrome',
  vintage_slide: 'editorial_double',
};

export function normalizeCoverFrameId(rawId: string | undefined | null): string {
  const clean = String(rawId || 'none').trim().toLowerCase();
  if (!clean || clean === 'none') return 'none';
  return FRAME_ALIAS_MAP[clean] || clean;
}

export function isAnimatedPhysicsFrame(styleId: string | undefined | null): boolean {
  return ANIMATED_PHYSICS_FRAME_IDS.has(normalizeCoverFrameId(styleId));
}

export function isLiquidPhysicsFrame(styleId: string | undefined | null): boolean {
  return LIQUID_PHYSICS_FRAME_IDS.has(normalizeCoverFrameId(styleId));
}

export interface CoverFrameSpriteEntry {
  baseCv: HTMLCanvasElement;
  glowCv: HTMLCanvasElement | null;
  ox: number;
  oy: number;
  side: number;
}

export function getCoverWithOverlayCanvas(
  coverSrc: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
  side: number,
  params: StyleRenderContext
): HTMLCanvasElement | HTMLImageElement | HTMLVideoElement {
  const cov = params.config.cover;
  const ovImg = params.overlayImage;
  if (
    !cov.overlayId ||
    cov.overlayId === 'none' ||
    !ovImg ||
    !ovImg.complete ||
    !ovImg.naturalWidth ||
    cov.overlayOpacity <= 0.005
  ) {
    return coverSrc;
  }

  const sPx = Math.max(16, Math.round(side));
  let ccv = params.runtimeCache.get('cover:overlayCompositeCv') as HTMLCanvasElement | undefined;
  if (!ccv) {
    ccv = document.createElement('canvas');
    params.runtimeCache.set('cover:overlayCompositeCv', ccv);
  }
  if (ccv.width !== sPx || ccv.height !== sPx) {
    ccv.width = sPx;
    ccv.height = sPx;
  }
  const cctx = ccv.getContext('2d');
  if (!cctx) return coverSrc;

  cctx.save();
  cctx.globalCompositeOperation = 'source-over';
  cctx.globalAlpha = 1.0;
  cctx.clearRect(0, 0, sPx, sPx);
  cctx.drawImage(coverSrc, 0, 0, sPx, sPx);

  const iw = ovImg.naturalWidth || ovImg.width;
  const ih = ovImg.naturalHeight || ovImg.height;
  const sq = Math.min(iw, ih);
  const sx = Math.floor((iw - sq) * 0.5);
  const sy = Math.floor((ih - sq) * 0.5);

  const rawBlend = String(cov.overlayBlend || 'auto').trim().toLowerCase();
  const modeMap: Record<string, GlobalCompositeOperation> = {
    alpha: 'source-over',
    normal: 'source-over',
    'source-over': 'source-over',
    screen: 'screen',
    lighten: 'lighten',
    lighter: 'lighter',
    add: 'lighter',
    'soft-light': 'soft-light',
    overlay: 'overlay',
  };
  const resolvedBlend: GlobalCompositeOperation =
    rawBlend === 'auto' ? 'screen' : modeMap[rawBlend] || 'screen';

  cctx.globalCompositeOperation = resolvedBlend;
  cctx.globalAlpha = clampNum(cov.overlayOpacity, 0.0, 1.0);
  cctx.drawImage(ovImg, sx, sy, sq, sq, 0, 0, sPx, sPx);
  cctx.restore();
  return ccv;
}

export function getCoverFrameSprites(
  sidePx: number,
  params: StyleRenderContext
): CoverFrameSpriteEntry | null {
  const cov = params.config.cover;
  const style = normalizeCoverFrameId(cov.frameId);
  if (!style || style === 'none' || isAnimatedPhysicsFrame(style)) return null;

  let cache = params.runtimeCache.get('cover:frameSpriteCache') as
    | Map<string, CoverFrameSpriteEntry>
    | undefined;
  if (!cache) {
    cache = new Map();
    params.runtimeCache.set('cover:frameSpriteCache', cache);
  }

  const side = Math.max(16, Math.round(sidePx / 2) * 2);
  const widthMul = clampNum(Number(cov.frameWidth) || 1.0, 0.5, 2.2);
  const glowMul = clampNum(cov.frameGlow !== undefined ? Number(cov.frameGlow) : 0.85, 0.0, 1.5);
  const frameHex = normalizeHex(cov.frameColor || '#D4AF37', '#D4AF37');
  const assetImg =
    params.frameImage && params.frameImage.complete && params.frameImage.naturalWidth > 0
      ? params.frameImage
      : null;
  const isAsset = Boolean(assetImg && (style.startsWith('asset_') || style === 'custom' || style.startsWith('frame_')));
  if ((style.startsWith('asset_') || style === 'custom' || style.startsWith('frame_')) && !assetImg) {
    return null;
  }

  const key = `${style}|${side}|${frameHex}|${widthMul.toFixed(2)}|${glowMul.toFixed(2)}|${
    isAsset && assetImg ? assetImg.src : ''
  }`;
  const hit = cache.get(key);
  if (hit) return hit;

  const rgb = hexToRgb(frameHex);
  const fRgb: [number, number, number] = [rgb.r, rgb.g, rgb.b];
  const u = side / 626.0;
  const bw = Math.max(2.0, 10.0 * u * widthMul);
  const extraAssetPad = isAsset ? Math.ceil(side * 0.04 * widthMul) : 0;
  const pad = Math.ceil(Math.max(24.0 * u, bw * 2.6 + 46.0 * u * glowMul)) + extraAssetPad + 10;
  const W_sp = side + pad * 2;
  const H_sp = side + pad * 2;
  const ox = pad + Math.floor(side / 2);
  const oy = pad + Math.floor(side / 2);

  const mixRgb = (
    c1: [number, number, number],
    c2: [number, number, number],
    t: number
  ): [number, number, number] => [
    Math.round(clampNum(c1[0] + (c2[0] - c1[0]) * t, 0, 255)),
    Math.round(clampNum(c1[1] + (c2[1] - c1[1]) * t, 0, 255)),
    Math.round(clampNum(c1[2] + (c2[2] - c1[2]) * t, 0, 255)),
  ];
  const scaleRgb = (c: [number, number, number], k: number): [number, number, number] => [
    Math.round(clampNum(c[0] * k, 0, 255)),
    Math.round(clampNum(c[1] * k, 0, 255)),
    Math.round(clampNum(c[2] * k, 0, 255)),
  ];
  const rgbaS = (c: [number, number, number], a: number) =>
    `rgba(${c[0]},${c[1]},${c[2]},${clampNum(a, 0, 1).toFixed(3)})`;

  const paintGradRing = (
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    ix0: number,
    iy0: number,
    ix1: number,
    iy1: number,
    stops: Array<[number, [number, number, number], number]>
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.rect(ix0, iy0, ix1 - ix0, iy1 - iy0);
    ctx.clip('evenodd');
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [pos, col, a] of stops) g.addColorStop(pos, rgbaS(col, a));
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  };

  const strokeInsetRect = (
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    lw: number,
    col: [number, number, number],
    a: number
  ) => {
    const w = Math.max(1, lw);
    const h = w * 0.5;
    ctx.save();
    ctx.strokeStyle = rgbaS(col, a);
    ctx.lineWidth = w;
    ctx.strokeRect(x0 + h, y0 + h, Math.max(1, x1 - x0 - w), Math.max(1, y1 - y0 - w));
    ctx.restore();
  };

  const buildGlowRing = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    strokeW: number,
    blurPx: number,
    col: [number, number, number],
    a: number
  ): HTMLCanvasElement => {
    const gcv = document.createElement('canvas');
    gcv.width = W_sp;
    gcv.height = H_sp;
    if (a <= 0.004 || blurPx <= 0.2) return gcv;
    const gctx = gcv.getContext('2d');
    if (!gctx) return gcv;
    const off = W_sp + 400;
    gctx.save();
    gctx.strokeStyle = rgbaS(col, a);
    gctx.lineWidth = Math.max(2, strokeW);
    gctx.shadowColor = rgbaS(col, a);
    gctx.shadowBlur = blurPx;
    gctx.shadowOffsetX = -off;
    gctx.shadowOffsetY = 0;
    gctx.strokeRect(x0 + off, y0, x1 - x0, y1 - y0);
    gctx.restore();
    return gcv;
  };

  const baseCv = document.createElement('canvas');
  baseCv.width = W_sp;
  baseCv.height = H_sp;
  const ctx = baseCv.getContext('2d');
  if (!ctx) return null;
  let glowCv: HTMLCanvasElement | null = null;

  if (isAsset && assetImg) {
    const frSide = Math.max(16, Math.round(side * (1.0 + 0.055 * widthMul)));
    const px0 = ox - Math.floor(frSide / 2);
    const py0 = oy - Math.floor(frSide / 2);
    let drawSrc: HTMLImageElement | HTMLCanvasElement = assetImg;
    if (style === 'asset_notched_obsidian') {
      const tcv = document.createElement('canvas');
      tcv.width = frSide;
      tcv.height = frSide;
      const tctx = tcv.getContext('2d');
      if (tctx) {
        tctx.drawImage(assetImg, 0, 0, frSide, frSide);
        try {
          const id = tctx.getImageData(0, 0, frSide, frSide);
          const d = id.data;
          const kr = fRgb[0] / 255.0;
          const kg = fRgb[1] / 255.0;
          const kb = fRgb[2] / 255.0;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.round(d[i] * kr);
            d[i + 1] = Math.round(d[i + 1] * kg);
            d[i + 2] = Math.round(d[i + 2] * kb);
          }
          tctx.putImageData(id, 0, 0);
        } catch {
          tctx.globalCompositeOperation = 'multiply';
          tctx.fillStyle = frameHex;
          tctx.fillRect(0, 0, frSide, frSide);
          tctx.globalCompositeOperation = 'destination-in';
          tctx.drawImage(assetImg, 0, 0, frSide, frSide);
        }
        drawSrc = tcv;
      }
    }
    ctx.drawImage(drawSrc, px0, py0, frSide, frSide);
    if (glowMul > 0.02) {
      glowCv = document.createElement('canvas');
      glowCv.width = W_sp;
      glowCv.height = H_sp;
      const gctx = glowCv.getContext('2d');
      if (gctx) {
        const off = W_sp + 400;
        gctx.save();
        gctx.shadowColor = rgbaS(fRgb, 0.36 * Math.min(1.35, glowMul));
        gctx.shadowBlur = 20.0 * u * glowMul;
        gctx.shadowOffsetX = -off;
        gctx.shadowOffsetY = 0;
        gctx.drawImage(drawSrc, px0 + off, py0, frSide, frSide);
        gctx.restore();
      }
    }
  } else if (style === 'liquid_glass') {
    const c0 = mixRgb(fRgb, [255, 255, 255], 0.72);
    const c1 = mixRgb(fRgb, [220, 232, 248], 0.55);
    const c2 = mixRgb(fRgb, [255, 255, 255], 0.85);
    const c3 = mixRgb(fRgb, [180, 196, 216], 0.4);
    const c4 = mixRgb(fRgb, [255, 255, 255], 0.65);
    const ox0 = pad - bw * 0.85;
    const oy0 = pad - bw * 0.85;
    const ox1 = pad + side + bw * 0.85;
    const oy1 = pad + side + bw * 0.85;
    const ix0 = pad + bw * 0.18;
    const iy0 = pad + bw * 0.18;
    const ix1 = pad + side - bw * 0.18;
    const iy1 = pad + side - bw * 0.18;
    paintGradRing(ctx, ox0, oy0, ox1, oy1, ix0, iy0, ix1, iy1, [
      [0.0, c0, 0.56],
      [0.28, c1, 0.24],
      [0.52, c2, 0.48],
      [0.78, c3, 0.2],
      [1.0, c4, 0.46],
    ]);
    const shT = Math.max(1, bw * 0.26);
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(ox0, oy0, ox1 - ox0, shT);
    ctx.fillStyle = 'rgba(255,255,255,0.33)';
    ctx.fillRect(ox0, oy0, shT, oy1 - oy0);
    strokeInsetRect(
      ctx,
      ox0,
      oy0,
      ox1,
      oy1,
      Math.max(1, 1.5 * u),
      mixRgb(fRgb, [255, 255, 255], 0.75),
      0.8
    );
    strokeInsetRect(ctx, ix0, iy0, ix1, iy1, Math.max(1, 1.2 * u), [255, 255, 255], 0.55);
    if (glowMul > 0.02) {
      glowCv = buildGlowRing(
        ox0,
        oy0,
        ox1,
        oy1,
        bw * 0.75,
        24.0 * u * glowMul,
        mixRgb(fRgb, [255, 255, 255], 0.45),
        0.34 * Math.min(1.35, glowMul)
      );
    }
  } else if (style === 'luxury_gold') {
    const hi = mixRgb(fRgb, [255, 248, 220], 0.65);
    const mid = fRgb;
    const lo = scaleRgb(fRgb, 0.45);
    const deep = scaleRgb(fRgb, 0.24);
    const ox0 = pad - bw * 1.1;
    const oy0 = pad - bw * 1.1;
    const ox1 = pad + side + bw * 1.1;
    const oy1 = pad + side + bw * 1.1;
    const mx0 = pad - bw * 0.15;
    const my0 = pad - bw * 0.15;
    const mx1 = pad + side + bw * 0.15;
    const my1 = pad + side + bw * 0.15;
    paintGradRing(ctx, ox0, oy0, ox1, oy1, mx0, my0, mx1, my1, [
      [0.0, hi, 0.98],
      [0.22, mid, 0.98],
      [0.42, lo, 0.98],
      [0.58, hi, 0.98],
      [0.8, mid, 0.98],
      [1.0, lo, 0.98],
    ]);
    paintGradRing(
      ctx,
      mx0,
      my0,
      mx1,
      my1,
      pad + bw * 0.12,
      pad + bw * 0.12,
      pad + side - bw * 0.12,
      pad + side - bw * 0.12,
      [
        [0.0, deep, 0.725],
        [1.0, deep, 0.725],
      ]
    );
    strokeInsetRect(ctx, ox0, oy0, ox1, oy1, Math.max(1, 1.3 * u), deep, 0.86);
    strokeInsetRect(
      ctx,
      ox0 + bw * 0.16,
      oy0 + bw * 0.16,
      ox1 - bw * 0.16,
      oy1 - bw * 0.16,
      Math.max(1, 1.1 * u),
      hi,
      0.75
    );
    const inO = bw * 0.18;
    strokeInsetRect(
      ctx,
      pad + inO,
      pad + inO,
      pad + side - inO,
      pad + side - inO,
      Math.max(1, 1.8 * u),
      hi,
      0.925
    );
    const cOff = bw * 1.48;
    const arm = bw * 3.4;
    const ct = Math.max(2, bw * 0.32);
    const cx0 = pad - cOff;
    const cy0 = pad - cOff;
    const cx1 = pad + side + cOff;
    const cy1 = pad + side + cOff;
    ctx.fillStyle = rgbaS(hi, 0.96);
    ctx.fillRect(cx0, cy0, arm, ct);
    ctx.fillRect(cx0, cy0, ct, arm);
    ctx.fillRect(cx1 - arm, cy0, arm, ct);
    ctx.fillRect(cx1 - ct, cy0, ct, arm);
    ctx.fillRect(cx0, cy1 - ct, arm, ct);
    ctx.fillRect(cx0, cy1 - arm, ct, arm);
    ctx.fillRect(cx1 - arm, cy1 - ct, arm, ct);
    ctx.fillRect(cx1 - ct, cy1 - arm, ct, arm);
    if (glowMul > 0.02) {
      glowCv = buildGlowRing(
        ox0,
        oy0,
        ox1,
        oy1,
        bw * 0.9,
        20.0 * u * glowMul,
        mid,
        0.3 * Math.min(1.35, glowMul)
      );
    }
  } else if (style === 'obsidian_glass') {
    const ox0 = pad - bw * 1.3;
    const oy0 = pad - bw * 1.3;
    const ox1 = pad + side + bw * 1.3;
    const oy1 = pad + side + bw * 1.3;
    paintGradRing(ctx, ox0, oy0, ox1, oy1, pad, pad, pad + side, pad + side, [
      [0.0, [34, 36, 46], 0.92],
      [0.35, [12, 13, 18], 0.94],
      [0.65, [24, 26, 35], 0.9],
      [1.0, [10, 11, 15], 0.95],
    ]);
    const sheenC = mixRgb(fRgb, [255, 255, 255], 0.55);
    const shT = Math.max(1, bw * 0.3);
    ctx.fillStyle = rgbaS(sheenC, 0.34);
    ctx.fillRect(ox0, oy0, ox1 - ox0, shT);
    ctx.fillStyle = rgbaS(sheenC, 0.25);
    ctx.fillRect(ox0, oy0, shT, oy1 - oy0);
    strokeInsetRect(
      ctx,
      ox0,
      oy0,
      ox1,
      oy1,
      Math.max(1, 1.8 * u),
      mixRgb(fRgb, [255, 255, 255], 0.35),
      0.82
    );
    strokeInsetRect(
      ctx,
      pad,
      pad,
      pad + side,
      pad + side,
      Math.max(1, 1.2 * u),
      mixRgb(fRgb, [255, 255, 255], 0.5),
      0.48
    );
    if (glowMul > 0.02) {
      glowCv = buildGlowRing(
        ox0,
        oy0,
        ox1,
        oy1,
        bw * 0.85,
        22.0 * u * glowMul,
        fRgb,
        0.28 * Math.min(1.35, glowMul)
      );
    }
  } else if (style === 'neon_glow') {
    const ox0 = pad - bw * 0.52;
    const oy0 = pad - bw * 0.52;
    const ox1 = pad + side + bw * 0.52;
    const oy1 = pad + side + bw * 0.52;
    paintGradRing(
      ctx,
      ox0,
      oy0,
      ox1,
      oy1,
      pad + bw * 0.04,
      pad + bw * 0.04,
      pad + side - bw * 0.04,
      pad + side - bw * 0.04,
      [
        [0.0, fRgb, 0.96],
        [1.0, fRgb, 0.96],
      ]
    );
    const coreCol = mixRgb(fRgb, [255, 255, 255], 0.78);
    const cxO = bw * 0.24;
    strokeInsetRect(
      ctx,
      pad - cxO,
      pad - cxO,
      pad + side + cxO,
      pad + side + cxO,
      Math.max(2, bw * 0.24),
      coreCol,
      0.98
    );
    if (glowMul > 0.01) {
      glowCv = buildGlowRing(
        pad - cxO,
        pad - cxO,
        pad + side + cxO,
        pad + side + cxO,
        bw * 0.85,
        34.0 * u * glowMul,
        fRgb,
        0.62 * Math.min(1.35, glowMul)
      );
      const gTight = buildGlowRing(
        pad - cxO,
        pad - cxO,
        pad + side + cxO,
        pad + side + cxO,
        bw * 0.45,
        10.0 * u * glowMul,
        mixRgb(fRgb, [255, 255, 255], 0.42),
        0.88 * Math.min(1.35, glowMul)
      );
      glowCv.getContext('2d')?.drawImage(gTight, 0, 0);
    }
  } else if (style === 'liquid_chrome') {
    const cHi = mixRgb([255, 255, 255], fRgb, 0.12);
    const cLt = mixRgb([226, 232, 240], fRgb, 0.18);
    const cMd = mixRgb([148, 163, 184], fRgb, 0.2);
    const cDk = mixRgb([58, 66, 80], fRgb, 0.18);
    const ox0 = pad - bw * 1.05;
    const oy0 = pad - bw * 1.05;
    const ox1 = pad + side + bw * 1.05;
    const oy1 = pad + side + bw * 1.05;
    paintGradRing(ctx, ox0, oy0, ox1, oy1, pad, pad, pad + side, pad + side, [
      [0.0, cHi, 0.98],
      [0.18, cMd, 0.98],
      [0.36, cHi, 0.98],
      [0.54, cDk, 0.98],
      [0.72, cLt, 0.98],
      [0.88, cMd, 0.98],
      [1.0, cHi, 0.98],
    ]);
    strokeInsetRect(ctx, ox0, oy0, ox1, oy1, Math.max(1, 1.5 * u), [255, 255, 255], 0.88);
    strokeInsetRect(ctx, pad, pad, pad + side, pad + side, Math.max(1, 1.2 * u), cDk, 0.82);
    const gArm = bw * 1.9;
    const gW = Math.max(1.5, bw * 0.28);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [gx, gy] of [
      [pad - bw * 0.52, pad - bw * 0.52],
      [pad + side + bw * 0.52, pad + side + bw * 0.52],
    ]) {
      ctx.beginPath();
      ctx.moveTo(gx, gy - gArm);
      ctx.lineTo(gx + gW, gy);
      ctx.lineTo(gx, gy + gArm);
      ctx.lineTo(gx - gW, gy);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(gx - gArm, gy);
      ctx.lineTo(gx, gy + gW);
      ctx.lineTo(gx + gArm, gy);
      ctx.lineTo(gx, gy - gW);
      ctx.closePath();
      ctx.fill();
    }
    if (glowMul > 0.02) {
      glowCv = buildGlowRing(
        ox0,
        oy0,
        ox1,
        oy1,
        bw * 0.85,
        18.0 * u * glowMul,
        cLt,
        0.28 * Math.min(1.35, glowMul)
      );
    }
  } else {
    // 'editorial_double'
    const ox0 = pad - bw * 0.95;
    const oy0 = pad - bw * 0.95;
    const ox1 = pad + side + bw * 0.95;
    const oy1 = pad + side + bw * 0.95;
    paintGradRing(ctx, ox0, oy0, ox1, oy1, pad, pad, pad + side, pad + side, [
      [0.0, fRgb, 0.09],
      [1.0, fRgb, 0.09],
    ]);
    const lwOut = Math.max(1, bw * 0.22);
    const lwIn = Math.max(1, bw * 0.18);
    const inCol = mixRgb(fRgb, [255, 255, 255], 0.35);
    strokeInsetRect(ctx, ox0, oy0, ox1, oy1, lwOut, fRgb, 0.92);
    strokeInsetRect(ctx, pad, pad, pad + side, pad + side, lwIn, inCol, 0.78);
    const tk = bw * 0.55;
    ctx.save();
    ctx.strokeStyle = rgbaS(fRgb, 0.9);
    ctx.lineWidth = lwOut;
    ctx.beginPath();
    for (const [px, py, dx, dy] of [
      [ox0, oy0, -tk, 0],
      [ox0, oy0, 0, -tk],
      [ox1, oy0, tk, 0],
      [ox1, oy0, 0, -tk],
      [ox0, oy1, -tk, 0],
      [ox0, oy1, 0, tk],
      [ox1, oy1, tk, 0],
      [ox1, oy1, 0, tk],
    ]) {
      ctx.moveTo(px, py);
      ctx.lineTo(px + dx, py + dy);
    }
    ctx.stroke();
    ctx.restore();
    if (glowMul > 0.02) {
      glowCv = buildGlowRing(
        ox0,
        oy0,
        ox1,
        oy1,
        bw * 0.45,
        16.0 * u * glowMul,
        fRgb,
        0.22 * Math.min(1.35, glowMul)
      );
    }
  }

  const res: CoverFrameSpriteEntry = { baseCv, glowCv, ox, oy, side };
  cache.set(key, res);
  if (cache.size > 32) {
    const firstK = cache.keys().next().value;
    if (firstK !== undefined) cache.delete(firstK);
  }
  return res;
}

// === Deterministic Animated Physics Square Cover Frames (1:1 parity with legacy studio) ===

interface AnimFrameScratch {
  kernCache: Map<number, Float32Array>;
  liqCv: HTMLCanvasElement;
  shCv: HTMLCanvasElement;
  glCv: HTMLCanvasElement;
  lumCv: HTMLCanvasElement;
  cap: number;
  field: Float32Array;
  tmp: Float32Array;
  fieldS: Float32Array;
  alpha: Float32Array;
  z: Float32Array;
  dxqArr: Float32Array | null;
  wxArr: Float32Array | null;
  cornerArr: Float32Array | null;
  liqImg: ImageData | null;
  shImg: ImageData | null;
  glImg: ImageData | null;
  fw: number;
  fh: number;
}

function getAnimFrameScratch(runtimeCache: Map<string, unknown>): AnimFrameScratch {
  let sc = runtimeCache.get('animFrame:scratch') as AnimFrameScratch | undefined;
  if (!sc) {
    sc = {
      kernCache: new Map(),
      liqCv: document.createElement('canvas'),
      shCv: document.createElement('canvas'),
      glCv: document.createElement('canvas'),
      lumCv: document.createElement('canvas'),
      cap: 0,
      field: new Float32Array(0),
      tmp: new Float32Array(0),
      fieldS: new Float32Array(0),
      alpha: new Float32Array(0),
      z: new Float32Array(0),
      dxqArr: null,
      wxArr: null,
      cornerArr: null,
      liqImg: null,
      shImg: null,
      glImg: null,
      fw: 0,
      fh: 0,
    };
    runtimeCache.set('animFrame:scratch', sc);
  }
  return sc;
}

function animHashU32(n: number): number {
  let x = (n | 0) >>> 0;
  x = Math.imul((x ^ (x >>> 16)) >>> 0, 0x45d9f3b) >>> 0;
  x = Math.imul((x ^ (x >>> 16)) >>> 0, 0x45d9f3b) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x;
}

function animRand01(seed: number): number {
  return animHashU32(seed) / 4294967295.0;
}

function animSmoothstep(e0: number, e1: number, x: number): number {
  if (e1 <= e0) return x >= e1 ? 1.0 : 0.0;
  const u = clampNum((x - e0) / (e1 - e0), 0.0, 1.0);
  return u * u * (3.0 - 2.0 * u);
}

function animMod(a: number, m: number): number {
  return ((a % m) + m) % m;
}

function animPerimPoint(sNorm: number, x0: number, y0: number, side: number): [number, number, number, number] {
  const u = animMod(sNorm, 4.0);
  if (u < 1.0) return [x0 + u * side, y0, 0.0, -1.0];
  if (u < 2.0) return [x0 + side, y0 + (u - 1.0) * side, 1.0, 0.0];
  if (u < 3.0) return [x0 + (3.0 - u) * side, y0 + side, 0.0, 1.0];
  return [x0, y0 + (4.0 - u) * side, -1.0, 0.0];
}

function animHsvToRgb255(h: number, s: number, v: number): [number, number, number] {
  const hh = animMod(h, 1.0) * 6.0;
  const i = Math.floor(hh);
  const f = hh - i;
  const p = v * (1.0 - s);
  const q = v * (1.0 - f * s);
  const tt = v * (1.0 - (1.0 - f) * s);
  let r = 0;
  let g = 0;
  let b = 0;
  if (i === 0) {
    r = v;
    g = tt;
    b = p;
  } else if (i === 1) {
    r = q;
    g = v;
    b = p;
  } else if (i === 2) {
    r = p;
    g = v;
    b = tt;
  } else if (i === 3) {
    r = p;
    g = q;
    b = v;
  } else if (i === 4) {
    r = tt;
    g = p;
    b = v;
  } else {
    r = v;
    g = p;
    b = q;
  }
  return [r * 255.0, g * 255.0, b * 255.0];
}

function getWendlandKern(sc: AnimFrameScratch, rxI: number, ryI: number): Float32Array {
  const key = (rxI << 8) | ryI;
  let kern = sc.kernCache.get(key);
  if (kern) return kern;
  const kw = 2 * rxI + 1;
  const kh = 2 * ryI + 1;
  kern = new Float32Array(kw * kh);
  const invRx = rxI > 0 ? 1.0 / rxI : 1.0;
  const invRy = ryI > 0 ? 1.0 / ryI : 1.0;
  let idx = 0;
  for (let y = 0; y < kh; y++) {
    const ny = (y - ryI) * invRy;
    const ny2 = ny * ny;
    for (let x = 0; x < kw; x++) {
      const nx = (x - rxI) * invRx;
      const r2 = nx * nx + ny2;
      const v = r2 < 1.0 ? 1.0 - r2 : 0.0;
      kern[idx++] = v * v;
    }
  }
  if (sc.kernCache.size > 256) sc.kernCache.clear();
  sc.kernCache.set(key, kern);
  return kern;
}

function stampFluidBlob(
  sc: AnimFrameScratch,
  field: Float32Array,
  fw: number,
  fh: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  weight: number
): void {
  if (rx < 0.75 || ry < 0.75 || weight <= 0.001) return;
  const rxI = Math.max(1, Math.min(42, Math.round(rx)));
  const ryI = Math.max(1, Math.min(42, Math.round(ry)));
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const x0 = icx - rxI;
  const y0 = icy - ryI;
  const x1 = icx + rxI + 1;
  const y1 = icy + ryI + 1;
  if (x1 <= 0 || y1 <= 0 || x0 >= fw || y0 >= fh) return;
  const dx0 = Math.max(0, x0);
  const dy0 = Math.max(0, y0);
  const dx1 = Math.min(fw, x1);
  const dy1 = Math.min(fh, y1);
  const kx0 = dx0 - x0;
  const ky0 = dy0 - y0;
  const kw = 2 * rxI + 1;
  const kern = getWendlandKern(sc, rxI, ryI);
  for (let y = dy0, ky = ky0; y < dy1; y++, ky++) {
    const fRow = y * fw;
    const kRow = ky * kw - dx0 + kx0;
    for (let x = dx0; x < dx1; x++) {
      field[fRow + x] += kern[kRow + x] * weight;
    }
  }
}

function stampFluidCapsule(
  sc: AnimFrameScratch,
  field: Float32Array,
  fw: number,
  fh: number,
  xA: number,
  yA: number,
  xB: number,
  yB: number,
  rA: number,
  rB: number,
  weight: number
): void {
  const dist = Math.hypot(xB - xA, yB - yA);
  const rMin = Math.max(1.2, Math.min(rA, rB));
  const steps = Math.max(2, Math.min(28, Math.ceil(dist / Math.max(1.8, rMin * 0.65)) + 1));
  const stepLen = dist / Math.max(1, steps - 1);
  const gain = Math.min(1.0, Math.max(0.32, stepLen / Math.max(1.0, (rA + rB) * 0.52)));
  const wEff = weight * gain;
  const denom = Math.max(1, steps - 1);
  for (let i = 0; i < steps; i++) {
    const u = i / denom;
    const pr = rA + (rB - rA) * u;
    stampFluidBlob(sc, field, fw, fh, xA + (xB - xA) * u, yA + (yB - yA) * u, pr, pr, wEff);
  }
}

function stampFluidTeardrop(
  sc: AnimFrameScratch,
  field: Float32Array,
  fw: number,
  fh: number,
  cx: number,
  cy: number,
  r: number,
  stretch: number,
  weight = 0.94
): void {
  stampFluidBlob(sc, field, fw, fh, cx, cy, r * 1.04, r * (1.0 + 0.24 * stretch), weight);
  stampFluidBlob(
    sc,
    field,
    fw,
    fh,
    cx,
    cy - r * (0.66 + 0.44 * stretch),
    r * 0.68,
    r * (0.86 + 0.52 * stretch),
    weight * 0.74
  );
  if (stretch > 0.3) {
    stampFluidBlob(
      sc,
      field,
      fw,
      fh,
      cx,
      cy - r * (1.32 + 0.82 * stretch),
      r * 0.42,
      r * (0.68 + 0.45 * stretch),
      weight * 0.55
    );
  }
}

function drawPhysicsLiquidFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  cCx: number,
  cCy: number,
  sidePx: number,
  style: string,
  params: StyleRenderContext,
  S: number,
  alphaMul: number,
  beatEnergy: number
): void {
  if (alphaMul <= 0.002 || sidePx < 16) return;
  const cov = params.config.cover;
  const side = Number(sidePx);
  const half = side * 0.5;
  const x0C = cCx - half;
  const y0C = cCy - half;
  const x1C = cCx + half;
  const y1C = cCy + half;

  const widthMul = clampNum(Number(cov.frameWidth) || 1.0, 0.5, 2.2);
  const glowMul = clampNum(cov.frameGlow !== undefined ? Number(cov.frameGlow) : 0.85, 0.0, 1.5);
  const speed = clampNum(Number(cov.frameSpeed) || 1.0, 0.25, 2.5);
  const density = clampNum(Number(cov.frameDensity) || 1.0, 0.3, 2.0);
  const wallReach = clampNum(
    cov.frameWallReach !== undefined ? Number(cov.frameWallReach) : 1.0,
    0.2,
    1.0
  );

  const defaultHex =
    style === 'anim_crimson_blood'
      ? '#B80F1E'
      : style === 'anim_molten_gold'
      ? '#D4AF37'
      : '#CBD5E1';
  const rgbObj = hexToRgb(normalizeHex(cov.frameColor || defaultHex, defaultHex));
  const frC = rgbObj.r;
  const fgC = rgbObj.g;
  const fbC = rgbObj.b;

  const padLr = Math.max(24.0, side * 0.2 * Math.max(0.8, widthMul));
  const padTop = Math.max(22.0, side * 0.16 * Math.max(0.8, widthMul));
  const wallBelow = Math.max(side * 0.28, (H - y1C) * Math.max(0.15, Math.min(1.0, wallReach)));
  const rx0 = Math.max(0, Math.floor(x0C - padLr));
  const rx1 = Math.min(W, Math.ceil(x1C + padLr));
  const ry0 = Math.max(0, Math.floor(y0C - padTop));
  const ry1 = Math.min(H, Math.ceil(y1C + wallBelow));
  const rw = rx1 - rx0;
  const rh = ry1 - ry0;
  if (rw < 16 || rh < 16) return;

  const fscale = Math.min(0.54, Math.max(0.28, 195.0 / Math.max(120.0, side)));
  const fw = Math.max(24, Math.round(rw * fscale));
  const fh = Math.max(24, Math.round(rh * fscale));
  const sx = fw / rw;
  const sy = fh / rh;
  const fx0 = (x0C - rx0) * sx;
  const fy0 = (y0C - ry0) * sy;
  const fx1 = (x1C - rx0) * sx;
  const fy1 = (y1C - ry0) * sy;
  const sF = side * sx;
  const bwF = Math.max(2.6, sF * 0.025 * widthMul);

  const isBlood = style === 'anim_crimson_blood';
  const isGold = style === 'anim_molten_gold';
  const isMercury = !isBlood && !isGold;
  const viscMul = isBlood ? 0.84 : isGold ? 1.28 : 1.0;
  const tEff = Number(t) * speed * (isBlood ? 1.14 : isGold ? 0.78 : 1.0) + 21.5;

  const sc = getAnimFrameScratch(params.runtimeCache);
  const nPix = fw * fh;
  if (sc.cap < nPix) {
    sc.cap = nPix;
    sc.field = new Float32Array(nPix);
    sc.tmp = new Float32Array(nPix);
    sc.fieldS = new Float32Array(nPix);
    sc.alpha = new Float32Array(nPix);
    sc.z = new Float32Array(nPix);
  }
  const field = sc.field;
  field.fill(0, 0, nPix);

  if (!sc.dxqArr || sc.dxqArr.length < fw || !sc.wxArr || !sc.cornerArr) {
    sc.dxqArr = new Float32Array(fw);
    sc.wxArr = new Float32Array(fw);
    sc.cornerArr = new Float32Array(fw);
  }
  const dxqArr = sc.dxqArr;
  const wxArr = sc.wxArr;
  const cornerArr = sc.cornerArr;
  const cxF = (fx0 + fx1) * 0.5;
  const cyF = (fy0 + fy1) * 0.5;
  const hsF = sF * 0.5;
  const invSf = 1.0 / Math.max(1.0, sF);

  for (let x = 0; x < fw; x++) {
    dxqArr[x] = Math.abs(x - cxF) - hsF;
    const ux = (x - fx0) * invSf;
    wxArr[x] =
      0.24 * Math.sin(ux * 19.0 + tEff * 0.85) + 0.18 * Math.sin(ux * 37.0 - (tEff * 1.35 - 1.4));
    const cm = Math.min(Math.abs(ux), Math.abs(1.0 - ux));
    cornerArr[x] = clampNum(1.0 - cm * 3.6, 0.0, 1.0);
  }
  const collarGain = 0.9 + 0.1 * beatEnergy;
  const bwOff = bwF * 0.28;
  for (let y = 0; y < fh; y++) {
    const dyq = Math.abs(y - cyF) - hsF;
    const uy = (y - fy0) * invSf;
    const wy = 0.14 * Math.sin(uy * 23.0 + (tEff * 1.05 + 0.7));
    const bot = clampNum((uy - 0.62) / 0.38, 0.0, 1.0);
    const top = clampNum((0.18 - uy) / 0.18, 0.0, 1.0);
    const baseTerm = 1.0 + 0.38 * wy + 0.46 * bot + 0.16 * top;
    const dyPos = dyq > 0 ? dyq : 0;
    const dyPos2 = dyPos * dyPos;
    const row = y * fw;
    for (let x = 0; x < fw; x++) {
      const dxq = dxqArr[x];
      const dIn = dxq > dyq ? dxq : dyq;
      let sdSq: number;
      if (dIn > 0.0) {
        const dxPos = dxq > 0 ? dxq : 0;
        sdSq = Math.sqrt(dxPos * dxPos + dyPos2);
      } else {
        sdSq = dIn;
      }
      const thickLocal = bwF * (baseTerm + 0.38 * wxArr[x] + 0.32 * bot * cornerArr[x]);
      const denom = Math.max(1.35, thickLocal * 1.18);
      const dc = Math.abs(sdSq - bwOff) / denom;
      if (dc < 1.0) {
        const ck = 1.0 - dc * dc;
        field[row + x] = ck * ck * collarGain;
      }
    }
  }

  // Top overhang beads
  const nTop = Math.max(4, Math.round(7 * density));
  for (let i = 0; i < nTop; i++) {
    const sd = 1001 + i * 73;
    const ux = 0.06 + 0.88 * ((i + 0.2 + 0.6 * animRand01(sd)) / nTop);
    const per = 7.5 + 6.5 * animRand01(sd + 1);
    const ph = animRand01(sd + 2) * per;
    const cyc = animMod(tEff + ph, per) / per;
    const hang =
      (0.015 + 0.042 * animRand01(sd + 3)) * (0.35 + 0.65 * Math.sin(cyc * Math.PI)) * sF * widthMul;
    const rB = (0.011 + 0.009 * animRand01(sd + 4)) * sF * Math.max(0.75, widthMul * 0.9);
    const bx = fx0 + ux * sF;
    const by0 = fy0 + bwF * 0.1;
    const by1 = by0 + hang;
    stampFluidCapsule(sc, field, fw, fh, bx, by0, bx, by1, rB * 0.94, rB * 0.72, 0.8);
    stampFluidBlob(sc, field, fw, fh, bx, by1, rB * 1.02, rB * 1.12, 0.88);
  }

  // Side runners
  const nSidePer = Math.max(3, Math.round(5 * density));
  for (const sideSign of [-1, 1]) {
    const railX = sideSign < 0 ? fx0 - bwF * 0.26 : fx1 + bwF * 0.26;
    for (let j = 0; j < nSidePer; j++) {
      const sd = 3100 + (sideSign < 0 ? 0 : 500) + j * 97;
      const per = (5.8 + 5.2 * animRand01(sd)) * viscMul;
      const ph = animRand01(sd + 1) * per;
      const u = animMod(tEff + ph, per) / per;
      const uyStart = 0.05 + 0.3 * animRand01(sd + 2);
      const uyNow = uyStart + (1.03 - uyStart) * Math.pow(u, 1.42);
      const rRun =
        (0.012 + 0.01 * animRand01(sd + 3)) *
        sF *
        (0.74 + 0.5 * u) *
        Math.max(0.75, widthMul * 0.9);
      const outN = sideSign * rRun * 0.46;
      const px = railX + outN;
      const py = fy0 + uyNow * sF;
      const trTop = fy0 + Math.max(uyStart, uyNow - 0.36) * sF;
      stampFluidCapsule(
        sc,
        field,
        fw,
        fh,
        railX + outN * 0.35,
        trTop,
        px,
        py - rRun * 0.4,
        rRun * 0.42,
        rRun * 0.68,
        0.62
      );
      stampFluidTeardrop(sc, field, fw, fh, px, py, rRun, 0.36 + 0.45 * u, 0.88);
    }
  }

  // Bottom & corner emitters with catenoid pinch-off, teardrops, trails & bottom pooling
  const wallBotF = (Math.min(H - 2.0, y1C + wallBelow - 2.0) - ry0) * sy;
  const wallSpan = Math.max(8.0, wallBotF - fy1);
  const nEmit = Math.max(7, Math.round(15 * density));
  const gBase = sF * (isBlood ? 1.22 : isGold ? 0.74 : 0.94);
  const dragBase = isBlood ? 1.12 : isGold ? 1.95 : 1.4;

  for (let i = 0; i < nEmit; i++) {
    const sd = 5000 + i * 131;
    let ux: number;
    let cBoost: number;
    if (i === 0) {
      ux = 0.002 + 0.014 * animRand01(sd);
      cBoost = 1.38;
    } else if (i === nEmit - 1) {
      ux = 0.998 - 0.014 * animRand01(sd);
      cBoost = 1.38;
    } else {
      ux = clampNum(
        0.045 + 0.91 * ((i - 0.5 + 0.65 * (animRand01(sd) - 0.5)) / Math.max(1.0, nEmit - 2)),
        0.03,
        0.97
      );
      cBoost = ux < 0.14 || ux > 0.86 ? 1.16 : 1.0;
    }

    const ex0 = fx0 + ux * sF;
    const ey0 = fy1 + bwF * 0.26;
    const rMax =
      (0.0155 + 0.014 * animRand01(sd + 1)) * sF * cBoost * Math.max(0.72, widthMul * 0.9);
    const tHang = (2.1 + 3.2 * animRand01(sd + 2)) * viscMul;
    const tFallW = (3.2 + 2.8 * animRand01(sd + 3)) * viscMul;
    const tCycle = tHang + tFallW;
    const phase = animRand01(sd + 4) * tCycle * 3.7;
    const mAmp = (0.004 + 0.011 * animRand01(sd + 5)) * sF;
    const mK1 = (5.2 + 4.4 * animRand01(sd + 6)) / Math.max(20.0, sF);
    const mP1 = animRand01(sd + 7) * 6.2831853;
    const invRamp = 1.0 / Math.max(12.0, sF * 0.16);

    const cycNow = Math.floor((tEff + phase) / tCycle);
    for (const kBack of [2, 1, 0]) {
      const ck = cycNow - kBack;
      const cSd = sd + (ck & 0xffff) * 17;
      const tau = tEff + phase - ck * tCycle;
      if (tau < 0.0) continue;
      const szVar = 0.82 + 0.36 * animRand01(cSd + 9);
      const rDrop = rMax * szVar;
      const lCrit = rDrop * (isBlood ? 3.75 : isGold ? 3.0 : 3.35);
      const phCk = mP1 + animMod(ck, 7) * 0.42;

      if (tau < tHang) {
        const u = tau / Math.max(0.1, tHang);
        const rCur = rDrop * (0.44 + 0.56 * Math.pow(u, 0.55));
        const lCur = lCrit * (0.2 * u + 0.8 * Math.pow(u, 3.1)) * (1.0 + 0.07 * beatEnergy * u);
        const yTip = ey0 + lCur;
        stampFluidBlob(sc, field, fw, fh, ex0, ey0 + rCur * 0.16, rCur * 1.52, rCur * 0.86, 0.9);
        const pinchU = animSmoothstep(0.64, 1.0, u);
        const rNeck = rCur * Math.max(0.2, 0.68 - 0.48 * pinchU);
        const nSeg = Math.max(4, Math.min(14, Math.ceil(lCur / Math.max(2.0, rCur * 0.55))));
        for (let si = 0; si < nSeg; si++) {
          const su = si / Math.max(1, nSeg);
          const pyS = ey0 + lCur * su;
          const dyW = Math.max(0.0, pyS - ey0);
          const pxS = ex0 + mAmp * Math.sin(dyW * mK1 + phCk) * Math.min(1.0, dyW * invRamp);
          let radS: number;
          if (su < 0.58) {
            const uu = su / 0.58;
            const wUu = Math.pow(1.0 - uu, 1.6);
            radS = rCur * 1.12 * wUu + rNeck * (1.0 - wUu);
          } else {
            const uu = (su - 0.58) / 0.42;
            radS = rNeck * (1.0 - uu * uu) + rCur * (uu * uu);
          }
          stampFluidBlob(sc, field, fw, fh, pxS, pyS, radS, radS * 1.12, 0.62);
        }
        const dyTip = Math.max(0.0, yTip - ey0);
        const xTip = ex0 + mAmp * Math.sin(dyTip * mK1 + phCk) * Math.min(1.0, dyTip * invRamp);
        stampFluidTeardrop(sc, field, fw, fh, xTip, yTip, rCur * 1.06, 0.25 + 0.55 * u, 0.96);
      } else {
        const sFall = tau - tHang;
        if (sFall < 0.85) {
          const rec = Math.exp(-7.5 * sFall) * Math.abs(Math.cos(14.0 * sFall));
          const ls = lCrit * 0.36 * rec;
          if (ls > 0.8) {
            stampFluidCapsule(
              sc,
              field,
              fw,
              fh,
              ex0,
              ey0,
              ex0,
              ey0 + ls,
              rDrop * 0.88,
              rDrop * 0.38,
              0.76
            );
          }
        }
        const massF = Math.max(0.55, szVar);
        const gamma = (dragBase / Math.pow(massF, 0.75)) * ((ck & 1) === 1 ? 0.86 : 1.0);
        const vTerm = (gBase * (0.82 + 0.38 * animRand01(cSd + 11))) / Math.max(0.25, gamma);
        const v0 = rDrop * 1.4;
        const eGs = Math.exp(-gamma * sFall);
        const vNow = v0 * eGs + vTerm * (1.0 - eGs);
        const yRaw =
          ey0 + lCrit + vTerm * sFall + ((v0 - vTerm) / Math.max(0.15, gamma)) * (1.0 - eGs);

        const hitBot = yRaw >= wallBotF;
        const yDrop = Math.min(wallBotF, yRaw);
        const trailAge = Math.max(0.0, sFall - 1.2);
        const trailLife = Math.max(0.0, 1.0 - trailAge / (tCycle * 1.95));

        if (trailLife > 0.04 && yDrop > ey0 + 2.0) {
          const yTs = ey0 + lCrit * 0.28;
          const yTe = yDrop - (hitBot ? 0.0 : rDrop * 0.75);
          const trLen = yTe - yTs;
          if (trLen > 2.0) {
            const nTr = Math.max(4, Math.min(26, Math.ceil(trLen / Math.max(4.0, rDrop * 0.95))));
            const rTrB = rDrop * (isBlood ? 0.44 : 0.4) * (0.58 + 0.42 * trailLife);
            const dy0T = Math.max(0.0, yTs - ey0);
            let pxP = ex0 + mAmp * Math.sin(dy0T * mK1 + phCk) * Math.min(1.0, dy0T * invRamp);
            let pyP = yTs;
            const kBead = 0.34 / Math.max(1.0, rDrop * 0.25);
            for (let ti = 1; ti <= nTr; ti++) {
              const tu = ti / nTr;
              const ty = yTs + trLen * tu;
              const dyT = Math.max(0.0, ty - ey0);
              const tx = ex0 + mAmp * Math.sin(dyT * mK1 + phCk) * Math.min(1.0, dyT * invRamp);
              const bm = 0.8 + 0.28 * Math.sin(ty * kBead + cSd);
              const wTr = (0.54 + 0.24 * tu) * trailLife;
              const rs = Math.max(1.4, rTrB * (0.72 + 0.42 * tu) * bm);
              stampFluidBlob(
                sc,
                field,
                fw,
                fh,
                (pxP + tx) * 0.5,
                (pyP + ty) * 0.5,
                rs,
                Math.max(rs * 1.55, (ty - pyP) * 0.85),
                wTr
              );
              pxP = tx;
              pyP = ty;
            }
          }
        }

        const dyD = Math.max(0.0, yDrop - ey0);
        const xDrop = ex0 + mAmp * Math.sin(dyD * mK1 + phCk) * Math.min(1.0, dyD * invRamp);
        if (!hitBot) {
          const dNorm = (yDrop - ey0) / Math.max(10.0, wallSpan);
          const rLive = rDrop * Math.max(0.72, 1.0 - 0.16 * dNorm);
          const stretch = Math.min(1.35, vNow / Math.max(10.0, sF * 0.55));
          stampFluidTeardrop(sc, field, fw, fh, xDrop, yDrop, rLive, stretch, 0.98);
        } else {
          const tHit = (yRaw - wallBotF) / Math.max(8.0, vNow);
          const pFade = Math.max(0.0, 1.0 - tHit / (tCycle * 1.75));
          if (pFade > 0.03) {
            const spr = 1.0 + Math.min(2.4, tHit * 2.2);
            const rxP = rDrop * (1.3 + 0.95 * spr);
            const ryP = Math.max(2.0, rDrop * (0.88 / (1.0 + 0.45 * spr)));
            stampFluidBlob(sc, field, fw, fh, xDrop, wallBotF - ryP * 0.25, rxP, ryP, 0.94 * pFade);
            if (tHit < 0.26) {
              const su = tHit / 0.26;
              const sr = Math.max(1.1, rDrop * 0.36 * (1.0 - su));
              const sdx = rDrop * (1.1 + 1.45 * su);
              const sdy = rDrop * 0.95 * Math.sin(su * Math.PI);
              stampFluidBlob(sc, field, fw, fh, xDrop - sdx, wallBotF - sdy, sr, sr, 0.78 * (1.0 - su));
              stampFluidBlob(sc, field, fw, fh, xDrop + sdx, wallBotF - sdy, sr, sr, 0.78 * (1.0 - su));
            }
          }
        }

        if (kBack <= 1 && sFall < tCycle * 0.95) {
          const gSat = gamma * 2.15;
          const vtSat = (gBase * 0.52) / Math.max(0.3, gSat);
          const eSat = Math.exp(-gSat * sFall);
          const ySat =
            ey0 + lCrit * 0.58 + vtSat * sFall - (vtSat / Math.max(0.2, gSat)) * (1.0 - eSat);
          if (ySat < wallBotF - 1.5) {
            const dyS = Math.max(0.0, ySat - ey0);
            const xSat =
              ex0 +
              mAmp * Math.sin(dyS * mK1 + phCk) * Math.min(1.0, dyS * invRamp) +
              ((cSd & 1) === 0 ? 1 : -1) * rDrop * 0.22;
            const rSat = Math.max(1.4, rDrop * 0.38);
            stampFluidBlob(sc, field, fw, fh, xSat, ySat, rSat, rSat * 1.3, 0.84);
          }
        }
      }
    }
  }

  // Separable 3-tap Gaussian smoothing + alpha/dome height field
  const tmp = sc.tmp;
  const fieldS = sc.fieldS;
  for (let y = 0; y < fh; y++) {
    const row = y * fw;
    tmp[row] = field[row] * 0.75 + field[row + 1] * 0.25;
    for (let x = 1; x < fw - 1; x++) {
      tmp[row + x] = field[row + x - 1] * 0.25 + field[row + x] * 0.5 + field[row + x + 1] * 0.25;
    }
    tmp[row + fw - 1] = field[row + fw - 2] * 0.25 + field[row + fw - 1] * 0.75;
  }
  for (let y = 0; y < fh; y++) {
    const yUp = y > 0 ? (y - 1) * fw : 0;
    const yMid = y * fw;
    const yDn = y < fh - 1 ? (y + 1) * fw : (fh - 1) * fw;
    for (let x = 0; x < fw; x++) {
      fieldS[yMid + x] = tmp[yUp + x] * 0.25 + tmp[yMid + x] * 0.5 + tmp[yDn + x] * 0.25;
    }
  }

  const alphaArr = sc.alpha;
  const zArr = sc.z;
  const T0 = 0.33;
  const invRange = 1.0 / (0.44 - 0.33);
  const invDome = 1.0 / 0.68;
  let anyActive = false;
  for (let i = 0; i < nPix; i++) {
    const fsVal = fieldS[i];
    if (fsVal <= T0) {
      alphaArr[i] = 0.0;
      zArr[i] = 0.0;
    } else {
      let a = (fsVal - T0) * invRange;
      if (a > 1.0) a = 1.0;
      a = a * a * (3.0 - 2.0 * a);
      alphaArr[i] = a;
      if (a > 0.004) anyActive = true;
      let dm = (fsVal - T0) * invDome;
      if (dm > 1.0) dm = 1.0;
      const om = 1.0 - dm;
      zArr[i] = Math.sqrt(Math.max(0.0, 1.0 - om * om));
    }
  }
  if (!anyActive) return;

  if (sc.fw !== fw || sc.fh !== fh || !sc.liqImg || !sc.shImg || !sc.glImg) {
    sc.fw = fw;
    sc.fh = fh;
    sc.liqCv.width = fw;
    sc.liqCv.height = fh;
    sc.shCv.width = fw;
    sc.shCv.height = fh;
    sc.glCv.width = fw;
    sc.glCv.height = fh;
    sc.liqImg = sc.liqCv.getContext('2d')!.createImageData(fw, fh);
    sc.shImg = sc.shCv.getContext('2d')!.createImageData(fw, fh);
    sc.glImg = sc.glCv.getContext('2d')!.createImageData(fw, fh);
  }
  const liqD = sc.liqImg.data;
  const shD = sc.shImg.data;
  const wantGlow =
    glowMul > 0.05 && (isGold || (isBlood && glowMul > 0.25) || (isMercury && glowMul > 0.35));
  const glD = wantGlow ? sc.glImg.data : null;
  liqD.fill(0);
  shD.fill(0);
  if (glD) glD.fill(0);

  const bump = isMercury ? 3.8 : isBlood ? 3.3 : 3.6;
  const trM = 212.0 * 0.8 + frC * 0.2;
  const tgM = 222.0 * 0.8 + fgC * 0.2;
  const tbM = 240.0 * 0.8 + fbC * 0.2;
  const grG = Math.max(145.0, frC);
  const ggG = Math.max(105.0, fgC);
  const gbG = Math.max(25.0, fbC);
  const gColR = isGold ? frC : 180;
  const gColG = isGold ? fgC : isBlood ? 14 : 198;
  const gColB = isGold ? fbC : isBlood ? 22 : 222;
  const glS =
    (isGold ? 0.32 : isBlood ? 0.2 : 0.14) * Math.min(1.4, glowMul) * (1.0 + 0.45 * beatEnergy);

  for (let y = 0; y < fh; y++) {
    const yUp = y > 0 ? (y - 1) * fw : 0;
    const yMid = y * fw;
    const yDn = y < fh - 1 ? (y + 1) * fw : (fh - 1) * fw;
    for (let x = 0; x < fw; x++) {
      const idx = yMid + x;
      let aM = alphaArr[idx];
      if (aM <= 0.004) continue;

      const xL = x > 0 ? x - 1 : 0;
      const xR = x < fw - 1 ? x + 1 : fw - 1;
      const gx =
        (zArr[yUp + xR] - zArr[yUp + xL] + 2.0 * (zArr[yMid + xR] - zArr[yMid + xL]) + (zArr[yDn + xR] - zArr[yDn + xL])) *
        0.25;
      const gy =
        (zArr[yDn + xL] - zArr[yUp + xL] + 2.0 * (zArr[yDn + x] - zArr[yUp + x]) + (zArr[yDn + xR] - zArr[yUp + xR])) *
        0.25;

      let nx = -gx * bump;
      let ny = -gy * bump;
      let nz = 1.0;
      const invL = 1.0 / Math.sqrt(nx * nx + ny * ny + 1.000001);
      nx *= invL;
      ny *= invL;
      nz *= invL;
      const rx = 2.0 * nz * nx;
      const ry = 2.0 * nz * ny;

      const ndh1 = clampNum(nx * -0.34 + ny * -0.42 + nz * 0.842, 0.0, 1.0);
      const specSharp = ndh1 > 0.72 ? Math.pow(ndh1, 76.0) : 0.0;
      const specBroad = ndh1 > 0.2 ? Math.pow(ndh1, 14.0) : 0.0;
      const ndh2 = clampNum(nx * 0.45 + ny * 0.36 + nz * 0.817, 0.0, 1.0);
      const specRim = ndh2 > 0.55 ? Math.pow(ndh2, 34.0) : 0.0;
      const diff = clampNum(nx * -0.48 + ny * -0.6 + nz * 0.64, 0.0, 1.0);
      const fresnel = Math.pow(clampNum(1.0 - nz, 0.0, 1.0), 2.2);
      const e1In = clampNum(1.0 - Math.abs(ry * 1.35 + rx * 0.65 + 0.42), 0.0, 1.0);
      const envR1 = e1In > 0.08 ? Math.pow(e1In, 6.5) : 0.0;
      const e2In = clampNum(1.0 - Math.abs(ry * 1.1 - rx * 0.9 - 0.55), 0.0, 1.0);
      const envR2 = e2In > 0.08 ? Math.pow(e2In, 8.0) : 0.0;

      let rr: number;
      let gg: number;
      let bb: number;
      if (isMercury) {
        const et = envR1 * 0.74 + envR2 * 0.38;
        rr =
          4.0 +
          diff * 10.0 +
          fresnel * (trM * 0.78) +
          et * (trM * 0.9) +
          specBroad * 28.0 +
          specSharp * 255.0 +
          specRim * 118.0;
        gg =
          5.0 +
          diff * 12.0 +
          fresnel * (tgM * 0.8) +
          et * (tgM * 0.92) +
          specBroad * 32.0 +
          specSharp * 255.0 +
          specRim * 126.0;
        bb =
          8.0 +
          diff * 15.0 +
          fresnel * (tbM * 0.86) +
          et * (tbM * 0.96) +
          specBroad * 38.0 +
          specSharp * 255.0 +
          specRim * 142.0;
      } else if (isBlood) {
        const zM = zArr[idx];
        const trans = Math.exp(-zM * 2.35);
        const cbot = Math.max(0.0, ny) * (1.0 - zM * 0.45);
        rr =
          34.0 +
          trans * 178.0 +
          cbot * 72.0 +
          diff * 34.0 +
          fresnel * 64.0 +
          envR1 * 54.0 +
          specBroad * 30.0 +
          specSharp * 248.0 +
          specRim * 95.0;
        gg =
          2.0 +
          trans * 12.0 +
          cbot * 4.0 +
          diff * 4.0 +
          envR1 * 24.0 +
          specSharp * 218.0 +
          specRim * 48.0;
        bb =
          4.0 +
          trans * 16.0 +
          cbot * 6.0 +
          diff * 5.0 +
          envR1 * 28.0 +
          specSharp * 228.0 +
          specRim * 54.0;
        aM = aM * clampNum(0.68 + zM * 0.32, 0.0, 1.0);
      } else {
        const et = envR1 * 0.85 + envR2 * 0.45;
        rr =
          grG * (0.24 + diff * 0.42 + fresnel * 0.65 + et * 0.95) +
          specBroad * 65.0 +
          specSharp * 255.0 +
          specRim * 135.0;
        gg =
          ggG * (0.2 + diff * 0.4 + fresnel * 0.62 + et * 0.92) +
          specBroad * 52.0 +
          specSharp * 248.0 +
          specRim * 112.0;
        bb =
          gbG * (0.14 + diff * 0.3 + fresnel * 0.5 + et * 0.72) +
          specBroad * 22.0 +
          specSharp * 222.0 +
          specRim * 68.0;
      }

      const o = idx << 2;
      liqD[o] = rr > 255 ? 255 : rr < 0 ? 0 : rr | 0;
      liqD[o + 1] = gg > 255 ? 255 : gg < 0 ? 0 : gg | 0;
      liqD[o + 2] = bb > 255 ? 255 : bb < 0 ? 0 : bb | 0;
      liqD[o + 3] = Math.round(clampNum(aM, 0.0, 1.0) * 255.0);
      shD[o + 3] = Math.round(clampNum(aM * 0.68, 0.0, 0.85) * 255.0);
      if (glD) {
        glD[o] = gColR;
        glD[o + 1] = gColG;
        glD[o + 2] = gColB;
        glD[o + 3] = Math.round(clampNum(aM * glS, 0.0, 1.0) * 255.0);
      }
    }
  }

  sc.liqCv.getContext('2d')?.putImageData(sc.liqImg, 0, 0);
  sc.shCv.getContext('2d')?.putImageData(sc.shImg, 0, 0);
  if (glD) sc.glCv.getContext('2d')?.putImageData(sc.glImg, 0, 0);

  const am = clampNum(alphaMul, 0.0, 1.0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = am;
  ctx.filter = `blur(${Math.max(1.5, 2.8 * S).toFixed(1)}px)`;
  ctx.drawImage(sc.shCv, rx0 + 3.0 * S, ry0 + 5.0 * S, rw, rh);
  if (glD) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = `blur(${Math.max(3.0, 8.5 * S).toFixed(1)}px)`;
    ctx.drawImage(sc.glCv, rx0, ry0, rw, rh);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.globalAlpha = am;
  ctx.drawImage(sc.liqCv, rx0, ry0, rw, rh);
  ctx.restore();
}

function drawPhysicsLuminousFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  cCx: number,
  cCy: number,
  sidePx: number,
  style: string,
  params: StyleRenderContext,
  S: number,
  alphaMul: number,
  beatEnergy: number
): void {
  if (alphaMul <= 0.002 || sidePx < 16) return;
  const cov = params.config.cover;
  const side = Number(sidePx);
  const half = side * 0.5;
  const widthMul = clampNum(Number(cov.frameWidth) || 1.0, 0.5, 2.2);
  const glowMul = clampNum(cov.frameGlow !== undefined ? Number(cov.frameGlow) : 0.85, 0.0, 1.5);
  const speed = clampNum(Number(cov.frameSpeed) || 1.0, 0.25, 2.5);
  const density = clampNum(Number(cov.frameDensity) || 1.0, 0.3, 2.0);

  const defaultHex =
    style === 'anim_neon_plasma'
      ? '#00E5FF'
      : style === 'anim_electric_arc'
      ? '#38BDF8'
      : '#E2E8F0';
  const rgbObj = hexToRgb(normalizeHex(cov.frameColor || defaultHex, defaultHex));
  const frC = rgbObj.r;
  const fgC = rgbObj.g;
  const fbC = rgbObj.b;
  const secR = Math.round(clampNum(255.0 - frC * 0.45 + fbC * 0.35, 40.0, 255.0));
  const secG = Math.round(clampNum(fgC * 0.55 + 65.0, 35.0, 255.0));
  const secB = Math.round(clampNum(255.0 - fgC * 0.35 + frC * 0.25, 60.0, 255.0));

  const pad = Math.max(36, Math.round(side * 0.24 * Math.max(0.85, Math.min(1.5, widthMul))));
  const x0C = cCx - half;
  const y0C = cCy - half;
  const rx0 = Math.max(0, Math.floor(x0C - pad));
  const ry0 = Math.max(0, Math.floor(y0C - pad));
  const rx1 = Math.min(W, Math.ceil(x0C + side + pad));
  const ry1 = Math.min(H, Math.ceil(y0C + side + pad));
  const rw = rx1 - rx0;
  const rh = ry1 - ry0;
  if (rw < 16 || rh < 16) return;

  const lx0 = x0C - rx0;
  const ly0 = y0C - ry0;
  const lx1 = lx0 + side;
  const ly1 = ly0 + side;
  const bw = Math.max(2.0, side * 0.014 * widthMul);
  const tEff = Number(t) * speed;
  const pulse = 1.0 + 0.35 * beatEnergy;

  const sc = getAnimFrameScratch(params.runtimeCache);
  const lumCv = sc.lumCv;
  if (lumCv.width !== rw || lumCv.height !== rh) {
    lumCv.width = rw;
    lumCv.height = rh;
  }
  const lctx = lumCv.getContext('2d');
  if (!lctx) return;

  lctx.clearRect(0, 0, rw, rh);
  lctx.save();
  lctx.lineCap = 'round';
  lctx.lineJoin = 'round';

  if (style === 'anim_neon_plasma') {
    const tubeW = Math.max(2, bw * 1.15);
    const coreW = Math.max(1, bw * 0.42);
    const ox = lx0 - bw * 0.35;
    const oy = ly0 - bw * 0.35;
    const os = side + bw * 0.7;
    lctx.strokeStyle = `rgba(${frC},${fgC},${fbC},0.65)`;
    lctx.lineWidth = tubeW;
    lctx.strokeRect(ox, oy, os, os);
    lctx.strokeStyle = `rgba(${Math.min(255, Math.round(frC * 0.4 + 155))},${Math.min(
      255,
      Math.round(fgC * 0.4 + 155)
    )},${Math.min(255, Math.round(fbC * 0.4 + 155))},0.61)`;
    lctx.lineWidth = coreW;
    lctx.strokeRect(ox, oy, os, os);

    const tailLen = 0.72 * Math.min(1.35, Math.max(0.65, density));
    const nSteps = 38;
    for (let ci = 0; ci < 2; ci++) {
      const dirS = ci === 0 ? 1.0 : -1.0;
      const head = animMod(tEff * (ci === 0 ? 0.68 : 0.52) * dirS + ci * 2.0, 4.0);
      const cR = ci === 0 ? frC : secR;
      const cG = ci === 0 ? fgC : secG;
      const cB = ci === 0 ? fbC : secB;
      const pts: Array<[number, number]> = [];
      for (let k = 0; k <= nSteps; k++) {
        const u = k / nSteps;
        const sPos = animMod(head - dirS * u * tailLen, 4.0);
        const [px, py, nx, ny] = animPerimPoint(sPos, ox, oy, os);
        const wob = Math.sin(u * 14.0 - tEff * 6.0 + ci * 2.1) * bw * 0.3 * (1.0 - u);
        pts.push([px + nx * wob, py + ny * wob]);
      }
      for (let k = 0; k < nSteps; k++) {
        const u = k / nSteps;
        const fade = Math.pow(1.0 - u, 1.65);
        const lwOut = Math.max(1, bw * (2.6 * fade + 0.45) * pulse);
        const lwIn = Math.max(1, bw * (1.15 * fade + 0.25) * pulse);
        lctx.beginPath();
        lctx.moveTo(pts[k][0], pts[k][1]);
        lctx.lineTo(pts[k + 1][0], pts[k + 1][1]);
        lctx.strokeStyle = `rgba(${cR},${cG},${cB},${(0.9 * fade).toFixed(3)})`;
        lctx.lineWidth = lwOut;
        lctx.stroke();
        lctx.strokeStyle = `rgba(255,255,255,${Math.pow(fade, 0.8).toFixed(3)})`;
        lctx.lineWidth = lwIn;
        lctx.stroke();
      }
      const hr = Math.max(2.5, bw * 1.45 * pulse);
      lctx.fillStyle = 'rgba(255,255,255,0.98)';
      lctx.beginPath();
      lctx.arc(pts[0][0], pts[0][1], hr, 0, Math.PI * 2);
      lctx.fill();
    }

    const nSparks = Math.max(10, Math.round(26 * density));
    for (let si = 0; si < nSparks; si++) {
      const sd = 7100 + si * 59;
      const per = 1.6 + 2.2 * animRand01(sd);
      const ph = animRand01(sd + 1) * per;
      const cyc = Math.floor((tEff + ph) / per);
      const u = animMod(tEff + ph, per) / per;
      const sEdge = animRand01(sd + (cyc & 0xffff) * 13 + 2) * 4.0;
      const [ex, ey, nx, ny] = animPerimPoint(sEdge, ox, oy, os);
      const driftOut = (bw * 0.8 + pad * 0.55 * animRand01(sd + 3)) * Math.pow(u, 0.82);
      const driftUp = pad * 0.42 * u * (0.4 + 0.6 * animRand01(sd + 4));
      const swirl = Math.sin(u * 8.0 + sd) * bw * 1.1;
      const sxP = ex + nx * driftOut + -ny * swirl;
      const syP = ey + ny * driftOut - driftUp;
      const life = Math.pow(Math.max(0.0, Math.sin(u * Math.PI)), 0.7);
      const sr = Math.max(1.0, bw * (0.32 + 0.4 * animRand01(sd + 5)) * (1.0 - 0.55 * u));
      const isPrim = si % 3 !== 0;
      const cR = isPrim ? frC : secR;
      const cG = isPrim ? fgC : secG;
      const cB = isPrim ? fbC : secB;
      const aS = clampNum(0.92 * life, 0.0, 1.0);
      lctx.fillStyle = `rgba(${cR},${cG},${cB},${(aS * 0.65).toFixed(3)})`;
      lctx.beginPath();
      lctx.arc(sxP, syP, sr * 1.6, 0, Math.PI * 2);
      lctx.fill();
      lctx.fillStyle = `rgba(255,255,255,${aS.toFixed(3)})`;
      lctx.beginPath();
      lctx.arc(sxP, syP, sr * 0.75, 0, Math.PI * 2);
      lctx.fill();
    }
  } else if (style === 'anim_electric_arc') {
    lctx.strokeStyle = `rgba(${frC},${fgC},${fbC},0.47)`;
    lctx.lineWidth = Math.max(1, bw * 0.7);
    lctx.strokeRect(lx0 - bw * 0.25, ly0 - bw * 0.25, side + bw * 0.5, side + bw * 0.5);

    const stepIdx = Math.floor(tEff * 12.0);
    const subF = tEff * 12.0 - stepIdx;
    const nLayers = density >= 0.7 ? 2 : 1;
    const nSegs = Math.max(14, Math.round(20 * Math.min(1.5, Math.max(0.6, density))));
    const ampBase = Math.max(4.0, side * 0.026 * widthMul * (1.0 + 0.42 * beatEnergy));
    const corners: Array<[number, number]> = [
      [lx0 - bw * 0.25, ly0 - bw * 0.25],
      [lx1 + bw * 0.25, ly0 - bw * 0.25],
      [lx1 + bw * 0.25, ly1 + bw * 0.25],
      [lx0 - bw * 0.25, ly1 + bw * 0.25],
    ];
    const normals: Array<[number, number]> = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    const forkStep = Math.max(3, Math.round(5 / Math.max(0.5, density)));

    for (let lay = 0; lay < nLayers; lay++) {
      const ampL = ampBase * (lay === 0 ? 1.0 : 0.62);
      const lwG = Math.max(2, bw * (lay === 0 ? 1.65 : 1.05));
      const lwC = Math.max(1, bw * (lay === 0 ? 0.62 : 0.36));
      for (let ei = 0; ei < 4; ei++) {
        const [p0x, p0y] = corners[ei];
        const [p1x, p1y] = corners[(ei + 1) % 4];
        const [nx, ny] = normals[ei];
        const pts: Array<[number, number]> = [];
        for (let k = 0; k <= nSegs; k++) {
          const u = k / nSegs;
          const bx = p0x + (p1x - p0x) * u;
          const by = p0y + (p1y - p0y) * u;
          if (k === 0 || k === nSegs) {
            pts.push([bx, by]);
            continue;
          }
          const env = Math.pow(Math.max(0.0, Math.sin(u * Math.PI)), 0.45);
          const sd0 = 9000 + lay * 1009 + ei * 211 + k * 19 + (stepIdx & 0xffff) * 37;
          const sd1 = 9000 + lay * 1009 + ei * 211 + k * 19 + ((stepIdx + 1) & 0xffff) * 37;
          const j0 = (animRand01(sd0) - 0.5) * 2.0;
          const j1 = (animRand01(sd1) - 0.5) * 2.0;
          const disp = (j0 + (j1 - j0) * subF * 0.45) * ampL * env;
          const px = bx + nx * disp;
          const py = by + ny * disp;
          pts.push([px, py]);

          if (lay === 0 && k % forkStep === 2 && animRand01(sd0 + 7) > 0.42) {
            const flen = ampL * (0.9 + 1.45 * animRand01(sd0 + 8));
            const tangS = (animRand01(sd0 + 9) - 0.5) * 1.4;
            const tx = (p1x - p0x) / Math.max(1.0, side);
            const ty = (p1y - p0y) / Math.max(1.0, side);
            const mx = px + (nx * 0.55 + tx * tangS * 0.5) * flen;
            const my = py + (ny * 0.55 + ty * tangS * 0.5) * flen;
            const exF = px + (nx * 1.05 + tx * tangS) * flen;
            const eyF = py + (ny * 1.05 + ty * tangS) * flen;
            lctx.beginPath();
            lctx.moveTo(px, py);
            lctx.lineTo(mx, my);
            lctx.lineTo(exF, eyF);
            lctx.strokeStyle = `rgba(${frC},${fgC},${fbC},0.76)`;
            lctx.lineWidth = Math.max(1, lwG * 0.5);
            lctx.stroke();
            lctx.strokeStyle = 'rgba(255,255,255,0.84)';
            lctx.lineWidth = 1;
            lctx.stroke();
          }
        }
        lctx.beginPath();
        lctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) lctx.lineTo(pts[k][0], pts[k][1]);
        lctx.strokeStyle = `rgba(${frC},${fgC},${fbC},${lay === 0 ? 0.88 : 0.61})`;
        lctx.lineWidth = lwG;
        lctx.stroke();
        lctx.strokeStyle = `rgba(255,255,255,${lay === 0 ? 0.97 : 0.75})`;
        lctx.lineWidth = lwC;
        lctx.stroke();
      }
    }

    const crR = Math.max(2.5, bw * 1.35 * pulse);
    for (const [cxN, cyN] of corners) {
      lctx.fillStyle = `rgba(${frC},${fgC},${fbC},0.73)`;
      lctx.beginPath();
      lctx.arc(cxN, cyN, crR * 1.8, 0, Math.PI * 2);
      lctx.fill();
      lctx.fillStyle = 'rgba(255,255,255,0.98)';
      lctx.beginPath();
      lctx.arc(cxN, cyN, crR * 0.85, 0, Math.PI * 2);
      lctx.fill();
    }
  } else {
    // anim_luminous_prism
    const bevelW = Math.max(2, bw * 1.55);
    const nSegs = 120;
    const off = bw * 0.55;
    const sLen = side + off * 2.0;
    for (let k = 0; k < nSegs; k++) {
      const s0 = (k / nSegs) * 4.0;
      const s1 = ((k + 1.15) / nSegs) * 4.0;
      const p0 = animPerimPoint(s0, lx0 - off, ly0 - off, sLen);
      const p1 = animPerimPoint(s1, lx0 - off, ly0 - off, sLen);
      const hue = animMod(s0 * 0.25 + tEff * 0.16, 1.0);
      const [pr, pg, pb] = animHsvToRgb255(hue, 0.72, 1.0);
      const mr = pr * 0.62 + frC * 0.38;
      const mg = pg * 0.62 + fgC * 0.38;
      const mb = pb * 0.62 + fbC * 0.38;
      const ang = (s0 / 4.0) * 6.2831853 - tEff * 1.45;
      let caustic =
        Math.pow(Math.max(0.0, Math.cos(ang)), 6.0) +
        0.72 * Math.pow(Math.max(0.0, Math.cos(ang + Math.PI)), 6.0);
      caustic = Math.min(1.0, caustic * pulse);
      const aSeg = clampNum((88 + 165 * caustic) / 255.0, 0.18, 1.0);
      const cr = Math.min(255, Math.round(mr * (1.0 - 0.65 * caustic) + 255.0 * (0.65 * caustic)));
      const cg = Math.min(255, Math.round(mg * (1.0 - 0.65 * caustic) + 255.0 * (0.65 * caustic)));
      const cb = Math.min(255, Math.round(mb * (1.0 - 0.65 * caustic) + 255.0 * (0.65 * caustic)));
      lctx.beginPath();
      lctx.moveTo(p0[0], p0[1]);
      lctx.lineTo(p1[0], p1[1]);
      lctx.strokeStyle = `rgba(${cr},${cg},${cb},${aSeg.toFixed(3)})`;
      lctx.lineWidth = bevelW;
      lctx.stroke();
      if (caustic > 0.22) {
        lctx.strokeStyle = `rgba(255,255,255,${Math.min(1.0, 0.94 * caustic).toFixed(3)})`;
        lctx.lineWidth = Math.max(1, bevelW / 3.0);
        lctx.stroke();
      }
    }

    lctx.strokeStyle = 'rgba(255,255,255,0.65)';
    lctx.lineWidth = Math.max(1, bw * 0.32);
    lctx.strokeRect(lx0, ly0, side, side);

    const cPts: Array<[number, number, number]> = [
      [lx0 - off, ly0 - off, 0.0],
      [lx1 + off, ly0 - off, 1.0],
      [lx1 + off, ly1 + off, 2.0],
      [lx0 - off, ly1 + off, 3.0],
    ];
    for (const [gx, gy, cs] of cPts) {
      const ang = (cs / 4.0) * 6.2831853 - tEff * 1.45;
      let flare =
        Math.pow(Math.max(0.0, Math.cos(ang)), 4.0) +
        0.7 * Math.pow(Math.max(0.0, Math.cos(ang + Math.PI)), 4.0);
      flare = Math.min(1.0, flare * pulse);
      if (flare > 0.12) {
        const arm = bw * (2.6 + 5.2 * flare) * Math.min(1.4, Math.max(0.7, density));
        const wArm = Math.max(1.0, bw * (0.45 + 0.45 * flare));
        lctx.fillStyle = `rgba(255,255,255,${Math.min(0.96, flare).toFixed(3)})`;
        lctx.beginPath();
        lctx.moveTo(gx, gy - arm);
        lctx.lineTo(gx + wArm, gy);
        lctx.lineTo(gx, gy + arm);
        lctx.lineTo(gx - wArm, gy);
        lctx.closePath();
        lctx.fill();
        lctx.beginPath();
        lctx.moveTo(gx - arm, gy);
        lctx.lineTo(gx, gy + wArm);
        lctx.lineTo(gx + arm, gy);
        lctx.lineTo(gx, gy - wArm);
        lctx.closePath();
        lctx.fill();
      }
    }
  }
  lctx.restore();

  const am = clampNum(alphaMul, 0.0, 1.0);
  ctx.save();
  if (glowMul > 0.03) {
    const sig1 = Math.max(1.6, 5.5 * S * glowMul);
    const sig2 = Math.max(3.5, 16.0 * S * glowMul);
    const gGain = Math.min(
      1.85,
      glowMul * (style === 'anim_luminous_prism' ? 0.95 : 1.25) * (1.0 + 0.45 * beatEnergy)
    );
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = `blur(${sig1.toFixed(1)}px)`;
    ctx.globalAlpha = Math.min(1.0, 0.72 * gGain * am);
    ctx.drawImage(lumCv, rx0, ry0);
    ctx.filter = `blur(${sig2.toFixed(1)}px)`;
    ctx.globalAlpha = Math.min(1.0, 0.65 * gGain * am);
    ctx.drawImage(lumCv, rx0, ry0);
    if (0.72 * gGain > 1.05) {
      ctx.filter = `blur(${(sig1 * 0.7).toFixed(1)}px)`;
      ctx.globalAlpha = Math.min(0.65, (0.72 * gGain - 1.0) * am);
      ctx.drawImage(lumCv, rx0, ry0);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.globalAlpha = am;
  ctx.drawImage(lumCv, rx0, ry0);
  ctx.restore();
}

export function drawAnimatedCoverFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  cCx: number,
  cCy: number,
  sidePx: number,
  params: StyleRenderContext,
  S: number,
  alphaMul = 1.0,
  beatEnergy = 0.0
): void {
  const style = normalizeCoverFrameId(params.config.cover.frameId);
  if (!isAnimatedPhysicsFrame(style)) return;
  if (isLiquidPhysicsFrame(style)) {
    drawPhysicsLiquidFrame(ctx, W, H, t, cCx, cCy, sidePx, style, params, S, alphaMul, beatEnergy);
  } else {
    drawPhysicsLuminousFrame(ctx, W, H, t, cCx, cCy, sidePx, style, params, S, alphaMul, beatEnergy);
  }
}
