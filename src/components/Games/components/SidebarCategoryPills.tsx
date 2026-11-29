/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Horizontal Scrollable Category Filter Tabs + Flash Sub-Genre Filter
 */

import { Plus } from 'lucide-react';
import type { FlashSubGenre, GameCategory } from '../types/games.types';

export interface SidebarCategoryPillsProps {
  activeCategory: GameCategory;
  onSelectCategory: (cat: GameCategory) => void;
  activeFlashSubGenre: FlashSubGenre;
  onSelectFlashSubGenre: (genre: FlashSubGenre) => void;
  favoritesCount: number;
  isAuthenticated?: boolean;
  onOpenAddCustomPcGame?: () => void;
}

const CATEGORIES: Array<{ id: GameCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pc', label: 'PC Games' },
  { id: 'flash', label: 'NL Flash' },
  { id: 'retro', label: 'Consoles' },
  { id: 'dos', label: 'MS-DOS' },
  { id: 'brain', label: 'Brain & 21' },
  { id: 'web', label: 'Web Arcade' },
  { id: 'favorites', label: 'Favorites' },
];

const FLASH_SUBGENRES: FlashSubGenre[] = [
  'All',
  'Action',
  'Platformer',
  'Fighting',
  'Shooter',
  'Arcade',
  'RPG',
  'Racing',
];

export function SidebarCategoryPills({
  activeCategory,
  onSelectCategory,
  activeFlashSubGenre,
  onSelectFlashSubGenre,
  favoritesCount,
  isAuthenticated = false,
  onOpenAddCustomPcGame,
}: SidebarCategoryPillsProps) {
  const visibleCategories = CATEGORIES.filter(
    (cat) => cat.id !== 'favorites' || isAuthenticated || favoritesCount > 0,
  );

  return (
    <div className="nl-sidebar-filters">
      <div className="nl-cat-strip" role="tablist" aria-label="Game categories">
        {visibleCategories.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectCategory(cat.id)}
              className={`nl-cat-tab${isActive ? ' is-active' : ''}`}
            >
              <span>{cat.label}</span>
              {cat.id === 'favorites' && favoritesCount > 0 && (
                <span className="nl-cat-count">{favoritesCount}</span>
              )}
            </button>
          );
        })}
      </div>

      {activeCategory === 'pc' && onOpenAddCustomPcGame && (
        <div className="nl-pc-add-bar">
          <button
            type="button"
            className="nl-pc-add-btn"
            onClick={onOpenAddCustomPcGame}
          >
            <Plus size={13} aria-hidden="true" />
            <span>Add Custom PC Game</span>
          </button>
        </div>
      )}

      {activeCategory === 'flash' && (
        <div
          className="nl-subgenre-strip"
          role="group"
          aria-label="Flash sub-genres"
        >
          {FLASH_SUBGENRES.map((genre) => {
            const active = activeFlashSubGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                onClick={() => onSelectFlashSubGenre(genre)}
                className={`nl-subgenre-btn${active ? ' is-active' : ''}`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
