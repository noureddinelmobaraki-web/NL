/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * AudioEditPage — NL Audio Edit Studio (`/NL/audio-edit`).
 * Browser-first Pro Audio Editor with Electric Studio Lime + Mastering Cyan Liquid Glass DNA,
 * 5 single-focus mode workspaces, 30-step Undo/Redo, Live Mic Recorder, and optional Cloud Audio DSP.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  Gauge,
  History,
  Loader2,
  Mic,
  Music2,
  Redo2,
  RotateCcw,
  Scissors,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  Undo2,
  Upload,
  Volume2,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { AdminCloudPrewarmPill } from '../../components/AdminCloudPrewarmPill';
import { isAdmin } from '../../config/admin';
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { isModeModified, type AudioEditMode } from './audioEdit.types';
import { AudioExportPanel } from './components/AudioExportPanel';
import { FxRackPanel } from './components/FxRackPanel';
import { PitchTimbrePanel } from './components/PitchTimbrePanel';
import { SpeedStretchPanel } from './components/SpeedStretchPanel';
import { TrimCutPanel } from './components/TrimCutPanel';
import { AudioAiLabPanel } from './components/AudioAiLabPanel';
import { formatAudioTimecode, WaveformWorkspace } from './components/WaveformWorkspace';
import { useAudioEditStore } from './useAudioEditStore';

export interface AudioEditPageProps {
  onClose: () => void;
}

const MODE_TABS: ReadonlyArray<{
  id: AudioEditMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'trim', label: 'القص والتقطيع', icon: Scissors },
  { id: 'speed', label: 'السرعة والتمديد', icon: Gauge },
  { id: 'pitch', label: 'النوطات والخامة', icon: Music2 },
  { id: 'fx', label: 'التأثيرات الاحترافية', icon: Sliders },
  { id: 'aiLab', label: 'مختبر الصوت الذكي', icon: Sparkles },
  { id: 'export', label: 'التصدير والرندرة', icon: Download },
];

export function AudioEditPage({ onClose }: AudioEditPageProps) {
  const auth = useAuthOptional();
  const isAdminUser = isAdmin(auth?.user?.email);
  const store = useAudioEditStore({ user: auth?.user, isAdminUser });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Audio Edit Studio — استوديو تعديل الصوت الاحترافي | NL';
    syncCleanUrl({ page: 'audioEdit' }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Suppress global site background audio cleanly while editing audio
  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('audioEdit_mode');
    } catch {
      // ignore
    }
    return () => {
      try {
        audioManager.releaseBg('audioEdit_mode');
      } catch {
        // ignore
      }
    };
  }, []);

  // Pro Studio Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }

      if (!store.pcm) return;

      if (e.code === 'Space') {
        e.preventDefault();
        store.togglePlayback();
      } else if (e.key.toLowerCase() === 'j') {
        e.preventDefault();
        store.seekTo(Math.max(0, store.playheadSecRef.current - 5));
      } else if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        store.stopPlayback();
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        store.seekTo(Math.min(store.durationSec, store.playheadSecRef.current + 5));
      } else if (e.key.toLowerCase() === 'i') {
        e.preventDefault();
        const cur = store.playheadSecRef.current;
        const end = store.selection ? Math.max(cur + 0.1, store.selection.endSec) : store.durationSec;
        store.setSelection({ startSec: cur, endSec: Math.min(store.durationSec, end) });
      } else if (e.key.toLowerCase() === 'o') {
        e.preventDefault();
        const cur = store.playheadSecRef.current;
        const start = store.selection ? Math.min(cur - 0.1, store.selection.startSec) : 0;
        store.setSelection({ startSec: Math.max(0, start), endSec: cur });
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        store.addMarkerAtPlayhead();
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        store.setBypassFx((prev) => !prev);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selection && store.selection.endSec - store.selection.startSec >= 0.05) {
          e.preventDefault();
          store.cutSelection();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);

  const handleFileList = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      void store.importFile(files[0]);
    },
    [store],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragOver(false);
      handleFileList(e.dataTransfer.files);
    },
    [handleFileList],
  );

  return (
    <StudioGlassShell
      layoutMode="app"
      studioTone="audioEdit"
      dir="rtl"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragOver) setIsDragOver(true);
      }}
      onDrop={handleDrop}
    >
      <div
        className="h-full flex flex-col overflow-hidden text-white"
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDragOver(false);
        }}
      >
        {/* Hidden Universal Audio/Video File Picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.webm,.mp4,.mov"
          onChange={(e) => {
            handleFileList(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* Compact Studio Header */}
        <header className="nl-studio-glass-header shrink-0 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="العودة"
              className="nl-studio-glass-btn inline-flex items-center justify-center w-9 h-9 rounded-xl shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-lime-300 shrink-0" />
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                  NL Audio Edit Studio
                </h1>
              </div>
              {store.sourceMeta ? (
                <div
                  className="text-[11px] text-neutral-300/90 flex items-center gap-2 truncate tabular-nums"
                  dir="ltr"
                >
                  <span className="truncate max-w-[180px] sm:max-w-[260px]">{store.sourceMeta.name}</span>
                  <span>·</span>
                  <span>{(store.sourceMeta.originalSampleRate / 1000).toFixed(1)} kHz</span>
                  <span>·</span>
                  <span>{store.sourceMeta.originalChannels > 1 ? 'Stereo' : 'Mono'}</span>
                  <span>·</span>
                  <span className="text-lime-300">{formatAudioTimecode(store.durationSec)}</span>
                  {store.loudnessStats && (
                    <>
                      <span className="hidden md:inline">·</span>
                      <span className="hidden md:inline text-cyan-300">
                        {store.loudnessStats.approxLufs.toFixed(1)} LUFS
                      </span>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-neutral-400 truncate">
                  استوديو هندسة وتحرير الصوت الاحترافي — قص، تمديد WSOLA، طبقة، فورمانت، و FX Rack مباشر
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isAdminUser && <AdminCloudPrewarmPill isAdminUser={isAdminUser} compact />}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-lime-300" />
              <span>استيراد صوت / فيديو</span>
            </button>

            <button
              type="button"
              onClick={() => void store.startMicRecording()}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                store.isRecordingMic
                  ? 'border-red-400/70 bg-red-500/25 text-red-100 animate-pulse'
                  : 'border-white/15 bg-white/[0.05] text-neutral-200 hover:bg-white/12'
              }`}
            >
              {store.isRecordingMic ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span className="font-mono tabular-nums">إيقاف ({store.micElapsedSec}ث)</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-cyan-300" />
                  <span className="hidden sm:inline">تسجيل ميكروفون</span>
                </>
              )}
            </button>

            {store.pcm && (
              <>
                <div className="flex items-center gap-1 border-r border-white/15 pr-1.5 mr-0.5">
                  <button
                    type="button"
                    disabled={!store.canUndo}
                    onClick={store.undo}
                    title="تراجع (Ctrl+Z)"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.05] text-white hover:bg-white/12 disabled:opacity-35 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!store.canRedo}
                    onClick={store.redo}
                    title="إعادة (Ctrl+Shift+Z)"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.05] text-white hover:bg-white/12 disabled:opacity-35 cursor-pointer"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => store.setBypassFx((prev) => !prev)}
                  title="مقارنة A/B (الأصل مقابل المعدّل — اختصار B)"
                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                    store.bypassFx
                      ? 'border-amber-300/70 bg-amber-400/20 text-amber-100'
                      : 'border-white/15 bg-white/[0.05] text-neutral-200 hover:bg-white/12'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{store.bypassFx ? 'الأصل (Bypass)' : 'مقارنة A/B'}</span>
                </button>

                <button
                  type="button"
                  onClick={store.resetAllEdits}
                  title="إعادة ضبط الكل"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-300 hover:text-white hover:bg-white/12 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => store.setActiveMode('export')}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-lime-300 text-black font-extrabold text-xs hover:bg-lime-200 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              title="سجل ملفاتي"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-200 hover:bg-white/12 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
            </button>
            <AdminArchiveDrawerButton toolScope="audioEdit" />
          </div>
        </header>

        {/* Main Scrollable Workspace */}
        <main className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3.5 space-y-3.5">
          {/* Status / Error Feedback Line */}
          {(store.errorMessage || store.statusMessage || store.isDecoding) && (
            <div
              className={`rounded-xl border px-3.5 py-2 text-xs flex items-center justify-between gap-2 ${
                store.errorMessage
                  ? 'border-red-400/40 bg-red-500/15 text-red-100'
                  : 'border-lime-300/30 bg-lime-400/10 text-lime-100'
              }`}
            >
              <div className="flex items-center gap-2">
                {store.isDecoding && <Loader2 className="w-4 h-4 animate-spin text-lime-300" />}
                <span>{store.errorMessage || store.statusMessage}</span>
              </div>
              {!store.isDecoding && (
                <button
                  type="button"
                  onClick={() => {
                    store.setErrorMessage(null);
                    store.setStatusMessage(null);
                  }}
                  className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
                >
                  إغلاق
                </button>
              )}
            </div>
          )}

          {/* Empty State Dropzone (Hero Studio Entry) */}
          {!store.pcm ? (
            <div className="h-full min-h-[420px] flex items-center justify-center">
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`nl-studio-glass-panel max-w-2xl w-full rounded-3xl p-8 sm:p-12 text-center space-y-5 cursor-pointer transition-all ${
                  isDragOver ? 'ring-2 ring-lime-300 scale-[1.01]' : 'hover:border-lime-300/40'
                }`}
              >
                <div className="mx-auto w-16 h-16 rounded-2xl border border-lime-300/40 bg-lime-400/15 flex items-center justify-center shadow-[0_0_32px_rgba(163,230,53,0.25)]">
                  <SlidersHorizontal className="w-8 h-8 text-lime-300" />
                </div>

                <div className="space-y-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                    اسحب أي ملف صوتي أو فيديو لبدء الهندسة الصوتية
                  </h2>
                  <p className="text-xs sm:text-sm text-neutral-300 max-w-lg mx-auto leading-relaxed">
                    استوديو صوتي متكامل داخل المتصفح: قص دقيق عند التقاطع الصفري، إزالة الصمت التلقائي، تمديد زمني WSOLA بحفظ الطبقة، تحويل النوطات والفورمانت، معادل 10 نطاقات، صدى استوديو، صوت 8D، وتصدير WAV / MP3 / M4A / FLAC.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-lime-300 text-black font-extrabold text-xs sm:text-sm hover:bg-lime-200 transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>اختيار ملف صوتي أو فيديو</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void store.startMicRecording();
                    }}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-xl border border-cyan-300/40 bg-cyan-400/15 text-cyan-100 font-bold text-xs sm:text-sm hover:bg-cyan-400/25 transition-colors cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    <span>تسجيل مباشر من الميكروفون</span>
                  </button>
                </div>

                <div className="text-[11px] text-neutral-400 font-mono" dir="ltr">
                  MP3 · WAV · M4A · AAC · OGG · OPUS · FLAC · WEBM · MP4 / MOV (Audio Extract)
                </div>
              </div>
            </div>
          ) : null}

          {!store.pcm && (
            <AudioAiLabPanel
              editorSourceFile={store.sourceFile}
              isAdminUser={isAdminUser}
              onImportResultIntoEditor={store.importFile}
            />
          )}

          {store.pcm && (
            <>
              {/* High-DPI Waveform, Minimap, Live VU Meter & Pro Transport */}
              <WaveformWorkspace
                pcm={store.pcm}
                durationSec={store.durationSec}
                effectiveDurationSec={store.effectiveDurationSec}
                speedRate={store.params.speed.rate}
                fadeInSec={store.params.trim.fadeInSec}
                fadeOutSec={store.params.trim.fadeOutSec}
                selection={store.selection}
                markers={store.markers}
                isPlaying={store.isPlaying}
                isLooping={store.isLooping}
                playheadSec={store.playheadSec}
                playheadSecRef={store.playheadSecRef}
                vuLevelsRef={store.vuLevelsRef}
                analyserRef={store.analyserRef}
                zoom={store.zoom}
                scrollOffsetSec={store.scrollOffsetSec}
                showSpectrum={store.showSpectrum}
                onTogglePlay={store.togglePlayback}
                onStop={store.stopPlayback}
                onSeek={store.seekTo}
                onToggleLoop={() => store.setIsLooping((prev) => !prev)}
                onToggleSpectrum={() => store.setShowSpectrum((prev) => !prev)}
                onChangeSelection={store.setSelection}
                onChangeZoom={store.setZoom}
                onChangeScrollOffset={store.setScrollOffsetSec}
                onChangeSpeedRate={(rate) => store.patchSpeed({ rate })}
                onChangeFadeIn={(fadeInSec) => store.patchTrim({ fadeInSec })}
                onChangeFadeOut={(fadeOutSec) => store.patchTrim({ fadeOutSec })}
                onAddMarker={store.addMarkerAtPlayhead}
                onRemoveMarker={store.removeMarker}
              />

              {/* Single-Focus 6-Mode Switcher Bar */}
              <nav
                aria-label="أوضاع تحرير الصوت"
                className="nl-studio-glass-panel rounded-2xl p-1.5 grid grid-cols-2 sm:grid-cols-6 gap-1.5"
              >
                {MODE_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = store.activeMode === tab.id;
                  const modified = isModeModified(store.params, tab.id);
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => store.setActiveMode(tab.id)}
                      className={`relative inline-flex items-center justify-center gap-2 h-10 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-lime-300 text-black shadow-[0_0_20px_rgba(163,230,53,0.3)]'
                          : 'bg-white/[0.03] text-neutral-200 hover:bg-white/[0.09]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                      {modified && (
                        <span
                          aria-label="معدّل"
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            active ? 'bg-black' : 'bg-lime-300'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Active Mode Panel (Only 1 Mode Visible at a Time — Zero Clutter!) */}
              <section className="pb-4">
                {store.activeMode === 'trim' && (
                  <TrimCutPanel
                    durationSec={store.durationSec}
                    selection={store.selection}
                    trim={store.params.trim}
                    onChangeSelection={store.setSelection}
                    onPatchTrim={store.patchTrim}
                    onTrimToSelection={store.trimToSelection}
                    onCutSelection={store.cutSelection}
                    onSilenceSelection={store.silenceSelection}
                    onSplitAtPlayhead={store.splitAtPlayhead}
                    onDuplicateSelection={store.duplicateSelection}
                    onInsertSilence={store.insertSilenceAtPlayhead}
                    onAutoRemoveSilence={store.autoRemoveSilence}
                    onReverseAudio={store.reverseAudio}
                  />
                )}

                {store.activeMode === 'speed' && (
                  <SpeedStretchPanel
                    durationSec={store.durationSec}
                    effectiveDurationSec={store.effectiveDurationSec}
                    selection={store.selection}
                    speed={store.params.speed}
                    onPatchSpeed={store.patchSpeed}
                    onBakeSpeedToSelection={store.bakeSpeedToSelection}
                  />
                )}

                {store.activeMode === 'pitch' && (
                  <PitchTimbrePanel
                    pitch={store.params.pitch}
                    detectedPitch={store.detectedPitch}
                    onPatchPitch={store.patchPitch}
                    onApplyVoicePreset={store.applyVoicePreset}
                  />
                )}

                {store.activeMode === 'fx' && (
                  <FxRackPanel
                    fx={store.params.fx}
                    masterGainDb={store.params.masterGainDb}
                    onPatchFx={store.patchFx}
                    onChangeMasterGainDb={store.setMasterGainDb}
                    onApplyComboPreset={store.applyMasterComboPreset}
                  />
                )}

                {store.activeMode === 'aiLab' && (
                  <AudioAiLabPanel
                    editorSourceFile={store.sourceFile}
                    isAdminUser={isAdminUser}
                    onImportResultIntoEditor={store.importFile}
                  />
                )}

                {store.activeMode === 'export' && (
                  <AudioExportPanel
                    sourceMeta={store.sourceMeta}
                    selection={store.selection}
                    exportOptions={store.exportOptions}
                    isExporting={store.isExporting}
                    exportProgress={store.exportProgress}
                    exportStage={store.exportStage}
                    lastExport={store.lastExport}
                    cloudJob={store.cloudJob}
                    isCloudBusy={store.isCloudBusy}
                    isAdminUser={isAdminUser}
                    onChangeExportOptions={(patch) =>
                      store.setExportOptions((prev) => ({ ...prev, ...patch }))
                    }
                    onStartLocalExport={() => void store.startLocalExport()}
                    onCancelLocalExport={store.cancelLocalExport}
                    onStartCloudRender={() => void store.startCloudAudioRender()}
                    onCancelCloudRender={() => void store.cancelCloudAudioRender()}
                    onResetCloudJob={store.resetCloudAudioJob}
                  />
                )}
              </section>
            </>
          )}
        </main>

        {/* Drag-and-Drop Overlay */}
        {isDragOver && (
          <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center bg-black/70 backdrop-blur-sm">
            <div className="rounded-3xl border-2 border-dashed border-lime-300 bg-black/80 px-10 py-8 text-center space-y-2">
              <Upload className="w-10 h-10 text-lime-300 mx-auto" />
              <div className="text-lg font-extrabold text-white">أفلت الملف الصوتي أو الفيديو هنا</div>
            </div>
          </div>
        )}

        <UserHistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          tool="audioEdit"
          category="tools"
        />
      </div>
    </StudioGlassShell>
  );
}

export default AudioEditPage;
