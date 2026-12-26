/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Enhanced Game List Item
 * Preserves the exact original .nl-game-item, .nl-game-thumb, and .nl-game-name classes
 * while adding a clean unboxed platform/genre subtitle and favorite star button.
 */

import { useState } from 'react';
import { Star, X } from 'lucide-react';
import type { UnifiedGameItem } from '../types/games.types';
import { buildNlUrl } from '../../../utils/nlRouter';
import { SmartLink } from '../../common/SmartLink';

export interface EnhancedGameListItemProps {
  game: UnifiedGameItem;
  isSelected: boolean;
  isFavorite: boolean;
  onSelect: (id: string) => void;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onRemoveCustom?: (id: string) => void;
}

const FALLBACK_POSTER =
  'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/ico/Games.png';

export function EnhancedGameListItem({
  game,
  isSelected,
  isFavorite,
  onSelect,
  onToggleFavorite,
  onRemoveCustom,
}: EnhancedGameListItemProps) {
  const [imgSrc, setImgSrc] = useState(game.posterUrl || FALLBACK_POSTER);

  return (
    <li>
      <div className={`nl-game-item relative${isSelected ? ' is-selected' : ''}`}>
        <SmartLink
          href={buildNlUrl({ page: 'games', itemId: game.id })}
          onNavigate={() => onSelect(game.id)}
          aria-label={game.title}
          aria-current={isSelected ? 'true' : undefined}
          className="absolute inset-0 z-[1] rounded-[inherit]"
        />
        <img
          className="nl-game-thumb aspect-square shrink-0"
          src={imgSrc}
          onError={() => {
            if (imgSrc !== FALLBACK_POSTER) setImgSrc(FALLBACK_POSTER);
          }}
          width={46}
          height={46}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
        />
        <div className="nl-game-info">
          <span className="nl-game-name">{game.title}</span>
          <span className="nl-game-meta">
            {game.platformBadge}
            {game.subGenre ? ` · ${game.subGenre}` : ''}
          </span>
        </div>
        {game.isCustom && onRemoveCustom && (
          <button
            type="button"
            data-compact-touch="true"
            className="nl-game-remove relative z-[2]"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveCustom(game.id);
            }}
            aria-label={`Remove ${game.title}`}
            title="Remove custom game"
          >
            <X size={13} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          data-compact-touch="true"
          className={`nl-game-fav relative z-[2]${isFavorite ? ' is-fav' : ''}`}
          onClick={(e) => onToggleFavorite(game.id, e)}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          title={isFavorite ? 'Saved to Favorites' : 'Save to Favorites'}
        >
          <Star
            size={13}
            fill={isFavorite ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
        </button>
      </div>
    </li>
  );
}
