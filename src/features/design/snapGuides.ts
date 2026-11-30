/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Magnetic smart alignment guide engine for DesignCanvas.
 * Snaps dragged elements to artboard center, safe margins, and sibling edges/centers.
 */

import type { DesignElement } from './design.types';

export interface SnapGuideLine {
  axis: 'x' | 'y';
  position: number;
  start: number;
  end: number;
  kind: 'center' | 'margin' | 'sibling';
}

export interface SnapCalculationInput {
  movingIds: Set<string>;
  proposedRect: { x: number; y: number; width: number; height: number };
  siblings: DesignElement[];
  canvasWidth: number;
  canvasHeight: number;
  threshold?: number;
  enabled?: boolean;
}

export interface SnapCalculationResult {
  snappedX: number;
  snappedY: number;
  guides: SnapGuideLine[];
}

export function computeSmartSnapGuides({
  movingIds,
  proposedRect,
  siblings,
  canvasWidth,
  canvasHeight,
  threshold = 7,
  enabled = true,
}: SnapCalculationInput): SnapCalculationResult {
  if (!enabled) {
    return { snappedX: proposedRect.x, snappedY: proposedRect.y, guides: [] };
  }

  const marginX = Math.round(canvasWidth * 0.05);
  const marginY = Math.round(canvasHeight * 0.05);

  interface TargetLine {
    pos: number;
    kind: 'center' | 'margin' | 'sibling';
    spanStart: number;
    spanEnd: number;
  }

  const xTargets: TargetLine[] = [
    { pos: 0, kind: 'margin', spanStart: 0, spanEnd: canvasHeight },
    { pos: marginX, kind: 'margin', spanStart: 0, spanEnd: canvasHeight },
    { pos: canvasWidth / 2, kind: 'center', spanStart: 0, spanEnd: canvasHeight },
    { pos: canvasWidth - marginX, kind: 'margin', spanStart: 0, spanEnd: canvasHeight },
    { pos: canvasWidth, kind: 'margin', spanStart: 0, spanEnd: canvasHeight },
  ];

  const yTargets: TargetLine[] = [
    { pos: 0, kind: 'margin', spanStart: 0, spanEnd: canvasWidth },
    { pos: marginY, kind: 'margin', spanStart: 0, spanEnd: canvasWidth },
    { pos: canvasHeight / 2, kind: 'center', spanStart: 0, spanEnd: canvasWidth },
    { pos: canvasHeight - marginY, kind: 'margin', spanStart: 0, spanEnd: canvasWidth },
    { pos: canvasHeight, kind: 'margin', spanStart: 0, spanEnd: canvasWidth },
  ];

  for (const el of siblings) {
    if (movingIds.has(el.id) || el.hidden) continue;
    const minY = Math.min(proposedRect.y, el.y);
    const maxY = Math.max(proposedRect.y + proposedRect.height, el.y + el.height);
    const minX = Math.min(proposedRect.x, el.x);
    const maxX = Math.max(proposedRect.x + proposedRect.width, el.x + el.width);

    xTargets.push(
      { pos: el.x, kind: 'sibling', spanStart: minY, spanEnd: maxY },
      { pos: el.x + el.width / 2, kind: 'sibling', spanStart: minY, spanEnd: maxY },
      { pos: el.x + el.width, kind: 'sibling', spanStart: minY, spanEnd: maxY },
    );
    yTargets.push(
      { pos: el.y, kind: 'sibling', spanStart: minX, spanEnd: maxX },
      { pos: el.y + el.height / 2, kind: 'sibling', spanStart: minX, spanEnd: maxX },
      { pos: el.y + el.height, kind: 'sibling', spanStart: minX, spanEnd: maxX },
    );
  }

  const movingXEdges = [
    { offset: 0, val: proposedRect.x },
    { offset: proposedRect.width / 2, val: proposedRect.x + proposedRect.width / 2 },
    { offset: proposedRect.width, val: proposedRect.x + proposedRect.width },
  ];
  const movingYEdges = [
    { offset: 0, val: proposedRect.y },
    { offset: proposedRect.height / 2, val: proposedRect.y + proposedRect.height / 2 },
    { offset: proposedRect.height, val: proposedRect.y + proposedRect.height },
  ];

  let bestDx: number | null = null;
  let bestXDist = threshold + 1;
  let matchedXTarget: TargetLine | null = null;

  for (const edge of movingXEdges) {
    for (const target of xTargets) {
      const dist = Math.abs(edge.val - target.pos);
      if (dist <= threshold && dist < bestXDist) {
        bestXDist = dist;
        bestDx = target.pos - edge.val;
        matchedXTarget = target;
      }
    }
  }

  let bestDy: number | null = null;
  let bestYDist = threshold + 1;
  let matchedYTarget: TargetLine | null = null;

  for (const edge of movingYEdges) {
    for (const target of yTargets) {
      const dist = Math.abs(edge.val - target.pos);
      if (dist <= threshold && dist < bestYDist) {
        bestYDist = dist;
        bestDy = target.pos - edge.val;
        matchedYTarget = target;
      }
    }
  }

  const snappedX = bestDx !== null ? Math.round(proposedRect.x + bestDx) : proposedRect.x;
  const snappedY = bestDy !== null ? Math.round(proposedRect.y + bestDy) : proposedRect.y;

  const guides: SnapGuideLine[] = [];
  if (matchedXTarget) {
    guides.push({
      axis: 'x',
      position: matchedXTarget.pos,
      start: matchedXTarget.spanStart,
      end: matchedXTarget.spanEnd,
      kind: matchedXTarget.kind,
    });
  }
  if (matchedYTarget) {
    guides.push({
      axis: 'y',
      position: matchedYTarget.pos,
      start: matchedYTarget.spanStart,
      end: matchedYTarget.spanEnd,
      kind: matchedYTarget.kind,
    });
  }

  return { snappedX, snappedY, guides };
}
