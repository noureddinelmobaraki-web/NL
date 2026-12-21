import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Feather, Film, Headphones, Pause, Play, X } from 'lucide-react';
import type { ShowcaseCardModel } from '../../hooks/useShowcaseFiltering';

interface Props {
  item: ShowcaseCardModel | null;
  onClose: () => void;
  onOpenDeepLink: (item: ShowcaseCardModel) => void;
}

export default function ArtifactInspectorModal({ item, onClose, onOpenDeepLink }: Props) {
  const [discSpinning, setDiscSpinning] = useState(false);

  useEffect(() => {
    setDiscSpinning(false);
  }, [item?.key]);

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [item, onClose]);

  if (!item) return null;

  const cat = item.category;
  const rawExcerpt = typeof item.metadata?.excerpt === 'string' ? item.metadata.excerpt : '';
  const parts = rawExcerpt ? rawExcerpt.split('·') : [];
  const poetName =
    (typeof item.metadata?.poetName === 'string' && item.metadata.poetName) ||
    item.subtitle ||
    'شاعر عربي';

  const renderCover = () =>
    item.coverUrl ? (
      <img
        src={item.coverUrl}
        alt={item.title}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    ) : (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-white/45">
        <Film className="w-8 h-8" />
      </div>
    );

  return createPortal(
    <div
      className="fixed inset-0 z-[10540] flex items-center justify-center p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))] overflow-y-auto overscroll-contain bg-black/60 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl p-5 text-white border border-white/20 bg-[#0d1420]/95 shadow-2xl space-y-4"
      >
        <header className="flex items-center justify-between gap-2">
          <h3 className="text-base font-extrabold m-0 truncate">{item.title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-11 h-11 lg:w-8 lg:h-8 rounded-full grid place-items-center bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {cat === 'poetry' ? (
          <div className="nl-art-manuscript !p-6 text-center space-y-3">
            <span className="nl-ms-corner nl-ms-corner--tr" aria-hidden="true">❖</span>
            <span className="nl-ms-corner nl-ms-corner--tl" aria-hidden="true">❖</span>
            <span className="nl-ms-corner nl-ms-corner--br" aria-hidden="true">❖</span>
            <span className="nl-ms-corner nl-ms-corner--bl" aria-hidden="true">❖</span>
            <span className="nl-ms-cartouche">
              <Feather className="w-3.5 h-3.5 text-amber-300" />
              <span>{poetName}</span>
            </span>
            <h4 className="text-2xl font-bold text-amber-50 m-0">{item.title}</h4>
            {rawExcerpt && (
              <div className="nl-ms-verses !py-4 space-y-1">
                {parts[0] && <span className="nl-ms-hemistich !text-xl">{parts[0].trim()}</span>}
                {parts[1] && <span className="nl-ms-hemistich !text-xl">{parts[1].trim()}</span>}
              </div>
            )}
          </div>
        ) : ['songs', 'albums', 'sharat'].includes(cat) ? (
          <div className="flex flex-col items-center gap-4 py-2">
            <div className="nl-jewel-stage w-56 sm:w-64">
              <div
                className="nl-jewel-disc"
                style={
                  discSpinning
                    ? {
                        transform: 'translateX(26px) rotate(180deg)',
                        animation: 'nlGpuSpin 5s linear infinite',
                      }
                    : { transform: 'translateX(14px) rotate(18deg)' }
                }
              />
              <div className="nl-art-jewel">
                <div className="nl-jewel-spine" />
                <div className="nl-jewel-cover">{renderCover()}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDiscSpinning((v) => !v)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-extrabold text-slate-950 bg-gradient-to-r from-[#85ced1] to-[#3cdc82] cursor-pointer"
            >
              {discSpinning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{discSpinning ? 'إيقاف المعاينة' : 'معاينة القرص'}</span>
            </button>
          </div>
        ) : cat === 'art' ? (
          <div className="max-w-sm mx-auto">
            <div className="nl-art-gallery-frame !p-2.5">
              <div className="nl-art-gallery-mat !p-2.5">
                <div className="nl-art-gallery-canvas aspect-[4/3]">{renderCover()}</div>
              </div>
            </div>
            <div className="nl-art-placard !mt-3 !px-4 !py-1.5">
              <span className="nl-art-placard-title !text-sm">{item.title}</span>
              <span className="nl-art-placard-sub">{item.subtitle || 'Fine Art'}</span>
            </div>
          </div>
        ) : cat === 'books' || cat === 'audiobooks' || cat === 'manga' ? (
          <div className="w-48 mx-auto pb-2">
            <div className="nl-art-book aspect-[2/3]">
              <div className="nl-book-cover">
                {renderCover()}
                {cat === 'audiobooks' && (
                  <span className="absolute bottom-2 left-2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/90 text-slate-950 text-[9px] font-black shadow">
                    <Headphones className="w-2.5 h-2.5" />
                    <span>AUDIOBOOK</span>
                  </span>
                )}
                {cat === 'manga' && (
                  <span className="absolute bottom-2 left-2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/90 text-white text-[9px] font-black shadow">
                    <span>MANGA</span>
                  </span>
                )}
              </div>
              {(cat === 'books' || cat === 'manga') && <span className="nl-book-ribbon" aria-hidden="true" />}
            </div>
          </div>
        ) : cat === 'anime' || cat === 'cartoon' ? (
          <div className="w-48 mx-auto">
            <div
              className={`nl-art-anime ${cat === 'cartoon' ? 'nl-art-anime--cartoon' : ''} aspect-[2/3]`}
            >
              <div className="nl-anime-header">
                <span>{cat === 'cartoon' ? 'CARTOON' : 'BLU-RAY'}</span>
                <span>{cat === 'cartoon' ? 'CLASSIC' : 'OVA'}</span>
              </div>
              <div className="relative flex-1 min-h-0 overflow-hidden">{renderCover()}</div>
            </div>
          </div>
        ) : cat === 'games' ? (
          <div className="w-56 mx-auto">
            <div className="nl-art-game aspect-square">
              <div className="nl-game-banner">
                <span>{item.badgeLabel || 'ARCADE'}</span>
                <span className="text-amber-300">★ SEAL</span>
              </div>
              <span className="nl-game-grips" aria-hidden="true" />
              <div className="relative flex-1 min-h-0 overflow-hidden">{renderCover()}</div>
            </div>
          </div>
        ) : cat === 'tv' || cat === 'commercials' ? (
          <div className="w-56 mx-auto">
            <div className="nl-art-crt aspect-square flex flex-col">
              <div className="nl-crt-screen flex-1 min-h-0">{renderCover()}</div>
              <div className="nl-crt-chin">
                <span className="inline-flex items-center gap-1">
                  <span className="nl-crt-led" />LIVE
                </span>
                <span className="nl-crt-grille" aria-hidden="true" />
              </div>
            </div>
          </div>
        ) : (
          <div className="w-48 mx-auto">
            <div
              className={`nl-art-cinema ${cat === 'noir' ? 'nl-art-cinema--noir' : ''} aspect-[2/3]`}
            >
              {renderCover()}
            </div>
          </div>
        )}

        <footer className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
          <span className="text-xs text-zinc-300 truncate">{item.subtitle || item.badgeLabel}</span>
          <button
            type="button"
            onClick={() => onOpenDeepLink(item)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/20 text-white cursor-pointer shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>فتح في NL</span>
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
