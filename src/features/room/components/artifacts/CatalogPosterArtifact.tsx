import { memo, useEffect, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Film,
  Palette,
  Sparkles,
  Star,
  Tv,
} from 'lucide-react';
import type { RoomCatalogKind, RoomCatalogMeta, RoomItem } from '../../types/roomTypes';
import { FlowersSignature } from './FlowersSignature';

export interface CatalogPosterArtifactProps {
  item: RoomItem;
  isFocus?: boolean;
  onNavigate?: () => void;
}

const KIND_CONFIG: Record<
  RoomCatalogKind,
  {
    label: string;
    labelAr: string;
    ctaAr: string;
    ctaEn: string;
    Icon: typeof Film;
  }
> = {
  movie: {
    label: 'Movie',
    labelAr: 'فيلم',
    ctaAr: 'مشاهدة الفيلم',
    ctaEn: 'Watch Movie',
    Icon: Film,
  },
  series: {
    label: 'Series',
    labelAr: 'مسلسل',
    ctaAr: 'مشاهدة المسلسل',
    ctaEn: 'Watch Series',
    Icon: Tv,
  },
  anime: {
    label: 'Anime',
    labelAr: 'أنمي',
    ctaAr: 'مشاهدة الأنمي',
    ctaEn: 'Watch Anime',
    Icon: Sparkles,
  },
  manga: {
    label: 'Manga',
    labelAr: 'مانغا',
    ctaAr: 'قراءة المانغا',
    ctaEn: 'Read Manga',
    Icon: BookOpen,
  },
  art: {
    label: 'Art',
    labelAr: 'لوحة فنية',
    ctaAr: 'عرض اللوحة في المعرض',
    ctaEn: 'View in Art Gallery',
    Icon: Palette,
  },
};

function resolveMetaFromItem(item: RoomItem): RoomCatalogMeta {
  if (item.catalogMeta) return item.catalogMeta;
  const kind: RoomCatalogKind =
    item.type === 'series' ||
    item.type === 'anime' ||
    item.type === 'manga' ||
    item.type === 'art'
      ? item.type
      : 'movie';
  return {
    kind,
    sourceId: '',
    title: item.title || 'Work',
    posterUrl: item.posterUrl || item.mediaUrls[0] || '',
    artist: item.artist,
    routeUrl: '/',
  };
}

function isArabicDocument(): boolean {
  if (typeof document === 'undefined') return true;
  const lang = (document.documentElement.lang || '').toLowerCase();
  return !lang || lang.startsWith('ar');
}

export const CatalogPosterArtifact = memo(function CatalogPosterArtifact({
  item,
  isFocus = false,
  onNavigate,
}: CatalogPosterArtifactProps) {
  const meta = resolveMetaFromItem(item);
  const [logoError, setLogoError] = useState(false);
  const [posterError, setPosterError] = useState(false);

  const posterSrc = meta.posterUrl || item.posterUrl || item.mediaUrls[0] || '';
  const showLogo = Boolean(meta.logoUrl && !logoError);
  const kindCfg = KIND_CONFIG[meta.kind] || KIND_CONFIG.movie;
  const { Icon } = kindCfg;
  const isArt = meta.kind === 'art';

  useEffect(() => {
    setLogoError(false);
    setPosterError(false);
  }, [posterSrc, meta.logoUrl]);

  const renderPosterVisual = (focusPoster: boolean) => {
    const showFallback = !posterSrc || posterError;
    return (
      <div
        className={`catalog-poster-wall ${isArt ? 'is-art-piece' : ''} ${
          focusPoster ? 'is-focus-poster' : ''
        }`}
      >
        <div className="catalog-poster-inner">
          {showFallback ? (
            <div className="catalog-poster-fallback" dir="auto">
              <Icon size={28} />
              <span>{meta.title}</span>
            </div>
          ) : (
            <img
              src={posterSrc}
              alt={meta.title}
              loading={focusPoster ? 'eager' : 'lazy'}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setPosterError(true)}
            />
          )}

          {!focusPoster && showLogo && (
            <>
              <div className="catalog-poster-logo-scrim" aria-hidden="true" />
              <img
                src={meta.logoUrl}
                alt=""
                className="catalog-poster-logo-badge"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
              />
            </>
          )}

          {!focusPoster && (
            <span className="catalog-poster-hover-badge" aria-hidden="true">
              <Icon size={12} />
            </span>
          )}
        </div>
      </div>
    );
  };

  if (!isFocus) {
    return renderPosterVisual(false);
  }

  const preferAr = isArabicDocument();
  const ctaText = preferAr ? kindCfg.ctaAr : kindCfg.ctaEn;

  const handleOpenWork = () => {
    const targetUrl = meta.routeUrl || '/';
    onNavigate?.();
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', targetUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <div className="catalog-focus-layout">
      {meta.backdropUrl && (
        <div className="catalog-focus-backdrop-wrap" aria-hidden="true">
          <img
            src={meta.backdropUrl}
            alt=""
            className="catalog-focus-backdrop-img"
            referrerPolicy="no-referrer"
          />
          <div className="catalog-focus-backdrop-scrim" />
        </div>
      )}

      <div className="catalog-focus-poster-col">
        {renderPosterVisual(true)}
      </div>

      <div className="catalog-focus-info-col" dir="auto">
        <div className="catalog-focus-badges">
          <span className="catalog-kind-pill">
            <Icon size={13} />
            <span>{preferAr ? kindCfg.labelAr : kindCfg.label}</span>
          </span>
          {meta.year && <span className="catalog-meta-pill">{meta.year}</span>}
          {typeof meta.rating === 'number' && meta.rating > 0 && (
            <span className="catalog-rating-pill">
              <Star size={12} fill="currentColor" />
              <span>{meta.rating.toFixed(1)}</span>
            </span>
          )}
          {meta.museum && (
            <span className="catalog-meta-pill">{meta.museum}</span>
          )}
        </div>

        {showLogo ? (
          <img
            src={meta.logoUrl}
            alt={meta.title}
            className="catalog-focus-title-logo"
            referrerPolicy="no-referrer"
            onError={() => setLogoError(true)}
          />
        ) : (
          <h2 className="catalog-focus-title">{meta.title}</h2>
        )}

        {meta.originalTitle && meta.originalTitle !== meta.title && (
          <div className="catalog-focus-original-title">{meta.originalTitle}</div>
        )}

        {meta.artist && (
          <div className="catalog-focus-artist">{meta.artist}</div>
        )}

        {Array.isArray(meta.genres) && meta.genres.length > 0 && (
          <div className="catalog-focus-genres">
            {meta.genres.slice(0, 6).map((genre) => (
              <span key={genre} className="catalog-genre-chip">
                {genre}
              </span>
            ))}
          </div>
        )}

        {meta.overview && (
          <p className="catalog-focus-overview">{meta.overview}</p>
        )}

        {(item.caption?.trim() || item.signature?.trim()) && (
          <div className="catalog-focus-memory-note">
            {item.caption && item.caption.trim().length > 0 && (
              <p className="catalog-focus-user-comment-text">{item.caption}</p>
            )}
            <FlowersSignature signature={item.signature} seed={item.id} />
          </div>
        )}

        <div className="catalog-focus-actions">
          <button
            type="button"
            className="catalog-primary-cta-btn"
            onClick={handleOpenWork}
          >
            <Icon size={16} />
            <span>{ctaText}</span>
            <ExternalLink size={14} />
          </button>
        </div>
      </div>
    </div>
  );
});
