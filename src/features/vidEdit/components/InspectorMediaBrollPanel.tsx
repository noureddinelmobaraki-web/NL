/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * B-Roll Image Generator, Voiceover Studio Synthesis, and 2.5D BG RE Parallax Split panel.
 * Reuses NL's existing studio tools inside Vid Edit with zero provider branding.
 */

import { useState } from 'react';
import { ImagePlus, Layers, Loader2, Mic } from 'lucide-react';
import { OFFICIAL_TTS_VOICES } from '../../txtToAudio/ttsConstants';
import {
  generateTimelineBrollImage,
  generateTimelineVoiceover,
  splitExistingClipTo25dParallax,
} from '../brollAndCutoutHelpers';
import type {
  AnyClip,
  MediaAssetItem,
  MediaClip,
  VidEditOperation,
  VidProjectState,
} from '../vidEdit.types';

export interface InspectorMediaBrollPanelProps {
  project: VidProjectState;
  selectedClip: AnyClip | null;
  playheadSec: number;
  onApplyOps: (ops: VidEditOperation[], recordHistory?: boolean) => void;
  onAddAssets: (assets: MediaAssetItem[]) => void;
}

export function InspectorMediaBrollPanel({
  project,
  selectedClip,
  playheadSec,
  onApplyOps,
  onAddAssets,
}: InspectorMediaBrollPanelProps) {
  const [brollPrompt, setBrollPrompt] = useState('');
  const [brollBusy, setBrollBusy] = useState(false);

  const [voScript, setVoScript] = useState('');
  const [voVoice, setVoVoice] = useState(OFFICIAL_TTS_VOICES[0]?.name || 'Charon');
  const [voStyle, setVoStyle] = useState('');
  const [voBusy, setVoBusy] = useState(false);

  const [parallaxBusy, setParallaxBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const selectedImageClip: MediaClip | null =
    selectedClip && 'kind' in selectedClip && selectedClip.kind === 'image'
      ? (selectedClip as MediaClip)
      : null;

  const handleGenerateBroll = async () => {
    if (!brollPrompt.trim() || brollBusy) return;
    setBrollBusy(true);
    setError(null);
    setStatusNote(null);
    try {
      const videoTrack = project.tracks.find((t) => t.kind === 'video') ?? project.tracks[0];
      const { asset, clip } = await generateTimelineBrollImage({
        prompt: brollPrompt.trim(),
        aspectRatio: project.aspectRatio,
        targetTrackId: videoTrack.id,
        startSec: playheadSec,
        durationSec: 4,
      });
      onAddAssets([asset]);
      onApplyOps([{ type: 'addMediaClip', clip }]);
      setBrollPrompt('');
      setStatusNote('تم إضافة مشهد B-Roll إلى المسار.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر توليد الصورة.');
    } finally {
      setBrollBusy(false);
    }
  };

  const handleSplitParallax = async () => {
    if (!selectedImageClip || parallaxBusy) return;
    setParallaxBusy(true);
    setError(null);
    setStatusNote(null);
    try {
      const res = await splitExistingClipTo25dParallax(project, selectedImageClip);
      onAddAssets(res.assets);
      onApplyOps(res.operations);
      setStatusNote('تم فصل العنصر إلى طبقتي عمق 2.5D Parallax.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر فصل الخلفية.');
    } finally {
      setParallaxBusy(false);
    }
  };

  const handleGenerateVoiceover = async () => {
    if (!voScript.trim() || voBusy) return;
    setVoBusy(true);
    setError(null);
    setStatusNote(null);
    try {
      const audioTrack = project.tracks.find((t) => t.kind === 'audio') ?? project.tracks[0];
      const { asset, clip } = await generateTimelineVoiceover({
        script: voScript.trim(),
        voice: voVoice,
        stylePrompt: voStyle.trim(),
        targetTrackId: audioTrack.id,
        startSec: playheadSec,
      });
      onAddAssets([asset]);
      onApplyOps([{ type: 'addAudioClip', clip }]);
      setVoScript('');
      setStatusNote('تمت إضافة التعليق الصوتي إلى مسار الصوت.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر توليد التعليق الصوتي.');
    } finally {
      setVoBusy(false);
    }
  };

  return (
    <div className="space-y-3.5 text-xs">
      {error && (
        <div className="rounded-lg bg-red-950/40 border border-red-400/30 px-3 py-2 text-[11px] text-red-200">
          {error}
        </div>
      )}
      {statusNote && (
        <div className="rounded-lg bg-[#111113] border border-white/20 px-3 py-2 text-[11px] text-white/90">
          {statusNote}
        </div>
      )}

      {/* B-Roll Image Generation */}
      <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2.5">
        <div className="font-semibold text-white flex items-center gap-1.5">
          <ImagePlus size={14} />
          <span>توليد مشهد / صورة B-Roll</span>
        </div>
        <textarea
          rows={2}
          dir="auto"
          value={brollPrompt}
          onChange={(e) => setBrollPrompt(e.target.value)}
          placeholder="صف المشهد المطلوب إضافته عند المؤشر..."
          className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-[11px] resize-none focus:outline-none focus:border-white/35"
        />
        <button
          type="button"
          disabled={!brollPrompt.trim() || brollBusy}
          onClick={() => void handleGenerateBroll()}
          className="w-full py-2 rounded bg-white text-black font-semibold text-[11px] hover:bg-white/90 disabled:opacity-40 flex items-center justify-center gap-1.5"
        >
          {brollBusy ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>جاري الرسم السينمائي...</span>
            </>
          ) : (
            <span>توليد وإدراج في التايملاين</span>
          )}
        </button>
      </div>

      {/* 2.5D BG RE Parallax Split */}
      <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2">
        <div className="font-semibold text-white flex items-center gap-1.5">
          <Layers size={14} />
          <span>فصل العنصر لصنع عمق 2.5D Parallax</span>
        </div>
        <p className="text-[11px] text-white/55">
          يفصل الصورة المحددة محلياً إلى طبقة خلفية ضبابية بطيئة وعنصر أمامي متحرك بعمق سينمائي.
        </p>
        <button
          type="button"
          disabled={!selectedImageClip || parallaxBusy}
          onClick={() => void handleSplitParallax()}
          className="w-full py-2 rounded bg-black border border-white/20 text-white font-medium text-[11px] hover:border-white/45 disabled:opacity-40 flex items-center justify-center gap-1.5"
        >
          {parallaxBusy ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>جاري فصل الخلفية محلياً...</span>
            </>
          ) : (
            <span>فصل الصورة المحددة الآن</span>
          )}
        </button>
      </div>

      {/* Voiceover Studio */}
      <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2.5">
        <div className="font-semibold text-white flex items-center gap-1.5">
          <Mic size={14} />
          <span>توليد تعليق صوتي (Voiceover)</span>
        </div>
        <select
          value={voVoice}
          onChange={(e) => setVoVoice(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-[11px]"
        >
          {OFFICIAL_TTS_VOICES.map((v) => (
            <option key={v.name} value={v.name}>
              {v.displayLabel || v.name} — {v.accent}
            </option>
          ))}
        </select>
        <input
          type="text"
          dir="auto"
          value={voStyle}
          onChange={(e) => setVoStyle(e.target.value)}
          placeholder="توجيه الأداء (اختياري): نبرة وثائقية عميقة..."
          className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-[11px] focus:outline-none"
        />
        <textarea
          rows={2}
          dir="auto"
          value={voScript}
          onChange={(e) => setVoScript(e.target.value)}
          placeholder="اكتب نص التعليق الصوتي هنا..."
          className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-[11px] resize-none focus:outline-none focus:border-white/35"
        />
        <button
          type="button"
          disabled={!voScript.trim() || voBusy}
          onClick={() => void handleGenerateVoiceover()}
          className="w-full py-2 rounded bg-white text-black font-semibold text-[11px] hover:bg-white/90 disabled:opacity-40 flex items-center justify-center gap-1.5"
        >
          {voBusy ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>جاري توليد الصوت...</span>
            </>
          ) : (
            <span>توليد وإدراج التعليق</span>
          )}
        </button>
      </div>
    </div>
  );
}
