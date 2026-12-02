import type { HardwareProfile } from '../types/editorial.types';

const MP4_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=h264,aac',
  'video/mp4',
];

const WEBM_MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=h264,opus',
  'video/webm',
];

function probeMediaRecorderMime(candidates: string[]): string | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return null;
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore browser-specific exceptions
    }
  }
  return null;
}

function probeWebGL(): {
  hasWebGL2: boolean;
  hasWebGL1: boolean;
  gpuVendor: string;
  gpuRenderer: string;
  maxTextureSize: number;
} {
  if (typeof document === 'undefined') {
    return { hasWebGL2: false, hasWebGL1: false, gpuVendor: 'Unknown', gpuRenderer: 'Unknown', maxTextureSize: 2048 };
  }
  const canvas = document.createElement('canvas');
  const gl2 = canvas.getContext('webgl2', { powerPreference: 'high-performance' }) as WebGL2RenderingContext | null;
  const gl = gl2 || (canvas.getContext('webgl') as WebGLRenderingContext | null);
  if (!gl) {
    return { hasWebGL2: false, hasWebGL1: false, gpuVendor: 'Software', gpuRenderer: 'Canvas2D Only', maxTextureSize: 2048 };
  }
  let gpuVendor = 'WebGL GPU';
  let gpuRenderer = 'Hardware Accelerated';
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      gpuVendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || gpuVendor);
      gpuRenderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gpuRenderer);
    }
  } catch {
    // Privacy-hardened browsers (Firefox/Brave) may mask renderer strings
  }
  const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
  try {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // noop
  }
  return { hasWebGL2: Boolean(gl2), hasWebGL1: true, gpuVendor, gpuRenderer, maxTextureSize };
}

export async function detectHardwareProfile(): Promise<HardwareProfile> {
  const cpuCores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  const deviceMemoryGb =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory) || null
      : null;

  const glInfo = probeWebGL();
  const supportedMp4Mime = probeMediaRecorderMime(MP4_MIME_CANDIDATES);
  const supportedWebmMime = probeMediaRecorderMime(WEBM_MIME_CANDIDATES);

  const hasWebCodecsVideo = typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoFrame' in window;
  const hasWebCodecsAudio = typeof window !== 'undefined' && 'AudioEncoder' in window;

  let supportsHardwareH264 = false;
  if (hasWebCodecsVideo) {
    try {
      const check = await VideoEncoder.isConfigSupported({
        codec: 'avc1.640028',
        width: 1920,
        height: 1080,
        bitrate: 14_000_000,
        framerate: 30,
        hardwareAcceleration: 'prefer-hardware',
      });
      supportsHardwareH264 = Boolean(check.supported);
    } catch {
      supportsHardwareH264 = false;
    }
    if (!supportsHardwareH264) {
      try {
        const swCheck = await VideoEncoder.isConfigSupported({
          codec: 'avc1.42E01E',
          width: 1920,
          height: 1080,
          bitrate: 10_000_000,
          framerate: 30,
        });
        supportsHardwareH264 = Boolean(swCheck.supported);
      } catch {
        supportsHardwareH264 = false;
      }
    }
  }

  let recommendedPipeline: HardwareProfile['recommendedPipeline'] = 'mediarecorder-webm';
  if (supportedMp4Mime) {
    recommendedPipeline = 'mediarecorder-mp4';
  } else if (hasWebCodecsVideo && supportsHardwareH264) {
    recommendedPipeline = 'webcodecs-mp4';
  }

  const isLowEnd =
    cpuCores <= 2 ||
    (deviceMemoryGb !== null && deviceMemoryGb <= 2) ||
    !glInfo.hasWebGL1 ||
    glInfo.maxTextureSize < 4096;
  const isHighEnd =
    cpuCores >= 8 &&
    (deviceMemoryGb === null || deviceMemoryGb >= 8) &&
    glInfo.hasWebGL2 &&
    glInfo.maxTextureSize >= 8192;

  const tier: HardwareProfile['tier'] = isHighEnd ? 'high' : isLowEnd ? 'low' : 'medium';
  const maxSafeResolution =
    glInfo.maxTextureSize >= 4096 && !isLowEnd
      ? { width: 3840, height: 2160 }
      : { width: 1920, height: 1080 };

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const browserSummary = /Firefox/i.test(ua)
    ? 'Firefox'
    : /Edg/i.test(ua)
      ? 'Edge'
      : /Chrome/i.test(ua)
        ? 'Chromium'
        : /Safari/i.test(ua)
          ? 'Safari'
          : 'Browser';

  return {
    cpuCores,
    deviceMemoryGb,
    ...glInfo,
    hasWebCodecsVideo,
    hasWebCodecsAudio,
    supportsHardwareH264,
    supportedMp4Mime,
    supportedWebmMime,
    recommendedPipeline,
    tier,
    maxSafeResolution,
    browserSummary,
  };
}
