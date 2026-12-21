/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lightweight HTML5 canvas brush mask editor for AI Inpaint / Magic Eraser.
 * Exports a white-on-black PNG mask matching the active image dimensions.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Paintbrush, RotateCcw, Trash2 } from 'lucide-react';
import type { PhotoLabLocale } from '../photoLabTypes';
import { getClampedInpaintDimensions } from '../utils/photoLabWebUtils';

export interface InpaintMaskCanvasProps {
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  locale: PhotoLabLocale;
  onMaskChange: (maskBlob: Blob | null) => void;
}

export const InpaintMaskCanvas: React.FC<InpaintMaskCanvasProps> = ({
  imageDataUrl,
  imageWidth,
  imageHeight,
  locale,
  onMaskChange,
}) => {
  const isAr = locale === 'ar';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const [brushSize, setBrushSize] = useState(28);
  const [mode, setMode] = useState<'paint' | 'erase'>('paint');
  const [hasStrokes, setHasStrokes] = useState(false);

  const canvasW = Math.min(512, Math.max(200, imageWidth || 512));
  const aspect = imageWidth > 0 && imageHeight > 0 ? imageHeight / imageWidth : 1;
  const canvasH = Math.max(140, Math.round(canvasW * aspect));

  const exportMaskBlob = useCallback(() => {
    const src = canvasRef.current;
    if (!src) {
      onMaskChange(null);
      return;
    }

    const target = getClampedInpaintDimensions(
      imageWidth || src.width,
      imageHeight || src.height,
    );
    const out = document.createElement('canvas');
    out.width = target.width;
    out.height = target.height;
    const octx = out.getContext('2d');
    if (!octx) {
      out.width = 0;
      out.height = 0;
      onMaskChange(null);
      return;
    }

    // Black background (preserve) + white painted regions (inpaint)
    octx.fillStyle = '#000000';
    octx.fillRect(0, 0, out.width, out.height);

    const tmp = document.createElement('canvas');
    tmp.width = src.width;
    tmp.height = src.height;
    const tctx = tmp.getContext('2d');
    if (tctx) {
      tctx.drawImage(src, 0, 0);
      const data = tctx.getImageData(0, 0, tmp.width, tmp.height);
      const px = data.data;
      let paintedPixels = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i + 3] > 20) {
          px[i] = 255;
          px[i + 1] = 255;
          px[i + 2] = 255;
          px[i + 3] = 255;
          paintedPixels += 1;
        } else {
          px[i] = 0;
          px[i + 1] = 0;
          px[i + 2] = 0;
          px[i + 3] = 0;
        }
      }
      tctx.putImageData(data, 0, 0);
      if (paintedPixels === 0) {
        tmp.width = 0;
        tmp.height = 0;
        out.width = 0;
        out.height = 0;
        setHasStrokes(false);
        onMaskChange(null);
        return;
      }
      octx.drawImage(tmp, 0, 0, out.width, out.height);
    }
    tmp.width = 0;
    tmp.height = 0;

    out.toBlob((blob) => {
      out.width = 0;
      out.height = 0;
      onMaskChange(blob);
    }, 'image/png');
  }, [imageWidth, imageHeight, onMaskChange]);

  const clearMask = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [];
    setHasStrokes(false);
    onMaskChange(null);
  }, [onMaskChange]);

  useEffect(() => {
    clearMask();
  }, [imageDataUrl, clearMask]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const maxHistory =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)').matches)
        ? 8
        : 15;
    historyRef.current = [...historyRef.current.slice(-(maxHistory - 1)), snapshot];

    const pt = getPointerPos(e);
    drawingRef.current = true;
    lastPtRef.current = pt;

    ctx.save();
    ctx.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over';
    ctx.fillStyle = 'rgba(179, 139, 109, 0.72)';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    setHasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pt = getPointerPos(e);
    const prev = lastPtRef.current ?? pt;

    ctx.save();
    ctx.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = 'rgba(179, 139, 109, 0.72)';
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPtRef.current = null;
    exportMaskBlob();
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || historyRef.current.length === 0) return;
    const prev = historyRef.current.pop();
    if (prev) {
      ctx.putImageData(prev, 0, 0);
      exportMaskBlob();
    }
  };

  return (
    <div className="pl-surface-card p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="pl-grid-label">
          {isAr ? 'فرشاة القناع (اختياري)' : 'MASK BRUSH (OPTIONAL)'}
        </span>
        <span className="pl-mono text-[11px] text-[#595959]">
          {hasStrokes
            ? isAr
              ? 'قناع نشط'
              : 'MASK ACTIVE'
            : isAr
              ? 'ارسم على المنطقة المطلوبة'
              : 'PAINT REGION'}
        </span>
      </div>

      <div className="flex min-h-40 w-full items-center justify-center overflow-hidden border border-[rgba(17,17,17,0.2)] bg-[#F5F1E8]">
        <div className="relative inline-block max-w-full">
          <img
            src={imageDataUrl}
            alt={isAr ? 'معاينة القناع' : 'Mask preview source'}
            className="block max-h-56 max-w-full w-auto h-auto select-none pointer-events-none"
            draggable={false}
          />
          <canvas
            ref={canvasRef}
            width={canvasW}
            height={canvasH}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMode('paint')}
          className={mode === 'paint' ? 'pl-btn-primary !min-h-[34px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs' : 'pl-btn-secondary !min-h-[34px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs'}
        >
          <Paintbrush size={14} />
          <span>{isAr ? 'رسم' : 'Paint'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('erase')}
          className={mode === 'erase' ? 'pl-btn-primary !min-h-[34px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs' : 'pl-btn-secondary !min-h-[34px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs'}
        >
          <Eraser size={14} />
          <span>{isAr ? 'ممحاة' : 'Erase'}</span>
        </button>
        <button
          type="button"
          onClick={handleUndo}
          className="pl-btn-secondary !min-h-[34px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs"
          aria-label={isAr ? 'تراجع' : 'Undo brush stroke'}
        >
          <RotateCcw size={14} />
        </button>
        <button
          type="button"
          onClick={clearMask}
          className="pl-btn-secondary !min-h-[34px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs"
          aria-label={isAr ? 'مسح القناع' : 'Clear mask'}
        >
          <Trash2 size={14} />
        </button>
      </div>

      <div className="flex items-center gap-3">
        <span className="pl-grid-label shrink-0">{isAr ? 'الحجم' : 'SIZE'}</span>
        <input
          type="range"
          min={8}
          max={72}
          value={brushSize}
          onChange={(e) => setBrushSize(Number(e.target.value))}
          className="pl-range"
          aria-label={isAr ? 'حجم الفرشاة' : 'Brush size'}
        />
        <span className="pl-mono text-xs w-10 text-end">{brushSize}px</span>
      </div>
    </div>
  );
};
