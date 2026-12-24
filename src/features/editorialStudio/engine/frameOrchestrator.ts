import type { StyleId, StyleRenderContext } from '../types/editorial.types';
import { getStyle } from '../styles/styleRegistry';
import { ensureDefaultStyleRegistered } from '../styles/registerAllStyles';
import {
  applyFadeInBlurIfNeeded,
  computeMasterFadeState,
  getOrCreateCanvas,
  getOutroSignatureSprite,
} from './compositor2D';
import { getOptical35mmWebGL } from './shaders/optical35mmWebGL';

export interface StudioFrameResult {
  activePhaseLabel: string;
  activeWord: string;
}

const SPLIT_SCREEN_STYLES = new Set<StyleId>(['webgl', 'svg', 'organic', 'crystal']);

export function isSplitScreenStyle(styleId: StyleId): boolean {
  return SPLIT_SCREEN_STYLES.has(styleId);
}

/**
 * Unified single-frame render orchestrator shared by BOTH LivePreviewCanvas and
 * RenderEngine full-resolution export. Guarantees 1:1 visual parity across all 18 modes.
 */
export function renderStudioFrame(params: StyleRenderContext): StudioFrameResult {
  ensureDefaultStyleRegistered();

  const styleId = params.config.styleId;
  const plugin = getStyle(styleId) || getStyle('webgl');
  if (!plugin) {
    return { activePhaseLabel: 'Standby', activeWord: '—' };
  }

  const W = Math.max(4, Math.round(params.width));
  const H = Math.max(4, Math.round(params.height));
  const { timeSec: t, durationSec, config: cfg, runtimeCache } = params;

  if (SPLIT_SCREEN_STYLES.has(plugin.id)) {
    // Render split-screen modes (1–4) onto an offscreen scene buffer, then apply
    // Fade-In optical blur + 35mm WebGL Optical Post-Processing (Halation, 24fps Grain, Vignette, Outro Signature).
    const sceneCv = getOrCreateCanvas(runtimeCache, 'orch:sceneCv', W, H);
    const sceneCtx = sceneCv.getContext('2d');
    if (!sceneCtx) {
      return { activePhaseLabel: 'Standby', activeWord: '—' };
    }

    sceneCtx.save();
    sceneCtx.globalCompositeOperation = 'source-over';
    sceneCtx.globalAlpha = 1.0;
    sceneCtx.clearRect(0, 0, W, H);
    sceneCtx.restore();

    const offscreenParams: StyleRenderContext = {
      ...params,
      ctx: sceneCtx,
      canvas: sceneCv,
      width: W,
      height: H,
    };

    const res = plugin.render(offscreenParams);
    const fadeSt = computeMasterFadeState(t, durationSec, cfg);
    const blurredCv = applyFadeInBlurIfNeeded(sceneCv, W, H, fadeSt, cfg, runtimeCache);
    const sigSp =
      fadeSt.sigAlpha > 0.001 ? getOutroSignatureSprite(W, H, cfg, runtimeCache) : null;

    const opticalGl = getOptical35mmWebGL(runtimeCache);
    opticalGl.presentTo2D(params.ctx, blurredCv, W, H, t, cfg, fadeSt, sigSp);

    const activePhaseLabel =
      res?.activePhaseLabel || String(runtimeCache.get('last:activePhase') || plugin.name);
    const activeWord =
      res?.activeWord || String(runtimeCache.get('last:activeWord') || '—');
    return { activePhaseLabel, activeWord };
  }

  // Full-frame modes (5–18) manage their own intro, outro, CRT/halftone/vignette finishing directly.
  params.ctx.save();
  params.ctx.globalCompositeOperation = 'source-over';
  params.ctx.globalAlpha = 1.0;
  params.ctx.clearRect(0, 0, W, H);
  params.ctx.restore();

  const res = plugin.render({
    ...params,
    width: W,
    height: H,
  });

  const activePhaseLabel =
    res?.activePhaseLabel || String(runtimeCache.get('last:activePhase') || plugin.name);
  const activeWord = res?.activeWord || String(runtimeCache.get('last:activeWord') || '—');
  return { activePhaseLabel, activeWord };
}
