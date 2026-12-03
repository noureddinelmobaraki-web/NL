/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Export Modal for NL Design Studio supporting PNG, Transparent PNG,
 * JPG, WebP, SVG, Multi-Page PDF, Batch ZIP, and `.nldesign.json`.
 */

import { useState } from 'react';
import { Download, FileCode, FileJson, FileText, FolderArchive, Image, X } from 'lucide-react';
import type { DesignPage, DesignProject } from '../design.types';
import {
  exportPageToRasterBlob,
  exportPageToSvgString,
  exportProjectToPdfBlob,
  exportProjectToZipBlob,
  triggerBlobDownload,
} from '../designExporter';
import { serializeDesignProjectJson } from '../designStorage';
import { useAuthOptional } from '../../../context/AuthContext';
import { recordUniversalVaultItem } from '../../universalVault/universalVaultClient';
import { trackVaultActivity } from '../../universalVault/vaultActivityQueue';

type ExportFormat = 'png' | 'png-transparent' | 'jpeg' | 'webp' | 'svg' | 'pdf' | 'zip' | 'json';

export function DesignExportModal({
  project,
  activePage,
  onClose,
}: {
  project: DesignProject;
  activePage: DesignPage;
  onClose: () => void;
}) {
  const auth = useAuthOptional();
  const [format, setFormat] = useState<ExportFormat>(
    project.presetKind === 'sticker' || activePage.background.type === 'transparent'
      ? 'png-transparent'
      : project.pages.length > 1
        ? 'pdf'
        : 'png',
  );
  const [scale, setScale] = useState<1 | 2 | 3>(2);
  const [quality, setQuality] = useState(92);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const safeTitle =
    project.title
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .replace(/^_+|_+$/g, '') || 'NL_Design';

  const handleExport = async () => {
    setBusy(true);
    setError(null);
    try {
      let exportedBlob: Blob | null = null;
      let exportedName = `${safeTitle}_${activePage.name}`;
      let exportedMime = 'image/png';

      if (format === 'png' || format === 'png-transparent') {
        const blob = await exportPageToRasterBlob(activePage, project.width, project.height, 'png', {
          scale,
          transparentBackground: format === 'png-transparent',
        });
        exportedBlob = blob;
        exportedName = `${safeTitle}_${activePage.name}.png`;
        exportedMime = 'image/png';
        triggerBlobDownload(blob, exportedName);
      } else if (format === 'jpeg' || format === 'webp') {
        const blob = await exportPageToRasterBlob(
          activePage,
          project.width,
          project.height,
          format,
          { scale, quality: quality / 100 },
        );
        exportedBlob = blob;
        exportedName = `${safeTitle}_${activePage.name}.${format === 'jpeg' ? 'jpg' : 'webp'}`;
        exportedMime = format === 'jpeg' ? 'image/jpeg' : 'image/webp';
        triggerBlobDownload(blob, exportedName);
      } else if (format === 'svg') {
        const svg = exportPageToSvgString(
          activePage,
          project.width,
          project.height,
          activePage.background.type === 'transparent',
        );
        exportedName = `${safeTitle}.svg`;
        exportedMime = 'image/svg+xml';
        triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml' }), exportedName);
      } else if (format === 'pdf') {
        const pdfBlob = await exportProjectToPdfBlob(project, scale);
        exportedBlob = pdfBlob;
        exportedName = `${safeTitle}.pdf`;
        exportedMime = 'application/pdf';
        triggerBlobDownload(pdfBlob, exportedName);
      } else if (format === 'zip') {
        const zipBlob = await exportProjectToZipBlob(
          project,
          scale,
          activePage.background.type === 'transparent',
        );
        exportedName = `${safeTitle}_pages.zip`;
        exportedMime = 'application/zip';
        triggerBlobDownload(zipBlob, exportedName);
      } else if (format === 'json') {
        const json = serializeDesignProjectJson(project);
        exportedBlob = new Blob([json], { type: 'application/json' });
        exportedName = `${safeTitle}.nldesign.json`;
        exportedMime = 'application/json';
        triggerBlobDownload(exportedBlob, exportedName);
      }

      const attachFile =
        exportedBlob && exportedMime !== 'application/zip' && exportedBlob.size <= 3 * 1024 * 1024
          ? exportedBlob
          : null;
      void recordUniversalVaultItem({
        user: auth?.user,
        category: 'tools',
        tool: 'design',
        title: `تصدير تصميم: ${project.title || safeTitle}`,
        summary: `${project.width}x${project.height} · ${format.toUpperCase()} · ${project.pages.length} صفحة`,
        file: attachFile,
        fileName: exportedName,
        mimeType: exportedMime,
        payload: {
          format,
          width: project.width,
          height: project.height,
          pageCount: project.pages.length,
          scale,
          exportedName,
        },
      });
      trackVaultActivity({
        user: auth?.user,
        domain: 'studios',
        tool: 'design',
        action: 'export_design',
        title: project.title || safeTitle,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const OPTIONS: {
    id: ExportFormat;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'png', label: 'PNG', desc: 'Crisp lossless image (current page)', icon: Image },
    { id: 'png-transparent', label: 'Transparent PNG', desc: 'Alpha cutout for stickers & logos', icon: Image },
    { id: 'jpeg', label: 'JPG', desc: 'Compact photo format', icon: Image },
    { id: 'webp', label: 'WebP', desc: 'Modern web optimized image', icon: Image },
    { id: 'svg', label: 'SVG Vector', desc: 'Editable XML vector graphics', icon: FileCode },
    { id: 'pdf', label: `Multi-Page PDF (${project.pages.length}p)`, desc: 'Exact dimensions & Arabic text fidelity', icon: FileText },
    { id: 'zip', label: `Batch ZIP (${project.pages.length} PNGs)`, desc: 'All pages bundled as PNG files', icon: FolderArchive },
    { id: 'json', label: 'Project (.nldesign.json)', desc: 'Full editable backup file', icon: FileJson },
  ];

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl bg-[#09090b] border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.9)] overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Export Design</h2>
            <p className="text-[11px] text-zinc-400 tabular-nums">
              {project.title} · {project.width} × {project.height} px
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = format === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-colors ${
                    active
                      ? 'bg-white text-black border-white'
                      : 'bg-black text-zinc-200 border-white/10 hover:border-white/35'
                  }`}
                >
                  <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? 'text-zinc-700' : 'text-zinc-500'
                      }`}
                    >
                      {opt.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {format !== 'svg' && format !== 'json' && (
            <div className="p-3 rounded-lg bg-black border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-300">Resolution Scale</span>
                <div className="flex items-center gap-1">
                  {([1, 2, 3] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScale(s)}
                      className={`px-2.5 py-1 rounded text-xs font-mono tabular-nums ${
                        scale === s
                          ? 'bg-white text-black font-semibold'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>

              {(format === 'jpeg' || format === 'webp') && (
                <label className="flex items-center justify-between gap-4 text-xs text-zinc-300">
                  <span>Quality ({quality}%)</span>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-40 accent-white"
                  />
                </label>
              )}
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-end gap-2 bg-black">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-white/15 text-xs text-zinc-300 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExport()}
            className="h-9 px-4 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{busy ? 'Rendering...' : 'Download'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
