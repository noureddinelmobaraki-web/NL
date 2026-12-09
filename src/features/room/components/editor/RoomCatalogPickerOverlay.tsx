import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Film,
  Loader2,
  Palette,
  Pin,
  Search,
  Sparkles,
  Star,
  Tv,
  X,
} from 'lucide-react';
import {
  fetchTmdbTitleLogo,
  searchRoomCatalogWorks,
} from '../../services/roomCatalogSearch';
import type { RoomCatalogKind, RoomCatalogMeta } from '../../types/roomTypes';
import { FlowersSignature } from '../artifacts/FlowersSignature';
import type { RoomDraftPayload } from '../RoomDirectEditor';

export interface RoomCatalogPickerOverlayProps {
  open: boolean;
  isCommitting?: boolean;
  onClose: () => void;
  onCommit: (draft: RoomDraftPayload, files: File[]) => Promise<void> | void;
}

const CATALOG_TABS: ReadonlyArray<{
  kind: RoomCatalogKind;
  label: string;
  Icon: typeof Film;
}> = [
  { kind: 'movie', label: 'Movies', Icon: Film },
  { kind: 'series', label: 'Series', Icon: Tv },
  { kind: 'anime', label: 'Anime', Icon: Sparkles },
  { kind: 'manga', label: 'Manga', Icon: BookOpen },
  { kind: 'art', label: 'Art', Icon: Palette },
];

export const RoomCatalogPickerOverlay = memo(function RoomCatalogPickerOverlay({
  open,
  isCommitting = false,
  onClose,
  onCommit,
}: RoomCatalogPickerOverlayProps) {
  const [activeKind, setActiveKind] = useState<RoomCatalogKind>('movie');
  const [query, setQuery] = useState<string>('');
  const [results, setResults] = useState<RoomCatalogMeta[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [selectedWork, setSelectedWork] = useState<RoomCatalogMeta | null>(null);
  const [caption, setCaption] = useState<string>('');
  const [signature, setSignature] = useState<string>('');
  const [logoError, setLogoError] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedWork(null);
    setCaption('');
    setSignature('');
    setLogoError(false);
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedWork) {
          setSelectedWork(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, selectedWork]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const controller = new AbortController();
    setIsLoading(true);

    const debounceTimer = window.setTimeout(() => {
      void searchRoomCatalogWorks(activeKind, query, controller.signal)
        .then((items) => {
          if (!cancelled) {
            setResults(items);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResults([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoading(false);
          }
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(debounceTimer);
      controller.abort();
    };
  }, [open, activeKind, query]);

  const handleSelectWork = useCallback((work: RoomCatalogMeta) => {
    setSelectedWork(work);
    setLogoError(false);
    if (
      (work.kind === 'movie' || work.kind === 'series') &&
      !work.logoUrl &&
      work.sourceId
    ) {
      const mediaType = work.kind === 'series' ? 'tv' : 'movie';
      void fetchTmdbTitleLogo(mediaType, work.sourceId).then((logoUrl) => {
        if (!logoUrl) return;
        setSelectedWork((prev) =>
          prev && prev.sourceId === work.sourceId && prev.kind === work.kind
            ? { ...prev, logoUrl }
            : prev,
        );
      });
    }
  }, []);

  const handlePinToWall = async () => {
    if (!selectedWork || isCommitting) return;
    await onCommit(
      {
        type: selectedWork.kind,
        title: selectedWork.title,
        posterUrl: selectedWork.posterUrl,
        caption: caption.trim() || undefined,
        signature: signature.trim() || undefined,
        catalogMeta: selectedWork,
        aspectRatio: selectedWork.kind === 'art' ? undefined : 0.6667,
      },
      [],
    );
  };

  if (!open) return null;

  return (
    <div
      className="nl-frameless-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Pin NL site work to wall"
      onClick={onClose}
    >
      <button
        type="button"
        className="nl-overlay-close-btn"
        aria-label="Close"
        onClick={onClose}
      >
        <X size={18} />
      </button>

      {!selectedWork ? (
        <div
          className="nl-frameless-stage is-catalog-picker-stage"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Category Pills + Search Bar */}
          <div className="nl-catalog-picker-toolbar">
            <div className="nl-catalog-kind-tabs" role="tablist">
              {CATALOG_TABS.map(({ kind, label, Icon }) => {
                const isActive = activeKind === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`nl-catalog-kind-tab ${isActive ? 'is-active' : ''}`}
                    onClick={() => setActiveKind(kind)}
                  >
                    <Icon size={14} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="nl-catalog-search-box">
              <Search size={16} className="nl-catalog-search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                dir="auto"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${
                  CATALOG_TABS.find((t) => t.kind === activeKind)?.label || 'Catalog'
                }...`}
                className="nl-catalog-search-input"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  className="nl-catalog-search-clear"
                  onClick={() => setQuery('')}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Poster Grid */}
          <div className="nl-catalog-results-wrap">
            {isLoading ? (
              <div className="nl-catalog-empty-state">
                <Loader2 size={22} className="nl-spin" />
                <span>Searching works...</span>
              </div>
            ) : results.length === 0 ? (
              <div className="nl-catalog-empty-state">
                <span>No works found. Try another title or category.</span>
              </div>
            ) : (
              <div
                className={`nl-catalog-poster-grid ${
                  activeKind === 'art' ? 'is-art-grid' : ''
                }`}
              >
                {results.map((item) => (
                  <button
                    key={`${item.kind}:${item.sourceId}:${item.title}`}
                    type="button"
                    className="nl-catalog-grid-card"
                    onClick={() => handleSelectWork(item)}
                  >
                    <div
                      className={`catalog-poster-wall ${
                        item.kind === 'art' ? 'is-art-piece' : ''
                      }`}
                    >
                      <div className="catalog-poster-inner">
                        <img
                          src={item.posterUrl}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                        />
                        {typeof item.rating === 'number' && item.rating > 0 && (
                          <span className="nl-catalog-card-rating">
                            <Star size={10} fill="currentColor" />
                            <span>{item.rating.toFixed(1)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="nl-catalog-card-meta" dir="auto">
                      <span className="nl-catalog-card-title">{item.title}</span>
                      {(item.year || item.artist) && (
                        <span className="nl-catalog-card-sub">
                          {item.year || item.artist}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          className="nl-frameless-stage nl-catalog-preview-stage"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="nl-catalog-preview-poster-wrap">
            <div className="nl-pushpin" aria-hidden="true" />
            <div
              className={`catalog-poster-wall ${
                selectedWork.kind === 'art' ? 'is-art-piece' : ''
              }`}
            >
              <div className="catalog-poster-inner">
                <img
                  src={selectedWork.posterUrl}
                  alt={selectedWork.title}
                  referrerPolicy="no-referrer"
                />
                {selectedWork.logoUrl && !logoError && (
                  <>
                    <div className="catalog-poster-logo-scrim" aria-hidden="true" />
                    <img
                      src={selectedWork.logoUrl}
                      alt=""
                      className="catalog-poster-logo-badge"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoError(true)}
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="nl-catalog-preview-title" dir="auto">
            <strong>{selectedWork.title}</strong>
            {selectedWork.year && <span> ({selectedWork.year})</span>}
          </div>

          <div className="nl-floating-bar nl-catalog-comment-bar">
            <input
              type="text"
              dir="auto"
              value={caption}
              maxLength={220}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Comment (optional)..."
              className="nl-catalog-comment-input"
            />
          </div>

          <FlowersSignature
            signature={signature}
            editable
            onChange={setSignature}
          />

          <div className="nl-floating-bar">
            <button
              type="button"
              className="nl-bar-pill"
              onClick={() => setSelectedWork(null)}
            >
              <ArrowLeft size={15} />
              <span>Back to search</span>
            </button>

            <button
              type="button"
              className="nl-bar-pill is-accent"
              disabled={isCommitting}
              onClick={() => void handlePinToWall()}
            >
              {isCommitting ? (
                <>
                  <Loader2 size={15} className="nl-spin" />
                  <span>Pinning...</span>
                </>
              ) : (
                <>
                  <Pin size={15} />
                  <span>Pin to Wall</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
