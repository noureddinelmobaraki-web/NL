const STRICT_YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts and validates a strict 11-character YouTube video ID from either
 * a raw ID or a standard youtube.com / youtu.be / youtube-nocookie.com URL.
 */
export function extractValidYoutubeId(input: string): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (STRICT_YT_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
      return STRICT_YT_ID_REGEX.test(candidate) ? candidate : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && STRICT_YT_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'v') &&
        segments[1] &&
        STRICT_YT_ID_REGEX.test(segments[1])
      ) {
        return segments[1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export interface YouTubeFallbackPlayOptions {
  onProgress?: (deltaMs: number, elapsedMs: number) => void;
  onComplete?: () => void;
}

export class YouTubeAudioFallback {
  private iframe: HTMLIFrameElement | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private activeId: string | null = null;
  private playing = false;
  private elapsedMs = 0;
  private lastTickAt = 0;

  isPlaying(): boolean {
    return this.playing;
  }

  getActiveVideoId(): string | null {
    return this.activeId;
  }

  play(
    videoIdOrUrl: string,
    maxDurationSec: number,
    options?: YouTubeFallbackPlayOptions,
  ): boolean {
    const validId = extractValidYoutubeId(videoIdOrUrl);
    if (!validId) return false;

    this.stop();

    if (typeof document === 'undefined' || !document.body) {
      return false;
    }

    const durationMs = Math.max(1000, Math.min(30000, maxDurationSec * 1000));
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('tabindex', '-1');
    iframe.setAttribute('allow', 'autoplay; encrypted-media');
    iframe.setAttribute('referrerpolicy', 'origin');
    iframe.style.position = 'fixed';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.left = '-9999px';
    iframe.style.bottom = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(validId)}?autoplay=1&enablejsapi=1&controls=0&playsinline=1&rel=0`;

    document.body.appendChild(iframe);
    this.iframe = iframe;
    this.activeId = validId;
    this.playing = true;
    this.elapsedMs = 0;
    this.lastTickAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

    this.tickTimer = setInterval(() => {
      if (!this.playing) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const delta = Math.max(0, Math.min(500, now - this.lastTickAt));
      this.lastTickAt = now;
      this.elapsedMs = Math.min(durationMs, this.elapsedMs + delta);
      options?.onProgress?.(delta, this.elapsedMs);
    }, 100);

    this.stopTimer = setTimeout(() => {
      this.stop();
      options?.onComplete?.();
    }, durationMs);

    return true;
  }

  stop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.iframe) {
      try {
        this.iframe.src = 'about:blank';
        this.iframe.remove();
      } catch {
        // Ignore DOM removal errors
      }
      this.iframe = null;
    }
    this.activeId = null;
    this.playing = false;
    this.elapsedMs = 0;
  }

  dispose(): void {
    this.stop();
  }
}
