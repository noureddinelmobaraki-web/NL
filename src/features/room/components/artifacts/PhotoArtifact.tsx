import { memo } from 'react';
import { Image as ImageIcon, Images } from 'lucide-react';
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
            <div className="frame-empty-well">
              <Images size={22} strokeWidth={1.9} />
              <span>Photos</span>
            </div>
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
    <div className="frame-empty-well">
      <ImageIcon size={22} strokeWidth={1.9} />
      <span>Photo</span>
    </div>
  );

  if (style === 'gold_museum') {
    return (
      <figure className="frame-gold-museum">
        <div className="frame-mat">
          <div className="frame-glass-well">{imgEl}</div>
        </div>
        {item.caption && (
          <figcaption className="frame-caption" dir="auto">
            {item.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (style === 'walnut_wood') {
    return (
      <figure className="frame-walnut">
        <div className="walnut-outer-mat">
          <div className="walnut-inner-mat">{imgEl}</div>
        </div>
        {item.caption && (
          <figcaption className="frame-caption" dir="auto">
            {item.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (style === 'film_35mm') {
    const frameNo = String((hashStr(item.id) % 36) + 1).padStart(2, '0');
    return (
      <figure className="frame-film35">
        <div className="film35-well">{imgEl}</div>
        <div className="frame-film35-code">{frameNo}A · NL FILM 400</div>
        {item.caption && (
          <figcaption className="frame-caption" dir="auto">
            {item.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (style === 'washi_tape') {
    return (
      <figure className="frame-washi">
        <span className="washi-tl" aria-hidden="true" />
        <span className="washi-tr" aria-hidden="true" />
        <div className="washi-well">{imgEl}</div>
        {item.caption && (
          <figcaption className="frame-caption" dir="auto">
            {item.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (style === 'bw_stack') {
    return (
      <div className="bw-stack">
        <figure className="bw-card">
          {imgEl}
          {item.caption && (
            <figcaption className="frame-caption" dir="auto">
              {item.caption}
            </figcaption>
          )}
        </figure>
      </div>
    );
  }

  return (
    <figure className="card-polaroid">
      <div className="polaroid-well">{imgEl}</div>
      {item.caption && (
        <figcaption className="frame-caption" dir="auto">
          {item.caption}
        </figcaption>
      )}
    </figure>
  );
});
