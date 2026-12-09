import { memo } from 'react';
import type { RoomItem } from '../../types/roomTypes';

export interface CollectorCardArtifactProps {
  item: RoomItem;
}

export const CollectorCardArtifact = memo(function CollectorCardArtifact({
  item,
}: CollectorCardArtifactProps) {
  const imageUrl = item.mediaUrls[0]?.trim();

  return (
    <article className="collector-card" dir="auto">
      <span className="collector-screw tl" aria-hidden="true" />
      <span className="collector-screw tr" aria-hidden="true" />
      <span className="collector-screw bl" aria-hidden="true" />
      <span className="collector-screw br" aria-hidden="true" />

      {item.badge && item.badge.trim().length > 0 && (
        <div className="collector-badge">{item.badge}</div>
      )}

      {item.title && item.title.trim().length > 0 && (
        <h3 className="collector-title">{item.title}</h3>
      )}

      {item.subtitle && item.subtitle.trim().length > 0 && (
        <div className="collector-subtitle">{item.subtitle}</div>
      )}

      {imageUrl && (
        <div className="collector-art-box">
          <img
            src={imageUrl}
            alt={item.title || 'Collector card art'}
            className="collector-art-img"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        </div>
      )}

      {item.body && item.body.trim().length > 0 && (
        <p className="collector-body">{item.body}</p>
      )}
    </article>
  );
});
