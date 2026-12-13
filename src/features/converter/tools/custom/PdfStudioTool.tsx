import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  DownloadSimple,
  FilePdf,
  Image as ImageIcon,
  Play,
  Plus,
  Trash,
} from '@phosphor-icons/react';
import { SegmentedLedMeter } from '../../components/CassetteHardwareMotifs';
import type { CustomToolPanelProps, PdfStudioSubMode } from '../toolTypes';
import {
  extractOrSplitPdf,
  imagesToPdf,
  inspectPdfBytes,
  mergePdfFiles,
  rotatePdfPages,
  updateOrStripPdfMetadata,
  watermarkPdf,
  type PdfInspectionInfo,
  type PdfOutputArtifact,
} from '../engines/pdfEngine';

interface QueuedPdfFile {
  id: string;
  file: File;
  bytes: Uint8Array;
  info?: PdfInspectionInfo;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function convertCanvasImageToPng(file: File): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const lower = file.type.toLowerCase();
  if (lower === 'image/png' || lower === 'image/jpeg' || lower === 'image/jpg') {
    const buf = await file.arrayBuffer();
    return { bytes: new Uint8Array(buf), mimeType: lower === 'image/png' ? 'image/png' : 'image/jpeg' };
  }
  // Convert WebP / BMP / GIF into PNG locally via canvas
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to decode image ${file.name}`));
      el.src = bitmapUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode PNG.'));
      }, 'image/png');
    });
    return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), mimeType: 'image/png' };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

const PdfStudioTool: React.FC<CustomToolPanelProps> = ({
  initialFiles,
  initialPdfAction,
  onResultReady,
}) => {
  const [subMode, setSubMode] = useState<PdfStudioSubMode>(
    initialPdfAction?.subMode ?? 'merge'
  );
  const [files, setFiles] = useState<QueuedPdfFile[]>([]);
  const [pageRange, setPageRange] = useState<string>(initialPdfAction?.pageRange ?? '1-3');
  const [splitToZip, setSplitToZip] = useState<boolean>(false);
  const [rotateDeg, setRotateDeg] = useState<90 | 180 | 270>(initialPdfAction?.degrees ?? 90);
  const [watermarkText, setWatermarkText] = useState<string>(
    initialPdfAction?.watermarkText ?? 'CONFIDENTIAL'
  );
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(
    initialPdfAction?.opacity ?? 0.25
  );
  const [metaTitle, setMetaTitle] = useState<string>(initialPdfAction?.title ?? '');
  const [metaAuthor, setMetaAuthor] = useState<string>(initialPdfAction?.author ?? '');
  const [stripMeta, setStripMeta] = useState<boolean>(Boolean(initialPdfAction?.stripMetadata));
  const [imagePageSize, setImagePageSize] = useState<'auto' | 'a4' | 'letter'>(
    initialPdfAction?.pageSize ?? 'a4'
  );

  const [busy, setBusy] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [artifact, setArtifact] = useState<PdfOutputArtifact | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoRanRef = useRef<boolean>(false);

  const ingestFiles = useCallback(async (incoming: File[]) => {
    if (!incoming.length) return;
    setError(null);
    const loaded: QueuedPdfFile[] = [];
    for (const file of incoming) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let info: PdfInspectionInfo | undefined;
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
        try {
          info = await inspectPdfBytes(bytes);
        } catch {
          info = undefined;
        }
      }
      loaded.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        bytes,
        info,
      });
    }
    setFiles((prev) => [...prev, ...loaded]);
    if (loaded[0]?.info) {
      setMetaTitle((prev) => prev || loaded[0].info?.title || '');
      setMetaAuthor((prev) => prev || loaded[0].info?.author || '');
    }
  }, []);

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      void ingestFiles(initialFiles);
    }
  }, [initialFiles, ingestFiles]);

  useEffect(() => {
    if (!initialPdfAction) return;
    setSubMode(initialPdfAction.subMode);
    if (initialPdfAction.pageRange !== undefined) setPageRange(initialPdfAction.pageRange);
    if (initialPdfAction.degrees !== undefined) setRotateDeg(initialPdfAction.degrees);
    if (initialPdfAction.watermarkText !== undefined) {
      setWatermarkText(initialPdfAction.watermarkText);
    }
    if (initialPdfAction.opacity !== undefined) setWatermarkOpacity(initialPdfAction.opacity);
    if (initialPdfAction.title !== undefined) setMetaTitle(initialPdfAction.title);
    if (initialPdfAction.author !== undefined) setMetaAuthor(initialPdfAction.author);
    if (initialPdfAction.stripMetadata !== undefined) {
      setStripMeta(initialPdfAction.stripMetadata);
    }
    if (initialPdfAction.pageSize !== undefined) setImagePageSize(initialPdfAction.pageSize);
    autoRanRef.current = false;
  }, [initialPdfAction]);

  const moveItem = (idx: number, delta: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const target = idx + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleRun = useCallback(async () => {
    if (files.length === 0) {
      setError('Load at least one file into the PDF cassette bay first.');
      return;
    }
    setBusy(true);
    setProgress(8);
    setError(null);
    setArtifact(null);

    try {
      let result: PdfOutputArtifact;
      if (subMode === 'merge') {
        result = await mergePdfFiles(
          files.map((f) => ({ name: f.file.name, bytes: f.bytes })),
          setProgress
        );
      } else if (subMode === 'split') {
        result = await extractOrSplitPdf(
          { name: files[0].file.name, bytes: files[0].bytes },
          { pageRange, splitEachPageToZip: splitToZip },
          setProgress
        );
      } else if (subMode === 'rotate') {
        result = await rotatePdfPages(
          { name: files[0].file.name, bytes: files[0].bytes },
          { degrees: rotateDeg, pageRange: pageRange || 'all' },
          setProgress
        );
      } else if (subMode === 'watermark') {
        const primary = { name: files[0].file.name, bytes: files[0].bytes };
        if (stripMeta || (!watermarkText.trim() && (metaTitle || metaAuthor))) {
          result = await updateOrStripPdfMetadata(
            primary,
            {
              stripAll: stripMeta,
              title: metaTitle,
              author: metaAuthor,
            },
            setProgress
          );
        } else {
          const stamped = await watermarkPdf(
            primary,
            { text: watermarkText, opacity: watermarkOpacity, pageRange: 'all' },
            (p) => setProgress(Math.round(p * 0.7))
          );
          if (metaTitle.trim() || metaAuthor.trim()) {
            result = await updateOrStripPdfMetadata(
              { name: stamped.fileName, bytes: stamped.bytes },
              { title: metaTitle, author: metaAuthor },
              (p) => setProgress(70 + Math.round(p * 0.3))
            );
          } else {
            result = stamped;
            setProgress(100);
          }
        }
      } else {
        const convertedImages = [];
        for (const item of files) {
          const encoded = await convertCanvasImageToPng(item.file);
          convertedImages.push({
            name: item.file.name,
            bytes: encoded.bytes,
            mimeType: encoded.mimeType,
          });
        }
        result = await imagesToPdf(convertedImages, { pageSize: imagePageSize }, setProgress);
      }

      setArtifact(result);
      onResultReady?.(
        `PDF Studio (${subMode}) ready: ${result.fileName} (${result.pageCount} pages, ${formatBytes(result.outputBytes)})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF operation failed.');
    } finally {
      setBusy(false);
    }
  }, [
    files,
    subMode,
    pageRange,
    splitToZip,
    rotateDeg,
    stripMeta,
    watermarkText,
    watermarkOpacity,
    metaTitle,
    metaAuthor,
    imagePageSize,
    onResultReady,
  ]);

  useEffect(() => {
    if (initialPdfAction?.autoStart && files.length > 0 && !autoRanRef.current && !busy) {
      autoRanRef.current = true;
      void handleRun();
    }
  }, [initialPdfAction, files.length, busy, handleRun]);

  const handleDownload = () => {
    if (!artifact) return;
    const blob = new Blob([new Uint8Array(artifact.bytes)], { type: artifact.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = artifact.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: PdfStudioSubMode; label: string }> = [
    { id: 'merge', label: 'MERGE' },
    { id: 'split', label: 'SPLIT / EXTRACT' },
    { id: 'rotate', label: 'ROTATE' },
    { id: 'watermark', label: 'WATERMARK & META' },
    { id: 'images-to-pdf', label: 'IMAGES TO PDF' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div className="cf-segmented">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`cf-keycap cf-keycap--sm ${subMode === tab.id ? 'is-active' : ''}`}
            onClick={() => {
              setSubMode(tab.id);
              setArtifact(null);
              setError(null);
            }}
          >
            {tab.id === 'images-to-pdf' ? (
              <ImageIcon size={14} weight="duotone" />
            ) : (
              <FilePdf size={14} weight="duotone" />
            )}
            {tab.label}
          </button>
        ))}
      </div>

      {/* File Loader Bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={subMode === 'images-to-pdf' ? 'image/*' : '.pdf,application/pdf'}
          style={{ display: 'none' }}
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            void ingestFiles(list);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="cf-keycap cf-keycap--sm"
          onClick={() => fileInputRef.current?.click()}
        >
          <Plus size={14} weight="bold" />
          {subMode === 'images-to-pdf' ? 'ADD IMAGES' : 'ADD PDF FILES'}
        </button>
        {files.length > 0 && (
          <button
            type="button"
            className="cf-keycap cf-keycap--sm"
            onClick={() => {
              setFiles([]);
              setArtifact(null);
              setProgress(0);
            }}
          >
            <Trash size={14} weight="bold" />
            CLEAR BAY ({files.length})
          </button>
        )}
        <span className="cf-mono-label">100% LOCAL BROWSER ENGINE (PDF-LIB) · ZERO UPLOAD</span>
      </div>

      {/* Loaded Files Queue */}
      {files.length > 0 ? (
        <div className="cf-queue-list">
          {files.map((item, idx) => (
            <div key={item.id} className="cf-queue-item">
              <div className="cf-queue-meta">
                <span className="cf-spec-tag">#{idx + 1}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="cf-queue-name">{item.file.name}</div>
                  <div className="cf-queue-sub">
                    {formatBytes(item.bytes.byteLength)}
                    {item.info ? ` · ${item.info.pageCount} page(s)` : ''}
                    {item.info?.title ? ` · "${item.info.title}"` : ''}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  aria-label="Move up"
                >
                  <ArrowUp size={13} weight="bold" />
                </button>
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  disabled={idx === files.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  aria-label="Move down"
                >
                  <ArrowDown size={13} weight="bold" />
                </button>
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  onClick={() => setFiles((prev) => prev.filter((f) => f.id !== item.id))}
                  aria-label="Remove file"
                >
                  <Trash size={13} weight="bold" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="cf-banner">
          <span>
            Drop or add {subMode === 'images-to-pdf' ? 'PNG/JPG/WebP images' : 'PDF files'} to start
            processing locally.
          </span>
        </div>
      )}

      {/* Mode-Specific Controls */}
      {subMode === 'split' && (
        <div className="cf-split-grid">
          <div>
            <label className="cf-mono-label" htmlFor="cf-pdf-range">
              PAGE RANGE (E.G. 1-3, 5 OR ALL)
            </label>
            <input
              id="cf-pdf-range"
              className="cf-input"
              style={{ marginTop: '4px' }}
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={splitToZip}
                onChange={(e) => setSplitToZip(e.target.checked)}
              />
              <span className="cf-mono-label">EXPORT EACH PAGE AS SEPARATE PDF INSIDE ZIP</span>
            </label>
          </div>
        </div>
      )}

      {subMode === 'rotate' && (
        <div className="cf-split-grid">
          <div>
            <label className="cf-mono-label" htmlFor="cf-pdf-deg">
              ROTATION ANGLE (CLOCKWISE)
            </label>
            <select
              id="cf-pdf-deg"
              className="cf-select"
              style={{ marginTop: '4px' }}
              value={rotateDeg}
              onChange={(e) => setRotateDeg(Number(e.target.value) as 90 | 180 | 270)}
            >
              <option value={90}>90 deg Clockwise</option>
              <option value={180}>180 deg Flip</option>
              <option value={270}>270 deg (90 deg CCW)</option>
            </select>
          </div>
          <div>
            <label className="cf-mono-label" htmlFor="cf-pdf-rot-range">
              TARGET PAGES (ALL OR 1-2, 4)
            </label>
            <input
              id="cf-pdf-rot-range"
              className="cf-input"
              style={{ marginTop: '4px' }}
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
              placeholder="all"
            />
          </div>
        </div>
      )}

      {subMode === 'watermark' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="cf-split-grid">
            <div>
              <label className="cf-mono-label" htmlFor="cf-pdf-wm">
                DIAGONAL WATERMARK TEXT
              </label>
              <input
                id="cf-pdf-wm"
                className="cf-input"
                style={{ marginTop: '4px' }}
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                disabled={stripMeta}
              />
            </div>
            <div>
              <label className="cf-mono-label" htmlFor="cf-pdf-op">
                OPACITY ({Math.round(watermarkOpacity * 100)}%)
              </label>
              <input
                id="cf-pdf-op"
                type="range"
                min={0.08}
                max={0.75}
                step={0.05}
                value={watermarkOpacity}
                onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                disabled={stripMeta}
                style={{ width: '100%', marginTop: '12px' }}
              />
            </div>
          </div>

          <div className="cf-split-grid">
            <div>
              <label className="cf-mono-label" htmlFor="cf-pdf-title">
                METADATA TITLE
              </label>
              <input
                id="cf-pdf-title"
                className="cf-input"
                style={{ marginTop: '4px' }}
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                disabled={stripMeta}
              />
            </div>
            <div>
              <label className="cf-mono-label" htmlFor="cf-pdf-author">
                METADATA AUTHOR
              </label>
              <input
                id="cf-pdf-author"
                className="cf-input"
                style={{ marginTop: '4px' }}
                value={metaAuthor}
                onChange={(e) => setMetaAuthor(e.target.value)}
                disabled={stripMeta}
              />
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={stripMeta}
              onChange={(e) => setStripMeta(e.target.checked)}
            />
            <span className="cf-mono-label">STRIP ALL IDENTIFYING PDF METADATA (PRIVACY CLEAN)</span>
          </label>
        </div>
      )}

      {subMode === 'images-to-pdf' && (
        <div>
          <label className="cf-mono-label" htmlFor="cf-pdf-pagesize">
            PAGE DIMENSIONS
          </label>
          <select
            id="cf-pdf-pagesize"
            className="cf-select"
            style={{ marginTop: '4px', maxWidth: '280px' }}
            value={imagePageSize}
            onChange={(e) => setImagePageSize(e.target.value as 'auto' | 'a4' | 'letter')}
          >
            <option value="a4">A4 Fit with Margins</option>
            <option value="letter">US Letter Fit with Margins</option>
            <option value="auto">Native Image Size (Auto)</option>
          </select>
        </div>
      )}

      {/* Action Row */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <button
          type="button"
          className="cf-keycap cf-keycap--orange"
          disabled={busy || files.length === 0}
          onClick={() => void handleRun()}
        >
          <Play size={15} weight="fill" />
          {busy ? 'PROCESSING PDF...' : `RUN ${subMode.toUpperCase()}`}
        </button>

        {artifact && (
          <button type="button" className="cf-keycap cf-keycap--dark" onClick={handleDownload}>
            <DownloadSimple size={15} weight="bold" />
            DOWNLOAD {artifact.fileName}
          </button>
        )}
      </div>

      {(busy || progress > 0) && (
        <SegmentedLedMeter percent={progress} label="PDF ENGINE TELEMETRY" />
      )}

      {error && <div className="cf-banner cf-banner--error">{error}</div>}

      {artifact && (
        <div className="cf-readout">
          <span>
            INPUT {formatBytes(artifact.inputBytes)} -&gt; OUTPUT {formatBytes(artifact.outputBytes)}
          </span>
          <span>
            {artifact.pageCount} PAGE(S) · READY FOR DOWNLOAD
          </span>
        </div>
      )}
    </div>
  );
};

export default PdfStudioTool;
