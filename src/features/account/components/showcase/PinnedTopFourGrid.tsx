import { memo } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  Disc,
  Film,
  Gamepad2,
  Headphones,
  Music2,
  Newspaper,
  Palette,
  Pin,
  Sparkles,
  Trash2,
  Tv,
} from 'lucide-react';
import type { ProfileDeepLinkCategory } from '../../../../context/profileDeepLinkBus';
import { buildShowcaseItemKey, type PinnedFavoriteEntry } from '../../useProfileShowcase';
import type { ShowcaseCardModel } from '../../hooks/useShowcaseFiltering';
import { PoetryManuscriptCard } from '../artifacts/PoetryManuscriptCard';

interface Props {
  pinned: PinnedFavoriteEntry[];
  hiddenItemKeys?: string[];
  isOwner: boolean;
  isAdminViewer: boolean;
  isPublicView?: boolean;
  hasLibraryItems: boolean;
  editingPinned: boolean;
  onToggleEditPinned: () => void;
  onInspect: (card: ShowcaseCardModel) => void;
  onUnpin: (entry: PinnedFavoriteEntry) => void;
}

function resolveCover(raw?: string): string | undefined {
  if (!raw) return undefined;
  if (raw.startsWith('/')) return `https://image.tmdb.org/t/p/w300${raw}`;
  return raw;
}

function badgeForCategory(category: ProfileDeepLinkCategory): string {
  switch (category) {
    case 'movies': return 'Movie';
    case 'series': return 'Series';
    case 'anime': return 'Anime';
    case 'cartoon': return 'Cartoon';
    case 'noir': return 'Noir';
    case 'art': return 'Art';
    case 'books': return 'Book';
    case 'audiobooks': return 'Audio';
    case 'magazines': return 'Magazine';
    case 'poetry': return 'قصيدة';
    case 'albums': return 'Album';
    case 'sharat': return 'Shara';
    case 'songs': return 'Song';
    case 'games': return 'Game';
    case 'tv': return 'Live TV';
    case 'commercials': return 'Retro Ad';
    default: return 'Saved';
  }
}

function FallbackIcon({ category }: { category: ProfileDeepLinkCategory }) {
  switch (category) {
    case 'movies':
    case 'series':
    case 'noir':
      return <Film className="w-5 h-5" />;
    case 'anime':
    case 'cartoon':
      return <Sparkles className="w-5 h-5" />;
    case 'art':
      return <Palette className="w-5 h-5" />;
    case 'books':
      return <BookOpen className="w-5 h-5" />;
    case 'audiobooks':
      return <Headphones className="w-5 h-5" />;
    case 'magazines':
      return <Newspaper className="w-5 h-5" />;
    case 'albums':
      return <Disc className="w-5 h-5" />;
    case 'sharat':
    case 'songs':
      return <Music2 className="w-5 h-5" />;
    case 'games':
      return <Gamepad2 className="w-5 h-5" />;
    case 'tv':
    case 'commercials':
      return <Tv className="w-5 h-5" />;
    default:
      return <Bookmark className="w-5 h-5" />;
  }
}

export const PinnedTopFourGrid = memo(function PinnedTopFourGrid({
  pinned,
  hiddenItemKeys = [],
  isOwner,
  isAdminViewer,
  isPublicView = false,
  hasLibraryItems,
  editingPinned,
  onToggleEditPinned,
  onInspect,
  onUnpin,
}: Props) {
  const hiddenSet = new Set(hiddenItemKeys);
  const isOwnerEditMode = isOwner && !isPublicView;
  const visiblePinned = isOwnerEditMode
    ? pinned
    : pinned.filter((pin) => {
        const mediaType =
          pin.metadata?.media_type === 'movie' || pin.metadata?.media_type === 'tv'
            ? pin.metadata.media_type
            : undefined;
        return !hiddenSet.has(buildShowcaseItemKey(pin.category, pin.item_id, mediaType));
      });

  if (visiblePinned.length === 0 && !isOwnerEditMode) return null;

  const sectionBackdropUrl =
    visiblePinned.map((p) => resolveCover(p.cover_url)).find(Boolean) || null;

  return (
    <section className="nl-glass-pane relative overflow-hidden p-4">
      {sectionBackdropUrl && (
        <>
          <img
            src={sectionBackdropUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl saturate-125"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-black/75"
          />
        </>
      )}
      <div className="relative z-10 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
          <Pin className="w-3.5 h-3.5" />
          <span>Pinned Top 4</span>
          <span className="text-[11px] font-bold text-white/55 tabular-nums">
            {visiblePinned.length}/4
          </span>
        </div>
        {isOwnerEditMode && hasLibraryItems && (
          <button
            type="button"
            onClick={onToggleEditPinned}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
              editingPinned
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/20 text-white/90'
            }`}
          >
            {editingPinned ? <Check className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
            <span>{editingPinned ? 'Done' : 'Edit Top 4'}</span>
          </button>
        )}
      </div>

      {visiblePinned.length > 0 ? (
        <div className="nl-pinned-grid">
          {visiblePinned.map((pin) => {
            const cover = resolveCover(pin.cover_url);
            const mediaType =
              pin.metadata?.media_type === 'movie' || pin.metadata?.media_type === 'tv'
                ? pin.metadata.media_type
                : undefined;
            const visibilityKey = buildShowcaseItemKey(pin.category, pin.item_id, mediaType);
            const cardModel: ShowcaseCardModel = {
              key: `pin-${pin.category}-${pin.item_id}`,
              visibilityKey,
              tabGroup: pin.category,
              category: pin.category,
              itemId: pin.item_id,
              title: pin.title,
              subtitle: pin.subtitle,
              coverUrl: cover,
              badgeLabel: badgeForCategory(pin.category),
              metadata: pin.metadata as ShowcaseCardModel['metadata'],
            };

            const showUnpin = (isOwnerEditMode && editingPinned) || (isAdminViewer && !isOwner);
            const unpinBtn = showUnpin ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUnpin(pin);
                }}
                aria-label={`Unpin ${pin.title}`}
                title={isAdminViewer && !isOwner ? 'Admin remove pin' : 'Unpin from Top 4'}
                className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/80 hover:bg-rose-600 border border-white/25 text-white flex items-center justify-center cursor-pointer transition z-30"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            ) : null;

            const coverNode = cover ? (
              <img
                src={cover}
                alt={pin.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-amber-300/70">
                <FallbackIcon category={pin.category} />
              </div>
            );

            const renderFrame = () => {
              if (pin.category === 'poetry') {
                return (
                  <div className="relative">
                    <PoetryManuscriptCard
                      card={cardModel}
                      compact={true}
                      isPinned={true}
                      isOwner={isOwner}
                      canModerate={false}
                      onInspect={onInspect}
                    />
                    {unpinBtn}
                  </div>
                );
              }
              if (pin.category === 'art') {
                return (
                  <div className="nl-art-gallery-frame !p-1.5 relative">
                    {unpinBtn}
                    <div className="nl-art-gallery-mat !p-1.5">
                      <div className="nl-art-gallery-canvas aspect-[2/3]">{coverNode}</div>
                    </div>
                  </div>
                );
              }
              if (
                pin.category === 'songs' ||
                pin.category === 'albums' ||
                pin.category === 'sharat'
              ) {
                return (
                  <div className="nl-art-jewel aspect-[2/3] relative">
                    <div className="nl-jewel-spine !w-2.5" aria-hidden="true" />
                    <div className="nl-jewel-cover">
                      {coverNode}
                      {unpinBtn}
                    </div>
                  </div>
                );
              }
              if (pin.category === 'books' || pin.category === 'audiobooks') {
                return (
                  <div className="nl-art-book aspect-[2/3] relative">
                    <div className="nl-book-cover">
                      {coverNode}
                      {unpinBtn}
                    </div>
                  </div>
                );
              }
              if (pin.category === 'anime' || pin.category === 'cartoon') {
                return (
                  <div
                    className={`nl-art-anime ${pin.category === 'cartoon' ? 'nl-art-anime--cartoon' : ''} aspect-[2/3] relative`}
                  >
                    <div className="nl-anime-header">
                      <span>{pin.category === 'cartoon' ? 'CARTOON' : 'BLU-RAY'}</span>
                      <span>TOP</span>
                    </div>
                    <div className="relative flex-1 min-h-0 overflow-hidden">
                      {coverNode}
                      {unpinBtn}
                    </div>
                  </div>
                );
              }
              if (pin.category === 'games') {
                return (
                  <div className="nl-art-game aspect-[2/3] relative">
                    <div className="nl-game-banner">
                      <span>GAME</span>
                      <span className="text-amber-300">★</span>
                    </div>
                    <div className="relative flex-1 min-h-0 overflow-hidden">
                      {coverNode}
                      {unpinBtn}
                    </div>
                  </div>
                );
              }
              if (pin.category === 'tv' || pin.category === 'commercials') {
                return (
                  <div className="nl-art-crt aspect-[2/3] flex flex-col relative">
                    <div className="nl-crt-screen flex-1 min-h-0">
                      {coverNode}
                      {unpinBtn}
                    </div>
                    <div className="nl-crt-chin">
                      <span className="inline-flex items-center gap-1">
                        <span className="nl-crt-led" />LIVE
                      </span>
                    </div>
                  </div>
                );
              }
              return (
                <div
                  className={`nl-art-cinema ${pin.category === 'noir' ? 'nl-art-cinema--noir' : ''} aspect-[2/3] relative`}
                >
                  {coverNode}
                  <span className="absolute bottom-1.5 left-1.5 z-20 px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[8.5px] font-extrabold uppercase tracking-wider text-amber-200">
                    {cardModel.badgeLabel}
                  </span>
                  {unpinBtn}
                </div>
              );
            };

            return (
              <div
                key={cardModel.key}
                onClick={() => onInspect(cardModel)}
                className="nl-artifact-wrap group flex flex-col gap-1.5"
              >
                {renderFrame()}
                <p
                  dir={pin.category === 'poetry' ? 'rtl' : undefined}
                  className="text-xs font-bold text-white/95 truncate px-0.5 m-0"
                >
                  {pin.title}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-zinc-300/80 bg-white/[0.04] border border-dashed border-white/18 rounded-xl px-3.5 py-3 m-0">
          {hasLibraryItems
            ? 'Pin up to 4 favorite items from your library below to showcase them at the top of your profile.'
            : 'Save movies, art, books, albums, games, or live channels anywhere across NL to build your personal showcase.'}
        </p>
      )}
      </div>
    </section>
  );
});
