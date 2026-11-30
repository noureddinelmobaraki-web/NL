/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Fullscreen Pure Noir Image Lightbox Modal for generated & attached images.
 */

import { Download, Scissors, Wand2, X } from 'lucide-react';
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
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/92 p-4 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="معاينة الصورة"
    >
      <div
        className="flex max-h-[94vh] w-full max-w-4xl flex-col rounded-2xl border border-white/10 bg-[#0a0a0c] p-3.5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <p dir="auto" className="truncate text-sm font-medium text-white">
              {image.prompt}
            </p>
            <p className="text-[11px] text-zinc-400">
              {image.width}×{image.height} · Seed {image.seed}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-black text-zinc-300 hover:border-white hover:text-white"
            aria-label="إغلاق المعاينة"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-hidden rounded-xl bg-black">
          <img
            src={image.dataUrl}
            alt={image.prompt}
            className="max-h-[70vh] w-auto object-contain"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onDownload(image, 'image/png')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تنزيل PNG</span>
            </button>
            <button
              type="button"
              onClick={() => onDownload(image, 'image/webp')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#111113] px-3.5 py-2 text-xs text-zinc-200 hover:border-white/35 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#111113] px-3.5 py-2 text-xs text-zinc-200 hover:border-white/35 hover:text-white"
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تعديل هذه الصورة</span>
            </button>
            <button
              type="button"
              onClick={() => onSendToBgRe(image)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#111113] px-3.5 py-2 text-xs text-zinc-200 hover:border-white/35 hover:text-white"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إزالة الخلفية (BG RE)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
