import { memo } from 'react';

interface SectionAquaBackdropProps {
  imageUrl?: string | null;
}

/**
 * Lightweight, zero-animation Pantone 14-4812 TCX (#85CED1) translucent glass backdrop.
 * Uses only 2 static DOM nodes (blurred artwork + single static aquamarine glaze) for 60 FPS scroll.
 */
export const SectionAquaBackdrop = memo(function SectionAquaBackdrop({
  imageUrl,
}: SectionAquaBackdropProps) {
  return (
    <>
      {imageUrl && (
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="nl-aqua-backdrop-img"
        />
      )}
      <div aria-hidden="true" className="nl-aqua-glaze" />
    </>
  );
});
