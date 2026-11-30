/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Interactive Canva-grade multi-element DesignCanvas:
 * - Click / Shift+Click multi-select
 * - Drag-to-move with magnetic smart alignment guides
 * - 8-handle resize (rotated frame projection + Shift aspect lock)
 * - Top rotation handle with live degree readout
 * - Double-click inline text editing directly on artboard
 * - Ctrl+Wheel zoom, Space+Drag pan, Fit-to-Screen
 */

import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, RotateCw } from 'lucide-react';
import type { DesignElement, DesignPage, DesignTextElement } from '../design.types';
import { computeSmartSnapGuides, type SnapGuideLine } from '../snapGuides';
import { useDesignStore } from '../useDesignStore';
import { DesignElementVisual, PageBackgroundLayer } from './DesignElementRenderer';

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface InteractionState {
  mode: 'move' | 'resize' | 'rotate' | 'pan';
  startClientX: number;
  startClientY: number;
  handle?: ResizeHandle;
  anchorIds: string[];
  initialRects: Record<
    string,
    { x: number; y: number; width: number; height: number; rotation: number }
  >;
  centerX?: number;
  centerY?: number;
  startAngle?: number;
  startPan?: { x: number; y: number };
}

export function DesignCanvas({
  page,
  canvasWidth,
  canvasHeight,
  viewportRef,
}: {
  page: DesignPage;
  canvasWidth: number;
  canvasHeight: number;
  viewportRef: React.RefObject<HTMLDivElement | null>;
}) {
  const {
    selectedIds,
    setSelectedIds,
    toggleSelectedId,
    editingTextId,
    setEditingTextId,
    zoom,
    setZoom,
    pan,
    setPan,
    snapEnabled,
    applyDesignOperations,
  } = useDesignStore();

  const [guides, setGuides] = useState<SnapGuideLine[]>([]);
  const [liveAngles, setLiveAngles] = useState<number | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [draftText, setDraftText] = useState('');

  const interactionRef = useRef<InteractionState | null>(null);
  const livePatchesRef = useRef<Record<string, Partial<DesignElement>>>({});
  const [liveOverrides, setLiveOverrides] = useState<
    Record<string, { x: number; y: number; width: number; height: number; rotation: number }>
  >({});

  const textEditRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !editingTextId) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          setSpaceDown(true);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [editingTextId]);

  useEffect(() => {
    if (editingTextId && textEditRef.current) {
      textEditRef.current.focus();
      textEditRef.current.select();
    }
  }, [editingTextId]);

  const commitInlineText = useCallback(() => {
    if (!editingTextId) return;
    const target = page.elements.find((e) => e.id === editingTextId);
    if (target && target.kind === 'text' && draftText !== target.text) {
      applyDesignOperations([
        {
          op: 'updateElement',
          pageId: page.id,
          elementId: target.id,
          patch: { text: draftText },
        },
      ]);
    }
    setEditingTextId(null);
  }, [editingTextId, page.elements, page.id, draftText, applyDesignOperations, setEditingTextId]);

  const startTextEdit = useCallback(
    (el: DesignTextElement) => {
      if (el.locked) return;
      setSelectedIds([el.id]);
      setDraftText(el.text);
      setEditingTextId(el.id);
    },
    [setEditingTextId, setSelectedIds],
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        setZoom(zoom * factor);
      } else {
        setPan({ x: pan.x - e.deltaX * 0.8, y: pan.y - e.deltaY * 0.8 });
      }
    },
    [zoom, setZoom, pan, setPan],
  );

  const handleElementPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, el: DesignElement) => {
      if (spaceDown || e.button === 1) return;
      e.stopPropagation();

      if (editingTextId && editingTextId !== el.id) {
        commitInlineText();
      }
      if (editingTextId === el.id) return;

      let activeSel = selectedIds;
      if (e.shiftKey) {
        toggleSelectedId(el.id);
        activeSel = selectedIds.includes(el.id)
          ? selectedIds.filter((id) => id !== el.id)
          : [...selectedIds, el.id];
      } else if (!selectedIds.includes(el.id)) {
        setSelectedIds([el.id]);
        activeSel = [el.id];
      }

      if (el.locked) return;

      const movableIds = activeSel.filter((id) => {
        const found = page.elements.find((item) => item.id === id);
        return found && !found.locked && !found.hidden;
      });
      if (movableIds.length === 0) return;

      const initialRects: InteractionState['initialRects'] = {};
      for (const id of movableIds) {
        const found = page.elements.find((item) => item.id === id);
        if (found) {
          initialRects[id] = {
            x: found.x,
            y: found.y,
            width: found.width,
            height: found.height,
            rotation: found.rotation,
          };
        }
      }

      interactionRef.current = {
        mode: 'move',
        startClientX: e.clientX,
        startClientY: e.clientY,
        anchorIds: movableIds,
        initialRects,
      };
      livePatchesRef.current = {};
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [
      spaceDown,
      editingTextId,
      commitInlineText,
      selectedIds,
      toggleSelectedId,
      setSelectedIds,
      page.elements,
    ],
  );

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, el: DesignElement, handle: ResizeHandle) => {
      e.stopPropagation();
      if (el.locked) return;
      interactionRef.current = {
        mode: 'resize',
        handle,
        startClientX: e.clientX,
        startClientY: e.clientY,
        anchorIds: [el.id],
        initialRects: {
          [el.id]: {
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            rotation: el.rotation,
          },
        },
      };
      livePatchesRef.current = {};
    },
    [],
  );

  const handleRotatePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, el: DesignElement) => {
      e.stopPropagation();
      if (el.locked) return;
      const artboardEl = document.getElementById('nl-design-artboard');
      if (!artboardEl) return;
      const rect = artboardEl.getBoundingClientRect();
      const cx = rect.left + (el.x + el.width / 2) * zoom;
      const cy = rect.top + (el.y + el.height / 2) * zoom;
      const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;

      interactionRef.current = {
        mode: 'rotate',
        startClientX: e.clientX,
        startClientY: e.clientY,
        anchorIds: [el.id],
        initialRects: {
          [el.id]: {
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            rotation: el.rotation,
          },
        },
        centerX: cx,
        centerY: cy,
        startAngle,
      };
      livePatchesRef.current = {};
    },
    [zoom],
  );

  const handleViewportPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (spaceDown || e.button === 1) {
        e.preventDefault();
        interactionRef.current = {
          mode: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          anchorIds: [],
          initialRects: {},
          startPan: { ...pan },
        };
        return;
      }
      if (editingTextId) {
        commitInlineText();
      }
      setSelectedIds([]);
    },
    [spaceDown, pan, editingTextId, commitInlineText, setSelectedIds],
  );

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const state = interactionRef.current;
      if (!state) return;

      if (state.mode === 'pan' && state.startPan) {
        setPan({
          x: state.startPan.x + (e.clientX - state.startClientX),
          y: state.startPan.y + (e.clientY - state.startClientY),
        });
        return;
      }

      const dx = (e.clientX - state.startClientX) / zoom;
      const dy = (e.clientY - state.startClientY) / zoom;

      if (state.mode === 'move') {
        const leadId = state.anchorIds[0];
        const leadInit = state.initialRects[leadId];
        if (!leadInit) return;

        // Compute bounding box for single or multi-select lead snap
        let snapDx = dx;
        let snapDy = dy;

        if (state.anchorIds.length === 1) {
          const snap = computeSmartSnapGuides({
            movingIds: new Set(state.anchorIds),
            proposedRect: {
              x: Math.round(leadInit.x + dx),
              y: Math.round(leadInit.y + dy),
              width: leadInit.width,
              height: leadInit.height,
            },
            siblings: page.elements,
            canvasWidth,
            canvasHeight,
            enabled: snapEnabled && !e.altKey,
          });
          snapDx = snap.snappedX - leadInit.x;
          snapDy = snap.snappedY - leadInit.y;
          setGuides(snap.guides);
        } else {
          setGuides([]);
        }

        const nextOverrides: typeof liveOverrides = {};
        const nextPatches: Record<string, Partial<DesignElement>> = {};
        for (const id of state.anchorIds) {
          const init = state.initialRects[id];
          if (!init) continue;
          const nx = Math.round(init.x + snapDx);
          const ny = Math.round(init.y + snapDy);
          nextOverrides[id] = { ...init, x: nx, y: ny };
          nextPatches[id] = { x: nx, y: ny };
        }
        livePatchesRef.current = nextPatches;
        setLiveOverrides(nextOverrides);
        return;
      }

      if (state.mode === 'resize' && state.handle) {
        const id = state.anchorIds[0];
        const init = state.initialRects[id];
        const el = page.elements.find((item) => item.id === id);
        if (!init || !el) return;

        const rad = (-init.rotation * Math.PI) / 180;
        const localDx = dx * Math.cos(rad) - dy * Math.sin(rad);
        const localDy = dx * Math.sin(rad) + dy * Math.cos(rad);

        let nx = init.x;
        let ny = init.y;
        let nw = init.width;
        let nh = init.height;

        const h = state.handle;
        if (h.includes('e')) nw = Math.max(16, init.width + localDx);
        if (h.includes('s')) nh = Math.max(16, init.height + localDy);
        if (h.includes('w')) {
          const nextW = Math.max(16, init.width - localDx);
          nx = init.x + (init.width - nextW);
          nw = nextW;
        }
        if (h.includes('n')) {
          const nextH = Math.max(16, init.height - localDy);
          ny = init.y + (init.height - nextH);
          nh = nextH;
        }

        const isCorner = h.length === 2;
        const lockRatio =
          isCorner && (e.shiftKey || el.kind === 'image' || el.kind === 'icon');
        if (lockRatio && init.height > 0) {
          const ratio = init.width / init.height;
          if (Math.abs(localDx) >= Math.abs(localDy)) {
            const adjH = Math.max(16, nw / ratio);
            if (h.includes('n')) ny = init.y + (init.height - adjH);
            nh = adjH;
          } else {
            const adjW = Math.max(16, nh * ratio);
            if (h.includes('w')) nx = init.x + (init.width - adjW);
            nw = adjW;
          }
        }

        const rounded = {
          x: Math.round(nx),
          y: Math.round(ny),
          width: Math.round(nw),
          height: Math.round(nh),
          rotation: init.rotation,
        };
        livePatchesRef.current = {
          [id]: {
            x: rounded.x,
            y: rounded.y,
            width: rounded.width,
            height: rounded.height,
          },
        };
        setLiveOverrides({ [id]: rounded });
        return;
      }

      if (state.mode === 'rotate' && state.centerX !== undefined && state.centerY !== undefined) {
        const id = state.anchorIds[0];
        const init = state.initialRects[id];
        if (!init) return;
        const curAngle =
          (Math.atan2(e.clientY - state.centerY, e.clientX - state.centerX) * 180) / Math.PI;
        let nextRot = init.rotation + (curAngle - (state.startAngle ?? 0));
        if (e.shiftKey) {
          nextRot = Math.round(nextRot / 15) * 15;
        } else {
          nextRot = Math.round(nextRot);
        }
        nextRot = ((nextRot % 360) + 360) % 360;
        if (nextRot > 180) nextRot -= 360;

        setLiveAngles(nextRot);
        livePatchesRef.current = { [id]: { rotation: nextRot } };
        setLiveOverrides({ [id]: { ...init, rotation: nextRot } });
      }
    };

    const onPointerUp = () => {
      const state = interactionRef.current;
      if (!state) return;
      interactionRef.current = null;
      setGuides([]);
      setLiveAngles(null);

      const patches = livePatchesRef.current;
      livePatchesRef.current = {};
      setLiveOverrides({});

      const ops = Object.entries(patches).map(([elementId, patch]) => ({
        op: 'updateElement' as const,
        pageId: page.id,
        elementId,
        patch,
      }));
      if (ops.length > 0) {
        applyDesignOperations(ops);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    zoom,
    page.elements,
    page.id,
    canvasWidth,
    canvasHeight,
    snapEnabled,
    setPan,
    applyDesignOperations,
  ]);

  const singleSelected =
    selectedIds.length === 1
      ? page.elements.find((e) => e.id === selectedIds[0]) ?? null
      : null;

  const HANDLES: { id: ResizeHandle; posClass: string; cursor: string }[] = [
    { id: 'nw', posClass: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
    { id: 'n', posClass: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
    { id: 'ne', posClass: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
    { id: 'e', posClass: 'top-1/2 -right-1.5 -translate-y-1/2', cursor: 'ew-resize' },
    { id: 'se', posClass: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
    { id: 's', posClass: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
    { id: 'sw', posClass: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
    { id: 'w', posClass: 'top-1/2 -left-1.5 -translate-y-1/2', cursor: 'ew-resize' },
  ];

  return (
    <div
      ref={viewportRef}
      onWheel={handleWheel}
      onPointerDown={handleViewportPointerDown}
      className={`relative flex-1 overflow-hidden bg-[#000000] select-none flex items-center justify-center ${
        spaceDown ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
    >
      {/* Subtle studio dot grid backdrop */}
      <div
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      {/* Zoom & Pan wrapper */}
      <div
        className="relative"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px)`,
        }}
      >
        <div
          id="nl-design-artboard"
          className="relative shadow-[0_32px_90px_rgba(0,0,0,0.85)] ring-1 ring-white/15 overflow-hidden"
          style={{
            width: `${canvasWidth * zoom}px`,
            height: `${canvasHeight * zoom}px`,
          }}
        >
          {/* Unscaled artboard coordinate space scaled by CSS transform */}
          <div
            className="origin-top-left relative"
            style={{
              width: `${canvasWidth}px`,
              height: `${canvasHeight}px`,
              transform: `scale(${zoom})`,
            }}
          >
            <PageBackgroundLayer background={page.background} interactive />

            {page.elements.map((rawEl) => {
              if (rawEl.hidden) return null;
              const ov = liveOverrides[rawEl.id];
              const el = ov ? { ...rawEl, ...ov } : rawEl;
              const isSelected = selectedIds.includes(el.id);
              const isEditing = editingTextId === el.id;

              return (
                <div
                  key={el.id}
                  onPointerDown={(e) => handleElementPointerDown(e, el)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (el.kind === 'text') startTextEdit(el);
                  }}
                  style={{
                    position: 'absolute',
                    left: `${el.x}px`,
                    top: `${el.y}px`,
                    width: `${el.width}px`,
                    height: `${el.height}px`,
                    opacity: el.opacity,
                    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                    cursor: el.locked ? 'not-allowed' : spaceDown ? 'grab' : 'move',
                  }}
                  className="group"
                >
                  <DesignElementVisual element={el} isEditing={isEditing} />

                  {/* Inline double-click Textarea editor */}
                  {isEditing && el.kind === 'text' && (
                    <textarea
                      ref={textEditRef}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onBlur={commitInlineText}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingTextId(null);
                        }
                      }}
                      dir={
                        el.dir === 'auto'
                          ? /[\u0600-\u06FF]/.test(draftText)
                            ? 'rtl'
                            : 'ltr'
                          : el.dir
                      }
                      className="w-full h-full bg-transparent outline-none resize-none overflow-hidden p-0 m-0 border-0"
                      style={{
                        fontFamily: el.fontFamily,
                        fontSize: `${el.fontSize}px`,
                        fontWeight: el.fontWeight,
                        fontStyle: el.italic ? 'italic' : 'normal',
                        color: el.color,
                        textAlign: el.align,
                        lineHeight: el.lineHeight || 1.25,
                        letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
                      }}
                    />
                  )}

                  {/* Hover outline */}
                  {!isSelected && !isEditing && (
                    <div className="absolute inset-0 border border-transparent group-hover:border-white/50 pointer-events-none" />
                  )}

                  {/* Multi-select outline */}
                  {isSelected && !isEditing && (
                    <div
                      className="absolute inset-0 border-2 border-white pointer-events-none"
                      style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.8)' }}
                    />
                  )}
                </div>
              );
            })}

            {/* Smart Alignment Snap Guides */}
            {guides.map((g, idx) =>
              g.axis === 'x' ? (
                <div
                  key={`gx_${idx}`}
                  className="absolute pointer-events-none"
                  style={{
                    left: `${g.position}px`,
                    top: `${g.start}px`,
                    width: `${Math.max(1, 1.5 / zoom)}px`,
                    height: `${Math.max(1, g.end - g.start)}px`,
                    backgroundColor: g.kind === 'center' ? '#38bdf8' : '#f43f5e',
                  }}
                />
              ) : (
                <div
                  key={`gy_${idx}`}
                  className="absolute pointer-events-none"
                  style={{
                    top: `${g.position}px`,
                    left: `${g.start}px`,
                    height: `${Math.max(1, 1.5 / zoom)}px`,
                    width: `${Math.max(1, g.end - g.start)}px`,
                    backgroundColor: g.kind === 'center' ? '#38bdf8' : '#f43f5e',
                  }}
                />
              ),
            )}
          </div>

          {/* Screen-space selection handles overlay so handles stay crisp regardless of zoom */}
          {singleSelected && !singleSelected.hidden && !editingTextId && (() => {
            const ov = liveOverrides[singleSelected.id];
            const el = ov ? { ...singleSelected, ...ov } : singleSelected;
            return (
              <div
                className="absolute pointer-events-none"
                style={{
                  left: `${el.x * zoom}px`,
                  top: `${el.y * zoom}px`,
                  width: `${el.width * zoom}px`,
                  height: `${el.height * zoom}px`,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  transformOrigin: 'center center',
                }}
              >
                {el.locked ? (
                  <div className="absolute -top-6 left-0 flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-900 border border-white/20 text-[10px] text-zinc-200">
                    <Lock className="w-3 h-3" />
                    <span>Locked</span>
                  </div>
                ) : (
                  <>
                    {/* Top Rotation Handle */}
                    <div
                      onPointerDown={(e) => handleRotatePointerDown(e, el)}
                      title="Drag to rotate (Shift for 15° steps)"
                      className="pointer-events-auto absolute -top-9 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-zinc-950 border border-white text-white flex items-center justify-center cursor-grab active:cursor-grabbing shadow-md hover:bg-white hover:text-black transition-colors"
                    >
                      <RotateCw className="w-3 h-3" />
                    </div>
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-px h-3 bg-white/80" />

                    {liveAngles !== null && (
                      <div className="absolute -top-16 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black border border-white/25 text-[11px] font-mono tabular-nums text-white shadow-lg">
                        {liveAngles}°
                      </div>
                    )}

                    {/* 8 Resize Handles */}
                    {HANDLES.map((h) => (
                      <div
                        key={h.id}
                        onPointerDown={(e) => handleResizePointerDown(e, el, h.id)}
                        className={`pointer-events-auto absolute w-3 h-3 rounded-[2px] bg-white border border-black shadow-sm ${h.posClass}`}
                        style={{ cursor: h.cursor }}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
