import { memo } from 'react';
import {
  Bookmark,
  BookOpen,
  Disc,
  Eye,
  EyeOff,
  Feather,
  Film,
  Gamepad2,
  Headphones,
  Music2,
  Newspaper,
  Palette,
  Pin,
  Radio,
  Sparkles,
  Star,
  Trash2,
  Tv,
} from 'lucide-react';
import type { ProfileDeepLinkCategory } from '../../../../context/profileDeepLinkBus';
import type { ShowcaseCardModel } from '../../hooks/useShowcaseFiltering';

interface Props {
  card: ShowcaseCardModel;
  isPinned: boolean;
  isOwner: boolean;
  canModerate: boolean;
  editingPinned: boolean;
  isHiddenFromPublic?: boolean;
  onInspect: (card: ShowcaseCardModel) => void;
  onToggleFeature?: (card: ShowcaseCardModel) => void;
  onTogglePin?: (card: ShowcaseCardModel) => void;
  onToggleVisibility?: (card: ShowcaseCardModel) => void;
  onRemove?: (card: ShowcaseCardModel) => void;
}

function FallbackCover({ category, title }: { category: ProfileDeepLinkCategory; title: string }) {
  const icon = (() => {
    switch (category) {
      case 'movies':
      case 'series':
      case 'noir':
        return <Film className="w-6 h-6" />;
      case 'anime':
      case 'cartoon':
        return <Sparkles className="w-6 h-6" />;
      case 'art':
        return <Palette className="w-6 h-6" />;
      case 'books':
      case 'manga':
        return <BookOpen className="w-6 h-6" />;
      case 'audiobooks':
        return <Headphones className="w-6 h-6" />;
      case 'magazines':
        return <Newspaper className="w-6 h-6" />;
      case 'poetry':
        return <Feather className="w-6 h-6" />;
      case 'albums':
        return <Disc className="w-6 h-6" />;
      case 'sharat':
      case 'songs':
        return <Music2 className="w-6 h-6" />;
      case 'games':
        return <Gamepad2 className="w-6 h-6" />;
      case 'tv':
      case 'commercials':
        return <Tv className="w-6 h-6" />;
      case 'radio':
        return <Radio className="w-6 h-6" />;
      default:
        return <Bookmark className="w-6 h-6" />;
    }
  })();

  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-2 text-center bg-gradient-to-br from-slate-800/95 via-slate-900 to-slate-950 text-white/60">
      {icon}
      <span className="text-[10px] font-semibold text-white/75 line-clamp-2 leading-tight">
        {title}
      </span>
    </div>
  );
}

export const ArtifactCard = memo(function ArtifactCard({
  card,
  isPinned,
  isOwner,
  canModerate,
  editingPinned,
  isHiddenFromPublic = false,
  onInspect,
  onToggleFeature,
  onTogglePin,
  onToggleVisibility,
  onRemove,
}: Props) {
  const cat = card.category;
  const wrapClass = `nl-artifact-wrap group flex flex-col${isHiddenFromPublic ? ' opacity-55 transition-opacity' : ''}`;

  const hiddenBadge = isHiddenFromPublic ? (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-950/85 border border-rose-400/45 text-[9px] font-bold text-rose-100 whitespace-nowrap">
      <EyeOff className="w-2.5 h-2.5 shrink-0" />
      <span>مخفي عن العامة</span>
    </span>
  ) : null;

  const controls = canModerate ? (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`absolute top-2 right-2 flex items-center gap-1 z-30 transition-opacity ${
        editingPinned || isPinned || card.isFeatured || isHiddenFromPublic
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-within:opacity-100'
      }`}
    >
      {isOwner && onToggleVisibility && (
        <button
          type="button"
          onClick={() => onToggleVisibility(card)}
          title={isHiddenFromPublic ? 'إظهار للعامة' : 'إخفاء عن العامة'}
          aria-label={isHiddenFromPublic ? `إظهار ${card.title} للعامة` : `إخفاء ${card.title} عن العامة`}
          className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer ${
            isHiddenFromPublic
              ? 'bg-rose-600/90 text-white border-rose-300/70'
              : 'bg-black/75 text-white border-white/25 hover:bg-black/90'
          }`}
        >
          {isHiddenFromPublic ? (
            <EyeOff className="w-2.5 h-2.5" />
          ) : (
            <Eye className="w-2.5 h-2.5" />
          )}
        </button>
      )}
      {isOwner && card.libraryCategory && onToggleFeature && (
        <button
          type="button"
          onClick={() => onToggleFeature(card)}
          title={card.isFeatured ? 'Unfeature' : 'Feature'}
          aria-label={card.isFeatured ? `Unfeature ${card.title}` : `Feature ${card.title}`}
          className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer ${
            card.isFeatured
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-black/75 text-white border-white/25'
          }`}
        >
          <Star className="w-2.5 h-2.5" fill={card.isFeatured ? 'currentColor' : 'none'} />
        </button>
      )}
      {isOwner && onTogglePin && (
        <button
          type="button"
          onClick={() => onTogglePin(card)}
          title={isPinned ? 'Unpin Top 4' : 'Pin Top 4'}
          aria-label={isPinned ? `Unpin ${card.title}` : `Pin ${card.title} to Top 4`}
          className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer ${
            isPinned
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-black/75 text-white border-white/25'
          }`}
        >
          <Pin className="w-2.5 h-2.5" />
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(card)}
          title="Remove"
          aria-label={`Remove ${card.title}`}
          className="h-6 w-6 rounded-full bg-black/75 hover:bg-rose-600 border border-white/25 text-white flex items-center justify-center cursor-pointer"
        >
          <Trash2 className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  ) : null;

  const mediaImg = card.coverUrl ? (
    <img
      src={card.coverUrl}
      alt={card.title}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover"
    />
  ) : (
    <FallbackCover category={cat} title={card.title} />
  );

  /* 1. Museum Gallery Frame (Art & Paintings) */
  if (cat === 'art') {
    return (
      <div className={wrapClass} onClick={() => onInspect(card)}>
        <div className="nl-art-gallery-frame relative">
          {controls}
          <div className="nl-art-gallery-mat">
            <div className="nl-art-gallery-canvas aspect-[4/3]">{mediaImg}</div>
          </div>
        </div>
        <div className="nl-art-placard">
          <span className="nl-art-placard-title">{card.title}</span>
          <span className="nl-art-placard-sub">{card.subtitle || 'Fine Art'}</span>
          {hiddenBadge}
        </div>
      </div>
    );
  }

  /* 2. Realistic Transparent Plastic CD Jewel Case (Songs, Albums, Sharat) */
  if (cat === 'songs' || cat === 'albums' || cat === 'sharat') {
    const sticker = cat === 'sharat' ? 'SHARA' : cat === 'albums' ? 'LP · CD' : 'HI-FI';
    return (
      <div className={`${wrapClass} gap-2`} onClick={() => onInspect(card)}>
        <div className="nl-jewel-stage">
          <div className="nl-jewel-disc" aria-hidden="true" />
          <div className="nl-art-jewel">
            <div className="nl-jewel-spine" aria-hidden="true" />
            <div className="nl-jewel-cover">
              {mediaImg}
              <span className="nl-jewel-sticker">{sticker}</span>
              {controls}
            </div>
          </div>
        </div>
        <div className="px-0.5 min-w-0 space-y-0.5">
          <p className="text-xs font-bold text-white/95 truncate m-0">{card.title}</p>
          <p className="text-[10.5px] text-zinc-300/80 truncate m-0">{card.subtitle || ''}</p>
          {hiddenBadge}
        </div>
      </div>
    );
  }

  /* 3. 3D Hardcover Book, Manga Volume & Audiobook */
  if (cat === 'books' || cat === 'audiobooks' || cat === 'manga') {
    const isAudio = cat === 'audiobooks';
    const isManga = cat === 'manga';
    return (
      <div className={`${wrapClass} gap-2.5`} onClick={() => onInspect(card)}>
        <div className="nl-art-book aspect-[2/3]">
          <div className="nl-book-cover">
            {mediaImg}
            {isAudio && (
              <span className="absolute bottom-2 left-2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/90 text-slate-950 text-[9px] font-black shadow">
                <Headphones className="w-2.5 h-2.5" />
                <span>AUDIOBOOK</span>
              </span>
            )}
            {isManga && (
              <span className="absolute bottom-2 left-2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/90 text-slate-950 text-[9px] font-black shadow">
                <BookOpen className="w-2.5 h-2.5" />
                <span>MANGA</span>
              </span>
            )}
            {controls}
          </div>
          {!isAudio && <span className="nl-book-ribbon" aria-hidden="true" />}
        </div>
        <div className="px-0.5 min-w-0 space-y-0.5">
          <p className="text-xs font-bold text-white/95 truncate m-0">{card.title}</p>
          <p className="text-[10.5px] text-zinc-300/80 truncate m-0">{card.subtitle || ''}</p>
          {hiddenBadge}
        </div>
      </div>
    );
  }

  /* 4. Anime & Cartoon Collector Blu-ray / OVA Slipcase */
  if (cat === 'anime' || cat === 'cartoon') {
    const isCartoon = cat === 'cartoon';
    return (
      <div className={`${wrapClass} gap-1.5`} onClick={() => onInspect(card)}>
        <div className={`nl-art-anime ${isCartoon ? 'nl-art-anime--cartoon' : ''} aspect-[2/3]`}>
          <div className="nl-anime-header">
            <span>{isCartoon ? 'CARTOON' : 'BLU-RAY'}</span>
            <span>{isCartoon ? 'CLASSIC' : 'OVA'}</span>
          </div>
          <div className="relative flex-1 min-h-0 overflow-hidden">
            {mediaImg}
            {controls}
          </div>
        </div>
        <div className="px-0.5 min-w-0 space-y-0.5">
          <p className="text-xs font-bold text-white/95 truncate m-0">{card.title}</p>
          <p className="text-[10.5px] text-zinc-300/80 truncate m-0">{card.subtitle || ''}</p>
          {hiddenBadge}
        </div>
      </div>
    );
  }

  /* 5. Retro Arcade / Console Game Case */
  if (cat === 'games') {
    return (
      <div className={`${wrapClass} gap-1.5`} onClick={() => onInspect(card)}>
        <div className="nl-art-game aspect-square">
          <div className="nl-game-banner">
            <span>{card.badgeLabel || 'ARCADE'}</span>
            <span className="text-amber-300">★ SEAL</span>
          </div>
          <span className="nl-game-grips" aria-hidden="true" />
          <div className="relative flex-1 min-h-0 overflow-hidden">
            {mediaImg}
            {controls}
          </div>
        </div>
        <div className="px-0.5 min-w-0 space-y-0.5">
          <p className="text-xs font-bold text-white/95 truncate m-0">{card.title}</p>
          <p className="text-[10.5px] text-zinc-300/80 truncate m-0">{card.subtitle || ''}</p>
          {hiddenBadge}
        </div>
      </div>
    );
  }

  /* 6. Retro Broadcast CRT Monitor & Radio Receiver (Live TV, Commercials, Radio) */
  if (cat === 'tv' || cat === 'commercials' || cat === 'radio') {
    const isRadio = cat === 'radio';
    return (
      <div className={`${wrapClass} gap-1.5`} onClick={() => onInspect(card)}>
        <div className="nl-art-crt aspect-square flex flex-col">
          <div className="nl-crt-screen flex-1 min-h-0">
            {mediaImg}
            {controls}
          </div>
          <div className="nl-crt-chin">
            <span className="inline-flex items-center gap-1">
              <span className="nl-crt-led" />
              {isRadio ? 'RADIO · FM' : 'LIVE'}
            </span>
            <span className="nl-crt-grille" aria-hidden="true" />
          </div>
        </div>
        <div className="px-0.5 min-w-0 space-y-0.5">
          <p className="text-xs font-bold text-white/95 truncate m-0">{card.title}</p>
          <p className="text-[10.5px] text-zinc-300/80 truncate m-0">{card.subtitle || ''}</p>
          {hiddenBadge}
        </div>
      </div>
    );
  }

  /* 7. Cinema One-Sheet Theatrical Poster (Movies, Series, Classic Noir, Magazines) */
  return (
    <div className={`${wrapClass} gap-1.5`} onClick={() => onInspect(card)}>
      <div className={`nl-art-cinema ${cat === 'noir' ? 'nl-art-cinema--noir' : ''} aspect-[2/3]`}>
        {mediaImg}
        <span className="absolute bottom-2 left-2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/75 border border-white/18 text-[9px] font-extrabold uppercase tracking-wider text-amber-200">
          <Film className="w-2.5 h-2.5" />
          <span>{card.badgeLabel}</span>
        </span>
        {controls}
      </div>
      <div className="px-0.5 min-w-0 space-y-0.5">
        <p className="text-xs font-bold text-white/95 truncate m-0">{card.title}</p>
        <p className="text-[10.5px] text-zinc-300/80 truncate m-0">{card.subtitle || ''}</p>
        {hiddenBadge}
      </div>
    </div>
  );
});
