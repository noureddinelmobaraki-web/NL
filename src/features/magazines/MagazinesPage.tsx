/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeft,
  Atom,
  Camera,
  Cpu,
  Feather,
  GameController,
  GlobeHemisphereWest,
  Planet,
  Sparkle,
  Stack,
  VinylRecord,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/share-tech-mono/400.css';
import type { BookItem, BookResolveResult } from '../liquid-glass/services/types';
import { useIsTouch } from '../../hooks/useMediaQuery';
import { useBackToClose } from '../../hooks/useBackToClose';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { parseNlLocation, syncCleanUrl } from '../../utils/nlRouter';
import { GlassTopBar } from '../liquid-glass/shared/GlassTopBar';
import { FilterControls } from '../liquid-glass/shared/FilterControls';
import { GenreNav } from '../liquid-glass/shared/GenreNav';
import { CatalogShell } from '../liquid-glass/shared/CatalogShell';
import { BooksGrid } from '../liquid-glass/stages/books/components/BooksGrid';
import { BookReader } from '../liquid-glass/stages/books/components/BookReader';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { useMagazinesCatalog } from './hooks/useMagazinesCatalog';
import { useMagazineBookmarks } from './hooks/useMagazineBookmarks';
import { resolveMagazineIssueDetails } from './services/magazineService';
import { reconstructBookFromMetadata } from '../liquid-glass/stages/books/hooks/useBookmarks';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
  type PendingDeepLinkTarget,
} from '../../context/profileDeepLinkBus';
import { trackVaultActivity } from '../universalVault/vaultActivityQueue';
import '../liquid-glass/stages/orbs/portal.css';
import '../liquid-glass/shared/glass.css';
import '../liquid-glass/stages/books/books.css';
import './styles/minimalRetroMagazines.css';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface MagazinesPageProps {
  onClose: () => void;
}

/**
 * Wraps a Phosphor icon so it satisfies the shared Liquid Glass GenreChipItem
 * signature without modifying any shared Liquid Glass component files.
 */
function asGenreIcon(
  Icon: PhosphorIcon,
  weight: 'duotone' | 'regular' | 'bold' = 'duotone',
): LucideIcon {
  const Wrapped = React.forwardRef<SVGSVGElement, React.ComponentProps<LucideIcon>>(
    ({ size, className, color, style }, ref) => (
      <Icon
        ref={ref}
        size={size}
        weight={weight}
        className={className}
        color={color}
        style={style}
        aria-hidden="true"
      />
    ),
  );
  Wrapped.displayName = `MagazinePhosphorIcon(${Icon.displayName || Icon.name || 'Icon'})`;
  return Wrapped as unknown as LucideIcon;
}

const ICON_SPARKLE = asGenreIcon(Sparkle, 'duotone');
const ICON_PLANET = asGenreIcon(Planet, 'duotone');
const ICON_STACK = asGenreIcon(Stack, 'duotone');
const ICON_FEATHER = asGenreIcon(Feather, 'duotone');
const ICON_GLOBE = asGenreIcon(GlobeHemisphereWest, 'duotone');
const ICON_GAMEPAD = asGenreIcon(GameController, 'duotone');
const ICON_CPU = asGenreIcon(Cpu, 'duotone');
const ICON_ATOM = asGenreIcon(Atom, 'duotone');
const ICON_CAMERA = asGenreIcon(Camera, 'duotone');
const ICON_VINYL = asGenreIcon(VinylRecord, 'duotone');

const MAGAZINE_CATEGORIES = [
  { id: 'featured', label: 'Featured Rack', icon: ICON_SPARKLE },
  { id: 'pulp_archive', label: 'Pulp Magazine Archive', icon: ICON_PLANET },
  { id: 'golden_age_comics', label: 'Golden Age Comics (Pre-1959)', icon: ICON_STACK },
  { id: 'magazine_contributions', label: 'Community Magazine Vault', icon: ICON_FEATHER },
  { id: 'arabic_retro', label: 'Arabic Press & Majid', icon: ICON_GLOBE },
  { id: 'gaming_retro', label: 'Retro Gaming Press', icon: ICON_GAMEPAD },
  { id: 'computing', label: 'Computing & Cyber', icon: ICON_CPU },
  { id: 'science_nature', label: 'Science & Mechanics', icon: ICON_ATOM },
  { id: 'pulp_scifi', label: 'Sci-Fi & Pulp', icon: ICON_PLANET },
  { id: 'photography_art', label: 'Photography & Life', icon: ICON_CAMERA },
  { id: 'comics_manga', label: 'Comics & Zines', icon: ICON_STACK },
  { id: 'fashion_culture', label: 'Culture & Editorial', icon: ICON_FEATHER },
  { id: 'music_press', label: 'Music & Sound Press', icon: ICON_VINYL },
] as const;

const LANGUAGES = [
  { id: 'all', label: 'All Languages' },
  { id: 'en', label: 'English' },
  { id: 'ar', label: 'Arabic' },
  { id: 'fr', label: 'French' },
  { id: 'es', label: 'Spanish' },
  { id: 'de', label: 'German' },
  { id: 'ja', label: 'Japanese' },
] as const;

const FORMAT_FILTERS = [
  { id: 'all', label: 'All Issues' },
  { id: 'inapp', label: '2-Page Spread' },
  { id: 'pdf', label: 'Full PDF' },
  { id: 'epub', label: 'EPUB' },
] as const;

const SORT_OPTIONS = [
  { id: 'popular', label: 'Most Read Issues' },
  { id: 'newest', label: 'Newest Issue' },
  { id: 'classic', label: 'Vintage / Classic' },
] as const;

export const MagazinesPage: React.FC<MagazinesPageProps> = ({ onClose }) => {
  const isTouch = useIsTouch();
  const catalog = useMagazinesCatalog('');
  const bookmarks = useMagazineBookmarks();

  const [selectedMagazine, setSelectedMagazine] = useState<BookItem | null>(null);
  const [resolveResult, setResolveResult] = useState<BookResolveResult | null>(null);
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    if (!selectedMagazine) return;
    trackVaultActivity({
      domain: 'poetry_art',
      tool: 'magazines',
      action: 'read_magazine',
      title: selectedMagazine.title,
      itemId: selectedMagazine.id,
    });
  }, [selectedMagazine?.id, selectedMagazine?.title]);

  const openMagazineReader = useCallback(async (magazine: BookItem) => {
    setSelectedMagazine(magazine);
    setResolving(true);
    setResolveResult(null);
    try {
      const res = await resolveMagazineIssueDetails(magazine);
      setResolveResult(res);
    } catch {
      /* ignore */
    } finally {
      setResolving(false);
    }
  }, []);

  const closeMagazineReader = useCallback(() => {
    setSelectedMagazine(null);
  }, []);

  useBackToClose(Boolean(selectedMagazine), closeMagazineReader, {
    priority: 25,
    layerId: 'nl-magazines-reader',
  });

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () => Boolean(selectedMagazine),
  });

  const pendingDeepLinkIdRef = useRef<string | null>(null);
  useEffect(() => {
    const applyTarget = (target: PendingDeepLinkTarget | null) => {
      if (!target || target.category !== 'magazines') return;
      pendingDeepLinkIdRef.current = null;
      const inCatalog = catalog.magazines.find((m) => m.id === target.itemId);
      const magObj =
        inCatalog ??
        reconstructBookFromMetadata(
          target.itemId,
          target.title || 'Magazine Issue',
          target.coverUrl,
          target.metadata,
        );
      void openMagazineReader(magObj);
    };

    const initialTarget = consumePendingDeepLink('magazines');
    if (initialTarget) {
      applyTarget(initialTarget);
    } else {
      const parsed = parseNlLocation();
      if (parsed.page === 'magazines' && parsed.itemId) {
        pendingDeepLinkIdRef.current = parsed.itemId;
      }
    }

    return subscribeDeepLink((target) => {
      if (target.category === 'magazines') {
        applyTarget(consumePendingDeepLink('magazines') ?? target);
      }
    });
  }, [catalog.magazines, openMagazineReader]);

  useEffect(() => {
    const targetId = pendingDeepLinkIdRef.current;
    if (!targetId) return;
    const matched =
      catalog.magazines.find((m) => m.id === targetId) ||
      bookmarks.savedMagazinesCache.find((m) => m.id === targetId);
    if (matched) {
      pendingDeepLinkIdRef.current = null;
      void openMagazineReader(matched);
    }
  }, [catalog.magazines, bookmarks.savedMagazinesCache, openMagazineReader]);

  useEffect(() => {
    if (pendingDeepLinkIdRef.current) return;
    syncCleanUrl(
      {
        page: 'magazines',
        itemId: selectedMagazine?.id,
      },
      'replace',
    );
  }, [selectedMagazine]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedMagazine) {
        e.stopPropagation();
        e.preventDefault();
        closeMagazineReader();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [selectedMagazine, closeMagazineReader]);

  const displayedMagazines = useMemo(() => {
    const base = bookmarks.showSavedOnly
      ? bookmarks.savedMagazinesCache
      : catalog.magazines;
    if (catalog.sortOrder === 'newest') {
      return [...base].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    }
    if (catalog.sortOrder === 'classic') {
      return [...base].sort((a, b) => (Number(a.year) || 9999) - (Number(b.year) || 9999));
    }
    return base;
  }, [
    bookmarks.showSavedOnly,
    bookmarks.savedMagazinesCache,
    catalog.magazines,
    catalog.sortOrder,
  ]);

  const magazinesRef = useRef({
    catalog,
    bookmarks,
    selectedMagazine,
    displayedMagazines,
    openMagazineReader,
    closeMagazineReader,
  });
  magazinesRef.current = {
    catalog,
    bookmarks,
    selectedMagazine,
    displayedMagazines,
    openMagazineReader,
    closeMagazineReader,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('magazines', () => {
      const s = magazinesRef.current;
      return {
        category: s.catalog.category,
        language: s.catalog.language,
        format: s.catalog.extFilter,
        sort: s.catalog.sortOrder,
        query: s.catalog.query,
        savedOnly: s.bookmarks.showSavedOnly,
        count: s.displayedMagazines.length,
        hasOpenIssue: Boolean(s.selectedMagazine),
        openIssueTitle: s.selectedMagazine?.title ?? null,
      };
    });

    const unregisterHandler = registerPageCommandHandler('magazines', (command, params = {}) => {
      const s = magazinesRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Magazines state read.',
            data: {
              category: s.catalog.category,
              language: s.catalog.language,
              format: s.catalog.extFilter,
              sort: s.catalog.sortOrder,
              query: s.catalog.query,
              count: s.displayedMagazines.length,
              openIssueTitle: s.selectedMagazine?.title ?? null,
            },
          };
        case 'filter': {
          if (params.reset === true) {
            s.bookmarks.setShowSavedOnly(false);
            s.catalog.setQuery('');
            s.catalog.setCategory('featured');
            s.catalog.setLanguage('all');
            s.catalog.setExtFilter('all');
            return { ok: true, message: 'Reset magazines filters.' };
          }
          if (typeof params.category === 'string') {
            s.bookmarks.setShowSavedOnly(false);
            s.catalog.setCategory(params.category);
            s.catalog.setPage(1);
          }
          if (typeof params.language === 'string') {
            s.catalog.setLanguage(params.language);
            s.catalog.setPage(1);
          }
          if (typeof params.format === 'string') {
            s.catalog.setExtFilter(params.format);
            s.catalog.setPage(1);
          }
          if (typeof params.sort === 'string') {
            s.catalog.setSortOrder(params.sort as any);
          }
          if (typeof params.query === 'string') {
            s.catalog.setQuery(params.query);
            s.catalog.setPage(1);
          }
          if (typeof params.savedOnly === 'boolean') {
            s.bookmarks.setShowSavedOnly(params.savedOnly);
          }
          return { ok: true, message: 'Applied magazines filters.' };
        }
        case 'load_more':
          s.catalog.handleLoadMore();
          return { ok: true, message: 'Loading more magazines.' };
        case 'open_issue': {
          const itemId = typeof params.itemId === 'string' ? params.itemId : '';
          const query = typeof params.query === 'string' ? params.query.trim().toLowerCase() : '';
          const found = s.displayedMagazines.find(
            (m) => (itemId && m.id === itemId) || (query && m.title.toLowerCase().includes(query)),
          );
          if (!found) return { ok: false, message: 'Magazine issue not found in current list.' };
          void s.openMagazineReader(found);
          return { ok: true, message: `Opened magazine issue: ${found.title}.`, data: { id: found.id, title: found.title } };
        }
        case 'close':
          s.closeMagazineReader();
          return { ok: true, message: 'Closed magazine reader.' };
        default:
          return { ok: false, message: `Unknown magazines command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const handleStageEmptySpaceClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isTouch) return;
      const target = e.target as HTMLElement;
      if (
        target.closest('button') ||
        target.closest('a') ||
        target.closest('input') ||
        target.closest('.lg-book-unit') ||
        target.closest('.lg-topbar-shell') ||
        target.closest('.lg-catalog-shell__header') ||
        target.closest('.lg-catalog-shell__left') ||
        target.closest('.lg-catalog-shell__right') ||
        target.closest('.lg-catalog-shell__top') ||
        target.closest('.lg-branch-popover') ||
        target.closest('.lg-reader-stage-card')
      ) {
        return;
      }
      if (selectedMagazine) {
        closeMagazineReader();
      } else {
        onClose();
      }
    },
    [isTouch, selectedMagazine, closeMagazineReader, onClose],
  );

  return createPortal(
    <div
      className="lg-portal-root z-[10050] pointer-events-auto"
      data-nl-skin="minimal-retro-magazines"
      dir="ltr"
    >
      <PageSkinBackdrop pageId="magazines" variant="minimal-retro-paper" />

      <div className="lg-portal-stage-layer">
        <div
          className="lg-stage-root lg-books-stage-root"
          dir="ltr"
          onClick={handleStageEmptySpaceClick}
        >
          <button
            type="button"
            className="lg-glass-pill lg-back-orbs-btn"
            onClick={(e) => {
              e.stopPropagation();
              if (selectedMagazine) closeMagazineReader();
              else onClose();
            }}
            aria-label={selectedMagazine ? 'Back to Magazines' : 'Close Magazines'}
          >
            <ArrowLeft size={18} weight="bold" aria-hidden="true" />
          </button>

          {!selectedMagazine ? (
            <div
              className="lg-stage-scroll lg-books-catalog-scroll"
              onClick={handleStageEmptySpaceClick}
            >
              <CatalogShell
                leftRail={
                  <GenreNav
                    genres={MAGAZINE_CATEGORIES}
                    activeGenre={catalog.category}
                    onGenreChange={(id) => {
                      bookmarks.setShowSavedOnly(false);
                      catalog.setCategory(id);
                      catalog.setPage(1);
                    }}
                    showSavedOnly={bookmarks.showSavedOnly}
                    orientation="vertical"
                  />
                }
                rightRail={
                  <FilterControls
                    variant="panel"
                    language={catalog.language}
                    languages={LANGUAGES}
                    onLanguageChange={(id) => {
                      catalog.setLanguage(id);
                      catalog.setPage(1);
                    }}
                    sortOrder={catalog.sortOrder}
                    sortOptions={SORT_OPTIONS}
                    onSortChange={catalog.setSortOrder}
                    extFilter={catalog.extFilter}
                    formatOptions={FORMAT_FILTERS}
                    onFormatChange={(id) => {
                      catalog.setExtFilter(id);
                      catalog.setPage(1);
                    }}
                    savedCount={bookmarks.savedIds.size}
                    showSavedOnly={bookmarks.showSavedOnly}
                    onToggleSavedOnly={() => bookmarks.setShowSavedOnly((v) => !v)}
                  />
                }
                topBar={
                  <GlassTopBar
                    query={catalog.query}
                    onQueryChange={catalog.setQuery}
                    placeholder="Search magazines, Majid, Al-Arabi, Nintendo Power, BYTE, Wired..."
                    language={catalog.language}
                    languages={LANGUAGES}
                    onLanguageChange={(id) => {
                      catalog.setLanguage(id);
                      catalog.setPage(1);
                    }}
                    genres={MAGAZINE_CATEGORIES}
                    activeGenre={catalog.category}
                    onGenreChange={(id) => {
                      bookmarks.setShowSavedOnly(false);
                      catalog.setCategory(id);
                      catalog.setPage(1);
                    }}
                    sortOrder={catalog.sortOrder}
                    sortOptions={SORT_OPTIONS}
                    onSortChange={catalog.setSortOrder}
                    extFilter={catalog.extFilter}
                    formatOptions={FORMAT_FILTERS}
                    onFormatChange={(id) => {
                      catalog.setExtFilter(id);
                      catalog.setPage(1);
                    }}
                    savedCount={bookmarks.savedIds.size}
                    showSavedOnly={bookmarks.showSavedOnly}
                    onToggleSavedOnly={() => bookmarks.setShowSavedOnly((v) => !v)}
                    resultCount={displayedMagazines.length}
                    onClose={onClose}
                  />
                }
              >
                <BooksGrid
                  books={displayedMagazines}
                  loading={catalog.loading}
                  loadingMore={catalog.loadingMore}
                  showSavedOnly={bookmarks.showSavedOnly}
                  savedIds={bookmarks.savedIds}
                  probedAudioMap={{}}
                  canSwitchToAudiobook={false}
                  isMagazine
                  onOpenReader={(m) => void openMagazineReader(m)}
                  onToggleBookmark={bookmarks.toggleBookmark}
                  onSwitchToAudiobook={() => {}}
                  onLoadMore={catalog.handleLoadMore}
                  onResetFilters={() => {
                    bookmarks.setShowSavedOnly(false);
                    catalog.setQuery('');
                    catalog.setCategory('featured');
                    catalog.setLanguage('all');
                    catalog.setExtFilter('all');
                  }}
                />
              </CatalogShell>
            </div>
          ) : (
            <BookReader
              book={selectedMagazine}
              resolveResult={resolveResult}
              resolving={resolving}
              hasAudio={false}
              onClose={closeMagazineReader}
              onEmptySpaceClick={handleStageEmptySpaceClick}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default MagazinesPage;
