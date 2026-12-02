/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Real-time Canvas 2D Compositor Engine for NL Vid Edit.
 * Renders multi-track video, images, 2.5D parallax cutouts, declarative FilterRecipe FX,
 * keyframed motion, transitions, 2D object-pinned overlays, and RTL/LTR karaoke captions.
 */

import {
  computeParallaxOffset,
  computeTransitionEffect,
  interpolateKeyframes,
  interpolateTrackPoint,
} from './motionMath';
import type {
  CaptionStyleSpec,
  FilterRecipe,
  MediaClip,
  OverlayCaptionClip,
  TimedWord,
  VidProjectState,
} from './vidEdit.types';

export interface SyncPlaybackOptions {
  forceMute?: boolean;
  unmutedVideoUrls?: ReadonlySet<string>;
}

export class MediaElementPool {
  private videos = new Map<string, HTMLVideoElement>();
  private audios = new Map<string, HTMLAudioElement>();
  private images = new Map<string, HTMLImageElement>();
  private lastFrames = new Map<string, HTMLCanvasElement>();

  getVideo(sourceUrl: string): HTMLVideoElement {
    const existing = this.videos.get(sourceUrl);
    if (existing) return existing;
    const video = document.createElement('video');
    video.src = sourceUrl;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    this.videos.set(sourceUrl, video);
    return video;
  }

  getAudio(sourceUrl: string): HTMLAudioElement {
    const existing = this.audios.get(sourceUrl);
    if (existing) return existing;
    const audio = new Audio();
    audio.src = sourceUrl;
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    this.audios.set(sourceUrl, audio);
    return audio;
  }

  getImage(sourceUrl: string): HTMLImageElement {
    const existing = this.images.get(sourceUrl);
    if (existing) return existing;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = sourceUrl;
    this.images.set(sourceUrl, img);
    return img;
  }

  /**
   * Captures the latest valid decoded frame into a per-clip offscreen canvas
   * and serves that cached frame whenever a video element is mid-seek or buffering,
   * preventing black flashes and disappearing video frames.
   */
  getLastGoodVideoFrame(
    clipKey: string,
    sourceUrl: string,
    video: HTMLVideoElement,
  ): { source: CanvasImageSource; width: number; height: number } | null {
    const canDrawLive =
      video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0 && !video.seeking;

    if (canDrawLive) {
      if (typeof document !== 'undefined') {
        try {
          let buf = this.lastFrames.get(clipKey);
          if (!buf) {
            buf = document.createElement('canvas');
            this.lastFrames.set(clipKey, buf);
          }
          if (buf.width !== video.videoWidth || buf.height !== video.videoHeight) {
            buf.width = video.videoWidth;
            buf.height = video.videoHeight;
          }
          const bctx = buf.getContext('2d');
          if (bctx) {
            bctx.drawImage(video, 0, 0, buf.width, buf.height);
            // Also alias by sourceUrl so freshly split clips inherit an instant frame
            if (clipKey !== sourceUrl) {
              this.lastFrames.set(sourceUrl, buf);
            }
          }
        } catch {
          /* ignore offscreen capture failure on restricted canvas */
        }
      }
      return { source: video, width: video.videoWidth, height: video.videoHeight };
    }

    const cached = this.lastFrames.get(clipKey) ?? this.lastFrames.get(sourceUrl);
    if (cached && cached.width > 0 && cached.height > 0) {
      return { source: cached, width: cached.width, height: cached.height };
    }

    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      return { source: video, width: video.videoWidth, height: video.videoHeight };
    }

    return null;
  }

  syncVideoPlayback(
    project: VidProjectState,
    timelineSec: number,
    isPlaying: boolean,
    options?: SyncPlaybackOptions,
  ): void {
    const hasSolo = project.tracks.some((t) => t.solo);
    const activeVideoUrls = new Set<string>();
    const activeAudioUrls = new Set<string>();
    const forceMute = Boolean(options?.forceMute);
    const unmutedOverrides = options?.unmutedVideoUrls;

    for (const clip of project.mediaClips) {
      if (clip.kind !== 'video') continue;
      const track = project.tracks.find((t) => t.id === clip.trackId);
      const trackAudioMuted =
        Boolean(track?.muted) || (hasSolo && !track?.solo) || clip.muted;
      const inRange = timelineSec >= clip.startSec && timelineSec <= clip.startSec + clip.durationSec;
      const video = this.getVideo(clip.sourceUrl);
      if (inRange) {
        activeVideoUrls.add(clip.sourceUrl);
        const speed = Math.max(0.25, clip.speed || 1);
        const rawDesired = Math.max(0, clip.inSec + (timelineSec - clip.startSec) * speed);
        const desiredTime =
          Number.isFinite(video.duration) && video.duration > 0
            ? Math.min(Math.max(0, video.duration - 0.01), rawDesired)
            : rawDesired;
        if (Math.abs(video.playbackRate - speed) > 0.01) {
          video.playbackRate = speed;
        }
        const shouldKeepUnmuted = Boolean(unmutedOverrides?.has(clip.sourceUrl)) && !trackAudioMuted;
        video.muted = shouldKeepUnmuted ? false : forceMute || trackAudioMuted;
        video.volume = Math.max(0, Math.min(1, clip.volume));
        if (isPlaying) {
          // Never interrupt an active seek, and tolerate gentle 0.45s drift to eliminate stutter
          if (!video.seeking && Math.abs(video.currentTime - desiredTime) > 0.45) {
            try {
              video.currentTime = desiredTime;
            } catch {
              /* ignore seek while buffering */
            }
          }
          if (video.paused && video.readyState >= 2) {
            void video.play().catch(() => {});
          }
        } else {
          if (!video.paused) video.pause();
          if (!video.seeking && Math.abs(video.currentTime - desiredTime) > 0.03) {
            try {
              video.currentTime = desiredTime;
            } catch {
              /* ignore */
            }
          }
        }
      } else if (!video.paused) {
        video.pause();
      }
    }

    for (const aClip of project.audioClips) {
      const track = project.tracks.find((t) => t.id === aClip.trackId);
      const trackMuted = forceMute || Boolean(track?.muted) || (hasSolo && !track?.solo) || aClip.muted;
      const inRange = timelineSec >= aClip.startSec && timelineSec <= aClip.startSec + aClip.durationSec;
      const audio = this.getAudio(aClip.sourceUrl);
      if (inRange) {
        activeAudioUrls.add(aClip.sourceUrl);
        const localT = timelineSec - aClip.startSec;
        const speed = Math.max(0.25, aClip.speed || 1);
        const desiredTime = Math.max(0, aClip.inSec + localT * speed);
        let env = 1;
        if (aClip.fadeInSec > 0 && localT < aClip.fadeInSec) {
          env *= Math.max(0, localT / aClip.fadeInSec);
        }
        const rem = aClip.durationSec - localT;
        if (aClip.fadeOutSec > 0 && rem < aClip.fadeOutSec) {
          env *= Math.max(0, rem / aClip.fadeOutSec);
        }
        if (Math.abs(audio.playbackRate - speed) > 0.01) {
          audio.playbackRate = speed;
        }
        audio.muted = trackMuted;
        audio.volume = Math.max(0, Math.min(1, aClip.volume * env));
        if (isPlaying && !forceMute) {
          if (!audio.seeking && Math.abs(audio.currentTime - desiredTime) > 0.45) {
            try {
              audio.currentTime = desiredTime;
            } catch {
              /* ignore */
            }
          }
          if (audio.paused && audio.readyState >= 2) {
            void audio.play().catch(() => {});
          }
        } else if (!audio.paused) {
          audio.pause();
        }
      } else if (!audio.paused) {
        audio.pause();
      }
    }

    for (const [url, video] of this.videos.entries()) {
      if (!activeVideoUrls.has(url) && !video.paused) {
        video.pause();
      }
    }
    for (const [url, audio] of this.audios.entries()) {
      if (!activeAudioUrls.has(url) && !audio.paused) {
        audio.pause();
      }
    }
  }

  pauseAll(): void {
    for (const video of this.videos.values()) {
      if (!video.paused) video.pause();
    }
    for (const audio of this.audios.values()) {
      if (!audio.paused) audio.pause();
    }
  }

  dispose(): void {
    for (const video of this.videos.values()) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    for (const audio of this.audios.values()) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    this.videos.clear();
    this.audios.clear();
    this.images.clear();
    this.lastFrames.clear();
  }
}

export function buildCanvasCssFilter(filter: FilterRecipe, extraBlurPx = 0): string {
  const brightness = Math.max(0.1, filter.brightness + filter.exposure * 0.45);
  const contrast = Math.max(0.1, filter.contrast);
  const saturate = Math.max(0, filter.saturation);
  const sepia = Math.max(0, Math.min(1, filter.sepia));
  const grayscale = Math.max(0, Math.min(1, filter.grayscale));
  const hue = filter.hueRotate || 0;
  const blur = Math.max(0, (filter.blur || 0) + extraBlurPx);

  return [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturate.toFixed(3)})`,
    sepia > 0 ? `sepia(${sepia.toFixed(3)})` : '',
    grayscale > 0 ? `grayscale(${grayscale.toFixed(3)})` : '',
    hue !== 0 ? `hue-rotate(${hue.toFixed(1)}deg)` : '',
    blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function drawPostFilterOverlays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  filter: FilterRecipe,
  rgbSplitBoost: number,
  flashAlpha: number,
  flashColor: string,
  timelineSec: number,
): void {
  // Temperature & tint color grading
  if (Math.abs(filter.temperature) > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle =
      filter.temperature > 0
        ? `rgba(255, 168, 76, ${Math.min(0.45, filter.temperature * 0.45)})`
        : `rgba(88, 168, 255, ${Math.min(0.45, Math.abs(filter.temperature) * 0.45)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (Math.abs(filter.tint) > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle =
      filter.tint > 0
        ? `rgba(235, 85, 210, ${Math.min(0.35, filter.tint * 0.35)})`
        : `rgba(80, 220, 130, ${Math.min(0.35, Math.abs(filter.tint) * 0.35)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Split-tone shadows & highlights grading
  const splitStrength = filter.splitToneStrength ?? 0;
  if (splitStrength > 0.01) {
    if (filter.splitToneShadowsHex) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.42, splitStrength * 0.38);
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = filter.splitToneShadowsHex;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (filter.splitToneHighlightsHex) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.38, splitStrength * 0.34);
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = filter.splitToneHighlightsHex;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // Color wash
  if (filter.colorWash?.opacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.8, filter.colorWash.opacity);
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = filter.colorWash.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Bloom highlight halo
  if (filter.bloom > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.6);
    grad.addColorStop(0, `rgba(255,255,255,${Math.min(0.28, filter.bloom * 0.25)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // RGB Chromatic aberration edge fringe (pure Canvas 2D composited edge pass)
  const baseRgb = filter.chromaticAberration ?? filter.rgbSplit ?? 0;
  const totalRgb = Math.min(1, baseRgb + rgbSplitBoost);
  if (totalRgb > 0.02) {
    const shift = Math.max(3, Math.round(totalRgb * w * 0.018));
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255, 36, 68, ${(totalRgb * 0.16).toFixed(3)})`;
    ctx.fillRect(shift, 0, w, h);
    ctx.fillStyle = `rgba(42, 220, 255, ${(totalRgb * 0.16).toFixed(3)})`;
    ctx.fillRect(-shift, 0, w, h);
    ctx.restore();
  }

  // VHS scanlines
  if (filter.scanlines > 0.02) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.42, filter.scanlines * 0.35)})`;
    const step = Math.max(4, Math.round(h / 180));
    for (let y = 0; y < h; y += step * 2) {
      ctx.fillRect(0, y, w, step);
    }
    ctx.restore();
  }

  // 35mm deterministic grain flecks
  if (filter.grain > 0.02) {
    ctx.save();
    const count = Math.round(filter.grain * 260);
    const seedBase = Math.floor(timelineSec * 30) * 1337;
    for (let i = 0; i < count; i++) {
      const n1 = Math.sin(seedBase + i * 12.9898) * 43758.5453;
      const n2 = Math.sin(seedBase + i * 78.233) * 19341.123;
      const gx = (n1 - Math.floor(n1)) * w;
      const gy = (n2 - Math.floor(n2)) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(gx, gy, 2, 2);
    }
    ctx.restore();
  }

  // Cinematic vignette
  if (filter.vignette > 0.01) {
    ctx.save();
    const outerR = Math.hypot(w, h) * 0.54;
    const innerR = outerR * (0.48 - filter.vignette * 0.15);
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.max(10, innerR), w / 2, h / 2, outerR);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${Math.min(0.92, filter.vignette * 0.85)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Cinema letterbox bars
  if (filter.letterbox > 0.005) {
    const barH = Math.round(h * Math.min(0.22, filter.letterbox));
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  }

  // Flash transition overlay
  if (flashAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, flashAlpha);
    ctx.fillStyle = flashColor || '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function drawMediaLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clip: MediaClip,
  project: VidProjectState,
  timelineSec: number,
  mediaPool: MediaElementPool,
  reframeShiftX: number,
): void {
  const localTime = timelineSec - clip.startSec;
  const kf = interpolateKeyframes(clip.keyframes, localTime, clip.transform, clip.durationSec);
  const tr = computeTransitionEffect(clip.transitionIn, clip.transitionOut, localTime, clip.durationSec);
  const px = computeParallaxOffset(localTime, clip.durationSec, clip.transform.parallaxDepth);

  let pinOffsetX = 0;
  let pinOffsetY = 0;
  let pinScale = 1;
  if (clip.pinnedTrackId) {
    const trackPath = project.objectTracks.find((t) => t.id === clip.pinnedTrackId);
    const pt = interpolateTrackPoint(trackPath, timelineSec);
    if (pt) {
      pinOffsetX = pt.x - 0.5;
      pinOffsetY = pt.y - 0.5;
      pinScale = pt.scale;
    }
  }

  const finalOpacity = Math.max(0, Math.min(1, kf.opacity * tr.opacityMul));
  if (finalOpacity <= 0.005) return;

  let source: CanvasImageSource | null = null;
  let srcW = clip.intrinsicWidth || w;
  let srcH = clip.intrinsicHeight || h;

  if (clip.kind === 'video') {
    const vid = mediaPool.getVideo(clip.sourceUrl);
    const frame = mediaPool.getLastGoodVideoFrame(clip.id, clip.sourceUrl, vid);
    if (frame) {
      source = frame.source;
      srcW = frame.width;
      srcH = frame.height;
    }
  } else {
    const img = mediaPool.getImage(clip.sourceUrl);
    if (img.complete && img.naturalWidth > 0) {
      source = img;
      srcW = img.naturalWidth;
      srcH = img.naturalHeight;
    }
  }

  if (!source) return;

  // Compute cover/contain dimensions fitting target aspect cleanly
  const isCutout = clip.kind === 'cutout';
  const fitRatio = isCutout
    ? Math.min((w * 0.72) / srcW, (h * 0.72) / srcH)
    : Math.max(w / srcW, h / srcH);
  const drawW = srcW * fitRatio;
  const drawH = srcH * fitRatio;

  const totalScale = Math.max(0.05, kf.scale * tr.scaleMul * px.scaleBoost * pinScale);
  const centerX = w * (0.5 + kf.x + tr.offsetX + px.offsetX + pinOffsetX + reframeShiftX);
  const centerY = h * (0.5 + kf.y + tr.offsetY + px.offsetY + pinOffsetY);

  ctx.save();
  ctx.globalAlpha = finalOpacity;
  ctx.filter = buildCanvasCssFilter(clip.filter, kf.blur + tr.blurBoost);
  ctx.translate(centerX, centerY);
  if (kf.rotation !== 0) {
    ctx.rotate((kf.rotation * Math.PI) / 180);
  }
  if (kf.skewX !== 0) {
    ctx.transform(1, 0, Math.tan((kf.skewX * Math.PI) / 180), 1, 0, 0);
  }
  ctx.scale(totalScale, totalScale);
  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  drawPostFilterOverlays(
    ctx,
    w,
    h,
    clip.filter,
    tr.rgbSplitBoost,
    tr.flashAlpha,
    tr.flashColor,
    timelineSec,
  );
}

function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function renderOverlayOrCaption(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clip: OverlayCaptionClip,
  project: VidProjectState,
  timelineSec: number,
): void {
  const localTime = timelineSec - clip.startSec;
  const kf = interpolateKeyframes(clip.keyframes, localTime, clip.transform, clip.durationSec);
  const tr = computeTransitionEffect(clip.transitionIn, clip.transitionOut, localTime, clip.durationSec);

  let pinX = 0;
  let pinY = 0;
  if (clip.pinnedTrackId) {
    const trackPath = project.objectTracks.find((t) => t.id === clip.pinnedTrackId);
    const pt = interpolateTrackPoint(trackPath, timelineSec);
    if (pt) {
      pinX = pt.x - 0.5;
      pinY = pt.y - 0.5;
    }
  }

  let animScale = 1;
  let animOffsetY = 0;
  if (clip.style.animationPreset === 'pop' && localTime < 0.25) {
    const p = localTime / 0.25;
    animScale = 0.8 + 0.24 * Math.sin(p * Math.PI * 0.7);
  } else if (clip.style.animationPreset === 'slide_up' && localTime < 0.28) {
    animOffsetY = (1 - localTime / 0.28) * 0.04;
  }

  const finalOpacity = Math.max(0, Math.min(1, kf.opacity * tr.opacityMul));
  if (finalOpacity <= 0.01) return;

  const style: CaptionStyleSpec = clip.style;
  const fontScale = h / 1080;
  const fontPx = Math.max(18, Math.round(style.fontSize * fontScale));
  const posX = w * (0.5 + kf.x + tr.offsetX + pinX);
  const baseYOffset = clip.kind === 'caption' ? style.positionY : kf.y;
  const posY = h * (0.5 + baseYOffset + tr.offsetY + pinY + animOffsetY);

  ctx.save();
  ctx.globalAlpha = finalOpacity;
  ctx.translate(posX, posY);
  if (kf.rotation !== 0) ctx.rotate((kf.rotation * Math.PI) / 180);
  if (kf.skewX !== 0) {
    ctx.transform(1, 0, Math.tan((kf.skewX * Math.PI) / 180), 1, 0, 0);
  }
  ctx.scale(kf.scale * tr.scaleMul * animScale, kf.scale * tr.scaleMul * animScale);

  const fontWeight = style.bold ? '700' : '500';
  ctx.font = `${fontWeight} ${fontPx}px "${style.fontFamily}", "Cairo", sans-serif`;
  ctx.textBaseline = 'middle';

  const rtl = isArabicText(clip.text);
  ctx.direction = rtl ? 'rtl' : 'ltr';

  // Badge or arrow decorative glyph behind text
  const words: TimedWord[] =
    clip.words && clip.words.length > 0
      ? clip.words
      : [{ word: clip.text, startSec: clip.startSec, endSec: clip.startSec + clip.durationSec }];

  if (clip.kind === 'arrow') {
    const aw = Math.max(80, fontPx * 2.2);
    ctx.strokeStyle = style.color;
    ctx.lineWidth = Math.max(4, fontPx * 0.14);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-aw * 0.4, 0);
    ctx.lineTo(aw * 0.4, 0);
    ctx.lineTo(aw * 0.18, -aw * 0.2);
    ctx.moveTo(aw * 0.4, 0);
    ctx.lineTo(aw * 0.18, aw * 0.2);
    ctx.stroke();
    if (clip.text.trim()) {
      ctx.fillStyle = style.color;
      ctx.textAlign = 'center';
      ctx.fillText(clip.text, 0, -fontPx * 1.1);
    }
    ctx.restore();
    return;
  }

  // Compute total line measurement for word-by-word karaoke or single line
  const fullText = clip.kind === 'caption' && clip.words?.length
    ? clip.words.map((wd) => wd.word).join(' ')
    : clip.text;
  const metrics = ctx.measureText(fullText);
  const padX = fontPx * 0.55;
  const padY = fontPx * 0.35;
  const maxWidth = w * 0.86;
  const boxW = Math.min(maxWidth, metrics.width + padX * 2);
  const boxH = fontPx * 1.4 + padY * 2;

  if (style.backgroundOpacity > 0.02) {
    ctx.save();
    ctx.globalAlpha = finalOpacity * style.backgroundOpacity;
    ctx.fillStyle = style.backgroundColor;
    const radius = style.boxRadius !== undefined ? Math.round(style.boxRadius * fontScale) : Math.round(fontPx * 0.28);
    drawRoundedBox(ctx, -boxW / 2, -boxH / 2, boxW, boxH, radius);
    ctx.fill();
    if (clip.kind === 'badge') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  if (clip.kind === 'caption' && style.karaokeMode && words.length > 1) {
    // Word-level karaoke rendering respecting RTL or LTR flow
    const spaceW = ctx.measureText(' ').width;
    const widths = words.map((wd) => ctx.measureText(wd.word).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1);
    const scaleDown = totalW > maxWidth * 0.94 ? (maxWidth * 0.94) / totalW : 1;

    ctx.save();
    ctx.scale(scaleDown, scaleDown);
    let cursorX = rtl ? totalW / 2 : -totalW / 2;
    ctx.textAlign = rtl ? 'right' : 'left';

    for (let i = 0; i < words.length; i++) {
      const wd = words[i];
      const wWidth = widths[i];
      const isActive = timelineSec >= wd.startSec && timelineSec <= wd.endSec;
      const isSpoken = timelineSec > wd.endSec;

      if (style.outlineWidth > 0) {
        ctx.strokeStyle = style.outlineColor;
        ctx.lineWidth = style.outlineWidth;
        ctx.lineJoin = 'round';
        ctx.strokeText(wd.word, cursorX, 0);
      }

      if (isActive && style.animationPreset === 'glow') {
        ctx.shadowColor = style.shadowColor || style.highlightColor;
        ctx.shadowBlur = 18;
      } else if (style.shadowColor && style.shadowColor !== '#000000') {
        ctx.shadowColor = style.shadowColor;
        ctx.shadowBlur = 8;
      } else {
        ctx.shadowBlur = 0;
      }

      ctx.fillStyle = isActive
        ? style.highlightColor
        : isSpoken
          ? style.color
          : 'rgba(255,255,255,0.62)';
      ctx.fillText(wd.word, cursorX, 0);

      if (isActive) {
        ctx.fillStyle = style.highlightColor;
        const barX = rtl ? cursorX - wWidth : cursorX;
        ctx.fillRect(barX, fontPx * 0.56, wWidth, Math.max(3, fontPx * 0.08));
      }

      cursorX += rtl ? -(wWidth + spaceW) : wWidth + spaceW;
    }
    ctx.restore();
  } else {
    ctx.textAlign = 'center';
    if (style.outlineWidth > 0) {
      ctx.strokeStyle = style.outlineColor;
      ctx.lineWidth = style.outlineWidth;
      ctx.lineJoin = 'round';
      ctx.strokeText(fullText, 0, 0, maxWidth * 0.92);
    }
    ctx.fillStyle = style.color;
    ctx.fillText(fullText, 0, 0, maxWidth * 0.92);
  }

  ctx.restore();
}

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  project: VidProjectState,
  timelineSec: number,
  mediaPool: MediaElementPool,
): void {
  ctx.save();
  ctx.fillStyle = project.backgroundColor || '#000000';
  ctx.fillRect(0, 0, width, height);

  // Auto-Reframe 9:16 subject centering shift
  let reframeShiftX = 0;
  if (project.autoReframeTrackId && project.aspectRatio === '9:16') {
    const trackPath = project.objectTracks.find((t) => t.id === project.autoReframeTrackId);
    const pt = interpolateTrackPoint(trackPath, timelineSec);
    if (pt) {
      reframeShiftX = Math.max(-0.35, Math.min(0.35, 0.5 - pt.x));
    }
  }

  // Sort tracks bottom-to-top (lowest zOrder drawn first)
  const orderedTracks = [...project.tracks].sort((a, b) => a.zOrder - b.zOrder);

  for (const track of orderedTracks) {
    if (track.hidden) continue;

    if (track.kind === 'video') {
      const clips = project.mediaClips.filter(
        (c) =>
          c.trackId === track.id &&
          timelineSec >= c.startSec &&
          timelineSec <= c.startSec + c.durationSec,
      );
      for (const clip of clips) {
        drawMediaLayer(ctx, width, height, clip, project, timelineSec, mediaPool, reframeShiftX);
      }
    } else if (track.kind === 'overlay' || track.kind === 'caption') {
      const mediaOnOverlay = project.mediaClips.filter(
        (c) =>
          c.trackId === track.id &&
          timelineSec >= c.startSec &&
          timelineSec <= c.startSec + c.durationSec,
      );
      for (const clip of mediaOnOverlay) {
        drawMediaLayer(ctx, width, height, clip, project, timelineSec, mediaPool, 0);
      }

      const overlays = project.overlayClips.filter(
        (c) =>
          c.trackId === track.id &&
          timelineSec >= c.startSec &&
          timelineSec <= c.startSec + c.durationSec,
      );
      for (const ov of overlays) {
        renderOverlayOrCaption(ctx, width, height, ov, project, timelineSec);
      }
    }
  }

  ctx.restore();
}
