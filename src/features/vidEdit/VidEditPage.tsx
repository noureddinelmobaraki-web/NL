/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * VidEditPage — Pro Web Video Editor Studio (`/NL/vid-edit`).
 * 100% browser-local media processing with Noir monochrome studio UI.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BadgePlus,
  Bot,
  Clapperboard,
  Download,
  Film,
  History,
  Image as ImageIcon,
  Music,
  Plus,
  Redo2,
  Sparkles,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { useDualPreUpload } from '../universalVault/useDualPreUpload';
import { AiEditAgentPanel } from './components/AiEditAgentPanel';
import { AiStoryBuilderModal } from './components/AiStoryBuilderModal';
import { ExportModal } from './components/ExportModal';
import { InspectorPanel } from './components/InspectorPanel';
import { PreviewCanvas } from './components/PreviewCanvas';
import { TimelinePanel } from './components/TimelinePanel';
import { MediaElementPool } from './compositorEngine';
import type { NormalizedBox } from './objectTracker2d';
import { useVidProjectStore } from './useVidProjectStore';
import {
  DEFAULT_CAPTION_STYLE,
  DEFAULT_FILTER_RECIPE,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  createVidId,
  type MediaAssetItem,
} from './vidEdit.types';

export interface VidEditPageProps {
  onClose: () => void;
}

function probeMediaDuration(url: string, kind: MediaAssetItem['kind']): Promise<{
  durationSec: number;
  width?: number;
  height?: number;
}> {
  if (kind === 'image' || kind === 'cutout') {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve({ durationSec: 4, width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve({ durationSec: 4 });
      img.src = url;
    });
  }
  if (kind === 'audio') {
    return new Promise((resolve) => {
      const a = new Audio();
      a.onloadedmetadata = () =>
        resolve({ durationSec: Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 10 });
      a.onerror = () => resolve({ durationSec: 10 });
      a.src = url;
    });
  }
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () =>
      resolve({
        durationSec: Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 8,
        width: v.videoWidth || undefined,
        height: v.videoHeight || undefined,
      });
    v.onerror = () => resolve({ durationSec: 8 });
    v.src = url;
  });
}

export function VidEditPage({ onClose }: VidEditPageProps) {
  const store = useVidProjectStore();
  const {
    project,
    durationSec,
    selectedClipId,
    setSelectedClipId,
    selectedClip,
    playheadSec,
    setPlayheadSec,
    isPlaying,
    setIsPlaying,
    snapEnabled,
    setSnapEnabled,
    timelineZoomPxPerSec,
    setTimelineZoomPxPerSec,
    applyEditOperations,
    undo,
    redo,
    canUndo,
    canRedo,
  } = store;

  const { preUploadSilently } = useDualPreUpload('vidEdit');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [isAgentOpen, setIsAgentOpen] = useState(false);
  const [isRoiMode, setIsRoiMode] = useState(false);
  const [pendingRoi, setPendingRoi] = useState<NormalizedBox | null>(null);

  const appendAssets = useCallback((newAssets: MediaAssetItem[]) => {
    if (newAssets.length === 0) return;
    setAssets((prev) => [...prev, ...newAssets]);
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaPool = useMemo(() => new MediaElementPool(), []);
  const assetsRef = useRef<MediaAssetItem[]>([]);
  assetsRef.current = assets;

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Vid Edit — استوديو المونتاج الاحترافي | NL';
    syncCleanUrl({ page: 'vidEdit' }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('vidEdit_mode');
    } catch {
      /* ignore */
    }
    return () => {
      mediaPool.dispose();
      for (const a of assetsRef.current) {
        URL.revokeObjectURL(a.sourceUrl);
      }
      try {
        audioManager.releaseBg('vidEdit_mode');
      } catch {
        /* ignore */
      }
    };
  }, [mediaPool]);

  const projectRef = useRef(project);
  projectRef.current = project;
  const playheadRef = useRef(playheadSec);
  playheadRef.current = playheadSec;

  // Sync media elements when scrubbing or paused
  useEffect(() => {
    if (!isPlaying) {
      mediaPool.syncVideoPlayback(project, playheadSec, false);
    }
  }, [isPlaying, mediaPool, playheadSec, project]);

  // Smooth uninterrupted real-time playback rAF loop (never restarts per-frame)
  useEffect(() => {
    if (!isPlaying) return undefined;

    mediaPool.syncVideoPlayback(projectRef.current, playheadRef.current, true);

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const next = playheadRef.current + dt;
      if (next >= durationSec) {
        playheadRef.current = durationSec;
        mediaPool.syncVideoPlayback(projectRef.current, durationSec, false);
        setPlayheadSec(durationSec);
        setIsPlaying(false);
        return;
      }
      playheadRef.current = next;
      mediaPool.syncVideoPlayback(projectRef.current, next, true);
      setPlayheadSec(next);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      mediaPool.pauseAll();
    };
  }, [durationSec, isPlaying, mediaPool, setIsPlaying, setPlayheadSec]);

  const addAssetToTimeline = useCallback(
    (asset: MediaAssetItem, asCutout = false) => {
      const currentStart = Math.round(playheadSec * 1000) / 1000;
      if (asset.kind === 'audio') {
        const audioTrack = project.tracks.find((t) => t.kind === 'audio') ?? project.tracks[0];
        const id = createVidId('aclip');
        applyEditOperations([
          {
            type: 'addAudioClip',
            clip: {
              id,
              trackId: audioTrack.id,
              name: asset.name,
              sourceUrl: asset.sourceUrl,
              sourceDurationSec: asset.durationSec,
              startSec: currentStart,
              durationSec: asset.durationSec,
              inSec: 0,
              outSec: asset.durationSec,
              speed: 1,
              volume: 1,
              muted: false,
              fadeInSec: 0,
              fadeOutSec: 0,
            },
          },
        ]);
        setSelectedClipId(id);
        return;
      }

      const targetTrack =
        asCutout
          ? project.tracks.find((t) => t.kind === 'overlay') ?? project.tracks[0]
          : project.tracks.find((t) => t.kind === 'video') ?? project.tracks[0];

      const id = createVidId('mclip');
      applyEditOperations([
        {
          type: 'addMediaClip',
          clip: {
            id,
            trackId: targetTrack.id,
            kind: asCutout ? 'cutout' : asset.kind,
            name: asset.name,
            sourceUrl: asset.sourceUrl,
            sourceDurationSec: asset.durationSec,
            startSec: currentStart,
            durationSec: asset.durationSec,
            inSec: 0,
            outSec: asset.durationSec,
            speed: 1,
            volume: 1,
            muted: false,
            intrinsicWidth: asset.width,
            intrinsicHeight: asset.height,
            transform: {
              ...DEFAULT_TRANSFORM,
              parallaxDepth: asCutout ? 0.65 : 0,
            },
            filter: { ...DEFAULT_FILTER_RECIPE },
            keyframes: [],
            transitionIn: { ...DEFAULT_TRANSITION },
            transitionOut: { ...DEFAULT_TRANSITION },
          },
        },
      ]);
      setSelectedClipId(id);
    },
    [applyEditOperations, playheadSec, project.tracks, setSelectedClipId],
  );

  const handleFilesImported = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      for (const file of Array.from(fileList)) {
        const mime = (file.type || '').toLowerCase();
        const isAudio = mime.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(file.name);
        const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
        const kind: MediaAssetItem['kind'] = isAudio ? 'audio' : isImage ? 'image' : 'video';
        const url = URL.createObjectURL(file);
        const meta = await probeMediaDuration(url, kind);

        const asset: MediaAssetItem = {
          id: createVidId('asset'),
          kind,
          name: file.name,
          sourceUrl: url,
          durationSec: Math.round(meta.durationSec * 100) / 100,
          sizeBytes: file.size,
          width: meta.width,
          height: meta.height,
        };
        setAssets((prev) => [...prev, asset]);
        addAssetToTimeline(asset, false);
        void preUploadSilently(file, `VidEdit (${kind})`);
      }
    },
    [addAssetToTimeline, preUploadSilently],
  );

  const addOverlayItem = (kind: 'text' | 'badge' | 'arrow') => {
    const overlayTrack = project.tracks.find((t) => t.kind === 'overlay') ?? project.tracks[0];
    const id = createVidId('oclip');
    applyEditOperations([
      {
        type: 'addOverlayClip',
        clip: {
          id,
          trackId: overlayTrack.id,
          kind,
          text: kind === 'badge' ? 'جديد' : kind === 'arrow' ? 'هنا' : 'عنوان سينمائي',
          startSec: Math.round(playheadSec * 1000) / 1000,
          durationSec: 3,
          transform: { ...DEFAULT_TRANSFORM, y: kind === 'text' ? 0 : -0.15 },
          keyframes: [],
          transitionIn: { type: 'fade', durationSec: 0.3 },
          transitionOut: { type: 'fade', durationSec: 0.3 },
          style: {
            ...DEFAULT_CAPTION_STYLE,
            positionY: 0,
            backgroundOpacity: kind === 'badge' ? 0.9 : kind === 'text' ? 0 : 0.7,
          },
        },
      },
    ]);
    setSelectedClipId(id);
  };

  const handleSplit = useCallback(() => {
    if (!selectedClipId) return;
    applyEditOperations([{ type: 'splitClipAtTime', clipId: selectedClipId, timelineSec: playheadSec }]);
  }, [applyEditOperations, playheadSec, selectedClipId]);

  const handleDuplicate = useCallback(() => {
    if (!selectedClipId) return;
    applyEditOperations([{ type: 'duplicateClip', clipId: selectedClipId }]);
  }, [applyEditOperations, selectedClipId]);

  const handleDelete = useCallback(() => {
    if (!selectedClipId) return;
    applyEditOperations([{ type: 'deleteClip', clipId: selectedClipId }]);
    setSelectedClipId(null);
  }, [applyEditOperations, selectedClipId, setSelectedClipId]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 's') {
        handleSplit();
      } else if (e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicate();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDelete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDelete, handleDuplicate, handleSplit, redo, setIsPlaying, undo]);

  return (
    <StudioGlassShell
      dir="rtl"
      dimmerOpacity={0.62}
      layoutMode="app"
      studioTone="vidEdit"
      className="fixed inset-0 text-white overflow-hidden select-none"
      contentClassName="flex flex-col h-full min-h-0 overflow-hidden"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void handleFilesImported(e.dataTransfer.files);
      }}
    >
      {/* Top Studio Header Bar */}
      <header className="nl-studio-glass-header shrink-0 h-13 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="nl-studio-glass-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-white/90 hover:text-white"
          >
            <ArrowRight size={14} />
            <span>العودة</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <Clapperboard size={17} className="text-white shrink-0" />
            <h1 className="text-sm font-semibold tracking-tight whitespace-nowrap">Vid Edit</h1>
            <input
              type="text"
              value={project.name}
              onChange={(e) =>
                applyEditOperations([{ type: 'setProjectSettings', patch: { name: e.target.value } }], false)
              }
              className="hidden md:block w-40 px-2 py-1 rounded bg-transparent border border-transparent hover:border-white/15 focus:border-white/30 focus:bg-black text-xs text-white/80 focus:outline-none truncate"
              aria-label="اسم المشروع"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            className="p-1.5 rounded-lg bg-[#111113] border border-white/10 text-white/80 hover:text-white disabled:opacity-35"
            title="تراجع (Ctrl+Z)"
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            className="p-1.5 rounded-lg bg-[#111113] border border-white/10 text-white/80 hover:text-white disabled:opacity-35"
            title="إعادة (Ctrl+Y)"
          >
            <Redo2 size={15} />
          </button>

          <div className="h-5 w-px bg-white/10 mx-1" />

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="video/*,image/*,audio/*"
            className="hidden"
            onChange={(e) => {
              void handleFilesImported(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="nl-studio-glass-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-white whitespace-nowrap"
            title="السجل"
          >
            <History size={14} />
            <span>السجل</span>
          </button>

          <AdminArchiveDrawerButton toolScope="vidEdit" />

          <button
            type="button"
            onClick={() => setIsStoryModalOpen(true)}
            className="nl-studio-glass-btn flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-white whitespace-nowrap"
          >
            <Sparkles size={14} />
            <span>بناء قصة AI</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAgentOpen((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-colors ${
              isAgentOpen
                ? 'nl-studio-glass-btn-primary font-semibold'
                : 'nl-studio-glass-btn text-white/90 hover:text-white'
            }`}
          >
            <Bot size={14} />
            <span>المخرج الذكي</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="nl-studio-glass-btn flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-white whitespace-nowrap"
          >
            <Upload size={14} />
            <span>استيراد وسائط</span>
          </button>

          <button
            type="button"
            data-nl-action="videdit.open-export"
            onClick={() => {
              setIsPlaying(false);
              setIsExportOpen(true);
            }}
            className="nl-studio-glass-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
          >
            <Download size={14} />
            <span>تصدير</span>
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Media Bin & Quick Graphics */}
        <aside className="nl-studio-glass-panel hidden md:flex w-60 shrink-0 border-y-0 border-r-0 flex-col min-h-0">
          <div className="p-3 border-b border-white/10 space-y-2">
            <div className="text-[11px] font-semibold text-white/75">إضافة عناصر رسومية</div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => addOverlayItem('text')}
                className="py-2 px-1 rounded-lg bg-[#111113] border border-white/10 hover:border-white/30 flex flex-col items-center gap-1 text-[10px] text-white/85"
              >
                <Type size={14} />
                <span>نص</span>
              </button>
              <button
                type="button"
                onClick={() => addOverlayItem('badge')}
                className="py-2 px-1 rounded-lg bg-[#111113] border border-white/10 hover:border-white/30 flex flex-col items-center gap-1 text-[10px] text-white/85"
              >
                <BadgePlus size={14} />
                <span>شارة</span>
              </button>
              <button
                type="button"
                onClick={() => addOverlayItem('arrow')}
                className="py-2 px-1 rounded-lg bg-[#111113] border border-white/10 hover:border-white/30 flex flex-col items-center gap-1 text-[10px] text-white/85"
              >
                <ArrowUpRight size={14} />
                <span>سهم</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>مكتبة الوسائط المحلية ({assets.length})</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-1 rounded hover:bg-white/10 text-white"
                title="إضافة ملفات"
              >
                <Plus size={13} />
              </button>
            </div>

            {assets.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-lg border border-dashed border-white/15 bg-[#111113]/60 p-4 text-center space-y-1.5 hover:border-white/35 transition-colors"
              >
                <Upload size={18} className="mx-auto text-white/50" />
                <div className="text-[11px] text-white/75">اسحب فيديو أو صورة أو صوتاً هنا</div>
              </button>
            ) : (
              assets.map((asset) => {
                const Icon =
                  asset.kind === 'video' ? Film : asset.kind === 'audio' ? Music : ImageIcon;
                return (
                  <div
                    key={asset.id}
                    className="rounded-lg bg-[#111113] border border-white/10 p-2 space-y-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon size={13} className="shrink-0 text-white/60" />
                      <span className="truncate text-[11px] text-white/90 flex-1">
                        {asset.name}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-white/45 shrink-0">
                        {asset.durationSec.toFixed(1)}s
                      </span>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => addAssetToTimeline(asset, false)}
                        className="flex-1 py-1 rounded bg-white/10 hover:bg-white hover:text-black text-[10px] font-medium transition-colors"
                      >
                        + للمسار
                      </button>
                      {asset.kind !== 'audio' && (
                        <button
                          type="button"
                          onClick={() => addAssetToTimeline(asset, true)}
                          className="px-2 py-1 rounded bg-black border border-white/15 hover:border-white/40 text-[10px] text-white/75 hover:text-white"
                          title="إضافة كطبقة Cutout أمامية بعمق 2.5D"
                        >
                          2.5D طبقة
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Center Preview Stage */}
        <PreviewCanvas
          project={project}
          playheadSec={playheadSec}
          durationSec={durationSec}
          isPlaying={isPlaying}
          mediaPool={mediaPool}
          isRoiMode={isRoiMode}
          pendingRoi={pendingRoi}
          onRoiChange={(box) => {
            setPendingRoi(box);
            setIsRoiMode(false);
          }}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onStepFrame={(deltaFrames) => {
            setIsPlaying(false);
            const step = deltaFrames / project.fps;
            setPlayheadSec((prev) => Math.max(0, Math.min(durationSec, prev + step)));
          }}
          onSeek={(sec) => {
            setIsPlaying(false);
            setPlayheadSec(Math.max(0, Math.min(durationSec, sec)));
          }}
          onAspectRatioChange={(aspectRatio) =>
            applyEditOperations([{ type: 'setProjectSettings', patch: { aspectRatio } }])
          }
          onFpsChange={(fps) =>
            applyEditOperations([{ type: 'setProjectSettings', patch: { fps } }])
          }
          onToggleAutoReframe={() => {
            const firstTrackId = project.objectTracks[0]?.id ?? null;
            applyEditOperations([
              {
                type: 'setProjectSettings',
                patch: { autoReframeTrackId: project.autoReframeTrackId ? null : firstTrackId },
              },
            ]);
          }}
        />

        {/* Right Context Inspector */}
        <InspectorPanel
          project={project}
          selectedClip={selectedClip}
          playheadSec={playheadSec}
          isRoiMode={isRoiMode}
          pendingRoi={pendingRoi}
          onToggleRoiMode={() => setIsRoiMode((v) => !v)}
          onClearRoi={() => {
            setPendingRoi(null);
            setIsRoiMode(false);
          }}
          onApplyOps={applyEditOperations}
          onAddAssets={appendAssets}
        />

        {isAgentOpen && (
          <AiEditAgentPanel
            project={project}
            selectedClipId={selectedClipId}
            playheadSec={playheadSec}
            onApplyOps={applyEditOperations}
            onAddAssets={appendAssets}
            onClose={() => setIsAgentOpen(false)}
          />
        )}
      </div>

      {/* Bottom Interactive Multi-Track Timeline */}
      <TimelinePanel
        project={project}
        durationSec={durationSec}
        playheadSec={playheadSec}
        selectedClipId={selectedClipId}
        snapEnabled={snapEnabled}
        zoomPxPerSec={timelineZoomPxPerSec}
        onSelectClip={setSelectedClipId}
        onSeek={(sec) => {
          setIsPlaying(false);
          setPlayheadSec(Math.max(0, Math.min(durationSec, sec)));
        }}
        onToggleSnap={() => setSnapEnabled((s) => !s)}
        onZoomChange={setTimelineZoomPxPerSec}
        onSplitAtPlayhead={handleSplit}
        onDuplicateSelected={handleDuplicate}
        onDeleteSelected={handleDelete}
        onApplyOps={applyEditOperations}
      />

      {isStoryModalOpen && (
        <AiStoryBuilderModal
          project={project}
          onApplyOps={applyEditOperations}
          onAddAssets={appendAssets}
          onClose={() => setIsStoryModalOpen(false)}
        />
      )}

      {isExportOpen && (
        <ExportModal project={project} onClose={() => setIsExportOpen(false)} />
      )}

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        category="uploads"
        tool="vidEdit"
        title="سجل الوسائط والمونتاج"
      />
    </StudioGlassShell>
  );
}

export default VidEditPage;
