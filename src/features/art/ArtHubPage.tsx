import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from '@phosphor-icons/react';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/share-tech-mono/400.css';
import type { ArtTabId } from './types/art.types';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { parseNlLocation, syncCleanUrl } from '../../utils/nlRouter';
import { CatalogShell } from '../liquid-glass/shared/CatalogShell';
import { GlassTopBar } from '../liquid-glass/shared/GlassTopBar';
import { GenreNav } from '../liquid-glass/shared/GenreNav';
import { FilterControls } from '../liquid-glass/shared/FilterControls';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import {
  ART_GENRES,
  MUSEUM_FILTER_OPTIONS,
  ERA_FILTER_OPTIONS,
  ART_SORT_OPTIONS,
} from './constants/artGalleryOptions';
import {
  useArtMuseumCatalog,
  reconstructArtPieceFromMetadata,
} from './hooks/useArtMuseumCatalog';
import { ArtGlassDualGrid } from './components/ArtGlassDualGrid';
import { ArtLightboxViewerModal } from './components/ArtLightboxViewerModal';
import { StockAndBrollPanel } from './components/StockAndBrollPanel';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
  type PendingDeepLinkTarget,
} from '../../context/profileDeepLinkBus';
import { useAgentTabListener } from '../agentControl/useAgentTabListener';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';
import { trackVaultActivity } from '../universalVault/vaultActivityQueue';
import '../liquid-glass/stages/orbs/portal.css';
import '../liquid-glass/shared/glass.css';
import '../liquid-glass/stages/books/books.css';
import './styles/art-glass-gallery.css';
import './styles/neobrutalArt.css';

export interface ArtHubPageProps {
  initialTab?: ArtTabId;
  onClose?: () => void;
}

export const ArtHubPage: React.FC<ArtHubPageProps> = ({
  initialTab = 'photos',
  onClose,
}) => {
  const initialGenre = initialTab === 'photos' ? 'all' : 'paintings';
  const catalog = useArtMuseumCatalog(initialGenre);

  const pendingPieceIdRef = useRef<string | null>(
    (() => {
      const parsed = parseNlLocation();
      return parsed.page === 'art' && parsed.itemId ? parsed.itemId : null;
    })(),
  );

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () => Boolean(catalog.selectedArtwork),
  });

  useAgentTabListener('art', (tab) => {
    catalog.setShowSavedOnly(false);
    catalog.setGenre(tab === 'photos' ? 'all' : 'paintings');
  });

  const artRef = useRef({ catalog });
  artRef.current = { catalog };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('art', () => {
      const c = artRef.current.catalog;
      return {
        genre: c.genre,
        museum: c.museumFilter,
        era: c.eraFilter,
        sort: c.sortOrder,
        query: c.query,
        savedOnly: c.showSavedOnly,
        count: c.artworks.length,
        hasOpenArtwork: Boolean(c.selectedArtwork),
        selectedTitle: c.selectedArtwork?.title ?? null,
      };
    });

    const unregisterHandler = registerPageCommandHandler('art', (command, params = {}) => {
      const c = artRef.current.catalog;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Art Gallery state read.',
            data: {
              genre: c.genre,
              museum: c.museumFilter,
              era: c.eraFilter,
              sort: c.sortOrder,
              query: c.query,
              count: c.artworks.length,
              selectedTitle: c.selectedArtwork?.title ?? null,
            },
          };
        case 'filter': {
          if (params.reset === true) {
            c.setShowSavedOnly(false);
            c.setQuery('');
            c.setGenre('all');
            c.setMuseumFilter('all');
            c.setEraFilter('all');
            return { ok: true, message: 'Reset art gallery filters.' };
          }
          if (typeof params.genre === 'string') {
            c.setShowSavedOnly(false);
            c.setGenre(params.genre);
          }
          if (typeof params.museum === 'string') c.setMuseumFilter(params.museum);
          if (typeof params.era === 'string') c.setEraFilter(params.era);
          if (typeof params.sort === 'string') c.setSortOrder(params.sort as any);
          if (typeof params.query === 'string') c.setQuery(params.query);
          if (typeof params.savedOnly === 'boolean') c.setShowSavedOnly(params.savedOnly);
          return { ok: true, message: 'Applied art gallery filters.' };
        }
        case 'load_more':
          c.loadMore();
          return { ok: true, message: 'Loading more artworks.' };
        case 'artwork': {
          const action = String(params.action || '');
          if (action === 'close') {
            c.setSelectedArtwork(null);
            return { ok: true, message: 'Closed artwork viewer.' };
          }
          if (action === 'open') {
            const key = String(params.idOrTitle || '').trim().toLowerCase();
            const found = c.artworks.find(
              (a) => a.id.toLowerCase() === key || (key && a.title.toLowerCase().includes(key)),
            );
            if (!found) return { ok: false, message: 'Artwork not found in current gallery view.' };
            c.setSelectedArtwork(found);
            return { ok: true, message: `Opened artwork: ${found.title}.` };
          }
          if (action === 'toggle_save' && c.selectedArtwork) {
            c.toggleBookmark(c.selectedArtwork);
            return { ok: true, message: 'Toggled artwork bookmark.' };
          }
          return { ok: false, message: `Unsupported artwork action: ${action}` };
        }
        default:
          return { ok: false, message: `Unknown art command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  // Consume profile deep-link targets immediately (reconstruct piece from metadata if not in current museum page)
  useEffect(() => {
    const applyTarget = (target: PendingDeepLinkTarget | null) => {
      if (!target || target.category !== 'art') return;
      pendingPieceIdRef.current = null;
      const inCatalog = catalog.artworks.find((a) => a.id === target.itemId);
      if (inCatalog) {
        catalog.setSelectedArtwork(inCatalog);
      } else {
        catalog.setSelectedArtwork(
          reconstructArtPieceFromMetadata(
            target.itemId,
            target.title || 'Artwork',
            target.coverUrl,
            target.metadata,
          ),
        );
      }
    };

    applyTarget(consumePendingDeepLink('art'));

    return subscribeDeepLink((target) => {
      if (target.category === 'art') {
        applyTarget(consumePendingDeepLink('art') ?? target);
      }
    });
  }, [catalog.artworks, catalog.setSelectedArtwork]);

  // Hydrate deep-linked piece (/NL/art/piece/:pieceId) as artworks arrive
  useEffect(() => {
    const targetId = pendingPieceIdRef.current;
    if (!targetId || catalog.artworks.length === 0) return;
    const hit = catalog.artworks.find((a) => a.id === targetId);
    if (hit) {
      pendingPieceIdRef.current = null;
      catalog.setSelectedArtwork(hit);
    }
  }, [catalog.artworks, catalog.setSelectedArtwork]);

  // Synchronize clean URL (/NL/art/piece/:pieceId vs /NL/art/:tab)
  useEffect(() => {
    if (pendingPieceIdRef.current) return;
    if (catalog.selectedArtwork) {
      syncCleanUrl(
        { page: 'art', artTab: initialTab, itemId: catalog.selectedArtwork.id },
        'replace',
      );
    } else {
      syncCleanUrl({ page: 'art', artTab: initialTab }, 'replace');
    }
  }, [catalog.selectedArtwork, initialTab]);

  useEffect(() => {
    const piece = catalog.selectedArtwork;
    if (!piece) return;
    trackVaultActivity({
      domain: 'poetry_art',
      tool: 'art',
      action: 'view_artwork',
      title: piece.title,
      itemId: piece.id,
      meta: {
        artist: piece.artist || null,
        museum: piece.sourceLabel || piece.source || null,
      },
    });
  }, [
    catalog.selectedArtwork?.id,
    catalog.selectedArtwork?.title,
    catalog.selectedArtwork?.artist,
    catalog.selectedArtwork?.sourceLabel,
    catalog.selectedArtwork?.source,
  ]);

  return createPortal(
    <div
      data-nl-skin="neobrutal-art"
      className="fixed inset-0 z-[10050] w-full h-[100dvh] overflow-hidden select-none pointer-events-auto"
      dir="ltr"
    >
      {/* Universal Admin Page Background + Archival Gallery Grid */}
      <PageSkinBackdrop pageId="art" variant="neobrutal-paper" />

      <div className="lg-stage-root lg-books-stage-root">
        {onClose && (
          <button
            type="button"
            className="lg-glass-pill lg-back-orbs-btn"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Back"
          >
            <ArrowLeft size={18} weight="bold" aria-hidden="true" />
          </button>
        )}

        <div className="lg-stage-scroll lg-books-catalog-scroll">
          <CatalogShell
            leftRail={
              <GenreNav
                genres={ART_GENRES}
                activeGenre={catalog.genre}
                onGenreChange={(id) => {
                  catalog.setShowSavedOnly(false);
                  catalog.setGenre(id);
                }}
                showSavedOnly={catalog.showSavedOnly}
                orientation="vertical"
              />
            }
            rightRail={
              <FilterControls
                variant="panel"
                language={catalog.museumFilter}
                languages={MUSEUM_FILTER_OPTIONS}
                onLanguageChange={catalog.setMuseumFilter}
                sortOrder={catalog.sortOrder}
                sortOptions={ART_SORT_OPTIONS}
                onSortChange={catalog.setSortOrder}
                extFilter={catalog.eraFilter}
                formatOptions={ERA_FILTER_OPTIONS}
                onFormatChange={catalog.setEraFilter}
                savedCount={catalog.savedIds.size}
                showSavedOnly={catalog.showSavedOnly}
                onToggleSavedOnly={() => catalog.setShowSavedOnly((v) => !v)}
              />
            }
            topBar={
              <GlassTopBar
                query={catalog.query}
                onQueryChange={catalog.setQuery}
                placeholder="Search masterpieces, artists (Van Gogh, Monet, Hokusai), museums, or photography..."
                language={catalog.museumFilter}
                languages={MUSEUM_FILTER_OPTIONS}
                onLanguageChange={catalog.setMuseumFilter}
                genres={ART_GENRES}
                activeGenre={catalog.genre}
                onGenreChange={(id) => {
                  catalog.setShowSavedOnly(false);
                  catalog.setGenre(id);
                }}
                sortOrder={catalog.sortOrder}
                sortOptions={ART_SORT_OPTIONS}
                onSortChange={catalog.setSortOrder}
                extFilter={catalog.eraFilter}
                formatOptions={ERA_FILTER_OPTIONS}
                onFormatChange={catalog.setEraFilter}
                savedCount={catalog.savedIds.size}
                showSavedOnly={catalog.showSavedOnly}
                onToggleSavedOnly={() => catalog.setShowSavedOnly((v) => !v)}
                resultCount={catalog.artworks.length}
                onClose={onClose}
              />
            }
          >
            {catalog.genre === 'stock' && !catalog.showSavedOnly ? (
              <StockAndBrollPanel
                externalQuery={catalog.query}
                savedIds={catalog.savedIds}
                onToggleSave={catalog.toggleBookmark}
              />
            ) : (
              <ArtGlassDualGrid
                items={catalog.artworks}
                loading={catalog.loading}
                loadingMore={catalog.loadingMore}
                onSelect={catalog.setSelectedArtwork}
                onLoadMore={catalog.showSavedOnly ? undefined : catalog.loadMore}
                savedIds={catalog.savedIds}
                onToggleSave={catalog.toggleBookmark}
                onResetFilters={() => {
                  catalog.setShowSavedOnly(false);
                  catalog.setQuery('');
                  catalog.setGenre('all');
                  catalog.setMuseumFilter('all');
                  catalog.setEraFilter('all');
                }}
              />
            )}
          </CatalogShell>
        </div>

        <ArtLightboxViewerModal
          artwork={catalog.selectedArtwork}
          onClose={() => catalog.setSelectedArtwork(null)}
          isSaved={
            catalog.selectedArtwork
              ? catalog.savedIds.has(catalog.selectedArtwork.id)
              : false
          }
          onToggleSave={catalog.toggleBookmark}
        />
      </div>
    </div>,
    document.body,
  );
};

export default ArtHubPage;
