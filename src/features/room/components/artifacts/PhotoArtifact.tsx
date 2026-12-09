import { memo } from 'react';
import type { PhotoFrameStyle, RoomItem } from '../../types/roomTypes';
import { hashStr } from '../../utils/roomLayoutMath';

export interface PhotoArtifactProps {
  item: RoomItem;
  isFocus?: boolean;
  activeSlideIndex?: number;
}

export const PhotoArtifact = memo(function PhotoArtifact({
  item,
  isFocus = false,
  activeSlideIndex = 0,
}: PhotoArtifactProps) {
  const urls = item.mediaUrls.filter((u) => Boolean(u && u.trim()));
  const safeIndex =
    urls.length > 0 ? Math.max(0, Math.min(urls.length - 1, activeSlideIndex)) : 0;
  const src = urls[safeIndex] ?? '';
  const altText = item.caption?.trim() || item.title?.trim() || 'Wall memory photo';

  if (item.type === 'photos') {
    return (
      <div className="bw-stack">
        {urls.length > 1 && <div className="bw-card-back" aria-hidden="true" />}
        <div className="bw-card">
          {src ? (
            <img
              src={src}
              alt={altText}
              className="frame-media-img"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="frame-empty-well">Photos</div>
          )}
          <div className="bw-stack-meta">
            <span>
              {isFocus && urls.length > 1
                ? `Photos · ${safeIndex + 1} / ${urls.length}`
                : `Photos · ${urls.length || 1}`}
            </span>
          </div>
          {item.caption && item.caption.trim().length > 0 && (
            <p className="frame-caption" dir="auto">
              {item.caption}
            </p>
          )}
        </div>
      </div>
    );
  }

  const style: PhotoFrameStyle =
    item.style === 'gold_museum' ||
    item.style === 'walnut_wood' ||
    item.style === 'film_35mm' ||
    item.style === 'washi_tape' ||
    item.style === 'bw_stack' ||
    item.style === 'polaroid'
      ? item.style
      : 'polaroid';

  const imgEl = src ? (
    <img
      src={src}
      alt={altText}
      className="frame-media-img"
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
    />
  ) : (
    <div className="frame-empty-well">Photo</div>
  );

  if (style === 'gold_museum') {
    return (
      <figure className="frame-gold-museum">
        <div className="frame-mat">{imgEl}</div>
        {item.caption && <figcaption className="frame-caption" dir="auto">{item.caption}</figcaption>}
      </figure>
    );
  }

  if (style === 'walnut_wood') {
    return (
      <figure className="frame-walnut">
        {imgEl}
        {item.caption && <figcaption className="frame-caption" dir="auto">{item.caption}</figcaption>}
      </figure>
    );
  }

  if (style === 'film_35mm') {
    const frameNo = String((hashStr(item.id) % 36) + 1).padStart(2, '0');
    return (
      <figure className="frame-film35">
        {imgEl}
        <div className="frame-film35-code">NL 400TX · {frameNo}A</div>
        {item.caption && <figcaption className="frame-caption" dir="auto">{item.caption}</figcaption>}
      </figure>
    );
  }

  if (style === 'washi_tape') {
    return (
      <figure className="frame-washi">
        <span className="washi-tape-strip washi-tape-left" aria-hidden="true" />
        <span className="washi-tape-strip washi-tape-right" aria-hidden="true" />
        {imgEl}
        {item.caption && <figcaption className="frame-caption" dir="auto">{item.caption}</figcaption>}
      </figure>
    );
  }

  if (style === 'bw_stack') {
    return (
      <div className="bw-stack">
        <div className="bw-card-back" aria-hidden="true" />
        <figure className="bw-card">
          {imgEl}
          {item.caption && <figcaption className="frame-caption" dir="auto">{item.caption}</figcaption>}
        </figure>
      </div>
    );
  }

  return (
    <figure className="card-polaroid">
      {imgEl}
      {item.caption && <figcaption className="frame-caption" dir="auto">{item.caption}</figcaption>}
    </figure>
  );
});
