import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image as ImageIcon, Images } from 'lucide-react';
import { thumbHashToDataURL } from '../../../../utils/thumbhash';
import type { PhotoFrameStyle, RoomItem } from '../../types/roomTypes';
import { hashStr } from '../../utils/roomLayoutMath';

export interface PhotoArtifactProps {
  item: RoomItem;
  isFocus?: boolean;
  activeSlideIndex?: number;
  /** Optional explicit Base64 ThumbHash override (falls back to item.mediaThumbhashes / item.posterThumbhash). */
  thumbhash?: string | null;
}

const VALID_PHOTO_STYLES = new Set<PhotoFrameStyle>([
  'polaroid',
  'gold_museum',
  'walnut_wood',
  'film_35mm',
  'washi_tape',
  'bw_stack',
  'baroque_ornate',
  'kodak_slide',
  'slr_viewfinder',
  'deckle_washi',
  'museum_mat',
  'wetplate_brass',
  'cyanotype_print',
  'botanical_taped',
  'vintage_polaroid_89',
  'contact_sheet',
  'shoji_lattice',
]);

export function resolvePhotoFrameStyle(
  raw: string | undefined,
  isMulti: boolean,
): PhotoFrameStyle {
  if (raw && VALID_PHOTO_STYLES.has(raw as PhotoFrameStyle)) {
    return raw as PhotoFrameStyle;
  }
  return isMulti ? 'bw_stack' : 'polaroid';
}

function BaroqueCornerSvg({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`rf-baroque-corner ${pos}`}
      aria-hidden="true"
    >
      <path
        d="M2 22V6C2 3.8 3.8 2 6 2H22M6 16C6 10.5 10.5 6 16 6M4 11C7.5 11 11 7.5 11 4"
        fill="none"
        stroke="#fff3c4"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="6.5" cy="6.5" r="2" fill="#f7df8a" />
    </svg>
  );
}

function WetPlateFiligreeSvg({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`rf-wetplate-filigree ${pos}`}
      aria-hidden="true"
    >
      <path
        d="M2 16V5C2 3.3 3.3 2 5 2H16M5 12C5 8 8 5 12 5"
        fill="none"
        stroke="#d9bd78"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="5.5" cy="5.5" r="1.4" fill="#ecd59a" />
    </svg>
  );
}

function BotanicalTapeSvg({ pos }: { pos: 'tl' | 'br' }) {
  return (
    <svg
      viewBox="0 0 72 22"
      className={`rf-botanical-tape ${pos}`}
      aria-hidden="true"
    >
      <polygon
        points="2,3 70,1 67,11 71,20 3,21 5,12"
        fill="rgba(229, 214, 186, 0.84)"
        stroke="rgba(138, 114, 86, 0.35)"
        strokeWidth="0.8"
      />
      <line x1="8" y1="7" x2="64" y2="7" stroke="rgba(138, 114, 86, 0.2)" strokeWidth="0.8" />
      <line x1="8" y1="15" x2="64" y2="15" stroke="rgba(138, 114, 86, 0.2)" strokeWidth="0.8" />
    </svg>
  );
}

export interface PhotoFrameShellProps {
  style: PhotoFrameStyle;
  media: ReactNode;
  caption?: ReactNode;
  stackMeta?: ReactNode;
  frameNumber?: string;
  extraClassName?: string;
}

export function PhotoFrameShell({
  style,
  media,
  caption,
  stackMeta,
  frameNumber = '24',
  extraClassName = '',
}: PhotoFrameShellProps) {
  const extra = extraClassName ? ` ${extraClassName}` : '';

  if (style === 'gold_museum') {
    return (
      <figure className={`frame-gold-museum${extra}`}>
        <div className="frame-mat">
          <div className="frame-glass-well">{media}</div>
        </div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'walnut_wood') {
    return (
      <figure className={`frame-walnut${extra}`}>
        <div className="walnut-outer-mat">
          <div className="walnut-inner-mat">{media}</div>
        </div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'film_35mm') {
    return (
      <figure className={`frame-film35${extra}`}>
        <div className="film35-well">{media}</div>
        <div className="frame-film35-code">{frameNumber}A · NL FILM 400</div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'washi_tape') {
    return (
      <figure className={`frame-washi${extra}`}>
        <span className="washi-tl" aria-hidden="true" />
        <span className="washi-tr" aria-hidden="true" />
        <div className="washi-well">{media}</div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'bw_stack') {
    return (
      <div className={`bw-stack${extra}`}>
        <figure className="bw-card">
          {media}
          {stackMeta}
          {caption}
        </figure>
      </div>
    );
  }

  if (style === 'polaroid') {
    return (
      <figure className={`card-polaroid${extra}`}>
        <div className="polaroid-well">{media}</div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  /* ---- 11 NEW 100% STATIC PHOTO FRAMES ---- */

  if (style === 'baroque_ornate') {
    return (
      <figure className={`rf-baroque${extra}`} data-room-static-frame="true">
        <BaroqueCornerSvg pos="tl" />
        <BaroqueCornerSvg pos="tr" />
        <BaroqueCornerSvg pos="bl" />
        <BaroqueCornerSvg pos="br" />
        <div className="rf-baroque-mat">{media}</div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'kodak_slide') {
    return (
      <figure className={`rf-kodak-slide${extra}`} data-room-static-frame="true">
        <div className="rf-kodak-head">
          <span className="rf-kodak-stamp">KODACHROME · SLIDE</span>
          <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
            <polygon points="2,2 12,2 12,12" fill="#8b7d64" />
          </svg>
        </div>
        <div className="rf-kodak-window">{media}</div>
        <div className="rf-kodak-foot">
          <span>SAFETY FILM 5063</span>
          <span>{frameNumber}A</span>
        </div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'slr_viewfinder') {
    return (
      <figure className={`rf-slr-viewfinder${extra}`} data-room-static-frame="true">
        <div className="rf-slr-screen">
          {media}
          <svg
            viewBox="0 0 240 160"
            preserveAspectRatio="none"
            className="rf-slr-reticle"
            aria-hidden="true"
          >
            <path
              d="M16 32V16H32M224 32V16H208M16 128V144H32M224 128V144H208"
              fill="none"
              stroke="rgba(255,255,255,0.62)"
              strokeWidth="1.2"
            />
            <circle
              cx="120"
              cy="80"
              r="20"
              fill="none"
              stroke="rgba(255,255,255,0.52)"
              strokeWidth="1"
            />
            <circle
              cx="120"
              cy="80"
              r="29"
              fill="none"
              stroke="rgba(255,255,255,0.4)"
              strokeWidth="0.9"
              strokeDasharray="3 2.5"
            />
            <line
              x1="100"
              y1="80"
              x2="140"
              y2="80"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="0.9"
            />
            <line
              x1="120"
              y1="66"
              x2="120"
              y2="94"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="0.8"
            />
          </svg>
        </div>
        <div className="rf-slr-chin">
          <span>1/250</span>
          <span>f/2.8</span>
          <span>ISO 400</span>
          <span>EXP {frameNumber}</span>
        </div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'deckle_washi') {
    return (
      <div className={`rf-deckle-wrap${extra}`} data-room-static-frame="true">
        <span className="rf-deckle-tape tl" aria-hidden="true" />
        <span className="rf-deckle-tape br" aria-hidden="true" />
        <figure className="rf-deckle-sheet">
          {media}
          {stackMeta}
          {caption}
        </figure>
      </div>
    );
  }

  if (style === 'museum_mat') {
    return (
      <div className={`rf-museum-mat-wrap${extra}`} data-room-static-frame="true">
        <svg viewBox="0 0 110 20" className="rf-museum-wire" aria-hidden="true">
          <polyline
            points="6,19 55,4 104,19"
            fill="none"
            stroke="#c8a85b"
            strokeWidth="1.4"
          />
          <circle cx="55" cy="4" r="3" fill="#dfbf6e" stroke="#4f3a10" strokeWidth="1" />
        </svg>
        <figure className="rf-museum-mat">
          <div className="rf-museum-board">
            <div className="rf-museum-bevel">{media}</div>
            <div className="rf-museum-plaque">ARCHIVAL NO. {frameNumber}</div>
          </div>
          {stackMeta}
          {caption}
        </figure>
      </div>
    );
  }

  if (style === 'wetplate_brass') {
    return (
      <figure className={`rf-wetplate${extra}`} data-room-static-frame="true">
        <div className="rf-wetplate-velvet">
          <WetPlateFiligreeSvg pos="tl" />
          <WetPlateFiligreeSvg pos="tr" />
          <WetPlateFiligreeSvg pos="bl" />
          <WetPlateFiligreeSvg pos="br" />
          <div className="rf-wetplate-aperture">{media}</div>
        </div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'cyanotype_print') {
    return (
      <figure className={`rf-cyanotype${extra}`} data-room-static-frame="true">
        <span className="rf-cyano-tape tl" aria-hidden="true" />
        <span className="rf-cyano-tape tr" aria-hidden="true" />
        <div className="rf-cyano-plate">
          {media}
          <svg
            viewBox="0 0 200 150"
            preserveAspectRatio="none"
            className="rf-cyano-crosshairs"
            aria-hidden="true"
          >
            <path
              d="M6 12H18M12 6V18M182 12H194M188 6V18M6 138H18M12 132V144M182 138H194M188 132V144"
              stroke="rgba(243, 239, 228, 0.72)"
              strokeWidth="1"
            />
          </svg>
        </div>
        <div className="rf-cyano-foot">
          <span className="rf-cyano-stamp">UV-EXP // {frameNumber}</span>
          {stackMeta}
        </div>
        {caption}
      </figure>
    );
  }

  if (style === 'botanical_taped') {
    return (
      <figure className={`rf-botanical${extra}`} data-room-static-frame="true">
        <BotanicalTapeSvg pos="tl" />
        <BotanicalTapeSvg pos="br" />
        <div className="rf-botanical-mat">
          {media}
          <svg
            viewBox="0 0 40 24"
            className="rf-botanical-accent"
            aria-hidden="true"
          >
            <path
              d="M4 20C14 14 24 8 36 4M18 13C17 7 21 5 24 6M24 10C28 11 31 14 30 18"
              fill="none"
              stroke="#6c524b"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  if (style === 'vintage_polaroid_89') {
    return (
      <figure className={`rf-polaroid89${extra}`} data-room-static-frame="true">
        <div className="rf-polaroid89-well">
          {media}
          <svg
            viewBox="0 0 200 160"
            preserveAspectRatio="none"
            className="rf-polaroid89-dust"
            aria-hidden="true"
          >
            <circle cx="24" cy="28" r="0.9" fill="rgba(255,250,240,0.45)" />
            <circle cx="172" cy="46" r="1.1" fill="rgba(255,250,240,0.35)" />
            <line
              x1="145"
              y1="14"
              x2="152"
              y2="24"
              stroke="rgba(255,250,240,0.28)"
              strokeWidth="0.6"
            />
            <circle cx="52" cy="134" r="0.8" fill="rgba(255,250,240,0.38)" />
          </svg>
        </div>
        <div className="rf-polaroid89-foot">
          <div className="rf-polaroid89-cap">{caption || <span>Summer memory</span>}</div>
          <span>&apos;89</span>
        </div>
        {stackMeta}
      </figure>
    );
  }

  if (style === 'contact_sheet') {
    return (
      <figure className={`rf-contact-sheet${extra}`} data-room-static-frame="true">
        <div className="rf-contact-sprockets" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="rf-contact-frame">
          {media}
          <svg
            viewBox="0 0 200 150"
            preserveAspectRatio="none"
            className="rf-contact-grease"
            aria-hidden="true"
          >
            <path
              d="M8 18L18 8M182 8L192 18M8 132L18 142M182 142L192 132"
              stroke="#d93829"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className="rf-contact-nums">
          <span>{frameNumber}A</span>
          <span>PROOF SHEET · TRI-X 400</span>
          <span>{Number(frameNumber) + 1}</span>
        </div>
        <div className="rf-contact-sprockets" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        {stackMeta}
        {caption}
      </figure>
    );
  }

  /* shoji_lattice */
  return (
    <figure className={`rf-shoji${extra}`} data-room-static-frame="true">
      <div className="rf-shoji-paper">
        <svg
          viewBox="0 0 220 180"
          preserveAspectRatio="none"
          className="rf-shoji-lattice-svg"
          aria-hidden="true"
        >
          <line x1="0" y1="10" x2="220" y2="10" stroke="rgba(160,122,74,0.34)" strokeWidth="1" />
          <line x1="0" y1="170" x2="220" y2="170" stroke="rgba(160,122,74,0.34)" strokeWidth="1" />
          <line x1="10" y1="0" x2="10" y2="180" stroke="rgba(160,122,74,0.34)" strokeWidth="1" />
          <line x1="210" y1="0" x2="210" y2="180" stroke="rgba(160,122,74,0.34)" strokeWidth="1" />
        </svg>
        <div className="rf-shoji-inner">{media}</div>
        <div className="rf-shoji-foot">
          <div>{caption}</div>
          <svg viewBox="0 0 22 22" width="18" height="18" aria-hidden="true">
            <rect x="2" y="2" width="18" height="18" rx="2" fill="none" stroke="#b22e25" strokeWidth="1.6" />
            <path d="M7 7H15M11 7V15M7 12H15" stroke="#b22e25" strokeWidth="1.4" />
          </svg>
        </div>
        {stackMeta}
      </div>
    </figure>
  );
}

export const PhotoArtifact = memo(function PhotoArtifact({
  item,
  isFocus = false,
  activeSlideIndex = 0,
  thumbhash,
}: PhotoArtifactProps) {
  const urls = item.mediaUrls.filter((u) => Boolean(u && u.trim()));
  const safeIndex =
    urls.length > 0 ? Math.max(0, Math.min(urls.length - 1, activeSlideIndex)) : 0;
  const src = urls[safeIndex] ?? '';
  const altText = item.caption?.trim() || item.title?.trim() || 'Wall memory photo';
  const isMulti = item.type === 'photos';
  const style = resolvePhotoFrameStyle(item.style, isMulti);
  const frameNumber = String((hashStr(item.id) % 36) + 1).padStart(2, '0');
  const singleImgRef = useRef<HTMLImageElement | null>(null);

  const thumbhashDataUrls = useMemo(() => {
    const map = new Map<number, string>();
    if (Array.isArray(item.mediaThumbhashes)) {
      for (let i = 0; i < item.mediaThumbhashes.length; i += 1) {
        const hash = item.mediaThumbhashes[i];
        if (hash) {
          const dataUrl = thumbHashToDataURL(hash);
          if (dataUrl) map.set(i, dataUrl);
        }
      }
    }
    const fallbackHash = thumbhash || item.posterThumbhash;
    if (!map.has(0) && fallbackHash) {
      const posterDataUrl = thumbHashToDataURL(fallbackHash);
      if (posterDataUrl) map.set(0, posterDataUrl);
    }
    return map;
  }, [item.mediaThumbhashes, item.posterThumbhash, thumbhash]);

  const activePlaceholderBg = thumbhashDataUrls.get(safeIndex) ?? (thumbhash ? thumbhashDataUrls.get(0) : undefined);
  const hasSingleFadePlaceholder = Boolean(
    activePlaceholderBg && src && !src.startsWith('blob:') && !src.startsWith('data:'),
  );
  const [singleLoaded, setSingleLoaded] = useState<boolean>(() => !hasSingleFadePlaceholder);

  useEffect(() => {
    if (!hasSingleFadePlaceholder) {
      setSingleLoaded(true);
      return;
    }
    const el = singleImgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setSingleLoaded(true);
    } else {
      setSingleLoaded(false);
    }
  }, [src, hasSingleFadePlaceholder]);

  const mediaNode: ReactNode =
    isFocus && urls.length > 1 ? (
      <div className="nl-photo-slide-stage">
        {urls.map((url, idx) => {
          if (Math.abs(idx - safeIndex) > 1) {
            return null;
          }
          const isActiveSlide = idx === safeIndex;
          const slidePlaceholderBg = thumbhashDataUrls.get(idx);
          return (
            <img
              key={`${item.id}-slide-${idx}`}
              src={url}
              alt={altText}
              className={`nl-slide-img ${isActiveSlide ? 'is-active' : 'is-inactive'}`}
              loading={isActiveSlide ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={isActiveSlide ? 'high' : 'low'}
              referrerPolicy="no-referrer"
              style={
                slidePlaceholderBg
                  ? {
                      backgroundImage: `url("${slidePlaceholderBg}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : undefined
              }
            />
          );
        })}
      </div>
    ) : src ? (
      hasSingleFadePlaceholder && activePlaceholderBg ? (
        <div
          style={{
            width: '100%',
            height: '100%',
            backgroundImage: `url("${activePlaceholderBg}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            overflow: 'hidden',
          }}
        >
          <img
            ref={singleImgRef}
            src={src}
            alt={altText}
            className="frame-media-img"
            loading={isFocus ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={isFocus ? 'high' : undefined}
            referrerPolicy="no-referrer"
            onLoad={() => setSingleLoaded(true)}
            onError={() => setSingleLoaded(true)}
            style={{
              opacity: singleLoaded ? 1 : 0,
              transition: 'opacity 150ms ease-out',
            }}
          />
        </div>
      ) : (
        <img
          ref={singleImgRef}
          src={src}
          alt={altText}
          className="frame-media-img"
          loading={isFocus ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={isFocus ? 'high' : undefined}
          referrerPolicy="no-referrer"
        />
      )
    ) : (
      <div className="frame-empty-well">
        {isMulti ? <Images size={22} strokeWidth={1.9} /> : <ImageIcon size={22} strokeWidth={1.9} />}
        <span>{isMulti ? 'Photos' : 'Photo'}</span>
      </div>
    );

  const stackMetaNode = isMulti ? (
    <div className="bw-stack-meta">
      <span>
        {isFocus && urls.length > 1
          ? `Photos · ${safeIndex + 1} / ${urls.length}`
          : `Photos · ${urls.length || 1}`}
      </span>
    </div>
  ) : null;

  const captionNode =
    item.caption && item.caption.trim().length > 0 ? (
      <figcaption className="frame-caption" dir="auto">
        {item.caption}
      </figcaption>
    ) : null;

  return (
    <PhotoFrameShell
      style={style}
      media={mediaNode}
      caption={captionNode}
      stackMeta={stackMetaNode}
      frameNumber={frameNumber}
    />
  );
});
