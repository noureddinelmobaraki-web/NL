/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hardware-Adaptive In-Browser Export Modal for NL Vid Edit.
 */

import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Cpu, Download, Loader2, X } from 'lucide-react';
import {
  detectExportHardwareProfile,
  exportProjectInBrowser,
  type ExportProgressInfo,
  type ExportVideoResult,
} from '../browserVideoExporter';
import type { VidProjectState } from '../vidEdit.types';

export interface ExportModalProps {
  project: VidProjectState;
  onClose: () => void;
}

export function ExportModal({ project, onClose }: ExportModalProps) {
  const hw = useMemo(() => detectExportHardwareProfile(), []);
  const [bitrateMbps, setBitrateMbps] = useState<number>(8);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgressInfo | null>(null);
  const [result, setResult] = useState<ExportVideoResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const startExport = async () => {
    setErrorMsg(null);
    setResult(null);
    setIsExporting(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const out = await exportProjectInBrowser({
        project,
        videoBitrateMbps: bitrateMbps,
        onProgress: setProgress,
        signal: controller.signal,
      });
      setResult(out);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('تم إلغاء عملية التصدير.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'تعذّر تصدير الفيديو.');
      }
    } finally {
      setIsExporting(false);
      abortRef.current = null;
    }
  };

  const triggerDownload = () => {
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl bg-[#09090b] border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.95)] p-5 text-white">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Download size={17} />
            <h2 className="text-sm font-semibold">تصدير الفيديو محلياً</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1 rounded text-white/60 hover:text-white hover:bg-white/10"
            aria-label="إغلاق نافذة التصدير"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Hardware Adaptive Summary */}
          <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-white/85">
              <span className="flex items-center gap-1.5 font-medium">
                <Cpu size={14} />
                <span>ملف العتاد المكتشف</span>
              </span>
              <span className="text-white/60">{hw.tierLabel}</span>
            </div>
            <div className="flex items-center justify-between text-white/55 font-mono tabular-nums text-[11px]">
              <span>
                {project.aspectRatio} · {project.fps}fps · {hw.containerLabel}
              </span>
              <span>
                {hw.cpuCores} Threads · WebGL2 {hw.webgl2Supported ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>

          {/* Quality / Bitrate */}
          <div className="space-y-1.5">
            <label className="text-xs text-white/75 block">جودة الترميز (Bitrate)</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { mbps: 6, label: 'متوازن (6M)' },
                { mbps: 10, label: 'عالي (10M)' },
                { mbps: 16, label: 'فائق (16M)' },
              ].map((opt) => (
                <button
                  key={opt.mbps}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setBitrateMbps(opt.mbps)}
                  className={`py-2 px-2 rounded-lg text-xs border transition-colors ${
                    bitrateMbps === opt.mbps
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-[#111113] text-white/75 border-white/10 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Progress */}
          {progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-white/80">
                <span>
                  Frame {progress.frame} / {progress.totalFrames}
                </span>
                <span>
                  {progress.percent}% · {(progress.elapsedMs / 1000).toFixed(1)}s
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-red-300 bg-red-950/40 border border-red-400/20 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          {result && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-[#111113] border border-white/20 px-3 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-white">
                <CheckCircle2 size={15} />
                <span>
                  جاهز ({(result.blob.size / (1024 * 1024)).toFixed(2)} MB · {result.extension.toUpperCase()})
                </span>
              </div>
              <button
                type="button"
                onClick={triggerDownload}
                className="px-3 py-1.5 rounded-md bg-white text-black font-semibold hover:bg-white/90"
              >
                تنزيل الآن
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="px-3.5 py-2 rounded-lg text-xs text-white/75 hover:text-white border border-white/10 bg-[#111113]"
          >
            {isExporting ? 'إلغاء' : 'إغلاق'}
          </button>
          {!result && (
            <button
              type="button"
              disabled={isExporting}
              onClick={startExport}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-white text-black hover:bg-white/90 disabled:opacity-50"
            >
              {isExporting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>جاري التصيير...</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>بدء التصدير</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
