/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

/**
 * True while any native <audio>/<video> element is actively playing,
 * any cross-origin media player <iframe> marked with data-nl-active-player="true"
 * is mounted, or a cinema download / torrent stream is active.
 */
export function isPlaybackBusy(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return false;
  }
  const mediaPlaying = Array.from(document.querySelectorAll('audio, video')).some((el) => {
    const m = el as HTMLMediaElement;
    return !m.paused && !m.ended && (m.currentTime > 0 || m.readyState > 0);
  });
  const activeIframePlayer = Boolean(
    document.querySelector('[data-nl-active-player="true"]'),
  );
  const cinemaBusy = Boolean(
    (window as unknown as { __NL_CINEMA_BUSY__?: boolean }).__NL_CINEMA_BUSY__,
  );
  return mediaPlaying || activeIframePlayer || cinemaBusy;
}
