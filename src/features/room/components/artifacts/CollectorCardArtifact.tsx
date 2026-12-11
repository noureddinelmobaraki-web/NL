import { memo } from 'react';
import { Award } from 'lucide-react';
import type { RoomItem } from '../../types/roomTypes';

export interface CollectorCardArtifactProps {
  item: RoomItem;
}

export const CollectorCardArtifact = memo(function CollectorCardArtifact({
  item,
}: CollectorCardArtifactProps) {
  const imageUrl = item.mediaUrls[0]?.trim() || item.posterUrl?.trim();

  return (
    <article className="collector-card" dir="auto">
      <span className="collector-screw tl" aria-hidden="true" />
      <span className="collector-screw tr" aria-hidden="true" />
      <span className="collector-screw bl" aria-hidden="true" />
      <span className="collector-screw br" aria-hidden="true" />

      <div className="collector-header">
        <span className="collector-title">
          {item.title?.trim() || 'Collector Edition'}
        </span>
        <span className="collector-badge">
          {item.badge?.trim() || 'NL · GOLD'}
        </span>
      </div>

      <div className="collector-art">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={item.title || 'Collector card art'}
            className="collector-art-img"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="collector-art-fallback">
            <Award size={28} strokeWidth={1.8} />
          </div>
        )}
      </div>

      <div className="collector-textbox">
        {item.subtitle && item.subtitle.trim().length > 0 && (
          <div className="collector-subtitle">{item.subtitle}</div>
        )}
        {item.body && item.body.trim().length > 0 && (
          <p className="collector-body">{item.body}</p>
        )}
      </div>
    </article>
  );
});
