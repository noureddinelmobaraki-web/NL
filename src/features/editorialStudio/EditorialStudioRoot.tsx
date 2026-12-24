import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Film, FileText, Image as ImageIcon, Type } from 'lucide-react';
import '@fontsource/bangers/400.css';
import '@fontsource/patrick-hand/400.css';
import '@fontsource/share-tech-mono/400.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import type {
  BeatFxConfig,
  CoverConfig,
  ExportConfig,
  FadeConfig,
  LineMode,
  LiquidGlassConfig,
  Optical35mmConfig,
  StyleId,
  TimedLine,
  TypographyConfig,
} from './types/editorial.types';
import { ensureDefaultStyleRegistered, ensureStyleLoaded } from './styles/registerAllStyles';
import { disposeAllStyleCaches } from './styles/styleRegistry';
import { renderStudioFrame } from './engine/frameOrchestrator';
import { useHardwareProfile } from './hooks/useHardwareProfile';
import { usePlaybackEngine } from './hooks/usePlaybackEngine';
import { useRenderController } from './hooks/useRenderController';
import { useStudioConfig } from './hooks/useStudioConfig';
import {
  ensureEditorialStyleFontsLoaded,
  fetchStudioAssetsManifest,
  loadCorsImage,
  loadCoverMediaFromFile,
  loadCustomFontFromFile,
  loadCustomFontFromUrl,
  PROCEDURAL_COVER_FRAMES,
  type ManifestFontAsset,
  type ManifestFrameAsset,
  type ManifestOverlayAsset,
} from './utils/assetLoader';
import {
  computeSmartFadeDurations,
  DEMO_WORD_JSON,
  parseSubtitleInput,
  serializeToTimedJson,
} from './utils/subtitleParser';
import { StudioHeader } from './components/StudioHeader';
import { LivePreviewCanvas } from './components/LivePreviewCanvas';
import { StyleModeSelector } from './components/StyleModeSelector';
import { CoverAndBackgroundPanel } from './components/CoverAndBackgroundPanel';
import { LyricsAndAudioPanel } from './components/LyricsAndAudioPanel';
import { TypographyAndOpticalPanel } from './components/TypographyAndOpticalPanel';
import { RenderExportPanel } from './components/RenderExportPanel';
import { ColorStudioModal } from './components/ColorStudioModal';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { isAdmin } from '../../config/admin';

export interface EditorialStudioHandoffProps {
  initialTimedJson?: string;
  initialAudioFile?: File | null;
  initialCoverFile?: File | null;
  initialSongTitle?: string;
  handoffVersion?: number;
  isVisible?: boolean;
  onBackToAlignment?: () => void;
}

type InspectorTabId = 'cover' | 'lyrics' | 'typography' | 'export';

const INSPECTOR_TABS: ReadonlyArray<{
  id: InspectorTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'cover', label: 'الغلاف والخلفية', icon: ImageIcon },
  { id: 'lyrics', label: 'الكلمات والصوت', icon: FileText },
  { id: 'typography', label: 'الخط والعدسة', icon: Type },
  { id: 'export', label: 'التصدير والرندرة', icon: Film },
];

export const EditorialStudioRoot: React.FC<EditorialStudioHandoffProps> = ({
  initialTimedJson,
  initialAudioFile,
  initialCoverFile,
  initialSongTitle,
  handoffVersion = 0,
  isVisible = true,
  onBackToAlignment,
}) => {
  // Ensure default style plugin is registered synchronously; other 17 styles load on demand
  useMemo(() => {
    ensureDefaultStyleRegistered();
  }, []);

  useEffect(() => {
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.editorialSerif.id, GOOGLE_FONT_PRESETS.editorialSerif.href);
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.arabicClassical.id, GOOGLE_FONT_PRESETS.arabicClassical.href);
  }, []);

  const auth = useAuthSessionOptional();
  const isAdminUser = isAdmin(auth?.user?.email);

  const { profile: hardwareProfile } = useHardwareProfile();
  const {
    config,
    updateConfig,
    patchSection,
    setResolutionPreset,
    resetConfig,
    profiles,
    saveProfile,
    loadProfile,
    deleteProfile,
  } = useStudioConfig(initialSongTitle);

  // Lyrics / Subtitles state
  const [rawSubtitleText, setRawSubtitleText] = useState<string>(() =>
    initialTimedJson?.trim() ? initialTimedJson : DEMO_WORD_JSON
  );
  const [lines, setLines] = useState<TimedLine[]>(() =>
    parseSubtitleInput(initialTimedJson?.trim() ? initialTimedJson : DEMO_WORD_JSON, 'timed.json')
  );
  const [selectedLineIndices, setSelectedLineIndices] = useState<number[]>([]);

  const lyricsEndDuration = useMemo(() => {
    if (!lines.length) return 24;
    const maxEnd = lines.reduce((acc, l) => Math.max(acc, l.end || 0), 0);
    return Math.max(12, maxEnd + 3.2);
  }, [lines]);

  const playback = usePlaybackEngine(lyricsEndDuration);
  const renderCtrl = useRenderController();

  // UI & Inspector state
  const [activeTab, setActiveTab] = useState<InspectorTabId>('cover');
  const [liveFps, setLiveFps] = useState<number>(0);
  const [fontReadyVersion, setFontReadyVersion] = useState<number>(0);
  const [styleReadyVersion, setStyleReadyVersion] = useState<number>(0);
  const [colorModalOpen, setColorModalOpen] = useState<boolean>(false);
  const [colorModalLineIndex, setColorModalLineIndex] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    void ensureStyleLoaded(config.styleId).then(() => {
      if (!cancelled) {
        setStyleReadyVersion((v) => v + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [config.styleId]);

  // Assets & Manifest state
  const [overlays, setOverlays] = useState<ManifestOverlayAsset[]>([]);
  const [frames, setFrames] = useState<ManifestFrameAsset[]>([...PROCEDURAL_COVER_FRAMES]);
  const [manifestFonts, setManifestFonts] = useState<ManifestFontAsset[]>([]);
  const [customFontFamilies, setCustomFontFamilies] = useState<string[]>([]);

  // Loaded media elements for canvas composition
  const [coverMedia, setCoverMedia] = useState<HTMLImageElement | HTMLVideoElement | null>(null);
  const [customBgImage, setCustomBgImage] = useState<HTMLImageElement | null>(null);
  const [overlayImage, setOverlayImage] = useState<HTMLImageElement | null>(null);
  const [frameImage, setFrameImage] = useState<HTMLImageElement | null>(null);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const coverBlobUrlRef = useRef<string | null>(null);
  const customBgBlobUrlRef = useRef<string | null>(null);
  const customFrameBlobUrlRef = useRef<string | null>(null);
  const coverFileRef = useRef<File | null>(null);
  const customBgFileRef = useRef<File | null>(null);
  const customFrameFileRef = useRef<File | null>(null);
  const lastHandoffVersionRef = useRef<number>(-1);
  const lastCoverFileRef = useRef<File | null>(null);
  const lastAudioFileRef = useRef<File | null>(null);
  const lastTimedJsonRef = useRef<string | undefined>(undefined);

  // Load remote HF studio manifest + all 17 mode fonts on mount
  useEffect(() => {
    let active = true;
    void fetchStudioAssetsManifest().then((manifest) => {
      if (!active) return;
      setOverlays(manifest.overlays);
      setFrames(manifest.frames);
      setManifestFonts(manifest.fonts);
    });
    void ensureEditorialStyleFontsLoaded().then(() => {
      if (!active) return;
      setFontReadyVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  // Cleanup local blob URLs on unmount
  useEffect(() => {
    return () => {
      if (coverBlobUrlRef.current) URL.revokeObjectURL(coverBlobUrlRef.current);
      if (customBgBlobUrlRef.current) URL.revokeObjectURL(customBgBlobUrlRef.current);
      if (customFrameBlobUrlRef.current) URL.revokeObjectURL(customFrameBlobUrlRef.current);
    };
  }, []);

  // Load selected overlay image from HF manifest
  useEffect(() => {
    let cancelled = false;
    if (!config.cover.overlayId || config.cover.overlayId === 'none') {
      setOverlayImage(null);
      return;
    }
    const found = overlays.find((o) => o.id === config.cover.overlayId);
    if (!found?.url) {
      setOverlayImage(null);
      return;
    }
    void loadCorsImage(found.url).then((img) => {
      if (!cancelled) setOverlayImage(img);
    });
    return () => {
      cancelled = true;
    };
  }, [config.cover.overlayId, overlays]);

  // Load selected PNG frame image from HF manifest (if not procedural & not custom)
  useEffect(() => {
    let cancelled = false;
    const fid = config.cover.frameId;
    if (!fid || fid === 'none' || fid === 'custom_png') {
      if (fid !== 'custom_png') setFrameImage(null);
      return;
    }
    const found = frames.find((f) => f.id === fid);
    if (!found || found.isProcedural || !found.url) {
      setFrameImage(null);
      return;
    }
    void loadCorsImage(found.url).then((img) => {
      if (!cancelled) setFrameImage(img);
    });
    return () => {
      cancelled = true;
    };
  }, [config.cover.frameId, frames]);

  // Sync cover video playback state & speed with studio transport
  useEffect(() => {
    if (coverMedia instanceof HTMLVideoElement) {
      coverMedia.playbackRate = Math.max(0.25, Math.min(3, config.cover.coverVideoSpeed || 1));
      if (playback.isPlaying) {
        void coverMedia.play().catch(() => {});
      } else {
        coverMedia.pause();
      }
    }
  }, [coverMedia, playback.isPlaying, config.cover.coverVideoSpeed]);

  // Upload handlers
  const handleUploadCoverFile = useCallback(
    async (file: File) => {
      try {
        const loaded = await loadCoverMediaFromFile(file);
        if (coverBlobUrlRef.current) URL.revokeObjectURL(coverBlobUrlRef.current);
        coverBlobUrlRef.current = loaded.url;
        coverFileRef.current = file;
        setCoverMedia(loaded.element);
        patchSection('cover', {
          sourceUrl: loaded.url,
          sourceType: loaded.type,
        });
        renderCtrl.appendLog('success', `تم تحميل الغلاف: ${file.name}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذّر تحميل ملف الغلاف.';
        renderCtrl.appendLog('error', msg);
      }
    },
    [patchSection, renderCtrl]
  );

  const handleClearCover = useCallback(() => {
    if (coverBlobUrlRef.current) {
      URL.revokeObjectURL(coverBlobUrlRef.current);
      coverBlobUrlRef.current = null;
    }
    coverFileRef.current = null;
    setCoverMedia(null);
    patchSection('cover', { sourceUrl: null, sourceType: 'none' });
  }, [patchSection]);

  const handleUploadCustomBgFile = useCallback(
    async (file: File) => {
      const url = URL.createObjectURL(file);
      const img = await loadCorsImage(url);
      if (!img) {
        URL.revokeObjectURL(url);
        renderCtrl.appendLog('error', 'تعذّر تحميل صورة الخلفية المخصصة.');
        return;
      }
      if (customBgBlobUrlRef.current) URL.revokeObjectURL(customBgBlobUrlRef.current);
      customBgBlobUrlRef.current = url;
      customBgFileRef.current = file;
      setCustomBgImage(img);
      patchSection('cover', { bgTextureMode: 'custom_image', customBgImageUrl: url });
      renderCtrl.appendLog('info', `تم تفعيل خلفية مخصصة: ${file.name}`);
    },
    [patchSection, renderCtrl]
  );

  const handleClearCustomBg = useCallback(() => {
    if (customBgBlobUrlRef.current) {
      URL.revokeObjectURL(customBgBlobUrlRef.current);
      customBgBlobUrlRef.current = null;
    }
    customBgFileRef.current = null;
    setCustomBgImage(null);
    patchSection('cover', { bgTextureMode: 'cover_blur', customBgImageUrl: null });
  }, [patchSection]);

  const handleUploadCustomFrameFile = useCallback(
    async (file: File) => {
      const url = URL.createObjectURL(file);
      const img = await loadCorsImage(url);
      if (!img) {
        URL.revokeObjectURL(url);
        renderCtrl.appendLog('error', 'تعذّر تحميل إطار PNG المخصص.');
        return;
      }
      if (customFrameBlobUrlRef.current) URL.revokeObjectURL(customFrameBlobUrlRef.current);
      customFrameBlobUrlRef.current = url;
      customFrameFileRef.current = file;
      setFrameImage(img);
      patchSection('cover', { frameId: 'custom_png' });
      renderCtrl.appendLog('info', `تم تحميل إطار PNG مخصص: ${file.name}`);
    },
    [patchSection, renderCtrl]
  );

  // React to handoffs from SubPage (timed JSON, audio, cover, song title)
  useEffect(() => {
    const versionChanged = handoffVersion !== lastHandoffVersionRef.current;
    if (!versionChanged) return;
    lastHandoffVersionRef.current = handoffVersion;

    if (initialTimedJson && initialTimedJson !== lastTimedJsonRef.current) {
      lastTimedJsonRef.current = initialTimedJson;
      const parsed = parseSubtitleInput(initialTimedJson, 'subpage-handoff.json');
      if (parsed.length > 0) {
        setLines(parsed);
        setRawSubtitleText(serializeToTimedJson(parsed));
        setSelectedLineIndices([]);
        renderCtrl.appendLog('success', `تم استلام ${parsed.length} سطر موقّت من أداة المحاذاة.`);
      }
    }

    if (initialSongTitle && initialSongTitle.trim()) {
      patchSection('cover', { songTitleBelow: initialSongTitle.trim() });
    }

    if (initialAudioFile && initialAudioFile !== lastAudioFileRef.current) {
      lastAudioFileRef.current = initialAudioFile;
      void playback.loadAudioFile(initialAudioFile).then(() => {
        renderCtrl.appendLog('success', `تم استلام الملف الصوتي: ${initialAudioFile.name}`);
      });
    }

    if (initialCoverFile && initialCoverFile !== lastCoverFileRef.current) {
      lastCoverFileRef.current = initialCoverFile;
      void handleUploadCoverFile(initialCoverFile);
    }
  }, [
    handoffVersion,
    initialTimedJson,
    initialAudioFile,
    initialCoverFile,
    initialSongTitle,
    patchSection,
    playback,
    renderCtrl,
    handleUploadCoverFile,
  ]);

  // Auto-compute smart fade durations when enabled & lines/duration change
  const handleAutoComputeFade = useCallback(() => {
    const smart = computeSmartFadeDurations(lines, playback.durationSec);
    patchSection('fade', {
      fadeInSec: smart.fadeInSec,
      fadeOutSec: smart.fadeOutSec,
    });
  }, [lines, playback.durationSec, patchSection]);

  useEffect(() => {
    if (!config.fade.autoDurationFromLyrics) return;
    const smart = computeSmartFadeDurations(lines, playback.durationSec);
    if (
      Math.abs(smart.fadeInSec - config.fade.fadeInSec) > 0.05 ||
      Math.abs(smart.fadeOutSec - config.fade.fadeOutSec) > 0.05
    ) {
      patchSection('fade', {
        fadeInSec: smart.fadeInSec,
        fadeOutSec: smart.fadeOutSec,
      });
    }
  }, [
    config.fade.autoDurationFromLyrics,
    config.fade.fadeInSec,
    config.fade.fadeOutSec,
    lines,
    playback.durationSec,
    patchSection,
  ]);

  // Subtitle actions
  const handleSyncSubtitles = useCallback(
    (overrideRaw?: string, filenameHint?: string) => {
      const source = overrideRaw !== undefined ? overrideRaw : rawSubtitleText;
      const parsed = parseSubtitleInput(source, filenameHint || 'lyrics.json');
      setLines(parsed);
      setSelectedLineIndices([]);
      if (parsed.length) {
        renderCtrl.appendLog('success', `تمت مزامنة ${parsed.length} سطر بنجاح.`);
      } else {
        renderCtrl.appendLog('warn', 'لم يتم العثور على سطور صالحة في النص المدخل.');
      }
    },
    [rawSubtitleText, renderCtrl]
  );

  const handleLoadDemoSubtitles = useCallback(() => {
    const parsed = parseSubtitleInput(DEMO_WORD_JSON, 'demo.json');
    setLines(parsed);
    setRawSubtitleText(DEMO_WORD_JSON);
    setSelectedLineIndices([]);
    playback.seekTo(0);
    renderCtrl.appendLog('info', 'تم تحميل المثال التجريبي للكلمات الموقّتة.');
  }, [playback, renderCtrl]);

  const handleDownloadTimedJson = useCallback(() => {
    const json = serializeToTimedJson(lines);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stem = (config.cover.songTitleBelow || 'editorial-lyrics')
      .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
      .slice(0, 48);
    a.download = `${stem || 'editorial-lyrics'}.timed.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, [lines, config.cover.songTitleBelow]);

  const handleToggleLineMode = useCallback((lineIndex: number, nextMode?: LineMode) => {
    setLines((prev) => {
      const next = prev.map((line, i) =>
        i === lineIndex
          ? { ...line, mode: nextMode ?? (line.mode === 'interrupt' ? 'roll' : 'interrupt') }
          : line
      );
      setRawSubtitleText(serializeToTimedJson(next));
      return next;
    });
  }, []);

  const handleUpdateLinesFromColorStudio = useCallback((nextLines: TimedLine[]) => {
    setLines(nextLines);
    setRawSubtitleText(serializeToTimedJson(nextLines));
  }, []);

  const handleToggleSelectLine = useCallback((lineIndex: number) => {
    setSelectedLineIndices((prev) =>
      prev.includes(lineIndex) ? prev.filter((i) => i !== lineIndex) : [...prev, lineIndex]
    );
  }, []);

  const handleSelectAllLines = useCallback(() => {
    setSelectedLineIndices(lines.map((_, i) => i));
  }, [lines]);

  const handleClearSelectedLines = useCallback(() => {
    setSelectedLineIndices([]);
  }, []);

  const handleOpenColorStudio = useCallback((lineIndex: number) => {
    setColorModalLineIndex(lineIndex);
    setColorModalOpen(true);
  }, []);

  // Fonts handlers
  const handleSelectManifestFont = useCallback(
    async (font: ManifestFontAsset, target: 'latin' | 'arabic') => {
      await loadCustomFontFromUrl(font.family, font.url);
      if (target === 'latin') {
        patchSection('typography', { fontFamily: font.family });
      } else {
        patchSection('typography', { arabicFontFamily: font.family });
      }
      setFontReadyVersion((v) => v + 1);
      renderCtrl.appendLog('info', `تم تحميل الخط: ${font.name}`);
    },
    [patchSection, renderCtrl]
  );

  const handleUploadCustomFont = useCallback(
    async (file: File, target: 'latin' | 'arabic') => {
      try {
        const family = await loadCustomFontFromFile(file);
        setCustomFontFamilies((prev) => (prev.includes(family) ? prev : [...prev, family]));
        if (target === 'latin') {
          patchSection('typography', { fontFamily: family });
        } else {
          patchSection('typography', { arabicFontFamily: family });
        }
        setFontReadyVersion((v) => v + 1);
        renderCtrl.appendLog('success', `تم تحميل الخط المحلي: ${file.name}`);
      } catch {
        renderCtrl.appendLog('error', `تعذّر تحميل ملف الخط: ${file.name}`);
      }
    },
    [patchSection, renderCtrl]
  );

  // Fullscreen toggle on stage container
  const handleToggleFullscreen = useCallback(() => {
    const el = stageContainerRef.current;
    if (!el || typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen().catch(() => {});
    }
  }, []);

  // Section patchers
  const handleSelectStyle = useCallback(
    (styleId: StyleId) => {
      updateConfig((prev) => ({ ...prev, styleId }));
    },
    [updateConfig]
  );
  const handlePatchCover = useCallback(
    (patch: Partial<CoverConfig>) => patchSection('cover', patch),
    [patchSection]
  );
  const handlePatchBeatFx = useCallback(
    (patch: Partial<BeatFxConfig>) => patchSection('beatFx', patch),
    [patchSection]
  );
  const handlePatchFade = useCallback(
    (patch: Partial<FadeConfig>) => patchSection('fade', patch),
    [patchSection]
  );
  const handlePatchTypography = useCallback(
    (patch: Partial<TypographyConfig>) => patchSection('typography', patch),
    [patchSection]
  );
  const handlePatchLiquidGlass = useCallback(
    (patch: Partial<LiquidGlassConfig>) => patchSection('liquidGlass', patch),
    [patchSection]
  );
  const handlePatchOptical35mm = useCallback(
    (patch: Partial<Optical35mmConfig>) => patchSection('optical35mm', patch),
    [patchSection]
  );
  const handlePatchExport = useCallback(
    (patch: Partial<ExportConfig>) => patchSection('exportConfig', patch),
    [patchSection]
  );

  // Render & Export execution with isolated runtimeCache (zero WebGL leaks)
  const executeRender = useCallback(
    async (trialMode: boolean) => {
      const exportRuntimeCache = new Map<string, unknown>();
      try {
        await renderCtrl.startRender(
          config,
          hardwareProfile,
          playback.getPlaybackBridge(),
          (ctx, canvas, timeSec, width, height) => {
            renderStudioFrame({
              ctx,
              canvas,
              width,
              height,
              timeSec,
              durationSec: playback.durationSec,
              config,
              lines,
              coverMedia,
              customBgImage,
              overlayImage,
              frameImage,
              hardwareProfile,
              audioEnergy: playback.sampleAudioEnergy(),
              runtimeCache: exportRuntimeCache,
            });
          },
          trialMode
        );
      } finally {
        disposeAllStyleCaches(exportRuntimeCache);
      }
    },
    [
      renderCtrl,
      config,
      hardwareProfile,
      playback,
      lines,
      coverMedia,
      customBgImage,
      overlayImage,
      frameImage,
    ]
  );

  const handleResumePlaybackAndRender = useCallback(async () => {
    await renderCtrl.resumeRender(playback.getPlaybackBridge());
  }, [renderCtrl, playback]);

  const executeCloudRender = useCallback(
    (trialMode: boolean) => {
      void renderCtrl.startCloudRender({
        config,
        lines,
        audioFile: playback.getAudioFile(),
        coverFile: coverFileRef.current,
        customBgFile: customBgFileRef.current,
        customFrameFile: customFrameFileRef.current,
        trialMode,
        user: auth?.user,
        isAdminUser,
      });
    },
    [renderCtrl, config, lines, playback, auth?.user, isAdminUser]
  );

  return (
    <div
      dir="rtl"
      className="w-full h-full overflow-y-auto bg-black text-white selection:bg-white/25 selection:text-white"
      style={{ fontFamily: "'Cairo', 'Readex Pro', system-ui, sans-serif" }}
    >
      <StudioHeader
        config={config}
        hardwareProfile={hardwareProfile}
        liveFps={liveFps}
        profiles={profiles}
        isAdminUser={isAdminUser}
        onSaveProfile={saveProfile}
        onLoadProfile={loadProfile}
        onDeleteProfile={deleteProfile}
        onResetConfig={resetConfig}
        onToggleFullscreen={handleToggleFullscreen}
        onBackToAlignment={onBackToAlignment}
      />

      {/* Desktop Layout: Sticky central Live Preview + Style Selector on left/main, Tabbed Inspector Sidebar on right */}
      <main className="max-w-[1840px] mx-auto px-3 sm:px-5 py-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px] gap-5 items-start">
        {/* Main Sticky Preview + 18-Style Mode Grid */}
        <div className="space-y-4 lg:sticky lg:top-[72px] min-w-0">
          <LivePreviewCanvas
            config={config}
            lines={lines}
            coverMedia={coverMedia}
            customBgImage={customBgImage}
            overlayImage={overlayImage}
            frameImage={frameImage}
            hardwareProfile={hardwareProfile}
            isPlaying={playback.isPlaying}
            currentTimeSec={playback.currentTimeSec}
            durationSec={playback.durationSec}
            volume={playback.volume}
            onSetVolume={playback.setVolume}
            getCurrentTimeSync={playback.getCurrentTimeSync}
            isPlayingSync={playback.isPlayingSync}
            sampleAudioEnergy={playback.sampleAudioEnergy}
            onTogglePlay={playback.togglePlay}
            onSeekTo={playback.seekTo}
            renderStatus={renderCtrl.status}
            onResumePlaybackAndRender={handleResumePlaybackAndRender}
            onLiveFpsChange={setLiveFps}
            stageContainerRef={stageContainerRef}
            onToggleFullscreen={handleToggleFullscreen}
            fontReadyVersion={fontReadyVersion + styleReadyVersion}
            isVisible={isVisible}
          />

          <div className="rounded-xl border border-white/10 bg-[#09090b] p-3.5">
            <StyleModeSelector
              activeStyleId={config.styleId}
              onSelectStyle={handleSelectStyle}
            />
          </div>
        </div>

        {/* Right Tabbed Inspector Sidebar */}
        <aside className="min-w-0 space-y-3">
          {/* Tab Switcher */}
          <nav
            aria-label="أقسام إعدادات الاستوديو"
            className="grid grid-cols-4 gap-1 rounded-xl border border-white/12 bg-[#09090b] p-1 sticky top-[calc(max(60px,calc(env(safe-area-inset-top,0px)+52px))+3.5rem)] lg:top-[68px] z-20"
          >
            {INSPECTOR_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-1 min-h-[44px] lg:min-h-0 py-2 px-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-black'
                      : 'text-neutral-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate max-w-full">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Active Inspector Panel */}
          <div className="pb-[calc(env(safe-area-inset-bottom,0px)+40px)] lg:pb-10">
            {activeTab === 'cover' && (
              <CoverAndBackgroundPanel
                config={config}
                overlays={overlays}
                frames={frames}
                onPatchCover={handlePatchCover}
                onPatchBeatFx={handlePatchBeatFx}
                onPatchFade={handlePatchFade}
                onUploadCoverFile={handleUploadCoverFile}
                onClearCover={handleClearCover}
                onUploadCustomBgFile={handleUploadCustomBgFile}
                onClearCustomBg={handleClearCustomBg}
                onUploadCustomFrameFile={handleUploadCustomFrameFile}
                onAutoComputeFade={handleAutoComputeFade}
              />
            )}

            {activeTab === 'lyrics' && (
              <LyricsAndAudioPanel
                lines={lines}
                rawSubtitleText={rawSubtitleText}
                onRawSubtitleTextChange={setRawSubtitleText}
                onSyncSubtitles={handleSyncSubtitles}
                onLoadDemoSubtitles={handleLoadDemoSubtitles}
                onDownloadTimedJson={handleDownloadTimedJson}
                onToggleLineMode={handleToggleLineMode}
                onSeekTo={playback.seekTo}
                currentTimeSec={playback.currentTimeSec}
                selectedLineIndices={selectedLineIndices}
                onToggleSelectLine={handleToggleSelectLine}
                onSelectAllLines={handleSelectAllLines}
                onClearSelectedLines={handleClearSelectedLines}
                onOpenColorStudio={handleOpenColorStudio}
                audioFileName={playback.audioFileName}
                hasAudio={playback.hasAudio}
                durationSec={playback.durationSec}
                onUploadAudioFile={playback.loadAudioFile}
                onClearAudio={playback.clearAudio}
              />
            )}

            {activeTab === 'typography' && (
              <TypographyAndOpticalPanel
                config={config}
                manifestFonts={manifestFonts}
                customFontFamilies={customFontFamilies}
                onPatchTypography={handlePatchTypography}
                onPatchLiquidGlass={handlePatchLiquidGlass}
                onPatchOptical35mm={handlePatchOptical35mm}
                onSelectManifestFont={handleSelectManifestFont}
                onUploadCustomFont={handleUploadCustomFont}
              />
            )}

            {activeTab === 'export' && (
              <RenderExportPanel
                exportConfig={config.exportConfig}
                hardwareProfile={hardwareProfile}
                status={renderCtrl.status}
                logs={renderCtrl.logs}
                lastExport={renderCtrl.lastExport}
                isRendering={renderCtrl.isRendering}
                cloudJob={renderCtrl.cloudJob}
                isCloudBusy={renderCtrl.isCloudBusy}
                hasLyrics={lines.length > 0}
                isAdminUser={isAdminUser}
                onPatchExport={handlePatchExport}
                onSelectResolutionPreset={setResolutionPreset}
                onStartFullRender={() => executeRender(false)}
                onStartTrialRender={() => executeRender(true)}
                onResumeRender={handleResumePlaybackAndRender}
                onCancelRender={renderCtrl.cancelRender}
                onClearLogs={renderCtrl.clearLogs}
                onStartCloudFullRender={() => executeCloudRender(false)}
                onStartCloudTrialRender={() => executeCloudRender(true)}
                onCancelCloudRender={() => {
                  void renderCtrl.cancelCloudRender();
                }}
                onResetCloudJob={renderCtrl.resetCloudJob}
              />
            )}
          </div>
        </aside>
      </main>

      {/* Color Studio Modal */}
      <ColorStudioModal
        open={colorModalOpen}
        lines={lines}
        activeLineIndex={colorModalLineIndex}
        selectedLineIndices={selectedLineIndices}
        defaultTextColor={config.typography.textColor}
        previewFontFamily={config.typography.arabicFontFamily || config.typography.fontFamily}
        onChangeActiveLineIndex={setColorModalLineIndex}
        onUpdateLines={handleUpdateLinesFromColorStudio}
        onClose={() => setColorModalOpen(false)}
      />
    </div>
  );
};

export default EditorialStudioRoot;
