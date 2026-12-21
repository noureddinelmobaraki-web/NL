import React, { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileAudio,
  FileText,
  Palette,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LineMode, TimedLine } from '../types/editorial.types';
import { cueHasCustomColors, cueUniqueColors } from '../utils/colorStudio';

export interface LyricsAndAudioPanelProps {
  lines: TimedLine[];
  rawSubtitleText: string;
  onRawSubtitleTextChange: (txt: string) => void;
  onSyncSubtitles: (raw?: string, filenameHint?: string) => void;
  onLoadDemoSubtitles: () => void;
  onDownloadTimedJson: () => void;
  onToggleLineMode: (lineIndex: number, nextMode?: LineMode) => void;
  onSeekTo: (sec: number) => void;
  currentTimeSec: number;
  selectedLineIndices: number[];
  onToggleSelectLine: (lineIndex: number) => void;
  onSelectAllLines: () => void;
  onClearSelectedLines: () => void;
  onOpenColorStudio: (lineIndex: number) => void;
  audioFileName: string | null;
  hasAudio: boolean;
  durationSec: number;
  onUploadAudioFile: (file: File) => Promise<void>;
  onClearAudio: () => void;
}

function fmtShortTime(sec: number): string {
  const s = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export const LyricsAndAudioPanel: React.FC<LyricsAndAudioPanelProps> = ({
  lines,
  rawSubtitleText,
  onRawSubtitleTextChange,
  onSyncSubtitles,
  onLoadDemoSubtitles,
  onDownloadTimedJson,
  onToggleLineMode,
  onSeekTo,
  currentTimeSec,
  selectedLineIndices,
  onToggleSelectLine,
  onSelectAllLines,
  onClearSelectedLines,
  onOpenColorStudio,
  audioFileName,
  hasAudio,
  durationSec,
  onUploadAudioFile,
  onClearAudio,
}) => {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const subInputRef = useRef<HTMLInputElement | null>(null);
  const [lineFilter, setLineFilter] = useState('');
  const [editorExpanded, setEditorExpanded] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedLineIndices), [selectedLineIndices]);

  const activeLineIdx = useMemo(() => {
    for (let i = 0; i < lines.length; i++) {
      if (currentTimeSec >= lines[i].start && currentTimeSec <= lines[i].end + 0.08) {
        return i;
      }
    }
    return -1;
  }, [lines, currentTimeSec]);

  const filteredLines = useMemo(() => {
    const q = lineFilter.trim().toLowerCase();
    if (!q) return lines.map((line, index) => ({ line, index }));
    return lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.text.toLowerCase().includes(q));
  }, [lines, lineFilter]);

  const handleSubtitleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onRawSubtitleTextChange(text);
      onSyncSubtitles(text, file.name);
    } finally {
      e.target.value = '';
    }
  };

  const handleAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await onUploadAudioFile(file);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* 1. Audio Track Upload */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-white">
            <FileAudio className="w-4 h-4 text-neutral-300" />
            <span>الملف الصوتي</span>
          </div>
          {hasAudio && (
            <button
              type="button"
              onClick={onClearAudio}
              className="inline-flex items-center gap-1 text-[11px] text-neutral-400 hover:text-red-400 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>إزالة</span>
            </button>
          )}
        </div>

        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.aac"
          onChange={handleAudioFile}
          className="hidden"
        />

        <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/70 px-3 py-2.5">
          <div className="min-w-0">
            <div className="text-white font-medium truncate">
              {audioFileName || 'لا يوجد ملف صوتي مرفق (تشغيل بساعة داخلية)'}
            </div>
            <div className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
              المدة: {fmtShortTime(durationSec)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white text-black font-bold text-[11px] hover:bg-neutral-200 transition-colors shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>رفع صوت</span>
          </button>
        </div>
      </section>

      {/* 2. Subtitles Import & Raw Editor */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-white">
            <FileText className="w-4 h-4 text-neutral-300" />
            <span>الكلمات الموقّتة (JSON / ASS / SRT / LRC)</span>
          </div>
          <span className="text-[11px] text-neutral-400 tabular-nums">{lines.length} سطر</span>
        </div>

        <input
          ref={subInputRef}
          type="file"
          accept=".json,.ass,.srt,.vtt,.lrc,.sbv,.txt"
          onChange={handleSubtitleFile}
          className="hidden"
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => subInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg bg-white text-black font-bold text-[11px] hover:bg-neutral-200 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>استيراد ملف</span>
          </button>
          <button
            type="button"
            onClick={() => onSyncSubtitles()}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg border border-white/15 bg-[#111113] text-white font-semibold text-[11px] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>مزامنة النص</span>
          </button>
          <button
            type="button"
            onClick={onLoadDemoSubtitles}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg border border-white/15 bg-[#111113] text-neutral-200 font-medium text-[11px] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>مثال تجريبي</span>
          </button>
          <button
            type="button"
            onClick={onDownloadTimedJson}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg border border-white/15 bg-[#111113] text-neutral-200 font-medium text-[11px] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تنزيل JSON</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] text-neutral-400">
              محرر الكلمات الخام (يدعم JSON الموقّت بالكلمات أو SRT / ASS / LRC)
            </label>
            <button
              type="button"
              onClick={() => setEditorExpanded((v) => !v)}
              className="text-[11px] text-neutral-300 hover:text-white underline cursor-pointer"
            >
              {editorExpanded ? 'تصغير المحرر' : 'توسيع المحرر'}
            </button>
          </div>
          <textarea
            value={rawSubtitleText}
            onChange={(e) => onRawSubtitleTextChange(e.target.value)}
            rows={editorExpanded ? 12 : 4}
            dir="ltr"
            spellCheck={false}
            placeholder="الصق JSON الموقّت أو SRT أو ASS أو LRC هنا ثم اضغط مزامنة النص..."
            className="w-full rounded-lg border border-white/12 bg-black p-2.5 font-mono text-base lg:text-[11px] leading-relaxed text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-white/35 resize-y"
          />
        </div>
      </section>

      {/* 3. Interactive Line List: Roll/Interrupt + Multi-Select + Color Studio */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="font-bold text-white">إدارة السطور والألوان (Roll / Interrupt)</div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSelectAllLines}
              className="px-2 py-1 rounded-md border border-white/12 bg-[#111113] text-[11px] text-neutral-300 hover:text-white cursor-pointer"
            >
              تحديد الكل
            </button>
            {selectedLineIndices.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onClearSelectedLines}
                  className="px-2 py-1 rounded-md border border-white/12 bg-[#111113] text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                >
                  إلغاء ({selectedLineIndices.length})
                </button>
                <button
                  type="button"
                  onClick={() => onOpenColorStudio(selectedLineIndices[0])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-black text-[11px] font-bold hover:bg-neutral-200 cursor-pointer"
                >
                  <Palette className="w-3 h-3" />
                  <span>تلوين المحدد</span>
                </button>
              </>
            )}
          </div>
        </div>

        <input
          type="text"
          value={lineFilter}
          onChange={(e) => setLineFilter(e.target.value)}
          placeholder="ابحث داخل السطور..."
          className="w-full h-8 px-2.5 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white/35"
        />

        <div className="max-h-96 overflow-y-auto space-y-1.5 pr-0.5">
          {filteredLines.length === 0 ? (
            <div className="py-8 text-center text-neutral-500">
              لا توجد سطور مطابقة. استورد ملفاً أو جرّب المثال التجريبي.
            </div>
          ) : (
            filteredLines.map(({ line, index }) => {
              const isSelected = selectedSet.has(index);
              const isActive = index === activeLineIdx;
              const isInterrupt = line.mode === 'interrupt';
              const hasColors = cueHasCustomColors(line);
              const uniqueColors = hasColors ? cueUniqueColors(line, 4) : [];

              return (
                <div
                  key={`${line.line_id}_${index}`}
                  className={`rounded-lg border p-2 transition-colors ${
                    isActive
                      ? 'border-white/45 bg-white/[0.07]'
                      : isSelected
                        ? 'border-white/25 bg-[#141418]'
                        : 'border-white/8 bg-black/60 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleSelectLine(index)}
                      className="mt-0.5 text-neutral-400 hover:text-white shrink-0 cursor-pointer"
                      aria-label={`تحديد السطر ${index + 1}`}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-white" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <button
                          type="button"
                          onClick={() => onSeekTo(line.start)}
                          className="inline-flex items-center gap-1 text-[10px] text-neutral-400 hover:text-white tabular-nums cursor-pointer"
                          title="الانتقال لتوقيت السطر"
                        >
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>
                            #{index + 1} · {fmtShortTime(line.start)} → {fmtShortTime(line.end)}
                          </span>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {uniqueColors.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 ml-1">
                              {uniqueColors.map((hex) => (
                                <span
                                  key={hex}
                                  className="w-2.5 h-2.5 rounded-full border border-white/25"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onToggleLineMode(index, isInterrupt ? 'roll' : 'interrupt')
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                              isInterrupt
                                ? 'bg-white text-black'
                                : 'bg-[#18181b] text-neutral-300 border border-white/12 hover:text-white'
                            }`}
                            title="التبديل بين نمط التمرير (Roll) والمقاطعة المركزية (Interrupt)"
                          >
                            {isInterrupt ? 'Interrupt' : 'Roll'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenColorStudio(index)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-white/12 bg-[#111113] text-[10px] text-neutral-200 hover:bg-white hover:text-black transition-colors cursor-pointer"
                            title="تلوين الأحرف والكلمات والقافية"
                          >
                            <Palette className="w-3 h-3" />
                            <span>تلوين</span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSeekTo(line.start)}
                        dir={line.isRtl ? 'rtl' : 'ltr'}
                        className="w-full text-right text-xs text-neutral-100 leading-relaxed break-words cursor-pointer"
                      >
                        {line.text}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
