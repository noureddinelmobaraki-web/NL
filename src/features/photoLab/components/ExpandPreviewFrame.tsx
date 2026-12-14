/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Visual aspect-ratio framing preview for Generative Expand (Outpaint).
 */

import React from 'react';
import type { PhotoLabAspectRatio, PhotoLabLocale } from '../photoLabTypes';
import { getAspectRatioDimensions } from '../utils/photoLabWebUtils';

export interface ExpandPreviewFrameProps {
  imageDataUrl: string;
  targetRatio: PhotoLabAspectRatio;
  locale: PhotoLabLocale;
}

export const ExpandPreviewFrame: React.FC<ExpandPreviewFrameProps> = ({
  imageDataUrl,
  targetRatio,
  locale,
}) => {
  const isAr = locale === 'ar';
  const dims = getAspectRatioDimensions(targetRatio);

  return (
    <div className="pl-surface-card p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="pl-grid-label">
          {isAr ? 'معاينة إطار التوسيع' : 'OUTPAINT FRAME PREVIEW'}
        </span>
        <span className="pl-mono text-[11px] text-[#595959]">
          {targetRatio} / {dims.width}x{dims.height}
        </span>
      </div>

      <div className="flex items-center justify-center bg-[#F5F1E8] p-3 border border-[rgba(17,17,17,0.14)]">
        <div
          className="relative flex items-center justify-center border border-dashed border-[#B38B6D] bg-white overflow-hidden w-full max-w-[260px]"
          style={{ aspectRatio: `${dims.width} / ${dims.height}`, maxHeight: '180px' }}
        >
          <img
            src={imageDataUrl}
            alt={isAr ? 'الصورة الأصلية داخل الإطار' : 'Source image centered in expanded frame'}
            className="max-w-[74%] max-h-[74%] object-contain border border-[rgba(17,17,17,0.22)]"
          />
          <span className="pl-mono absolute bottom-1 end-1 bg-white/90 px-1.5 py-0.5 text-[10px] text-[#111111] border border-[rgba(17,17,17,0.16)]">
            {isAr ? 'منطقة التوسيع' : 'EXPAND ZONE'}
          </span>
        </div>
      </div>
    </div>
  );
};
