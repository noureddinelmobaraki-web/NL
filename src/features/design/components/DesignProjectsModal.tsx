/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Local IndexedDB Project Manager & New Blank Canvas Preset Picker.
 */

import { useRef, useState } from 'react';
import { FolderOpen, Plus, Trash2, Upload, X } from 'lucide-react';
import { DESIGN_PRESETS, type DesignPresetKind, type DesignProject } from '../design.types';
import { createBlankProject } from '../designTemplates';
import { parseDesignProjectJson } from '../designStorage';

export function DesignProjectsModal({
  projects,
  currentProjectId,
  onSelectProject,
  onDeleteProject,
  onCreateProject,
  onImportProject,
  onClose,
}: {
  projects: DesignProject[];
  currentProjectId: string;
  onSelectProject: (p: DesignProject) => void;
  onDeleteProject: (id: string) => Promise<void>;
  onCreateProject: (p: DesignProject) => void;
  onImportProject: (p: DesignProject) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'new' | 'saved'>('new');
  const [customW, setCustomW] = useState(1440);
  const [customH, setCustomH] = useState(900);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handlePresetClick = (kind: DesignPresetKind) => {
    const proj = createBlankProject(kind);
    onCreateProject(proj);
    onClose();
  };

  const handleCustomCreate = () => {
    const base = createBlankProject('custom');
    base.title = `Custom ${customW}×${customH}`;
    base.width = Math.max(128, Math.min(8000, Math.round(customW) || 1080));
    base.height = Math.max(128, Math.min(8000, Math.round(customH) || 1080));
    onCreateProject(base);
    onClose();
  };

  const handleImportFile = async (file: File) => {
    setImportError(null);
    try {
      const text = await file.text();
      const proj = parseDesignProjectJson(text);
      onImportProject(proj);
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse .nldesign.json');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-xl bg-[#09090b] border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.9)] overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors ${
                tab === 'new' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              New Canvas
            </button>
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors ${
                tab === 'saved' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Saved Projects ({projects.length})
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".json,.nldesign.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-8 px-3 rounded-md border border-white/15 text-xs text-zinc-200 hover:border-white/40 flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import .nldesign.json</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 max-h-[72vh] overflow-y-auto space-y-4">
          {importError && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
              {importError}
            </div>
          )}

          {tab === 'new' ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {DESIGN_PRESETS.map((preset) => (
                  <button
                    key={preset.kind}
                    type="button"
                    onClick={() => handlePresetClick(preset.kind)}
                    className="p-3 rounded-lg bg-black border border-white/10 hover:border-white/45 text-left transition-colors"
                  >
                    <div className="text-xs font-semibold text-white">{preset.label}</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">{preset.labelAr}</div>
                    <div className="text-[10px] font-mono tabular-nums text-zinc-500 mt-2">
                      {preset.width} × {preset.height} · {preset.ratioLabel}
                    </div>
                  </button>
                ))}
              </div>

              <div className="p-3.5 rounded-lg bg-black border border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-white">Custom Dimensions</div>
                  <div className="text-[11px] text-zinc-500">Width & Height in pixels</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={128}
                    max={8000}
                    value={customW}
                    onChange={(e) => setCustomW(Number(e.target.value))}
                    aria-label="Custom width"
                    className="h-8 w-20 px-2 rounded bg-zinc-950 border border-white/15 text-xs text-white tabular-nums text-center"
                  />
                  <span className="text-zinc-500 text-xs">×</span>
                  <input
                    type="number"
                    min={128}
                    max={8000}
                    value={customH}
                    onChange={(e) => setCustomH(Number(e.target.value))}
                    aria-label="Custom height"
                    className="h-8 w-20 px-2 rounded bg-zinc-950 border border-white/15 text-xs text-white tabular-nums text-center"
                  />
                  <button
                    type="button"
                    onClick={handleCustomCreate}
                    className="h-8 px-3 rounded bg-white text-black text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create</span>
                  </button>
                </div>
              </div>
            </>
          ) : projects.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              No saved projects in browser IndexedDB yet. Edits are saved automatically.
            </div>
          ) : (
            <div className="space-y-2">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                    p.id === currentProjectId
                      ? 'bg-white/10 border-white'
                      : 'bg-black border-white/10 hover:border-white/30'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(p);
                      onClose();
                    }}
                    className="flex-1 text-left min-w-0 flex items-center gap-3"
                  >
                    <FolderOpen className="w-4 h-4 text-zinc-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{p.title}</div>
                      <div className="text-[11px] text-zinc-500 tabular-nums">
                        {p.width}×{p.height} · {p.pages.length} page(s) ·{' '}
                        {new Date(p.updatedAt).toLocaleString()}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteProject(p.id)}
                    title="Delete saved project"
                    className="p-2 rounded text-zinc-500 hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
