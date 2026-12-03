import type {
  ColorRule,
  EditorialStudioConfig,
  TimedLine,
  WordTiming,
} from '../types/editorial.types';
import {
  getInterruptCharColors,
  normalizeHex,
  paintLinesScope,
  paintMatchingTextInScope,
  paintWordInLines,
  sanitizeCharColors,
} from './colorStudio';

export interface CloudUploadedAssetUrls {
  audioUrl?: string;
  coverUrl?: string;
  customBgUrl?: string;
  customFrameUrl?: string;
}

export interface CloudRenderPayloadOptions {
  jobId: string;
  trialMode: boolean;
  trialDurationSec?: number;
}

export interface PythonEditorialPayload {
  job_id: string;
  quality: string;
  fps: 24 | 30 | 60;
  video_codec: 'hevc' | 'h264';
  preview: boolean;
  preview_sec: number;
  audio: string;
  liquid_mode: string;
  editorial_cues: TimedLine[];
  cues: TimedLine[];
  studio_config: EditorialStudioConfig;
  editorial_config: Record<string, unknown>;
}

function sanitizeRemoteAssetUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return '';
  return trimmed;
}

function cloneLinePreservingColors(line: TimedLine, index: number): TimedLine {
  const lineText = String(line.text ?? '');
  const words: WordTiming[] = (line.words || []).map((w) => {
    const wordText = String(w.word ?? w.text ?? '');
    const cleanWordCc = sanitizeCharColors(w.char_colors, wordText.length);
    return {
      ...w,
      word: wordText,
      text: wordText,
      ...(cleanWordCc ? { char_colors: cleanWordCc } : {}),
    };
  });

  const cleanLineCc = sanitizeCharColors(line.char_colors, lineText.length);
  return {
    ...line,
    line_id: typeof line.line_id === 'number' ? line.line_id : index,
    idx: typeof line.idx === 'number' ? line.idx : index,
    text: lineText,
    words,
    ...(cleanLineCc ? { char_colors: cleanLineCc } : {}),
  };
}

/**
 * Resolves existing per-char/per-word colors AND any structured `ColorRule[]`
 * into concrete `char_colors` arrays on each line & word for 1:1 cloud parity.
 */
export function applyColorRulesToLines(
  lines: TimedLine[],
  colorRules: ColorRule[] = [],
): TimedLine[] {
  let result: TimedLine[] = (lines || []).map((line, idx) => cloneLinePreservingColors(line, idx));

  for (const rule of colorRules || []) {
    if (!rule) continue;
    const normColor = normalizeHex(rule.color, '');
    if (!normColor) continue;

    const matchingIndices =
      rule.lineId < 0
        ? result.map((_, idx) => idx)
        : result.reduce<number[]>((acc, line, idx) => {
            if (line.line_id === rule.lineId || idx === rule.lineId) acc.push(idx);
            return acc;
          }, []);

    if (!matchingIndices.length) continue;

    if (rule.scope === 'phrase' && rule.phrase) {
      result = paintMatchingTextInScope(result, matchingIndices, rule.phrase, normColor, true).lines;
      continue;
    }

    if (rule.scope === 'line') {
      result = paintLinesScope(result, matchingIndices, normColor);
      for (const li of matchingIndices) {
        const line = result[li];
        if (line && line.text.length > 0) {
          line.char_colors = new Array(line.text.length).fill(normColor);
        }
      }
      continue;
    }

    if (rule.scope === 'word' && typeof rule.wordIndex === 'number') {
      for (const li of matchingIndices) {
        result = paintWordInLines(result, li, rule.wordIndex, normColor);
      }
      continue;
    }

    if (rule.scope === 'char') {
      const start = Math.max(0, Math.floor(rule.charStart ?? 0));
      const endRaw =
        typeof rule.charEnd === 'number' ? Math.max(start + 1, Math.floor(rule.charEnd)) : start + 1;

      for (const li of matchingIndices) {
        const cue = result[li];
        if (!cue) continue;

        if (typeof rule.wordIndex === 'number' && cue.words[rule.wordIndex]) {
          const w = cue.words[rule.wordIndex];
          const wTxt = String(w.word || w.text || '');
          if (!wTxt.length) continue;
          const prev = Array.isArray(w.char_colors)
            ? w.char_colors.slice()
            : new Array<string | null>(wTxt.length).fill(null);
          for (let ci = start; ci < Math.min(wTxt.length, endRaw); ci++) {
            prev[ci] = normColor;
          }
          w.char_colors = prev;
        } else if (cue.text.length > 0) {
          const prev = Array.isArray(cue.char_colors)
            ? cue.char_colors.slice()
            : new Array<string | null>(cue.text.length).fill(null);
          for (let ci = start; ci < Math.min(cue.text.length, endRaw); ci++) {
            prev[ci] = normColor;
          }
          cue.char_colors = prev;
        }
      }
    }
  }

  // Ensure line-level char_colors stays populated whenever words contain per-char colors
  // so both word-level ('roll') and line-level ('interrupt') Python renderers see exact colors.
  return result.map((cue) => {
    const derivedLineCc = getInterruptCharColors(cue, cue.text);
    const words = cue.words.map((w) => {
      const wt = String(w.word || w.text || '');
      const wcc = sanitizeCharColors(w.char_colors, wt.length);
      return {
        ...w,
        word: wt,
        text: wt,
        ...(wcc ? { char_colors: wcc } : {}),
      };
    });
    return {
      ...cue,
      words,
      ...(derivedLineCc ? { char_colors: derivedLineCc } : {}),
    };
  });
}

export function buildPythonEditorialPayload(
  config: EditorialStudioConfig,
  timedLines: TimedLine[],
  uploadedUrls: CloudUploadedAssetUrls,
  options: CloudRenderPayloadOptions,
): PythonEditorialPayload {
  const bakedLines = applyColorRulesToLines(timedLines, config.colorRules);
  const coverUrl = uploadedUrls.coverUrl || sanitizeRemoteAssetUrl(config.cover.sourceUrl);
  const customBgUrl =
    uploadedUrls.customBgUrl || sanitizeRemoteAssetUrl(config.cover.customBgImageUrl);
  const customFrameUrl = sanitizeRemoteAssetUrl(uploadedUrls.customFrameUrl);
  const audioUrl = sanitizeRemoteAssetUrl(uploadedUrls.audioUrl);

  const preview = Boolean(options.trialMode);
  const trialSec = Math.max(
    1,
    Math.min(600, Math.round(options.trialDurationSec ?? config.exportConfig.trialDurationSec ?? 30)),
  );
  const previewSec = preview ? trialSec : 0;

  const fontSizeComputed =
    Math.round(config.typography.fontSizePx * config.typography.fontSizeScale * 100) / 100;

  const coverFinalX =
    config.cover.coverAnchorX > 1.5 ? config.cover.coverAnchorX / 100 : config.cover.coverAnchorX;

  const opticalEnabled = Boolean(config.optical35mm.enabled);

  const sanitizedStudioConfig: EditorialStudioConfig = {
    ...config,
    cover: {
      ...config.cover,
      sourceUrl: coverUrl || null,
      customBgImageUrl: customBgUrl || null,
    },
  };

  const cloudVideoCodec: 'hevc' | 'h264' =
    config.exportConfig.cloudVideoCodec === 'h264' ? 'h264' : 'hevc';

  const editorialConfig: Record<string, unknown> = {
    lines: bakedLines,
    mode: config.styleId,
    preset: config.exportConfig.preset,
    outputWidth: config.exportConfig.width,
    outputHeight: config.exportConfig.height,
    qualityTier: config.exportConfig.quality,
    bitrateMbps: config.exportConfig.bitrateMbps,
    audioBitrateKbps: config.exportConfig.audioBitrateKbps,
    cloudVideoCodec,

    // Cover & Background
    coverPath: coverUrl,
    coverType: config.cover.sourceType,
    coverOverlay: config.cover.overlayId,
    coverOverlayBlend: config.cover.overlayBlend,
    coverOverlayOpacity: config.cover.overlayOpacity,
    coverFrame: config.cover.frameId,
    coverFrameIntensity: config.cover.frameIntensity,
    coverFrameColor: config.cover.frameColor,
    coverFrameWidth: config.cover.frameWidth,
    coverFrameGlow: config.cover.frameGlow,
    coverFrameSpeed: config.cover.frameSpeed,
    coverFrameDensity: config.cover.frameDensity,
    coverFrameWallReach: config.cover.frameWallReach,
    ...(customFrameUrl ? { coverFrameImage: customFrameUrl } : {}),
    songTitle: config.cover.songTitleBelow,
    bgTexMode: config.cover.bgTextureMode,
    bgCustomImage: customBgUrl,
    bgColor: config.cover.bgBaseColor,
    bgBlur: config.cover.bgBlurPx,
    bgTexOp: config.cover.bgTextureOpacity,
    coverShadow: config.cover.coverShadowStrength,
    coverVideoSpeed: config.cover.coverVideoSpeed,
    coverVideoBrightness: config.cover.coverVideoBrightness,
    coverVideoContrast: config.cover.coverVideoContrast,
    coverVideoSaturation: config.cover.coverVideoSaturation,
    autoVocalEntry: config.cover.autoVocalEntry,
    tIntro: config.cover.tIntro,
    tCenterHold: config.cover.tCenterHold,
    tVocalEntry: config.cover.tVocalEntry,
    shiftDuration: config.cover.shiftDurationMs / 1000,
    coverScale: config.cover.coverScale,
    coverFinalX,

    // Beat FX
    beatFx: config.beatFx.enabled,
    beatMethod: config.beatFx.method,
    beatSensitivity: config.beatFx.sensitivity,
    beatZoomMode: config.beatFx.zoomMode,
    beatZoom: config.beatFx.zoomStrength,
    beatColorPulse: config.beatFx.colorPulse,
    beatGlow: config.beatFx.glowStrength,
    beatGlowColor: config.beatFx.glowColor,
    beatThreshold: config.beatFx.threshold,
    beatPunch: config.beatFx.punch,
    beatSmooth: config.beatFx.smooth,
    beatRot: config.beatFx.rotationJitter,
    beatShake: config.beatFx.shakeStrength,

    // Fade & Outro
    fadeEnabled: config.fade.enabled,
    autoFade: config.fade.autoDurationFromLyrics,
    fadeInSec: config.fade.fadeInSec,
    fadeOutSec: config.fade.fadeOutSec,
    fadeBlur: config.fade.fadeInBlurPx,
    outroSignature: config.fade.outroSignature,

    // Liquid Glass Shader
    lgEnabled: config.liquidGlass.enabled,
    lgRefraction: config.liquidGlass.refractionStrength,
    lgChromatic: config.liquidGlass.chromaticAberration,
    lgSpecular: config.liquidGlass.specularIntensity,
    lgEdge: config.liquidGlass.edgeThickness,
    lgFlowSpeed: config.liquidGlass.flowSpeed,
    lgBulge: config.liquidGlass.bulge,
    lgNoiseAmp: config.liquidGlass.noiseAmp,
    lgRadius: config.liquidGlass.radius,

    // 35mm Optical & Film
    optical35mmEnabled: opticalEnabled,
    bloomIntensity: opticalEnabled ? config.optical35mm.halationStrength : 0,
    grainOpacity: opticalEnabled ? config.optical35mm.grainIntensity : 0,
    grainFps: config.optical35mm.grainFps,
    grainBlendMode: config.optical35mm.grainBlendMode,
    bloomThreshold: config.optical35mm.bloomThreshold,
    vignetteStrength: opticalEnabled ? config.optical35mm.vignetteStrength : 0,

    // Typography
    fontFamily: config.typography.fontFamily,
    arabicFontFamily: config.typography.arabicFontFamily,
    fontSize: fontSizeComputed,
    fontSizePx: config.typography.fontSizePx,
    fontSizeScale: config.typography.fontSizeScale,
    fontWeight: config.typography.fontWeight,
    letterSpacing: config.typography.letterSpacing,
    lineHeight: config.typography.lineHeight,
    latinUppercase: config.typography.latinUppercase,
    textColor: config.typography.textColor,
    activeWordColor: config.typography.activeWordColor,
    dimWordOpacity: config.typography.dimWordOpacity,
    interruptScale: config.typography.interruptScale,
    interruptMarker: config.typography.interruptMarker,
    scrollDamping: config.typography.scrollDamping,
  };

  return {
    job_id: options.jobId,
    quality: config.exportConfig.preset,
    fps: config.exportConfig.fps,
    video_codec: cloudVideoCodec,
    preview,
    preview_sec: previewSec,
    audio: audioUrl,
    liquid_mode: config.styleId,
    editorial_cues: bakedLines,
    cues: bakedLines,
    studio_config: sanitizedStudioConfig,
    editorial_config: editorialConfig,
  };
}
