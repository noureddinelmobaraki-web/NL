/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Smart Tools Inspector Tab: 2D Object Tracking, Auto Silence Removal, and 1-Click Auto-Captions.
 */

import { useState } from 'react';
import {
  Captions,
  Crosshair,
  Focus,
  Loader2,
  Scissors,
  Trash2,
} from 'lucide-react';
import type { SubLanguage } from '../../sub/types';
import {
  buildSilenceRemovalOperations,
  decodeMediaClipAudioAndAnalyzeSilence,
} from '../audioSilenceRemover';
import { generateAutoCaptionsFromTimeline } from '../autoCaptionsClient';
import { runObjectTrackingOnClip, type NormalizedBox } from '../objectTracker2d';
import type { AnyClip, MediaAssetItem, MediaClip, VidEditOperation, VidProjectState } from '../vidEdit.types';
import { InspectorMediaBrollPanel } from './InspectorMediaBrollPanel';

export interface InspectorSmartToolsTabProps {
  project: VidProjectState;
  selectedClip: AnyClip | null;
  playheadSec: number;
  isRoiMode: boolean;
  pendingRoi: NormalizedBox | null;
  onToggleRoiMode: () => void;
  onClearRoi: () => void;
  onApplyOps: (ops: VidEditOperation[], recordHistory?: boolean) => void;
  onAddAssets: (assets: MediaAssetItem[]) => void;
}

export function InspectorSmartToolsTab({
  project,
  selectedClip,
  playheadSec,
  isRoiMode,
  pendingRoi,
  onToggleRoiMode,
  onClearRoi,
  onApplyOps,
  onAddAssets,
}: InspectorSmartToolsTabProps) {
  const [trackLabel, setTrackLabel] = useState('الهدف 1');
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [trackingPct, setTrackingPct] = useState(0);

  const [silenceDb, setSilenceDb] = useState(-32);
  const [minSilenceSec, setMinSilenceSec] = useState(0.55);
  const [silenceBusy, setSilenceBusy] = useState(false);
  const [silenceResultMsg, setSilenceResultMsg] = useState<string | null>(null);

  const [captionLang, setCaptionLang] = useState<SubLanguage>('auto');
  const [captionsBusy, setCaptionsBusy] = useState(false);
  const [captionsMsg, setCaptionsMsg] = useState<string | null>(null);

  const [toolError, setToolError] = useState<string | null>(null);

  const selectedMedia =
    selectedClip && 'kind' in selectedClip && (selectedClip.kind === 'video' || selectedClip.kind === 'image' || selectedClip.kind === 'cutout')
      ? (selectedClip as MediaClip)
      : project.mediaClips.find((c) => c.kind === 'video') ?? null;

  const selectedAudioSource =
    selectedClip && 'sourceUrl' in selectedClip
      ? selectedClip
      : project.mediaClips.find((c) => c.kind === 'video') ?? project.audioClips[0] ?? null;

  const handleStartTracking = async () => {
    if (!selectedMedia || selectedMedia.kind !== 'video') {
      setToolError('اختر مقطع فيديو أولاً لتشغيل التتبّع.');
      return;
    }
    if (!pendingRoi) {
      setToolError('اسحب مربعاً حول الجسم داخل شاشة المعاينة أولاً.');
      return;
    }
    setToolError(null);
    setTrackingBusy(true);
    setTrackingPct(0);
    try {
      const trackPath = await runObjectTrackingOnClip({
        clip: selectedMedia,
        initialBoxNorm: pendingRoi,
        label: trackLabel.trim() || 'الهدف 1',
        sampleFps: 10,
        onProgress: setTrackingPct,
      });
      onApplyOps([{ type: 'addObjectTrack', track: trackPath }]);
      onClearRoi();
    } catch (err) {
      setToolError(err instanceof Error ? err.message : 'فشل التتبّع البصري.');
    } finally {
      setTrackingBusy(false);
    }
  };

  const handleSilenceRemoval = async () => {
    if (!selectedAudioSource) {
      setToolError('أضف مقطع فيديو أو صوت أولاً لتحليل الصمت.');
      return;
    }
    setToolError(null);
    setSilenceResultMsg(null);
    setSilenceBusy(true);
    try {
      const analysis = await decodeMediaClipAudioAndAnalyzeSilence(selectedAudioSource, {
        thresholdDb: silenceDb,
        minSilenceDurationSec: minSilenceSec,
      });
      if (analysis.silentSpans.length === 0 || analysis.removedDurationSec <= 0.05) {
        setSilenceResultMsg('لم يتم رصد فترات صمت طويلة بالعتبة الحالية.');
      } else {
        const ops = buildSilenceRemovalOperations(selectedAudioSource.id, analysis);
        onApplyOps(ops);
        setSilenceResultMsg(
          `تم حذف ${analysis.silentSpans.length} فترة صمت وتوفير ${analysis.removedDurationSec.toFixed(1)}s`,
        );
      }
    } catch (err) {
      setToolError(err instanceof Error ? err.message : 'تعذّر تحليل الصوت محلياً.');
    } finally {
      setSilenceBusy(false);
    }
  };

  const handleAutoCaptions = async () => {
    setToolError(null);
    setCaptionsMsg(null);
    setCaptionsBusy(true);
    try {
      const capTrack =
        project.tracks.find((t) => t.kind === 'caption') ?? project.tracks[0];
      const clips = await generateAutoCaptionsFromTimeline({
        project,
        targetTrackId: capTrack.id,
        language: captionLang,
        onProgress: (_pct, msg) => setCaptionsMsg(msg),
      });
      onApplyOps([{ type: 'replaceCaptionClips', trackId: capTrack.id, clips }]);
    } catch (err) {
      setToolError(err instanceof Error ? err.message : 'تعذّر استخراج الترجمة التلقائية.');
    } finally {
      setCaptionsBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {toolError && (
        <div className="rounded-lg bg-red-950/40 border border-red-400/30 px-3 py-2 text-[11px] text-red-200">
          {toolError}
        </div>
      )}

      {/* 1. 2D Object Tracking */}
      <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Crosshair size={14} />
            <span>تتبّع جسم في الفيديو</span>
          </span>
        </div>

        <input
          type="text"
          value={trackLabel}
          onChange={(e) => setTrackLabel(e.target.value)}
          placeholder="اسم المسار المتتبّع"
          className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-xs focus:outline-none focus:border-white/35"
        />

        <div className="flex gap-2">
          <button
            type="button"
            disabled={!selectedMedia || selectedMedia.kind !== 'video'}
            onClick={onToggleRoiMode}
            className={`flex-1 py-1.5 px-2 rounded border text-[11px] transition-colors ${
              isRoiMode
                ? 'bg-white text-black border-white font-semibold'
                : 'bg-black text-white/80 border-white/15 hover:text-white'
            } disabled:opacity-40`}
          >
            {isRoiMode ? 'إلغاء التحديد' : 'تحديد مربع الهدف'}
          </button>

          <button
            type="button"
            disabled={!pendingRoi || trackingBusy}
            onClick={handleStartTracking}
            className="flex-1 py-1.5 px-2 rounded bg-white text-black font-semibold text-[11px] hover:bg-white/90 disabled:opacity-40 flex items-center justify-center gap-1"
          >
            {trackingBusy ? (
              <>
                <Loader2 size={12} className="animate-spin" />
                <span className="font-mono tabular-nums">{trackingPct}%</span>
              </>
            ) : (
              <span>بدء التتبّع</span>
            )}
          </button>
        </div>

        {project.objectTracks.length > 0 && (
          <div className="pt-1 space-y-1.5 border-t border-white/10">
            {project.objectTracks.map((tr) => {
              const isReframe = project.autoReframeTrackId === tr.id;
              return (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-1.5 bg-black/60 border border-white/10 rounded px-2 py-1.5"
                >
                  <span className="truncate text-[11px] text-white/90">
                    {tr.label} ({tr.samples.length})
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onApplyOps([
                          {
                            type: 'setProjectSettings',
                            patch: { autoReframeTrackId: isReframe ? null : tr.id },
                          },
                        ])
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] border flex items-center gap-1 ${
                        isReframe
                          ? 'bg-white text-black border-white font-semibold'
                          : 'text-white/65 border-white/15 hover:text-white'
                      }`}
                      title="توسيط تلقائي 9:16"
                    >
                      <Focus size={10} />
                      <span>9:16</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyOps([{ type: 'deleteObjectTrack', trackPathId: tr.id }])}
                      className="p-1 text-white/45 hover:text-red-300"
                      title="حذف التتبّع"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Auto Silence Removal */}
      <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2.5">
        <div className="font-semibold text-white flex items-center gap-1.5">
          <Scissors size={14} />
          <span>إزالة الصمت تلقائياً</span>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-white/70">
            <span>حساسية الصوت</span>
            <span className="font-mono tabular-nums">{silenceDb} dB</span>
          </div>
          <input
            type="range"
            min={-45}
            max={-20}
            step={1}
            value={silenceDb}
            onChange={(e) => setSilenceDb(Number(e.target.value))}
            className="w-full accent-white"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-white/70">
            <span>أقل مدة صمت</span>
            <span className="font-mono tabular-nums">{minSilenceSec.toFixed(2)}s</span>
          </div>
          <input
            type="range"
            min={0.35}
            max={2.0}
            step={0.05}
            value={minSilenceSec}
            onChange={(e) => setMinSilenceSec(Number(e.target.value))}
            className="w-full accent-white"
          />
        </div>

        <button
          type="button"
          disabled={!selectedAudioSource || silenceBusy}
          onClick={handleSilenceRemoval}
          className="w-full py-2 rounded bg-white text-black font-semibold text-[11px] hover:bg-white/90 disabled:opacity-40 flex items-center justify-center gap-1.5"
        >
          {silenceBusy ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>تحليل الطاقة الصوتية...</span>
            </>
          ) : (
            <span>قص فترات الصمت الآن</span>
          )}
        </button>

        {silenceResultMsg && (
          <p className="text-[11px] text-white/80 bg-black/50 border border-white/10 rounded px-2.5 py-1.5">
            {silenceResultMsg}
          </p>
        )}
      </div>

      {/* 3. 1-Click Auto Captions */}
      <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2.5">
        <div className="font-semibold text-white flex items-center gap-1.5">
          <Captions size={14} />
          <span>الترجمة التلقائية المتزامنة</span>
        </div>

        <select
          value={captionLang}
          onChange={(e) => setCaptionLang(e.target.value as SubLanguage)}
          className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-xs focus:outline-none"
        >
          <option value="auto">كشف تلقائي (عربي / إنجليزي)</option>
          <option value="ar">العربية</option>
          <option value="en">الإنجليزية</option>
          <option value="fr">الفرنسية</option>
        </select>

        <button
          type="button"
          disabled={captionsBusy || (project.mediaClips.length === 0 && project.audioClips.length === 0)}
          onClick={handleAutoCaptions}
          className="w-full py-2 rounded bg-white text-black font-semibold text-[11px] hover:bg-white/90 disabled:opacity-40 flex items-center justify-center gap-1.5"
        >
          {captionsBusy ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>{captionsMsg || 'جاري التفريغ...'}</span>
            </>
          ) : (
            <span>توليد ترجمة بضغطة واحدة</span>
          )}
        </button>

        {!captionsBusy && captionsMsg && (
          <p className="text-[11px] text-white/80 bg-black/50 border border-white/10 rounded px-2.5 py-1.5">
            {captionsMsg}
          </p>
        )}
      </div>

      {/* 4. AI B-Roll, 2.5D BG RE Parallax Split & Voiceover Studio */}
      <InspectorMediaBrollPanel
        project={project}
        selectedClip={selectedClip}
        playheadSec={playheadSec}
        onApplyOps={onApplyOps}
        onAddAssets={onAddAssets}
      />
    </div>
  );
}
