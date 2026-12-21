/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Tactical Editorial Neo-Brutalism Image Lightbox Modal for generated & attached images.
 * Viewport-safe (`max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain`).
 */

import { DownloadSimple, MagicWand, Scissors, X } from '@phosphor-icons/react';
import type { ChatGeneratedImage } from '../chatTypes';

interface ImageLightboxModalProps {
  image: ChatGeneratedImage | null;
  onClose: () => void;
  onDownload: (image: ChatGeneratedImage, format: 'image/png' | 'image/webp') => void;
  onEditInNextTurn: (image: ChatGeneratedImage) => void;
  onSendToBgRe: (image: ChatGeneratedImage) => void;
}

export function ImageLightboxModal({
  image,
  onClose,
  onDownload,
  onEditInNextTurn,
  onSendToBgRe,
}: ImageLightboxModalProps) {
  if (!image) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#111111]/75 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
    >
      <div
        className="nl-nb-modal nl-nb-scroll flex max-h-full sm:max-h-[calc(100dvh-5.5rem)] w-full max-w-4xl flex-col overflow-y-auto overscroll-contain p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p dir="auto" className="nl-nb-display m-0 truncate text-sm font-bold text-[#111111]">
              {image.prompt}
            </p>
            <p className="nl-nb-mono m-0 mt-0.5 text-[11px] font-bold text-[#4A4A46]">
              {image.width}x{image.height} · Seed {image.seed}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nl-nb-btn-sm h-11 w-11 sm:h-9 sm:w-9 shrink-0"
            aria-label="Close image preview"
          >
            <X weight="bold" className="h-4 w-4 text-[#111111]" />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-hidden rounded-lg border-2 border-[#111111] bg-[#111111]">
          <img
            src={image.dataUrl}
            alt={image.prompt}
            className="max-h-[55dvh] sm:max-h-[62dvh] w-auto object-contain"
          />
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onDownload(image, 'image/png')}
              className="nl-nb-btn nl-nb-btn-yellow h-10 px-4 text-xs"
            >
              <DownloadSimple weight="bold" className="h-4 w-4" aria-hidden="true" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={() => onDownload(image, 'image/webp')}
              className="nl-nb-btn h-10 px-4 text-xs"
            >
              <DownloadSimple weight="bold" className="h-4 w-4" aria-hidden="true" />
              <span>WebP</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onEditInNextTurn(image);
                onClose();
              }}
              className="nl-nb-btn nl-nb-btn-mint h-10 px-4 text-xs"
            >
              <MagicWand weight="duotone" className="h-4 w-4" aria-hidden="true" />
              <span>Edit Image</span>
            </button>
            <button
              type="button"
              onClick={() => onSendToBgRe(image)}
              className="nl-nb-btn nl-nb-btn-lilac h-10 px-4 text-xs"
            >
              <Scissors weight="duotone" className="h-4 w-4" aria-hidden="true" />
              <span>Remove BG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
