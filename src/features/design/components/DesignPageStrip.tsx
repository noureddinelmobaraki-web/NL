/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bottom multi-page / slide thumbnail strip with add, duplicate, reorder,
 * delete, and Fullscreen Present trigger.
 */

import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type { DesignProject } from '../design.types';
import { useDesignStore } from '../useDesignStore';
import { DesignElementVisual, PageBackgroundLayer } from './DesignElementRenderer';

export function DesignPageStrip({
  project,
  activePageId,
  onPresent,
}: {
  project: DesignProject;
  activePageId: string;
  onPresent: () => void;
}) {
  const { setActivePage, applyDesignOperations } = useDesignStore();

  const thumbH = 54;
  const aspect = project.width / Math.max(1, project.height);
  const thumbW = Math.max(36, Math.min(112, Math.round(thumbH * aspect)));
  const miniScale = thumbW / project.width;

  return (
    <div className="h-20 bg-[#09090b] border-t border-white/10 px-3 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1.5 flex-1">
        {project.pages.map((pg, idx) => {
          const isActive = pg.id === activePageId;
          return (
            <div
              key={pg.id}
              onClick={() => setActivePage(pg.id)}
              className={`group relative rounded-md p-1 border cursor-pointer transition-colors shrink-0 ${
                isActive
                  ? 'bg-zinc-900 border-white'
                  : 'bg-black border-white/10 hover:border-white/35'
              }`}
            >
              <div
                className="relative overflow-hidden rounded-sm pointer-events-none"
                style={{ width: `${thumbW}px`, height: `${thumbH}px` }}
              >
                <div
                  className="origin-top-left relative"
                  style={{
                    width: `${project.width}px`,
                    height: `${project.height}px`,
                    transform: `scale(${miniScale})`,
                  }}
                >
                  <PageBackgroundLayer background={pg.background} interactive />
                  {pg.elements.map((el) => (
                    <div
                      key={el.id}
                      style={{
                        position: 'absolute',
                        left: `${el.x}px`,
                        top: `${el.y}px`,
                        width: `${el.width}px`,
                        height: `${el.height}px`,
                        opacity: el.opacity,
                        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                      }}
                    >
                      <DesignElementVisual element={el} />
                    </div>
                  ))}
                </div>
              </div>

              <span className="absolute bottom-1.5 left-1.5 px-1 rounded bg-black/80 text-[9px] font-mono tabular-nums text-white">
                {idx + 1}
              </span>

              {/* Quick hover actions */}
              <div className="absolute -top-2 -right-1 hidden group-hover:flex items-center gap-0.5 bg-black border border-white/20 rounded px-1 py-0.5 shadow-lg">
                {idx > 0 && (
                  <button
                    type="button"
                    title="Move page left"
                    onClick={(e) => {
                      e.stopPropagation();
                      applyDesignOperations([
                        { op: 'reorderPages', fromIndex: idx, toIndex: idx - 1 },
                      ]);
                    }}
                    className="text-zinc-300 hover:text-white"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                )}
                {idx < project.pages.length - 1 && (
                  <button
                    type="button"
                    title="Move page right"
                    onClick={(e) => {
                      e.stopPropagation();
                      applyDesignOperations([
                        { op: 'reorderPages', fromIndex: idx, toIndex: idx + 1 },
                      ]);
                    }}
                    className="text-zinc-300 hover:text-white"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  title="Duplicate page"
                  onClick={(e) => {
                    e.stopPropagation();
                    applyDesignOperations([{ op: 'duplicatePage', pageId: pg.id }]);
                  }}
                  className="text-zinc-300 hover:text-white"
                >
                  <Copy className="w-3 h-3" />
                </button>
                {project.pages.length > 1 && (
                  <button
                    type="button"
                    title="Delete page"
                    onClick={(e) => {
                      e.stopPropagation();
                      applyDesignOperations([{ op: 'deletePage', pageId: pg.id }]);
                    }}
                    className="text-zinc-400 hover:text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => applyDesignOperations([{ op: 'addPage', afterPageId: activePageId }])}
          className="h-[64px] px-3 rounded-md border border-dashed border-white/20 hover:border-white/50 text-xs text-zinc-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add Page</span>
        </button>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[11px] text-zinc-400 font-mono tabular-nums hidden sm:inline">
          {project.pages.findIndex((p) => p.id === activePageId) + 1} / {project.pages.length}
        </span>
        <button
          type="button"
          onClick={onPresent}
          className="h-9 px-3.5 rounded-lg bg-white text-black hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Present</span>
        </button>
      </div>
    </div>
  );
}
