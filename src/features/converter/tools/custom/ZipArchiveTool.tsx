import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DownloadSimple,
  FileArchive,
  MagnifyingGlass,
  Play,
  Plus,
  Trash,
} from '@phosphor-icons/react';
import { SegmentedLedMeter } from '../../components/CassetteHardwareMotifs';
import type { CustomToolPanelProps } from '../toolTypes';

interface ZipEntrySummary {
  path: string;
  dir: boolean;
  size: number;
  date: string;
}

const PREVIEW_MAX_BYTES = 200 * 1024;
const TEXT_EXT_RE = /\.(txt|md|json|yaml|yml|xml|csv|tsv|js|ts|tsx|jsx|css|html|svg|sql|log|env|ini|toml|sh)$/i;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const ZipArchiveTool: React.FC<CustomToolPanelProps> = ({
  initialFiles,
  initialZipAction,
  onResultReady,
}) => {
  const [subMode, setSubMode] = useState<'inspect' | 'create'>(
    initialZipAction?.subMode ?? 'inspect'
  );
  const [archiveFile, setArchiveFile] = useState<File | null>(null);
  const [entries, setEntries] = useState<ZipEntrySummary[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string>('');

  const [packFiles, setPackFiles] = useState<File[]>([]);
  const [archiveName, setArchiveName] = useState<string>(
    initialZipAction?.archiveName ?? 'nl-archive.zip'
  );
  const [compressionLevel, setCompressionLevel] = useState<1 | 6 | 9>(
    initialZipAction?.compressionLevel ?? 6
  );

  const [busy, setBusy] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [createdZip, setCreatedZip] = useState<{ blob: Blob; name: string; inputBytes: number } | null>(null);

  const zipInstanceRef = useRef<import('jszip') | null>(null);
  const inspectInputRef = useRef<HTMLInputElement | null>(null);
  const createInputRef = useRef<HTMLInputElement | null>(null);
  const autoRanRef = useRef<boolean>(false);

  const inspectArchive = useCallback(async (file: File) => {
    setBusy(true);
    setError(null);
    setPreviewPath(null);
    setPreviewText('');
    setProgress(25);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      zipInstanceRef.current = zip;
      setArchiveFile(file);

      const list: ZipEntrySummary[] = [];
      zip.forEach((relativePath, entry) => {
        const rawData = entry as unknown as { _data?: { uncompressedSize?: number } };
        list.push({
          path: relativePath,
          dir: entry.dir,
          size: rawData._data?.uncompressedSize ?? 0,
          date: entry.date ? entry.date.toISOString().slice(0, 19).replace('T', ' ') : '',
        });
      });

      list.sort((a, b) => a.path.localeCompare(b.path));
      setEntries(list);
      setProgress(100);
      onResultReady?.(`Inspected ${file.name}: ${list.length} entries`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read ZIP archive.');
      setEntries([]);
    } finally {
      setBusy(false);
    }
  }, [onResultReady]);

  const handleCreateZip = useCallback(async () => {
    if (packFiles.length === 0) {
      setError('Add at least one file to package into a ZIP archive.');
      return;
    }
    setBusy(true);
    setError(null);
    setProgress(10);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      let inputBytes = 0;
      for (const file of packFiles) {
        inputBytes += file.size;
        zip.file(file.name, await file.arrayBuffer());
      }
      const blob = await zip.generateAsync(
        {
          type: 'blob',
          compression: 'DEFLATE',
          compressionOptions: { level: compressionLevel },
        },
        (meta) => setProgress(Math.round(meta.percent))
      );
      const finalName = archiveName.endsWith('.zip') ? archiveName : `${archiveName}.zip`;
      setCreatedZip({ blob, name: finalName, inputBytes });
      setProgress(100);
      onResultReady?.(`Created ${finalName} (${formatBytes(blob.size)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP packaging failed.');
    } finally {
      setBusy(false);
    }
  }, [packFiles, compressionLevel, archiveName, onResultReady]);

  useEffect(() => {
    if (!initialFiles || initialFiles.length === 0) return;
    const firstZip = initialFiles.find(
      (f) => /\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed'
    );
    if (firstZip && initialZipAction?.subMode !== 'create') {
      setSubMode('inspect');
      void inspectArchive(firstZip);
    } else {
      setSubMode('create');
      setPackFiles(initialFiles);
    }
  }, [initialFiles, initialZipAction?.subMode, inspectArchive]);

  useEffect(() => {
    if (!initialZipAction) return;
    setSubMode(initialZipAction.subMode);
    if (initialZipAction.compressionLevel) setCompressionLevel(initialZipAction.compressionLevel);
    if (initialZipAction.archiveName) setArchiveName(initialZipAction.archiveName);
    autoRanRef.current = false;
  }, [initialZipAction]);

  useEffect(() => {
    if (
      initialZipAction?.autoStart &&
      subMode === 'create' &&
      packFiles.length > 0 &&
      !autoRanRef.current &&
      !busy
    ) {
      autoRanRef.current = true;
      void handleCreateZip();
    }
  }, [initialZipAction, subMode, packFiles.length, busy, handleCreateZip]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.path.toLowerCase().includes(q));
  }, [entries, searchQuery]);

  const handleExtractEntry = async (entryPath: string) => {
    const zip = zipInstanceRef.current;
    if (!zip) return;
    const fileObj = zip.file(entryPath);
    if (!fileObj) return;
    const blob = await fileObj.async('blob');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = entryPath.split('/').pop() || 'extracted-file';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePreviewEntry = async (entry: ZipEntrySummary) => {
    const zip = zipInstanceRef.current;
    if (!zip || entry.dir) return;
    const fileObj = zip.file(entry.path);
    if (!fileObj) return;
    const bytes = await fileObj.async('uint8array');
    if (bytes.byteLength > PREVIEW_MAX_BYTES) {
      setPreviewPath(entry.path);
      setPreviewText(`File exceeds 200 KB preview cap (${formatBytes(bytes.byteLength)}). Use Extract to download.`);
      return;
    }
    setPreviewPath(entry.path);
    setPreviewText(new TextDecoder('utf-8', { fatal: false }).decode(bytes));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div className="cf-segmented">
        <button
          type="button"
          className={`cf-keycap cf-keycap--sm ${subMode === 'inspect' ? 'is-active' : ''}`}
          onClick={() => setSubMode('inspect')}
        >
          <FileArchive size={14} weight="duotone" />
          INSPECT ARCHIVE
        </button>
        <button
          type="button"
          className={`cf-keycap cf-keycap--sm ${subMode === 'create' ? 'is-active' : ''}`}
          onClick={() => setSubMode('create')}
        >
          <Plus size={14} weight="bold" />
          CREATE ZIP
        </button>
      </div>

      {subMode === 'inspect' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <input
              ref={inspectInputRef}
              type="file"
              accept=".zip,application/zip"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void inspectArchive(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="cf-keycap cf-keycap--orange cf-keycap--sm"
              onClick={() => inspectInputRef.current?.click()}
            >
              <FileArchive size={14} weight="bold" />
              LOAD .ZIP ARCHIVE
            </button>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <input
                className="cf-input"
                placeholder="Filter entries by path..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {archiveFile && (
            <div className="cf-readout">
              <span>ARCHIVE: {archiveFile.name}</span>
              <span>
                {entries.length} ENTRIES · {formatBytes(archiveFile.size)}
              </span>
            </div>
          )}

          {filteredEntries.length > 0 ? (
            <div className="cf-queue-list" style={{ maxHeight: '280px', overflowY: 'auto' }}>
              {filteredEntries.map((entry) => (
                <div key={entry.path} className="cf-queue-item">
                  <div className="cf-queue-meta">
                    <span className="cf-spec-tag">{entry.dir ? 'DIR' : 'FILE'}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="cf-queue-name">{entry.path}</div>
                      <div className="cf-queue-sub">
                        {entry.dir ? 'Folder' : formatBytes(entry.size)}
                        {entry.date ? ` · ${entry.date}` : ''}
                      </div>
                    </div>
                  </div>
                  {!entry.dir && (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {TEXT_EXT_RE.test(entry.path) && (
                        <button
                          type="button"
                          className="cf-keycap cf-keycap--sm"
                          onClick={() => void handlePreviewEntry(entry)}
                        >
                          <MagnifyingGlass size={13} weight="bold" />
                          PREVIEW
                        </button>
                      )}
                      <button
                        type="button"
                        className="cf-keycap cf-keycap--sm"
                        onClick={() => void handleExtractEntry(entry.path)}
                      >
                        <DownloadSimple size={13} weight="bold" />
                        EXTRACT
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="cf-banner">
              <span>Load a .zip archive to browse files, preview text, and extract locally.</span>
            </div>
          )}

          {previewPath && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span className="cf-mono-label">PREVIEW: {previewPath}</span>
              <textarea className="cf-textarea" readOnly value={previewText} style={{ minHeight: '160px' }} />
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <input
              ref={createInputRef}
              type="file"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => {
                const list = e.target.files ? Array.from(e.target.files) : [];
                setPackFiles((prev) => [...prev, ...list]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="cf-keycap cf-keycap--sm"
              onClick={() => createInputRef.current?.click()}
            >
              <Plus size={14} weight="bold" />
              ADD FILES TO PACK
            </button>
            {packFiles.length > 0 && (
              <button
                type="button"
                className="cf-keycap cf-keycap--sm"
                onClick={() => {
                  setPackFiles([]);
                  setCreatedZip(null);
                }}
              >
                <Trash size={14} weight="bold" />
                CLEAR ({packFiles.length})
              </button>
            )}
          </div>

          <div className="cf-split-grid">
            <div>
              <label className="cf-mono-label" htmlFor="cf-zip-name">
                ARCHIVE FILENAME
              </label>
              <input
                id="cf-zip-name"
                className="cf-input"
                style={{ marginTop: '4px' }}
                value={archiveName}
                onChange={(e) => setArchiveName(e.target.value)}
              />
            </div>
            <div>
              <label className="cf-mono-label" htmlFor="cf-zip-level">
                DEFLATE COMPRESSION LEVEL
              </label>
              <select
                id="cf-zip-level"
                className="cf-select"
                style={{ marginTop: '4px' }}
                value={compressionLevel}
                onChange={(e) => setCompressionLevel(Number(e.target.value) as 1 | 6 | 9)}
              >
                <option value={1}>Fast (Level 1)</option>
                <option value={6}>Balanced (Level 6)</option>
                <option value={9}>Maximum (Level 9)</option>
              </select>
            </div>
          </div>

          {packFiles.length > 0 && (
            <div className="cf-queue-list">
              {packFiles.map((file, idx) => (
                <div key={`${file.name}-${idx}`} className="cf-queue-item">
                  <div className="cf-queue-meta">
                    <span className="cf-spec-tag">#{idx + 1}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="cf-queue-name">{file.name}</div>
                      <div className="cf-queue-sub">{formatBytes(file.size)}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--sm"
                    onClick={() => setPackFiles((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove file"
                  >
                    <Trash size={13} weight="bold" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <button
              type="button"
              className="cf-keycap cf-keycap--orange"
              disabled={busy || packFiles.length === 0}
              onClick={() => void handleCreateZip()}
            >
              <Play size={15} weight="fill" />
              {busy ? 'PACKAGING ZIP...' : 'BUILD ZIP ARCHIVE'}
            </button>

            {createdZip && (
              <button
                type="button"
                className="cf-keycap cf-keycap--dark"
                onClick={() => {
                  const url = URL.createObjectURL(createdZip.blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = createdZip.name;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <DownloadSimple size={15} weight="bold" />
                DOWNLOAD {createdZip.name}
              </button>
            )}
          </div>

          {createdZip && (
            <div className="cf-readout">
              <span>
                INPUT {formatBytes(createdZip.inputBytes)} -&gt; ZIP {formatBytes(createdZip.blob.size)}
              </span>
              <span>LEVEL {compressionLevel} DEFLATE</span>
            </div>
          )}
        </div>
      )}

      {(busy || progress > 0) && (
        <SegmentedLedMeter percent={progress} label="ZIP ARCHIVE ENGINE" />
      )}

      {error && <div className="cf-banner cf-banner--error">{error}</div>}
    </div>
  );
};

export default ZipArchiveTool;
