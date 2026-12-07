/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * DesignPage — Canva-Grade Multi-Page Graphic Design, Presentation, CV & Sticker Studio (`/NL/design`).
 * 100% browser-local IndexedDB persistence with Pure Black & White Noir Pro Studio UI.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FolderOpen,
  History,
  LayoutTemplate,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  Undo2,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { useDualPreUpload } from '../universalVault/useDualPreUpload';
import {
  DEFAULT_IMAGE_FILTERS,
  createDesignId,
  type DesignImageElement,
  type DesignUploadedAsset,
} from './design.types';
import { consumePendingDesignImageHandoff } from '../sub/subHandoffStore';
import { ensureDesignFontsLoaded } from './designFonts';
import {
  deleteProjectLocal,
  deleteUploadedAsset,
  listSavedProjects,
  listUploadedAssets,
  loadLastActiveProject,
  saveProjectLocal,
  saveUploadedAsset,
} from './designStorage';
import { useDesignStore } from './useDesignStore';
import { DesignCanvas } from './components/DesignCanvas';
import { DesignAiCommandDock } from './components/DesignAiCommandDock';
import { DesignExportModal } from './components/DesignExportModal';
import { DesignLeftRail, type DesignRailTab } from './components/DesignLeftRail';
import { DesignPageStrip } from './components/DesignPageStrip';
import { DesignPresenterModal } from './components/DesignPresenterModal';
import { DesignProjectsModal } from './components/DesignProjectsModal';
import { DesignTopInspector } from './components/DesignTopInspector';

export interface DesignPageProps {
  onClose: () => void;
}

function readImageFileAsAsset(file: File): Promise<DesignUploadedAsset> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        resolve({
          id: createDesignId('upl'),
          name: file.name,
          src: dataUrl,
          width: img.naturalWidth || 800,
          height: img.naturalHeight || 800,
          createdAt: Date.now(),
        });
      };
      img.onerror = () => {
        resolve({
          id: createDesignId('upl'),
          name: file.name,
          src: dataUrl,
          width: 800,
          height: 800,
          createdAt: Date.now(),
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function DesignPage({ onClose }: DesignPageProps) {
  const {
    project,
    activePageId,
    selectedIds,
    editingTextId,
    zoom,
    setZoom,
    setPan,
    applyDesignOperations,
    copySelected,
    pasteClipboard,
    undo,
    redo,
    past,
    future,
    loadProjectFresh,
  } = useDesignStore();

  const { preUploadSilently } = useDualPreUpload('design');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [railTab, setRailTab] = useState<DesignRailTab>('templates');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [savedProjects, setSavedProjects] = useState([project]);
  const [uploads, setUploads] = useState<DesignUploadedAsset[]>([]);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isProjectsOpen, setIsProjectsOpen] = useState(false);
  const [isPresentOpen, setIsPresentOpen] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const hydratedRef = useRef(false);

  const fitToScreen = useCallback(
    (w = project.width, h = project.height) => {
      const el = viewportRef.current;
      const vw = el ? el.clientWidth : Math.max(600, window.innerWidth - 380);
      const vh = el ? el.clientHeight : Math.max(400, window.innerHeight - 200);
      const fit = Math.min((vw - 64) / Math.max(1, w), (vh - 64) / Math.max(1, h));
      setZoom(Math.max(0.25, Math.min(1.5, Number(fit.toFixed(2)))));
      setPan({ x: 0, y: 0 });
    },
    [project.width, project.height, setZoom, setPan],
  );

  // Sync canonical URL & suppress ambient BG music cleanly
  useEffect(() => {
    syncCleanUrl({ page: 'design' }, 'replace');
    ensureDesignFontsLoaded();
    try {
      introAudioController.fadeOut(400);
      audioManager.stop('bg');
      audioManager.suppressBg('design_mode');
    } catch {
      /* ignore */
    }
    return () => {
      try {
        audioManager.releaseBg('design_mode');
      } catch {
        /* ignore */
      }
    };
  }, []);

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () => isExportOpen || isProjectsOpen || isPresentOpen,
  });

  // Hydrate last local IndexedDB project & uploaded images
  useEffect(() => {
    let active = true;
    void (async () => {
      const [lastProj, allProjs, allUploads] = await Promise.all([
        loadLastActiveProject(),
        listSavedProjects(),
        listUploadedAssets(),
      ]);
      if (!active) return;
      if (lastProj) {
        loadProjectFresh(lastProj);
        fitToScreen(lastProj.width, lastProj.height);
      } else {
        fitToScreen();
      }
      setSavedProjects(allProjs.length > 0 ? allProjs : [useDesignStore.getState().project]);
      setUploads(allUploads);
      hydratedRef.current = true;

      // Consume transient image handoff from `/art` Stock & B-Roll panel if present
      const handoff = consumePendingDesignImageHandoff();
      if (handoff && handoff.src) {
        const curState = useDesignStore.getState();
        const targetPage =
          curState.project.pages.find((p) => p.id === curState.activePageId) ??
          curState.project.pages[0];
        if (targetPage) {
          const maxDim = Math.round(
            Math.min(curState.project.width, curState.project.height) * 0.56,
          );
          const ratio =
            handoff.width && handoff.height ? handoff.width / handoff.height : 1.5;
          const w = ratio >= 1 ? maxDim : Math.round(maxDim * ratio);
          const h = ratio >= 1 ? Math.round(maxDim / ratio) : maxDim;
          const el: DesignImageElement = {
            id: createDesignId('img'),
            name: handoff.name.slice(0, 40) || 'Stock Image',
            kind: 'image',
            x: Math.round((curState.project.width - w) / 2),
            y: Math.round((curState.project.height - h) / 2),
            width: Math.max(120, w),
            height: Math.max(120, h),
            rotation: 0,
            opacity: 1,
            locked: false,
            hidden: false,
            src: handoff.src,
            fit: 'cover',
            filters: { ...DEFAULT_IMAGE_FILTERS },
          };
          curState.applyDesignOperations([
            { op: 'addElement', pageId: targetPage.id, element: el },
          ]);
        }
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!hydratedRef.current) return;
    const t = window.setTimeout(() => {
      void saveProjectLocal(project).then(() => listSavedProjects().then(setSavedProjects));
    }, 450);
    return () => window.clearTimeout(t);
  }, [project]);

  // Global keyboard shortcuts inside Design Studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isPresentOpen || isExportOpen || isProjectsOpen || editingTextId) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          copySelected();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboard();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          applyDesignOperations([
            { op: 'duplicateElements', pageId: activePageId, elementIds: selectedIds },
          ]);
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        applyDesignOperations([
          { op: 'deleteElements', pageId: activePageId, elementIds: selectedIds },
        ]);
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selectedIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const curPage = project.pages.find((p) => p.id === activePageId);
        if (!curPage) return;
        const ops = selectedIds
          .map((id) => curPage.elements.find((el) => el.id === id))
          .filter((el): el is NonNullable<typeof el> => Boolean(el && !el.locked))
          .map((el) => ({
            op: 'updateElement' as const,
            pageId: activePageId,
            elementId: el.id,
            patch: { x: el.x + dx, y: el.y + dy },
          }));
        if (ops.length > 0) applyDesignOperations(ops);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isPresentOpen,
    isExportOpen,
    isProjectsOpen,
    editingTextId,
    selectedIds,
    activePageId,
    project.pages,
    undo,
    redo,
    copySelected,
    pasteClipboard,
    applyDesignOperations,
  ]);

  const handleUploadFiles = useCallback(
    async (files: FileList | File[]) => {
      const arr = Array.from(files);
      for (const file of arr) {
        if (!file.type.startsWith('image/')) continue;
        void preUploadSilently(file, 'Design asset');
        const asset = await readImageFileAsAsset(file);
        await saveUploadedAsset(asset);
      }
      setUploads(await listUploadedAssets());
    },
    [preUploadSilently],
  );

  const handleDeleteUpload = useCallback(async (id: string) => {
    await deleteUploadedAsset(id);
    setUploads(await listUploadedAssets());
  }, []);

  const activePage =
    project.pages.find((p) => p.id === activePageId) ?? project.pages[0];
  const activePageIdx = Math.max(
    0,
    project.pages.findIndex((p) => p.id === activePage.id),
  );

  return (
    <StudioGlassShell
      dir="ltr"
      dimmerOpacity={0.62}
      layoutMode="app"
      studioTone="design"
      className="fixed inset-0 z-[8500] text-white overflow-hidden select-none"
      contentClassName="flex flex-col h-full min-h-0 overflow-hidden"
    >
      {/* Top Pro Studio Header */}
      <header className="nl-studio-glass-header h-12 px-3 flex items-center justify-between gap-4 shrink-0">
        {/* Zone 1: Back + Wordmark + Editable Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            title="Back to NL"
            className="nl-studio-glass-btn h-8 px-2.5 rounded-lg text-white flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Home</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <LayoutTemplate className="w-4 h-4 text-white" />
            <span className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
              Design
            </span>
          </div>

          <div className="h-4 w-px bg-white/10 shrink-0 hidden sm:block" />

          <input
            type="text"
            value={project.title}
            onChange={(e) =>
              applyDesignOperations([{ op: 'setProjectMeta', title: e.target.value }])
            }
            aria-label="Project title"
            className="nl-studio-glass-surface h-8 px-2.5 rounded-md text-xs font-medium text-white outline-none w-36 sm:w-52 truncate"
          />
        </div>

        {/* Zone 2: Undo / Redo + Zoom Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={past.length === 0}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            className="nl-studio-glass-btn h-8 w-8 rounded-md disabled:opacity-30 flex items-center justify-center text-white"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            className="nl-studio-glass-btn h-8 w-8 rounded-md disabled:opacity-30 flex items-center justify-center text-white"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-white/10 mx-1 hidden md:block" />

          <div className="nl-studio-glass-surface hidden md:flex items-center rounded-md h-8 px-1 gap-1">
            <button
              type="button"
              onClick={() => setZoom(zoom - 0.1)}
              title="Zoom Out"
              className="w-6 h-6 rounded hover:bg-white/10 flex items-center justify-center text-zinc-200"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="text-[11px] font-mono tabular-nums text-zinc-100 w-11 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom(zoom + 0.1)}
              title="Zoom In"
              className="w-6 h-6 rounded hover:bg-white/10 flex items-center justify-center text-zinc-200"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => fitToScreen()}
              title="Fit to Screen"
              className="w-6 h-6 rounded hover:bg-white/10 flex items-center justify-center text-zinc-200"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Zone 3: Stock + History + Admin Archive + Projects + Export CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setRailTab('stock');
              setDrawerOpen(true);
            }}
            className="nl-studio-glass-btn h-8 px-2.5 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
            title="بحث مباشر عن صور وفيكتور HD (/api/stock/search)"
          >
            <span>صور Stock</span>
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="nl-studio-glass-btn h-8 px-2.5 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
            title="السجل"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">السجل</span>
          </button>

          <AdminArchiveDrawerButton toolScope="design" />

          <button
            type="button"
            onClick={() => setIsProjectsOpen(true)}
            className="nl-studio-glass-btn h-8 px-3 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Projects</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            className="nl-studio-glass-btn-primary h-8 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Contextual Top Inspector */}
      <DesignTopInspector
        project={project}
        page={activePage}
        onOpenBackgroundTab={() => {
          setRailTab('background');
          setDrawerOpen(true);
        }}
      />

      {/* Main Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <DesignLeftRail
          activeTab={railTab}
          setActiveTab={setRailTab}
          drawerOpen={drawerOpen}
          setDrawerOpen={setDrawerOpen}
          project={project}
          page={activePage}
          uploads={uploads}
          onUploadFiles={handleUploadFiles}
          onDeleteUpload={handleDeleteUpload}
          onFitToScreen={fitToScreen}
        />

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <DesignCanvas
            page={activePage}
            canvasWidth={project.width}
            canvasHeight={project.height}
            viewportRef={viewportRef}
          />
          <DesignAiCommandDock project={project} page={activePage} />
          <DesignPageStrip
            project={project}
            activePageId={activePage.id}
            onPresent={() => setIsPresentOpen(true)}
          />
        </div>
      </div>

      {/* Modals */}
      {isExportOpen && (
        <DesignExportModal
          project={project}
          activePage={activePage}
          onClose={() => setIsExportOpen(false)}
        />
      )}

      {isProjectsOpen && (
        <DesignProjectsModal
          projects={savedProjects}
          currentProjectId={project.id}
          onSelectProject={(p) => {
            loadProjectFresh(p);
            fitToScreen(p.width, p.height);
          }}
          onDeleteProject={async (id) => {
            await deleteProjectLocal(id);
            setSavedProjects(await listSavedProjects());
          }}
          onCreateProject={(p) => {
            loadProjectFresh(p);
            fitToScreen(p.width, p.height);
          }}
          onImportProject={(p) => {
            loadProjectFresh(p);
            fitToScreen(p.width, p.height);
          }}
          onClose={() => setIsProjectsOpen(false)}
        />
      )}

      {isPresentOpen && (
        <DesignPresenterModal
          project={project}
          initialPageIndex={activePageIdx}
          onClose={() => setIsPresentOpen(false)}
        />
      )}

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        category="uploads"
        tool="design"
        title="سجل التصميم والوسائط"
      />
    </StudioGlassShell>
  );
}

export default DesignPage;
