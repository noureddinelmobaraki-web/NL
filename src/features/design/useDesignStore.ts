/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zustand store with 60-step Undo/Redo history and imperative
 * `applyDesignOperations(ops[])` mutation API for NL Design Studio.
 */

import { create } from 'zustand';
import {
  createDesignId,
  type DesignElement,
  type DesignOperation,
  type DesignPage,
  type DesignProject,
} from './design.types';
import { DESIGN_TEMPLATES } from './designTemplates';

const MAX_HISTORY_STEPS = 60;

interface HistorySnapshot {
  project: DesignProject;
  activePageId: string;
}

function cloneProject(project: DesignProject): DesignProject {
  if (typeof structuredClone === 'function') {
    return structuredClone(project);
  }
  return JSON.parse(JSON.stringify(project)) as DesignProject;
}

export interface AppliedOpsResult {
  project: DesignProject;
  activePageId: string;
  selectedIdsToFocus?: string[];
}

/**
 * Pure deterministic reducer applying `DesignOperation[]` onto a `DesignProject`.
 * Exported directly so unit tests & Part 2 AI Design Agent can run/verify batches cleanly.
 */
export function applyDesignOperationsToProject(
  currentProject: DesignProject,
  currentActivePageId: string,
  ops: DesignOperation[],
): AppliedOpsResult {
  let project = cloneProject(currentProject);
  let activePageId = currentActivePageId;
  let selectedIdsToFocus: string[] | undefined;

  const ensurePage = (pageId?: string): DesignPage | undefined => {
    const targetId = pageId ?? activePageId;
    return project.pages.find((p) => p.id === targetId) ?? project.pages[0];
  };

  for (const op of ops) {
    switch (op.op) {
      case 'setProjectMeta': {
        if (typeof op.title === 'string') project.title = op.title;
        if (op.presetKind) project.presetKind = op.presetKind;
        if (typeof op.width === 'number' && op.width >= 64) {
          project.width = Math.round(op.width);
        }
        if (typeof op.height === 'number' && op.height >= 64) {
          project.height = Math.round(op.height);
        }
        break;
      }

      case 'replaceProject': {
        project = cloneProject(op.project);
        activePageId =
          op.activePageId && project.pages.some((p) => p.id === op.activePageId)
            ? op.activePageId
            : project.pages[0]?.id ?? '';
        selectedIdsToFocus = [];
        break;
      }

      case 'setActivePage': {
        if (project.pages.some((p) => p.id === op.pageId)) {
          activePageId = op.pageId;
        }
        break;
      }

      case 'addPage': {
        const newPage: DesignPage = {
          id: op.page?.id ?? createDesignId('page'),
          name: op.page?.name ?? `Page ${project.pages.length + 1}`,
          background: op.page?.background ?? {
            type: project.presetKind === 'sticker' ? 'transparent' : 'solid',
            color: '#ffffff',
          },
          elements: op.page?.elements ? [...op.page.elements] : [],
        };
        if (op.afterPageId) {
          const idx = project.pages.findIndex((p) => p.id === op.afterPageId);
          if (idx >= 0) {
            project.pages.splice(idx + 1, 0, newPage);
          } else {
            project.pages.push(newPage);
          }
        } else {
          project.pages.push(newPage);
        }
        activePageId = newPage.id;
        selectedIdsToFocus = [];
        break;
      }

      case 'duplicatePage': {
        const idx = project.pages.findIndex((p) => p.id === op.pageId);
        if (idx >= 0) {
          const src = project.pages[idx];
          const copy: DesignPage = {
            ...cloneProject({ ...project, pages: [src] }).pages[0],
            id: createDesignId('page'),
            name: `${src.name} (Copy)`,
            elements: src.elements.map((el) => ({
              ...el,
              id: createDesignId(el.kind.slice(0, 3)),
            })),
          };
          project.pages.splice(idx + 1, 0, copy);
          activePageId = copy.id;
          selectedIdsToFocus = [];
        }
        break;
      }

      case 'deletePage': {
        if (project.pages.length <= 1) break;
        const idx = project.pages.findIndex((p) => p.id === op.pageId);
        if (idx >= 0) {
          project.pages.splice(idx, 1);
          if (activePageId === op.pageId) {
            activePageId = project.pages[Math.max(0, idx - 1)]?.id ?? project.pages[0].id;
            selectedIdsToFocus = [];
          }
        }
        break;
      }

      case 'renamePage': {
        const page = project.pages.find((p) => p.id === op.pageId);
        if (page) page.name = op.name;
        break;
      }

      case 'reorderPages': {
        const { fromIndex, toIndex } = op;
        if (
          fromIndex >= 0 &&
          fromIndex < project.pages.length &&
          toIndex >= 0 &&
          toIndex < project.pages.length &&
          fromIndex !== toIndex
        ) {
          const [moved] = project.pages.splice(fromIndex, 1);
          project.pages.splice(toIndex, 0, moved);
        }
        break;
      }

      case 'setPageBackground': {
        const page = ensurePage(op.pageId);
        if (page) {
          page.background = { ...op.background };
        }
        break;
      }

      case 'addElement': {
        const page = ensurePage(op.pageId);
        if (page) {
          const el = { ...op.element };
          page.elements.push(el);
          if (op.select !== false) {
            selectedIdsToFocus = [el.id];
          }
        }
        break;
      }

      case 'updateElement': {
        const page = ensurePage(op.pageId);
        if (page) {
          const idx = page.elements.findIndex((e) => e.id === op.elementId);
          if (idx >= 0) {
            page.elements[idx] = {
              ...page.elements[idx],
              ...op.patch,
            } as DesignElement;
          }
        }
        break;
      }

      case 'deleteElements': {
        const page = ensurePage(op.pageId);
        if (page && op.elementIds.length > 0) {
          const delSet = new Set(op.elementIds);
          page.elements = page.elements.filter((e) => !delSet.has(e.id));
          selectedIdsToFocus = [];
        }
        break;
      }

      case 'duplicateElements': {
        const page = ensurePage(op.pageId);
        if (page && op.elementIds.length > 0) {
          const idSet = new Set(op.elementIds);
          const createdIds: string[] = [];
          for (const el of page.elements) {
            if (!idSet.has(el.id)) continue;
            const copy = {
              ...JSON.parse(JSON.stringify(el)),
              id: createDesignId(el.kind.slice(0, 3)),
              x: el.x + 24,
              y: el.y + 24,
              locked: false,
            } as DesignElement;
            page.elements.push(copy);
            createdIds.push(copy.id);
          }
          if (createdIds.length > 0) {
            selectedIdsToFocus = createdIds;
          }
        }
        break;
      }

      case 'reorderElement': {
        const page = ensurePage(op.pageId);
        if (!page) break;
        const idx = page.elements.findIndex((e) => e.id === op.elementId);
        if (idx < 0) break;
        const [item] = page.elements.splice(idx, 1);
        let nextIdx = idx;
        if (typeof op.direction === 'number') {
          nextIdx = Math.max(0, Math.min(page.elements.length, op.direction));
        } else if (op.direction === 'forward') {
          nextIdx = Math.min(page.elements.length, idx + 1);
        } else if (op.direction === 'backward') {
          nextIdx = Math.max(0, idx - 1);
        } else if (op.direction === 'front') {
          nextIdx = page.elements.length;
        } else if (op.direction === 'back') {
          nextIdx = 0;
        }
        page.elements.splice(nextIdx, 0, item);
        break;
      }

      case 'alignElementsToCanvas': {
        const page = ensurePage(op.pageId);
        if (!page || op.elementIds.length === 0) break;
        const set = new Set(op.elementIds);
        page.elements = page.elements.map((el) => {
          if (!set.has(el.id) || el.locked) return el;
          switch (op.align) {
            case 'left':
              return { ...el, x: 0 };
            case 'centerX':
              return { ...el, x: Math.round((project.width - el.width) / 2) };
            case 'right':
              return { ...el, x: Math.round(project.width - el.width) };
            case 'top':
              return { ...el, y: 0 };
            case 'centerY':
              return { ...el, y: Math.round((project.height - el.height) / 2) };
            case 'bottom':
              return { ...el, y: Math.round(project.height - el.height) };
          }
        });
        break;
      }

      case 'applyPalette': {
        const pagesToUpdate =
          op.scope === 'project'
            ? project.pages
            : (() => {
                const target = ensurePage(op.pageId);
                return target ? [target] : [];
              })();
        const pal = op.palette;
        for (const pg of pagesToUpdate) {
          if (pg.background.type !== 'transparent' && pg.background.type !== 'image') {
            pg.background = { type: 'solid', color: pal.backgroundHex };
          }
          pg.elements = pg.elements.map((el) => {
            if (el.kind === 'text') {
              const isHeading = el.fontSize >= 32 || el.fontWeight >= 700;
              return {
                ...el,
                color: isHeading ? pal.primaryTextHex : pal.mutedTextHex,
                ...(isHeading && pal.headingFont ? { fontFamily: pal.headingFont } : {}),
                ...(!isHeading && pal.bodyFont ? { fontFamily: pal.bodyFont } : {}),
              };
            }
            if (el.kind === 'shape') {
              const area = el.width * el.height;
              const canvasArea = Math.max(1, project.width * project.height);
              const isSurfaceCard = area / canvasArea >= 0.08 && el.shapeType !== 'line';
              const nextFill =
                el.fill === 'transparent'
                  ? 'transparent'
                  : isSurfaceCard
                    ? pal.surfaceHex
                    : pal.accentHex;
              return {
                ...el,
                fill: nextFill,
                gradient: undefined,
                ...(el.strokeWidth && el.strokeWidth > 0 ? { strokeColor: pal.accentHex } : {}),
              };
            }
            if (el.kind === 'icon') {
              return {
                ...el,
                color: pal.accentHex,
              };
            }
            return el;
          });
        }
        break;
      }

      case 'autoAlignPage': {
        const page = ensurePage(op.pageId);
        if (!page) break;
        const pad = Math.max(20, Math.min(160, Math.round(op.paddingPx ?? 64)));
        const canvasArea = Math.max(1, project.width * project.height);

        page.elements = page.elements.map((el) => {
          if (el.locked || el.hidden) return el;
          // Preserve full-bleed backdrop shapes
          const isFullBackdrop =
            el.kind === 'shape' &&
            el.width >= project.width * 0.78 &&
            el.height >= project.height * 0.78;
          if (isFullBackdrop) return el;

          let nextX = Math.max(pad, Math.min(project.width - pad - el.width, el.x));
          const nextY = Math.max(pad, Math.min(project.height - pad - el.height, el.y));
          const centerOffset = Math.abs(nextX + el.width / 2 - project.width / 2);
          if (centerOffset <= 45) {
            nextX = Math.round((project.width - el.width) / 2);
          } else if (Math.abs(nextX - pad) <= 24) {
            nextX = pad;
          } else if (Math.abs(nextX + el.width - (project.width - pad)) <= 24) {
            nextX = Math.max(pad, project.width - pad - el.width);
          }

          // Gently snap small accent shapes/cards away from edge overflow
          const areaRatio = (el.width * el.height) / canvasArea;
          if (el.kind === 'text' && areaRatio < 0.01 && el.width < 120) {
            return { ...el, x: Math.round(nextX), y: Math.round(nextY) };
          }
          return { ...el, x: Math.round(nextX), y: Math.round(nextY) };
        });
        break;
      }
    }
  }

  project.updatedAt = Date.now();
  return { project, activePageId, selectedIdsToFocus };
}

interface DesignStoreState {
  project: DesignProject;
  activePageId: string;
  selectedIds: string[];
  clipboard: DesignElement[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  zoom: number;
  pan: { x: number; y: number };
  snapEnabled: boolean;
  editingTextId: string | null;

  applyDesignOperations: (
    ops: DesignOperation[],
    options?: { recordHistory?: boolean },
  ) => void;
  setActivePage: (pageId: string) => void;
  setSelectedIds: (ids: string[]) => void;
  toggleSelectedId: (id: string) => void;
  setEditingTextId: (id: string | null) => void;
  setZoom: (zoom: number) => void;
  setPan: (pan: { x: number; y: number }) => void;
  setSnapEnabled: (enabled: boolean) => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  loadProjectFresh: (project: DesignProject) => void;
}

const initialProject = DESIGN_TEMPLATES[0].build();

export const useDesignStore = create<DesignStoreState>((set, get) => ({
  project: initialProject,
  activePageId: initialProject.pages[0].id,
  selectedIds: [],
  clipboard: [],
  past: [],
  future: [],
  zoom: 0.48,
  pan: { x: 0, y: 0 },
  snapEnabled: true,
  editingTextId: null,

  applyDesignOperations: (ops, options) => {
    const recordHistory = options?.recordHistory !== false;
    const state = get();
    const onlySelectionOrPageSwitch = ops.every((o) => o.op === 'setActivePage');
    const shouldPush = recordHistory && !onlySelectionOrPageSwitch;

    const result = applyDesignOperationsToProject(
      state.project,
      state.activePageId,
      ops,
    );

    const nextPast = shouldPush
      ? [
          ...state.past.slice(-(MAX_HISTORY_STEPS - 1)),
          { project: state.project, activePageId: state.activePageId },
        ]
      : state.past;

    const nextSelected =
      result.selectedIdsToFocus !== undefined
        ? result.selectedIdsToFocus
        : state.selectedIds.filter((id) => {
            const p = result.project.pages.find((pg) => pg.id === result.activePageId);
            return p ? p.elements.some((e) => e.id === id) : false;
          });

    set({
      project: result.project,
      activePageId: result.activePageId,
      selectedIds: nextSelected,
      past: nextPast,
      future: shouldPush ? [] : state.future,
    });
  },

  setActivePage: (pageId) => {
    const state = get();
    if (!state.project.pages.some((p) => p.id === pageId)) return;
    set({ activePageId: pageId, selectedIds: [], editingTextId: null });
  },

  setSelectedIds: (ids) => set({ selectedIds: ids }),

  toggleSelectedId: (id) => {
    const cur = get().selectedIds;
    set({
      selectedIds: cur.includes(id) ? cur.filter((item) => item !== id) : [...cur, id],
    });
  },

  setEditingTextId: (id) => set({ editingTextId: id }),

  setZoom: (zoom) => set({ zoom: Math.max(0.25, Math.min(3, Number(zoom.toFixed(3)))) }),

  setPan: (pan) => set({ pan }),

  setSnapEnabled: (enabled) => set({ snapEnabled: enabled }),

  copySelected: () => {
    const { project, activePageId, selectedIds } = get();
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page || selectedIds.length === 0) return;
    const setIds = new Set(selectedIds);
    const copied = page.elements
      .filter((el) => setIds.has(el.id))
      .map((el) => JSON.parse(JSON.stringify(el)) as DesignElement);
    set({ clipboard: copied });
  },

  pasteClipboard: () => {
    const { clipboard, activePageId, applyDesignOperations } = get();
    if (clipboard.length === 0) return;
    const ops: DesignOperation[] = clipboard.map((el) => ({
      op: 'addElement',
      pageId: activePageId,
      element: {
        ...JSON.parse(JSON.stringify(el)),
        id: createDesignId(el.kind.slice(0, 3)),
        x: el.x + 28,
        y: el.y + 28,
        locked: false,
      } as DesignElement,
      select: true,
    }));
    applyDesignOperations(ops);
  },

  undo: () => {
    const { past, future, project, activePageId } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    set({
      project: prev.project,
      activePageId: prev.activePageId,
      selectedIds: [],
      editingTextId: null,
      past: past.slice(0, -1),
      future: [{ project, activePageId }, ...future].slice(0, MAX_HISTORY_STEPS),
    });
  },

  redo: () => {
    const { past, future, project, activePageId } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      project: next.project,
      activePageId: next.activePageId,
      selectedIds: [],
      editingTextId: null,
      past: [...past, { project, activePageId }].slice(-MAX_HISTORY_STEPS),
      future: future.slice(1),
    });
  },

  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,

  loadProjectFresh: (project) => {
    const cloned = cloneProject(project);
    set({
      project: cloned,
      activePageId: cloned.pages[0]?.id ?? '',
      selectedIds: [],
      editingTextId: null,
      past: [],
      future: [],
      pan: { x: 0, y: 0 },
    });
  },
}));
