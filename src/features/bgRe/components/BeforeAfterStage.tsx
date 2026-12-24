/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * BG RE — Interactive Studio Canvas Stage (`BeforeAfterStage.tsx`)
 * - Draggable Before / After Curtain Comparison Slider over checkerboard transparency grid
 * - Direct drag-to-position for Text Layers (Behind Subject / In Front)
 * - Interactive Magic Brush (Erase & Restore Original alpha mask) with live brush ring
 * - Zoom & Pan controls + Undo / Redo toolbar
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Brush,
  Columns2,
  Eraser,
  Eye,
  Maximize2,
  Move,
  Redo2,
  RotateCcw,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BgReTranslations } from '../bgReI18n';
import type {
  BgReStudioTheme,
  MagicBrushState,
  TextLayerItem,
} from '../bgReTypes';
import {
  applyBrushStrokeToMask,
  computeContainPlacement,
} from '../canvasCompositor';

export type StageInteractionView = 'compare' | 'composite' | 'brush';

export interface BeforeAfterStageProps {
  t: BgReTranslations;
  studioTheme: BgReStudioTheme;
  compositeCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  originalUrl: string;
  originalWidth: number;
  originalHeight: number;
  outputWidth: number;
  outputHeight: number;
  maskImageData: ImageData;
  onUpdateMaskLive: (nextMask: ImageData, commitHistory: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  brush: MagicBrushState;
  onChangeBrush: (patch: Partial<MagicBrushState>) => void;
  textLayers: TextLayerItem[];
  selectedTextId: string | null;
  onSelectTextLayer: (id: string) => void;
  onMoveTextLayer: (id: string, normX: number, normY: number) => void;
  stageView: StageInteractionView;
  onChangeStageView: (view: StageInteractionView) => void;
}

export function BeforeAfterStage({
  t,
  studioTheme,
  compositeCanvasRef,
  originalUrl,
  originalWidth,
  originalHeight,
  outputWidth,
  outputHeight,
  maskImageData,
  onUpdateMaskLive,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  brush,
  onChangeBrush,
  textLayers,
  selectedTextId,
  onSelectTextLayer,
  onMoveTextLayer,
  stageView,
  onChangeStageView,
}: BeforeAfterStageProps) {
  const [curtainPct, setCurtainPct] = useState<number>(50);
  const [isDraggingCurtain, setIsDraggingCurtain] = useState(false);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const isPaintingRef = useRef(false);
  const lastBrushPtRef = useRef<{ x: number; y: number } | null>(null);
  const workingMaskRef = useRef<ImageData>(maskImageData);
  const draggingTextIdRef = useRef<string | null>(null);
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(
    null,
  );

  useEffect(() => {
    workingMaskRef.current = maskImageData;
  }, [maskImageData]);

  const isAlabaster = studioTheme === 'alabaster';

  const updateCurtainFromClientX = useCallback((clientX: number) => {
    const el = stageWrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setCurtainPct(Math.max(2, Math.min(98, pct)));
  }, []);

  // Convert pointer event on canvas to original mask pixel coordinates
  const clientToMaskCoords = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const canvas = compositeCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const canvasX = ((clientX - rect.left) / rect.width) * outputWidth;
      const canvasY = ((clientY - rect.top) / rect.height) * outputHeight;

      const subjectBox = computeContainPlacement(
        originalWidth,
        originalHeight,
        outputWidth,
        outputHeight,
      );

      const relX = (canvasX - subjectBox.x) / Math.max(1, subjectBox.width);
      const relY = (canvasY - subjectBox.y) / Math.max(1, subjectBox.height);

      return {
        x: Math.max(0, Math.min(originalWidth - 1, relX * originalWidth)),
        y: Math.max(0, Math.min(originalHeight - 1, relY * originalHeight)),
      };
    },
    [compositeCanvasRef, originalWidth, originalHeight, outputWidth, outputHeight],
  );

  // Convert pointer event on canvas to normalized (0..1) output canvas coordinates
  const clientToNormalizedCanvas = useCallback(
    (clientX: number, clientY: number): { nx: number; ny: number } | null => {
      const canvas = compositeCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const nx = Math.max(0.03, Math.min(0.97, (clientX - rect.left) / rect.width));
      const ny = Math.max(0.03, Math.min(0.97, (clientY - rect.top) / rect.height));
      return { nx, ny };
    },
    [compositeCanvasRef],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const canvas = compositeCanvasRef.current;
    if (!canvas) return;

    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (stageView === 'compare') {
      setIsDraggingCurtain(true);
      updateCurtainFromClientX(e.clientX);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (stageView === 'brush' || brush.active) {
      const pt = clientToMaskCoords(e.clientX, e.clientY);
      if (!pt) return;
      isPaintingRef.current = true;
      lastBrushPtRef.current = pt;
      const scaleRatio = originalWidth / Math.max(1, outputWidth);
      const maskRadius = Math.max(2, (brush.size / 2) * scaleRatio);
      const next = applyBrushStrokeToMask(
        workingMaskRef.current,
        pt.x,
        pt.y,
        pt.x,
        pt.y,
        maskRadius,
        brush.mode,
      );
      workingMaskRef.current = next;
      onUpdateMaskLive(next, false);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // In Composite mode, check if user clicked near a text layer to drag it
    if (textLayers.length > 0) {
      const norm = clientToNormalizedCanvas(e.clientX, e.clientY);
      if (norm) {
        let closestId: string | null = null;
        let minDistance = 0.14;
        for (const layer of textLayers) {
          const d = Math.hypot(layer.x - norm.nx, layer.y - norm.ny);
          if (d < minDistance) {
            minDistance = d;
            closestId = layer.id;
          }
        }
        if (closestId) {
          draggingTextIdRef.current = closestId;
          onSelectTextLayer(closestId);
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const wrap = stageWrapRef.current;
    if (wrap) {
      const r = wrap.getBoundingClientRect();
      setHoverPos({ x: e.clientX - r.left, y: e.clientY - r.top });
    }

    if (isPanning && panStartRef.current) {
      setPan({
        x: panStartRef.current.panX + (e.clientX - panStartRef.current.clientX),
        y: panStartRef.current.panY + (e.clientY - panStartRef.current.clientY),
      });
      return;
    }

    if (isDraggingCurtain) {
      updateCurtainFromClientX(e.clientX);
      return;
    }

    if (isPaintingRef.current) {
      const pt = clientToMaskCoords(e.clientX, e.clientY);
      if (!pt) return;
      const prev = lastBrushPtRef.current ?? pt;
      const scaleRatio = originalWidth / Math.max(1, outputWidth);
      const maskRadius = Math.max(2, (brush.size / 2) * scaleRatio);
      const next = applyBrushStrokeToMask(
        workingMaskRef.current,
        prev.x,
        prev.y,
        pt.x,
        pt.y,
        maskRadius,
        brush.mode,
      );
      lastBrushPtRef.current = pt;
      workingMaskRef.current = next;
      onUpdateMaskLive(next, false);
      return;
    }

    if (draggingTextIdRef.current) {
      const norm = clientToNormalizedCanvas(e.clientX, e.clientY);
      if (norm) {
        onMoveTextLayer(draggingTextIdRef.current, norm.nx, norm.ny);
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
    }
    if (isDraggingCurtain) {
      setIsDraggingCurtain(false);
    }
    if (isPaintingRef.current) {
      isPaintingRef.current = false;
      lastBrushPtRef.current = null;
      onUpdateMaskLive(workingMaskRef.current, true);
    }
    if (draggingTextIdRef.current) {
      draggingTextIdRef.current = null;
    }
  };

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* Stage Top Toolbar: View Switcher + Undo/Redo + Zoom */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border transition-colors ${
          isAlabaster
            ? 'bg-white/90 border-slate-200 text-slate-800 shadow-sm'
            : 'bg-zinc-950/90 border-white/10 text-zinc-100'
        }`}
      >
        {/* View Switcher Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onChangeStageView('compare');
              onChangeBrush({ active: false });
            }}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              stageView === 'compare'
                ? isAlabaster
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-black'
                : isAlabaster
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>{t.viewCompare}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeStageView('composite');
              onChangeBrush({ active: false });
            }}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              stageView === 'composite'
                ? isAlabaster
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-black'
                : isAlabaster
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{t.viewComposite}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeStageView('brush');
              onChangeBrush({ active: true });
            }}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              stageView === 'brush'
                ? 'bg-sky-500 text-slate-950 font-bold'
                : isAlabaster
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300'
            }`}
          >
            <Brush className="w-3.5 h-3.5" />
            <span>{t.viewMaskBrush}</span>
          </button>
        </div>

        {/* Undo / Redo + Zoom Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title={t.undoBtn}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              isAlabaster
                ? 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-800'
                : 'border-white/10 bg-white/[0.05] hover:bg-white/[0.12] text-zinc-200'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title={t.redoBtn}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              isAlabaster
                ? 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-800'
                : 'border-white/10 bg-white/[0.05] hover:bg-white/[0.12] text-zinc-200'
            }`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-current opacity-15 mx-0.5" />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
            title={t.zoomOut}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
              isAlabaster
                ? 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-800'
                : 'border-white/10 bg-white/[0.05] hover:bg-white/[0.12] text-zinc-200'
            }`}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono tabular-nums px-1.5" dir="ltr">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
            title={t.zoomIn}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
              isAlabaster
                ? 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-800'
                : 'border-white/10 bg-white/[0.05] hover:bg-white/[0.12] text-zinc-200'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              title={t.zoomReset}
              className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                isAlabaster
                  ? 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700'
                  : 'border-white/10 bg-white/[0.05] hover:bg-white/[0.12] text-zinc-300'
              }`}
            >
              <Maximize2 className="w-3 h-3" />
              <span>{t.zoomReset}</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Magic Brush Floating Bar when in Brush Mode */}
      {stageView === 'brush' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border ${
            isAlabaster
              ? 'bg-sky-50/90 border-sky-200 text-slate-800'
              : 'bg-sky-950/35 border-sky-500/30 text-sky-100'
          }`}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeBrush({ mode: 'erase', active: true })}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                brush.mode === 'erase'
                  ? 'bg-rose-500 text-white'
                  : 'bg-black/20 hover:bg-black/30 text-current'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{t.brush.eraseMode}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeBrush({ mode: 'restore', active: true })}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                brush.mode === 'restore'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'bg-black/20 hover:bg-black/30 text-current'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.brush.restoreMode}</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 flex-1 max-w-xs">
            <span className="text-xs whitespace-nowrap">{t.brush.brushSize}:</span>
            <input
              type="range"
              min={6}
              max={150}
              value={brush.size}
              onChange={(e) => onChangeBrush({ size: Number(e.target.value) })}
              className="w-full accent-sky-400 cursor-pointer"
            />
            <span className="text-xs font-mono tabular-nums w-10" dir="ltr">
              {brush.size}px
            </span>
          </div>
        </div>
      )}

      {/* Main Checkerboard Transparency Canvas Viewport */}
      <div
        ref={stageWrapRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onPointerLeave={() => setHoverPos(null)}
        className={`relative w-full min-h-[420px] sm:min-h-[520px] max-h-[74dvh] lg:max-h-[74vh] rounded-2xl border overflow-hidden flex items-center justify-center select-none touch-none ${
          isAlabaster ? 'border-slate-300 shadow-inner' : 'border-white/15'
        } ${
          stageView === 'brush'
            ? 'cursor-crosshair'
            : stageView === 'compare'
              ? 'cursor-ew-resize'
              : 'cursor-grab active:cursor-grabbing'
        }`}
        style={{
          backgroundImage: isAlabaster
            ? 'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)'
            : 'linear-gradient(45deg, #18181b 25%, transparent 25%), linear-gradient(-45deg, #18181b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #18181b 75%), linear-gradient(-45deg, transparent 75%, #18181b 75%)',
          backgroundSize: '24px 24px',
          backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0',
          backgroundColor: isAlabaster ? '#f8fafc' : '#09090b',
        }}
      >
        {/* Zoom/Pan Stage Inner Container */}
        <div
          className="relative flex items-center justify-center max-w-full max-h-full p-4"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: isPanning ? 'none' : 'transform 120ms ease-out',
          }}
        >
          {/* After / Live Multi-Layer Composite Canvas */}
          <canvas
            ref={compositeCanvasRef}
            className="max-w-full max-h-[66dvh] lg:max-h-[66vh] w-auto h-auto object-contain rounded-lg shadow-2xl block"
          />

          {/* Before Image Overlay Clipped by Draggable Curtain in Compare Mode */}
          {stageView === 'compare' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 flex items-center justify-center overflow-hidden"
              style={{
                clipPath: `inset(0 ${100 - curtainPct}% 0 0)`,
              }}
            >
              <img
                src={originalUrl}
                alt={t.beforeLabel}
                draggable={false}
                className="max-w-full max-h-[66dvh] lg:max-h-[66vh] w-auto h-auto object-contain rounded-lg"
              />
            </div>
          )}

          {/* Selected Text Layer Handle Indicator in Composite Mode */}
          {stageView === 'composite' &&
            textLayers.map((layer) => {
              const isSelected = layer.id === selectedTextId;
              return (
                <div
                  key={layer.id}
                  style={{
                    left: `${layer.x * 100}%`,
                    top: `${layer.y * 100}%`,
                  }}
                  className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md border text-[10px] font-mono flex items-center gap-1 transition-opacity ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/20 text-white opacity-90'
                      : 'border-white/20 bg-black/30 text-white/70 opacity-0'
                  }`}
                >
                  <Move className="w-2.5 h-2.5" />
                  <span>{layer.placement === 'behind' ? t.text.behindSubject : t.text.inFrontSubject}</span>
                </div>
              );
            })}
        </div>

        {/* Curtain Divider Line & Handle in Compare Mode */}
        {stageView === 'compare' && (
          <>
            <div
              aria-hidden="true"
              style={{ left: `${curtainPct}%` }}
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.9)] -translate-x-1/2 z-10"
            >
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white text-zinc-950 shadow-xl border-2 border-zinc-900 flex items-center justify-center">
                <Columns2 className="w-4 h-4" />
              </div>
            </div>

            {/* Before / After Corner Badges */}
            <div
              dir="ltr"
              className="pointer-events-none absolute top-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-black/75 sm:backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white"
            >
              {t.beforeLabel}
            </div>
            <div
              dir="ltr"
              className="pointer-events-none absolute top-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-black/75 sm:backdrop-blur-md border border-white/15 text-[11px] font-semibold text-emerald-300"
            >
              {t.afterLabel}
            </div>
          </>
        )}

        {/* Live Circular Brush Ring in Brush Mode */}
        {stageView === 'brush' && hoverPos && (
          <div
            aria-hidden="true"
            style={{
              left: hoverPos.x,
              top: hoverPos.y,
              width: Math.max(8, brush.size),
              height: Math.max(8, brush.size),
            }}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 z-20 ${
              brush.mode === 'erase'
                ? 'border-rose-400 bg-rose-500/15'
                : 'border-emerald-400 bg-emerald-500/15'
            }`}
          />
        )}

        {/* Dimensions Pill at bottom corner */}
        <div
          dir="ltr"
          className="pointer-events-none absolute bottom-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-black/70 sm:backdrop-blur-md border border-white/10 text-[11px] font-mono text-zinc-300"
        >
          {outputWidth} × {outputHeight} px
        </div>
      </div>
    </div>
  );
}
