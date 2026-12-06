import React, { memo } from 'react';

interface SectionAquaBackdropProps {
  imageUrl?: string | null;
}

export const SectionAquaBackdrop: React.FC<SectionAquaBackdropProps> = memo(function SectionAquaBackdrop({
  imageUrl,
}) {
  return (
    <>
      {imageUrl && (
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="nl-aqua-backdrop-img"
        />
      )}
      <div aria-hidden="true" className="nl-aqua-caustics" />
      <div aria-hidden="true" className="nl-aqua-scrim" />
    </>
  );
});
