import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import { thumbHashToDataURL } from '../../../../utils/thumbhash';
import type { RoomItem, VideoFrameStyle } from '../../types/roomTypes';

export interface VideoArtifactProps {
  item: RoomItem;
  isFocus?: boolean;
  /** Optional explicit Base64 ThumbHash override (falls back to item.posterThumbhash). */
  thumbhash?: string | null;
}

const YOUTUBE_HOVER_INTENT_MS = 260;

const VALID_VIDEO_STYLES = new Set<VideoFrameStyle>([
  'classic_video',
  'crt_woodgrain',
  'cinema_clapper',
  'vhs_slipcase',
  'super8_gate',
  'broadcast_pvm',
  'cinema_marquee',
  'hi8_camcorder',
]);

export function resolveVideoFrameStyle(raw: string | undefined): VideoFrameStyle {
  if (raw && VALID_VIDEO_STYLES.has(raw as VideoFrameStyle)) {
    return raw as VideoFrameStyle;
  }
  return 'classic_video';
}

export interface VideoFrameShellProps {
  style: VideoFrameStyle;
  mediaSlot: ReactNode;
  metaSlot?: ReactNode;
  topBarSlot?: ReactNode;
  isPlaying?: boolean;
  extraClassName?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export function VideoFrameShell({
  style,
  mediaSlot,
  metaSlot,
  topBarSlot,
  isPlaying = false,
  extraClassName = '',
  onMouseEnter,
  onMouseLeave,
}: VideoFrameShellProps) {
  const extra = extraClassName ? ` ${extraClassName}` : '';
  const playCls = isPlaying ? ' is-playing' : '';

  if (style === 'classic_video') {
    return (
      <div
        className={`card-video${playCls}${extra}`}
        dir="auto"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        {topBarSlot}
        {mediaSlot}
        {metaSlot}
      </div>
    );
  }

  if (style === 'crt_woodgrain') {
    return (
      <div
        className={`rf-video-crt${playCls}${extra}`}
        data-room-static-frame="true"
        dir="auto"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        {topBarSlot}
        <div className="rf-crt-bezel">
          <div className="rf-crt-screen">{mediaSlot}</div>
          <div className="rf-crt-panel" aria-hidden="true">
            <svg viewBox="0 0 24 106" width="22" height="96">
              <circle cx="12" cy="13" r="8" fill="#3a3d42" stroke="#111214" strokeWidth="1.5" />
              <line x1="12" y1="7" x2="12" y2="13" stroke="#e4ded3" strokeWidth="1.5" />
              <circle cx="12" cy="34" r="8" fill="#3a3d42" stroke="#111214" strokeWidth="1.5" />
              <line x1="12" y1="34" x2="17" y2="37" stroke="#e4ded3" strokeWidth="1.5" />
              <line x1="4" y1="52" x2="20" y2="52" stroke="#111214" strokeWidth="2" />
              <line x1="4" y1="58" x2="20" y2="58" stroke="#111214" strokeWidth="2" />
              <line x1="4" y1="64" x2="20" y2="64" stroke="#111214" strokeWidth="2" />
              <line x1="4" y1="70" x2="20" y2="70" stroke="#111214" strokeWidth="2" />
              <line x1="4" y1="76" x2="20" y2="76" stroke="#111214" strokeWidth="2" />
              <line x1="4" y1="82" x2="20" y2="82" stroke="#111214" strokeWidth="2" />
              <circle cx="12" cy="96" r="3.4" fill="#36b368" stroke="#123d23" strokeWidth="1.2" />
            </svg>
          </div>
        </div>
        {metaSlot}
      </div>
    );
  }

  if (style === 'cinema_clapper') {
    return (
      <div
        className={`rf-video-clapper${playCls}${extra}`}
        data-room-static-frame="true"
        dir="auto"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <div className="rf-clapper-sticks" aria-hidden="true">
          <svg viewBox="0 0 36 28" className="rf-clapper-hinge">
            <polygon points="0,0 32,0 24,28 0,28" fill="#4f545c" stroke="#25282c" strokeWidth="1.2" />
            <circle cx="8" cy="8" r="2.3" fill="#cfd5dc" />
            <circle cx="20" cy="8" r="2.3" fill="#cfd5dc" />
            <circle cx="12" cy="20" r="2.3" fill="#cfd5dc" />
          </svg>
        </div>
        <div className="rf-clapper-body">
          {topBarSlot}
          <div className="rf-clapper-viewport">
            {mediaSlot}
            <svg viewBox="0 0 200 112" preserveAspectRatio="none" className="rf-clapper-ticks" aria-hidden="true">
              <path
                d="M8 20V8H20M192 20V8H180M8 92V104H20M192 92V104H180"
                fill="none"
                stroke="rgba(242,239,233,0.65)"
                strokeWidth="1.2"
              />
            </svg>
          </div>
          <div className="rf-clapper-slate" aria-hidden="true">
            <span>PROD NL</span>
            <span>ROLL 01</span>
            <span>TAKE 02</span>
            <span>24 FPS</span>
          </div>
          {metaSlot}
        </div>
      </div>
    );
  }

  if (style === 'vhs_slipcase') {
    return (
      <div
        className={`rf-video-vhs${playCls}${extra}`}
        data-room-static-frame="true"
        dir="auto"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <div className="rf-vhs-tri" aria-hidden="true" />
        <div className="rf-vhs-main">
          <div className="rf-vhs-head">
            <svg viewBox="0 0 46 18" width="42" height="16" aria-hidden="true">
              <rect x="1" y="1" width="44" height="16" rx="3" fill="#1b1c1f" />
              <text x="9" y="13" fontSize="10" fontWeight="700" fill="#efe7d4" fontFamily="monospace" letterSpacing="1.2">
                VHS
              </text>
            </svg>
            <span>SP · T-120</span>
          </div>
          {topBarSlot}
          <div className="rf-vhs-cutout">{mediaSlot}</div>
          {metaSlot}
          <div className="rf-vhs-cassette-strip" aria-hidden="true">
            <svg viewBox="0 0 120 18" width="100%" height="16">
              <circle cx="24" cy="9" r="6" fill="none" stroke="#efe7d4" strokeWidth="1.4" />
              <circle cx="96" cy="9" r="6" fill="none" stroke="#efe7d4" strokeWidth="1.4" />
              <rect x="44" y="4" width="32" height="10" rx="2" fill="#35383f" />
            </svg>
          </div>
        </div>
      </div>
    );
  }

  if (style === 'super8_gate') {
    return (
      <div
        className={`rf-video-super8${playCls}${extra}`}
        data-room-static-frame="true"
        dir="auto"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <div className="rf-super8-sprockets" aria-hidden="true">
          <svg viewBox="0 0 18 140" width="16" height="128">
            <rect x="3" y="6" width="12" height="18" rx="3" fill="#2e2924" stroke="#080707" />
            <rect x="3" y="42" width="12" height="18" rx="3" fill="#2e2924" stroke="#080707" />
            <rect x="3" y="78" width="12" height="18" rx="3" fill="#2e2924" stroke="#080707" />
            <rect x="3" y="114" width="12" height="18" rx="3" fill="#2e2924" stroke="#080707" />
          </svg>
        </div>
        <div>
          {topBarSlot}
          <div className="rf-super8-gate-window">{mediaSlot}</div>
          <div className="rf-super8-code">SUPER 8 · KODAK 7219 · 18 FPS</div>
          {metaSlot}
        </div>
      </div>
    );
  }

  if (style === 'broadcast_pvm') {
    return (
      <div
        className={`rf-video-pvm${playCls}${extra}`}
        data-room-static-frame="true"
        dir="auto"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <svg viewBox="0 0 12 12" className="rf-pvm-screw tl" aria-hidden="true">
          <circle cx="6" cy="6" r="4.5" fill="#2c2b29" stroke="#7c7b76" strokeWidth="1" />
          <line x1="3" y1="6" x2="9" y2="6" stroke="#9b9a94" strokeWidth="1.2" />
        </svg>
        <svg viewBox="0 0 12 12" className="rf-pvm-screw tr" aria-hidden="true">
          <circle cx="6" cy="6" r="4.5" fill="#2c2b29" stroke="#7c7b76" strokeWidth="1" />
          <line x1="3" y1="6" x2="9" y2="6" stroke="#9b9a94" strokeWidth="1.2" />
        </svg>
        <svg viewBox="0 0 12 12" className="rf-pvm-screw bl" aria-hidden="true">
          <circle cx="6" cy="6" r="4.5" fill="#2c2b29" stroke="#7c7b76" strokeWidth="1" />
          <line x1="3" y1="6" x2="9" y2="6" stroke="#9b9a94" strokeWidth="1.2" />
        </svg>
        <svg viewBox="0 0 12 12" className="rf-pvm-screw br" aria-hidden="true">
          <circle cx="6" cy="6" r="4.5" fill="#2c2b29" stroke="#7c7b76" strokeWidth="1" />
          <line x1="3" y1="6" x2="9" y2="6" stroke="#9b9a94" strokeWidth="1.2" />
        </svg>
        {topBarSlot}
        <div className="rf-pvm-bay">{mediaSlot}</div>
        <div className="rf-pvm-chin" aria-hidden="true">
          <span className="rf-pvm-tally">
            <span className="rf-pvm-led" />
            <span>TRINITRON PVM-14M</span>
          </span>
          <span className="rf-pvm-caps">
            <span />
            <span />
            <span />
          </span>
        </div>
        {metaSlot}
      </div>
    );
  }

  if (style === 'cinema_marquee') {
    return (
      <div
        className={`rf-video-marquee${playCls}${extra}`}
        data-room-static-frame="true"
        dir="auto"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        {topBarSlot}
        <div className="rf-marquee-velvet">{mediaSlot}</div>
        <div className="rf-marquee-board">{metaSlot || <div className="card-video-title">NOW SHOWING</div>}</div>
      </div>
    );
  }

  /* hi8_camcorder */
  return (
    <div
      className={`rf-video-hi8${playCls}${extra}`}
      data-room-static-frame="true"
      dir="auto"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {topBarSlot}
      <div className="rf-hi8-screen-wrap">
        <div className="rf-hi8-osd" aria-hidden="true">
          <span>SP · 00:14:22</span>
          <span>BAT 100%</span>
        </div>
        {mediaSlot}
      </div>
      <div className="rf-hi8-foot">
        <div>{metaSlot}</div>
        <span className="rf-hi8-badge">Hi8 XR</span>
      </div>
    </div>
  );
}

export const VideoArtifact = memo(function VideoArtifact({
  item,
  isFocus = false,
  thumbhash,
}: VideoArtifactProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const posterImgRef = useRef<HTMLImageElement | null>(null);
  const ytHoverTimerRef = useRef<number | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const frameStyle = resolveVideoFrameStyle(item.style);

  const effectiveThumbhash = thumbhash ?? item.posterThumbhash;
  const thumbhashPoster = useMemo(
    () => thumbHashToDataURL(effectiveThumbhash),
    [effectiveThumbhash],
  );
  const effectivePoster = item.posterUrl || thumbhashPoster || undefined;
  const hasPosterFade = Boolean(
    item.posterUrl &&
      thumbhashPoster &&
      !item.posterUrl.startsWith('blob:') &&
      !item.posterUrl.startsWith('data:'),
  );
  const [posterLoaded, setPosterLoaded] = useState<boolean>(() => !hasPosterFade);

  useEffect(() => {
    if (!hasPosterFade) {
      setPosterLoaded(true);
      return;
    }
    const el = posterImgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setPosterLoaded(true);
    } else {
      setPosterLoaded(false);
    }
  }, [effectivePoster, hasPosterFade]);

  useEffect(() => {
    return () => {
      if (ytHoverTimerRef.current !== null) {
        window.clearTimeout(ytHoverTimerRef.current);
        ytHoverTimerRef.current = null;
      }
      const vid = videoRef.current;
      if (vid) {
        try {
          vid.pause();
          vid.removeAttribute('src');
          vid.load();
        } catch {
          // ignore media cleanup error
        }
      }
    };
  }, []);

  if (item.type === 'youtube') {
    const ytId = item.youtubeId || item.youtubeMeta?.videoId || '';
    const title = item.title || item.youtubeMeta?.title || 'YouTube Video';
    const channel = item.youtubeMeta?.channelTitle || item.subtitle || '';
    const thumb =
      item.youtubeMeta?.thumbnailUrl ||
      item.posterUrl ||
      (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '');

    if (isFocus && ytId) {
      return (
        <div className="nl-focus-frameless-player">
          <iframe
            className="yt-iframe-embed"
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?rel=0&autoplay=1`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      );
    }

    const handleYtEnter = () => {
      if (ytHoverTimerRef.current !== null) {
        window.clearTimeout(ytHoverTimerRef.current);
      }
      ytHoverTimerRef.current = window.setTimeout(() => {
        ytHoverTimerRef.current = null;
        setIsHovered(true);
      }, YOUTUBE_HOVER_INTENT_MS);
    };

    const handleYtLeave = () => {
      if (ytHoverTimerRef.current !== null) {
        window.clearTimeout(ytHoverTimerRef.current);
        ytHoverTimerRef.current = null;
      }
      setIsHovered(false);
    };

    const mediaSlot = (
      <div className="card-video-frame">
        {thumb && (
          <img
            src={thumb}
            alt={title}
            className="card-video-poster"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        )}
        {isHovered && ytId && (
          <iframe
            className="yt-hover-preview-iframe"
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&iv_load_policy=3&disablekb=1&fs=0&playsinline=1`}
            title={title}
            allow="autoplay; encrypted-media"
            tabIndex={-1}
          />
        )}
        <div className="card-video-play is-youtube" aria-hidden="true">
          <Play size={22} fill="currentColor" />
        </div>
      </div>
    );

    const metaSlot = (
      <div className="card-video-meta">
        <div className="card-video-title">{title}</div>
        {channel && <div className="card-video-sub">{channel}</div>}
      </div>
    );

    return (
      <VideoFrameShell
        style={frameStyle}
        mediaSlot={mediaSlot}
        metaSlot={metaSlot}
        isPlaying={isHovered}
        onMouseEnter={handleYtEnter}
        onMouseLeave={handleYtLeave}
      />
    );
  }

  const videoUrl = item.mediaUrls[0] || '';
  const title = item.title?.trim() || item.caption?.trim() || 'Video';

  if (isFocus && videoUrl) {
    return (
      <div className="nl-focus-frameless-player">
        <video
          ref={videoRef}
          src={videoUrl}
          poster={effectivePoster}
          controls
          autoPlay
          playsInline
          preload="metadata"
          className="card-video-el"
        />
      </div>
    );
  }

  const posterPlaceholderStyle =
    item.posterUrl && thumbhashPoster
      ? {
          backgroundImage: `url("${thumbhashPoster}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : undefined;

  const mediaSlot = (
    <div className="card-video-frame" style={posterPlaceholderStyle}>
      {effectivePoster ? (
        <img
          ref={posterImgRef}
          src={effectivePoster}
          alt={title}
          className="card-video-poster"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setPosterLoaded(true)}
          onError={() => setPosterLoaded(true)}
          style={
            hasPosterFade
              ? {
                  opacity: posterLoaded ? 1 : 0,
                  transition: 'opacity 150ms ease-out',
                }
              : undefined
          }
        />
      ) : videoUrl ? (
        <video
          ref={videoRef}
          src={videoUrl}
          muted
          playsInline
          preload="none"
          className="card-video-el"
        />
      ) : null}
      <div className="card-video-play is-amber" aria-hidden="true">
        <Play size={22} fill="currentColor" />
      </div>
    </div>
  );

  const metaSlot =
    item.title || item.caption ? (
      <div className="card-video-meta">
        <div className="card-video-title">{title}</div>
        {item.caption && item.title && (
          <div className="card-video-sub">{item.caption}</div>
        )}
      </div>
    ) : null;

  return (
    <VideoFrameShell
      style={frameStyle}
      mediaSlot={mediaSlot}
      metaSlot={metaSlot}
      isPlaying={false}
    />
  );
});
