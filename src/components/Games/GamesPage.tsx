/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * GamesPage — Multi-Engine Aero Glass Window Coordinator
 * Preserves 100% of the visual structure (.nl-games-root, .nl-games-video,
 * .nl-games-backdrop, .nl-games-window, .nl-games-titlebar, .nl-games-sidebar,
 * .nl-games-main) while integrating the unified multi-engine catalog.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Gamepad2, Radar, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDeviceType } from '../../hooks/useDeviceType';
import { GameScreen } from './GameScreen';
import { GAMES_BG_VIDEO } from '../../constants/assets';
import { useGlassTier } from '../../core/glassTier';
import { shouldAutoplayVideo } from '../../utils/networkPolicy';
import {
  useUnifiedGamesCatalog,
  useGameBundleResolver,
  useGameSelection,
  useGamesPageLifecycle,
} from './hooks';
import { SidebarSearchAndSort } from './components/SidebarSearchAndSort';
import { SidebarCategoryPills } from './components/SidebarCategoryPills';
import { EnhancedGameListItem } from './components/EnhancedGameListItem';
import { AddCustomPcGameModal } from './components/AddCustomPcGameModal';
import { GamesRadarTab } from './components/GamesRadarTab';
import { trackVaultActivity } from '../../features/universalVault/vaultActivityQueue';
import './games.css';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../../features/agentControl/pageCapabilityRegistry';

interface GamesPageProps {
  onClose: () => void;
}

export function GamesPage({ onClose }: GamesPageProps) {
  const { t } = useTranslation();
  const { isMobile, isTablet } = useDeviceType();
  const isTouch = isMobile || isTablet;

  const {
    allCatalog,
    filteredGames,
    activeCategory,
    setActiveCategory,
    activeFlashSubGenre,
    setActiveFlashSubGenre,
    searchQuery,
    setSearchQuery,
    favorites,
    isAuthenticated,
    addCustomPcGame,
    removeCustomPcGame,
    toggleFavorite,
    markGamePlayed,
  } = useUnifiedGamesCatalog();
  const [addCustomModalOpen, setAddCustomModalOpen] = useState(false);
  const [activeMode, setActiveMode] = useState<'play' | 'radar'>('play');

  const { selectedId, setSelectedId, selectedGame, handleSelectGame } =
    useGameSelection(allCatalog, markGamePlayed);

  useGamesPageLifecycle({
    selectedId,
    setSelectedId,
    isTouch,
    onClose,
  });

  const { bundle, resolving, resolveError } =
    useGameBundleResolver(selectedGame);

  useEffect(() => {
    if (!selectedGame) return;
    trackVaultActivity({
      domain: 'games',
      tool: 'games',
      action: 'play_game',
      title: selectedGame.title,
      itemId: selectedGame.id,
      meta: {
        engine: selectedGame.engine || null,
        category: selectedGame.category || null,
      },
    });
  }, [selectedGame?.id, selectedGame?.title, selectedGame?.engine, selectedGame?.category]);

  const gamesRef = useRef({
    activeMode,
    activeCategory,
    activeFlashSubGenre,
    searchQuery,
    selectedGame,
    selectedId,
    filteredGames,
    allCatalog,
    setActiveCategory,
    setActiveFlashSubGenre,
    setSearchQuery,
    handleSelectGame,
    setSelectedId,
    toggleFavorite,
  });
  gamesRef.current = {
    activeMode,
    activeCategory,
    activeFlashSubGenre,
    searchQuery,
    selectedGame,
    selectedId,
    filteredGames,
    allCatalog,
    setActiveCategory,
    setActiveFlashSubGenre,
    setSearchQuery,
    handleSelectGame,
    setSelectedId,
    toggleFavorite,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('games', () => {
      const s = gamesRef.current;
      return {
        mode: s.activeMode,
        category: s.activeCategory,
        flashGenre: s.activeFlashSubGenre,
        query: s.searchQuery,
        selectedId: s.selectedId,
        selectedTitle: s.selectedGame?.title ?? null,
        selectedEngine: s.selectedGame?.engine ?? null,
        resultsCount: s.filteredGames.length,
      };
    });

    const unregisterHandler = registerPageCommandHandler('games', (command, params = {}) => {
      const s = gamesRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Games Center state read.',
            data: {
              mode: s.activeMode,
              category: s.activeCategory,
              flashGenre: s.activeFlashSubGenre,
              query: s.searchQuery,
              selectedTitle: s.selectedGame?.title ?? null,
              resultsCount: s.filteredGames.length,
            },
          };
        case 'set_mode': {
          const mode = params.mode === 'radar' ? 'radar' : params.mode === 'play' ? 'play' : null;
          if (!mode) return { ok: false, message: 'mode must be play or radar.' };
          setActiveMode(mode);
          return { ok: true, message: `Switched Games Center mode to ${mode}.` };
        }
        case 'set_category': {
          const cat = String(params.category || 'all');
          s.setActiveCategory(cat as any);
          setActiveMode('play');
          return { ok: true, message: `Filtered games category to ${cat}.` };
        }
        case 'set_flash_genre': {
          const g = String(params.genre || 'All');
          s.setActiveFlashSubGenre(g as any);
          return { ok: true, message: `Filtered Flash genre to ${g}.` };
        }
        case 'search': {
          s.setSearchQuery(String(params.query || ''));
          setActiveMode('play');
          return { ok: true, message: `Searched games for "${String(params.query || '')}".` };
        }
        case 'launch_game': {
          const key = String(params.idOrTitle || params.query || '').trim().toLowerCase();
          if (!key) return { ok: false, message: 'idOrTitle is required.' };
          const found = s.allCatalog.find(
            (g) => g.id.toLowerCase() === key || g.title.toLowerCase().includes(key),
          );
          if (!found) return { ok: false, message: `Game not found: ${key}` };
          setActiveMode('play');
          s.handleSelectGame(found.id);
          return { ok: true, message: `Launched game: ${found.title}.` };
        }
        case 'stage_control': {
          const action = String(params.action || '');
          if (action === 'close') {
            s.setSelectedId(null);
            return { ok: true, message: 'Closed active game.' };
          }
          if (action === 'favorite' && s.selectedId) {
            s.toggleFavorite(s.selectedId);
            return { ok: true, message: 'Toggled game favorite.' };
          }
          return { ok: false, message: `Stage control ${action} requires active stage bridge.` };
        }
        default:
          return { ok: false, message: `Unknown games command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const glassTier = useGlassTier();
  const allowBgVideo = !isTouch && glassTier !== 'lite' && shouldAutoplayVideo();
  const bgVideo =
    allowBgVideo && !selectedId ? (
      <video
        className="nl-games-video"
        src={GAMES_BG_VIDEO}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        tabIndex={-1}
      />
    ) : null;

  const list = (
    <aside className="nl-games-sidebar" aria-label={t('games.title')}>
      <div className="nl-sidebar-heading">{t('games.subtitle')}</div>
      <SidebarSearchAndSort
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        totalDisplayed={filteredGames.length}
      />
      <SidebarCategoryPills
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
        activeFlashSubGenre={activeFlashSubGenre}
        onSelectFlashSubGenre={setActiveFlashSubGenre}
        favoritesCount={favorites.length}
        isAuthenticated={isAuthenticated}
        onOpenAddCustomPcGame={() => setAddCustomModalOpen(true)}
      />
      <ul className="nl-game-list">
        {filteredGames.map((g) => (
          <EnhancedGameListItem
            key={g.id}
            game={g}
            isSelected={g.id === selectedId}
            isFavorite={favorites.includes(g.id)}
            onSelect={handleSelectGame}
            onToggleFavorite={toggleFavorite}
            onRemoveCustom={
              g.isCustom
                ? (id) => {
                    removeCustomPcGame(id);
                    if (selectedId === id) setSelectedId(null);
                  }
                : undefined
            }
          />
        ))}
        {filteredGames.length === 0 && (
          <li className="nl-game-empty">No matching games found</li>
        )}
      </ul>
    </aside>
  );

  const modeTabs = (
    <div className="nl-games-mode-tabs" role="tablist" aria-label="أوضاع مركز الألعاب">
      <button
        type="button"
        role="tab"
        aria-selected={activeMode === 'play'}
        onClick={() => setActiveMode('play')}
        className={`nl-games-mode-tab ${activeMode === 'play' ? 'is-active' : ''}`}
      >
        <Gamepad2 size={14} aria-hidden="true" />
        <span>الألعاب</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeMode === 'radar'}
        onClick={() => setActiveMode('radar')}
        className={`nl-games-mode-tab ${activeMode === 'radar' ? 'is-active' : ''}`}
      >
        <Radar size={14} aria-hidden="true" />
        <span>رادار المجانيات والتخفيضات</span>
      </button>
    </div>
  );

  // ── هاتف: قائمة كاملة → لعبة كاملة ─────────────────────────────
  if (isTouch) {
    return createPortal(
      <div
        className="nl-games-root is-touch pointer-events-auto"
        dir="ltr"
        role="dialog"
        aria-modal="true"
        aria-label={t('games.title')}
      >
        {bgVideo}
        <div className="nl-games-backdrop" aria-hidden="true" />
        <div className="nl-games-window">
          {!selectedId || activeMode === 'radar' ? (
            <>
              <header className="nl-games-titlebar">
                <div className="nl-games-brand">
                  <span className="nl-games-logo" aria-hidden="true" />
                  <span className="nl-games-title">{t('games.title')}</span>
                </div>
                <div className="nl-games-titlebar-actions">
                  {modeTabs}
                  <button
                    type="button"
                    className="nl-games-close"
                    onClick={onClose}
                    aria-label="Close"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>
              </header>
              <div className="nl-games-body nl-games-body--list">
                {activeMode === 'radar' ? <GamesRadarTab /> : list}
              </div>
            </>
          ) : (
            <main className="nl-games-main nl-games-main--full">
              <GameScreen
                selectedGame={selectedGame}
                bundle={bundle}
                resolvingBundle={resolving}
                resolveError={resolveError}
                isTouch
                isFavorite={selectedId ? favorites.includes(selectedId) : false}
                onToggleFavorite={
                  selectedId ? () => toggleFavorite(selectedId) : undefined
                }
                onBack={() => setSelectedId(null)}
                onClose={onClose}
              />
            </main>
          )}
        </div>
        <AddCustomPcGameModal
          open={addCustomModalOpen}
          onClose={() => setAddCustomModalOpen(false)}
          onAdd={(game) => {
            addCustomPcGame(game);
            handleSelectGame(game.id);
          }}
        />
      </div>,
      document.body,
    );
  }

  // ── حاسوب: قائمة جانبية + شاشة دائمة ───────────────────────────
  return createPortal(
    <div
      className="nl-games-root pointer-events-auto"
      dir="ltr"
      role="dialog"
      aria-modal="true"
      aria-label={t('games.title')}
    >
      {bgVideo}
      <div className="nl-games-backdrop" aria-hidden="true" />
      <div className="nl-games-window">
        <header className="nl-games-titlebar">
          <div className="nl-games-brand">
            <span className="nl-games-logo" aria-hidden="true" />
            <span className="nl-games-title">{t('games.title')}</span>
          </div>
          <div className="nl-games-titlebar-actions">
            {modeTabs}
            <button
              type="button"
              className="nl-games-close"
              onClick={onClose}
              aria-label="Close"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="nl-games-body">
          {activeMode === 'radar' ? (
            <GamesRadarTab />
          ) : (
            <>
              {list}
              <main className="nl-games-main">
                <GameScreen
                  selectedGame={selectedGame}
                  bundle={bundle}
                  resolvingBundle={resolving}
                  resolveError={resolveError}
                  isTouch={false}
                  isFavorite={selectedId ? favorites.includes(selectedId) : false}
                  onToggleFavorite={
                    selectedId ? () => toggleFavorite(selectedId) : undefined
                  }
                  onBack={selectedId ? () => setSelectedId(null) : undefined}
                  onClose={onClose}
                />
              </main>
            </>
          )}
        </div>
      </div>
      <AddCustomPcGameModal
        open={addCustomModalOpen}
        onClose={() => setAddCustomModalOpen(false)}
        onAdd={(game) => {
          addCustomPcGame(game);
          handleSelectGame(game.id);
        }}
      />
    </div>,
    document.body,
  );
}
