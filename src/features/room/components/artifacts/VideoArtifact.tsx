import { memo } from 'react';
import { Play } from 'lucide-react';
import type { RoomItem } from '../../types/roomTypes';

export interface VideoArtifactProps {
  item: RoomItem;
  isFocus?: boolean;
}

export const VideoArtifact = memo(function VideoArtifact({
  item,
  isFocus = false,
}: VideoArtifactProps) {
  if (item.type === 'youtube') {
    const ytId = item.youtubeId || item.youtubeMeta?.videoId || '';
    const title = item.title || item.youtubeMeta?.title || 'YouTube Video';
    const channel = item.youtubeMeta?.channelTitle || item.subtitle || '';
    const thumb =
      item.youtubeMeta?.thumbnailUrl ||
      item.posterUrl ||
      (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '');

    return (
      <div className="card-video" dir="auto">
        <div className="card-video-frame">
          {isFocus && ytId ? (
            <iframe
              className="yt-iframe-embed"
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?rel=0`}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <>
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
              <div className="card-video-play is-youtube" aria-hidden="true">
                <Play size={22} fill="currentColor" />
              </div>
            </>
          )}
        </div>
        <div className="card-video-meta">
          <div className="card-video-title">{title}</div>
          {channel && <div className="card-video-sub">{channel}</div>}
        </div>
      </div>
    );
  }

  const videoUrl = item.mediaUrls[0] || '';
  const title = item.title?.trim() || item.caption?.trim() || 'Video';

  return (
    <div className="card-video" dir="auto">
      <div className="card-video-frame">
        {isFocus && videoUrl ? (
          <video
            src={videoUrl}
            poster={item.posterUrl}
            controls
            autoPlay
            playsInline
            className="card-video-el"
          />
        ) : (
          <>
            {item.posterUrl ? (
              <img
                src={item.posterUrl}
                alt={title}
                className="card-video-poster"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
              />
            ) : videoUrl ? (
              <video
                src={videoUrl}
                preload="metadata"
                muted
                playsInline
                className="card-video-el"
              />
            ) : null}
            <div className="card-video-play is-amber" aria-hidden="true">
              <Play size={22} fill="currentColor" />
            </div>
          </>
        )}
      </div>
      {(item.title || item.caption) && (
        <div className="card-video-meta">
          <div className="card-video-title">{title}</div>
          {item.caption && item.title && (
            <div className="card-video-sub">{item.caption}</div>
          )}
        </div>
      )}
    </div>
  );
});
