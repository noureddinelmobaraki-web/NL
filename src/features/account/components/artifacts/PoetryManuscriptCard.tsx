import { memo } from 'react';
import { Eye, EyeOff, Feather, Pin, ScrollText, Star, Trash2 } from 'lucide-react';
import type { ShowcaseCardModel } from '../../hooks/useShowcaseFiltering';

interface Props {
  card: ShowcaseCardModel;
  compact?: boolean;
  isPinned: boolean;
  isOwner: boolean;
  canModerate: boolean;
  editingPinned?: boolean;
  isHiddenFromPublic?: boolean;
  onInspect: (card: ShowcaseCardModel) => void;
  onToggleFeature?: (card: ShowcaseCardModel) => void;
  onTogglePin?: (card: ShowcaseCardModel) => void;
  onToggleVisibility?: (card: ShowcaseCardModel) => void;
  onRemove?: (card: ShowcaseCardModel) => void;
}

export const PoetryManuscriptCard = memo(function PoetryManuscriptCard({
  card,
  compact = false,
  isPinned,
  isOwner,
  canModerate,
  editingPinned = false,
  isHiddenFromPublic = false,
  onInspect,
  onToggleFeature,
  onTogglePin,
  onToggleVisibility,
  onRemove,
}: Props) {
  const rawExcerpt = typeof card.metadata?.excerpt === 'string' ? card.metadata.excerpt : '';
  const parts = rawExcerpt ? rawExcerpt.split('·') : [];
  const poetName =
    (typeof card.metadata?.poetName === 'string' && card.metadata.poetName) ||
    card.subtitle ||
    'قصيدة';
  const eraName =
    (typeof card.metadata?.eraName === 'string' && card.metadata.eraName) ||
    (typeof card.metadata?.era === 'string' && card.metadata.era) ||
    '';
  const meterName =
    (typeof card.metadata?.meterName === 'string' && card.metadata.meterName) ||
    (typeof card.metadata?.meter === 'string' && card.metadata.meter) ||
    '';

  if (compact) {
    return (
      <div
        dir="rtl"
        lang="ar"
        onClick={() => onInspect(card)}
        className="nl-art-manuscript aspect-[2/3] !p-2.5 flex flex-col justify-between text-right"
      >
        <span className="nl-ms-corner nl-ms-corner--tr" aria-hidden="true">❖</span>
        <span className="nl-ms-corner nl-ms-corner--bl" aria-hidden="true">❖</span>
        <div className="flex items-center justify-between text-amber-300/85 border-b border-amber-200/20 pb-1 pt-0.5">
          <Feather className="w-3 h-3 shrink-0" />
          <span className="text-[9.5px] text-amber-200/85 truncate">{poetName}</span>
        </div>
        <div className="my-auto text-center space-y-1 px-0.5">
          <p className="text-[13px] font-bold text-amber-50 leading-snug line-clamp-2 m-0">
            {card.title}
          </p>
          {parts[0] && (
            <p className="text-[10.5px] text-amber-100/80 leading-relaxed line-clamp-2 m-0">
              {parts[0].trim()}
            </p>
          )}
          {parts[1] && (
            <p className="text-[10.5px] text-amber-100/80 leading-relaxed line-clamp-2 m-0">
              {parts[1].trim()}
            </p>
          )}
        </div>
        <div className="text-center text-[9px] text-amber-300/65 pb-0.5 truncate">
          ✦ {meterName || 'ديوان'} ✦
        </div>
      </div>
    );
  }

  return (
    <article
      dir="rtl"
      lang="ar"
      onClick={() => onInspect(card)}
      className={`nl-artifact-wrap group nl-art-manuscript flex flex-col justify-between gap-2 text-right${isHiddenFromPublic ? ' opacity-55 transition-opacity' : ''}`}
    >
      <span className="nl-ms-corner nl-ms-corner--tr" aria-hidden="true">❖</span>
      <span className="nl-ms-corner nl-ms-corner--tl" aria-hidden="true">❖</span>
      <span className="nl-ms-corner nl-ms-corner--br" aria-hidden="true">❖</span>
      <span className="nl-ms-corner nl-ms-corner--bl" aria-hidden="true">❖</span>

      <div className="flex items-start justify-between gap-2 relative z-10">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="nl-ms-cartouche">
              <Feather className="w-3 h-3 text-amber-300 shrink-0" />
              <span className="truncate">{poetName}</span>
            </span>
            {isHiddenFromPublic && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-950/85 border border-rose-400/45 text-[9px] font-bold text-rose-100 whitespace-nowrap">
                <EyeOff className="w-2.5 h-2.5 shrink-0" />
                <span>مخفي عن العامة</span>
              </span>
            )}
          </div>
          <h4 className="text-lg font-bold text-amber-50 leading-snug m-0 pt-0.5 line-clamp-2">
            {card.title}
          </h4>
        </div>
        {canModerate && (
          <div
            dir="ltr"
            className={`flex items-center gap-1 shrink-0 transition-opacity ${
              editingPinned || isPinned || card.isFeatured || isHiddenFromPublic
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-within:opacity-100'
            }`}
            onClick={(e) => e.stopPropagation()}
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
                aria-label={card.isFeatured ? `Unfeature ${card.title}` : `Feature ${card.title}`}
                className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer ${
                  card.isFeatured
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-black/75 border-white/25 text-white'
                }`}
              >
                <Star className="w-2.5 h-2.5" fill={card.isFeatured ? 'currentColor' : 'none'} />
              </button>
            )}
            {isOwner && onTogglePin && (
              <button
                type="button"
                onClick={() => onTogglePin(card)}
                aria-label={isPinned ? `Unpin ${card.title}` : `Pin ${card.title} to Top 4`}
                className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer ${
                  isPinned
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-black/75 border-white/25 text-white'
                }`}
              >
                <Pin className="w-2.5 h-2.5" />
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(card)}
                aria-label={`Remove ${card.title}`}
                className="h-6 w-6 rounded-full bg-black/75 hover:bg-rose-600 border border-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {rawExcerpt && (
        <div className="nl-ms-verses relative z-10">
          {parts[0] && <span className="nl-ms-hemistich">{parts[0].trim()}</span>}
          {parts[1] && <span className="nl-ms-hemistich">{parts[1].trim()}</span>}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1 text-[11.5px] text-amber-200/75 relative z-10">
        <span className="truncate">
          {eraName}
          {meterName ? `${eraName ? ' · ' : ''}بحر ${meterName}` : ''}
        </span>
        <span className="nl-ms-wax-seal shrink-0">
          <ScrollText className="w-3 h-3" />
          <span>افتح المخطوطة</span>
        </span>
      </div>
    </article>
  );
});
