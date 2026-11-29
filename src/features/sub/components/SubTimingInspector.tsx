/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useState } from 'react';
import { Clock, Play, CheckCircle2 } from 'lucide-react';
import type { AlignedLine } from '../types';
import { enforceNoOverlap, getWordScript } from '../alignmentEngine';

interface SubTimingInspectorProps {
  lines: AlignedLine[];
  audioDuration: number;
  hasAudioPreview: boolean;
  onSeekAudio?: (sec: number) => void;
  onUpdateLines: (nextLines: AlignedLine[]) => void;
}

function fmtSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2).padStart(5, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

export function SubTimingInspector({
  lines,
  audioDuration,
  hasAudioPreview,
  onSeekAudio,
  onUpdateLines,
}: SubTimingInspectorProps) {
  const [editing, setEditing] = useState<{
    lineIdx: number;
    wordIdx: number;
    word: string;
    start: string;
    end: string;
  } | null>(null);

  const openEditor = (lineIdx: number, wordIdx: number) => {
    const target = lines[lineIdx]?.words[wordIdx];
    if (!target) return;
    setEditing({
      lineIdx,
      wordIdx,
      word: target.word,
      start: target.start.toFixed(2),
      end: target.end.toFixed(2),
    });
  };

  const commitEdit = () => {
    if (!editing) return;
    const parsedStart = Number.parseFloat(editing.start);
    const parsedEnd = Number.parseFloat(editing.end);
    const trimmedWord = editing.word.trim();

    if (!trimmedWord || !Number.isFinite(parsedStart) || !Number.isFinite(parsedEnd)) {
      setEditing(null);
      return;
    }

    const safeStart = Math.max(0, parsedStart);
    const safeEnd = Math.max(safeStart + 0.04, parsedEnd);

    const cloned: AlignedLine[] = lines.map((line, lIdx) => {
      if (lIdx !== editing.lineIdx) return line;
      const nextWords = line.words.map((w, wIdx) =>
        wIdx === editing.wordIdx
          ? {
              ...w,
              word: trimmedWord,
              start: safeStart,
              end: safeEnd,
              matched: true,
            }
          : w,
      );
      return {
        ...line,
        text: nextWords.map((w) => w.word).join(' '),
        start: Math.min(line.start, nextWords[0]?.start ?? line.start),
        end: Math.max(line.end, nextWords[nextWords.length - 1]?.end ?? line.end),
        words: nextWords,
      };
    });

    const healed = enforceNoOverlap(cloned, 0.02, 0.25, audioDuration);
    onUpdateLines(healed);
    setEditing(null);
  };

  if (lines.length === 0) return null;

  return (
    <section
      className="rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl overflow-hidden"
      aria-label="فاحص وتعديل توقيت الكلمات"
    >
      <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-sky-400 shrink-0" />
          <h3 className="text-sm font-bold text-white">فاحص توقيت الكلمات التفاعلي</h3>
        </div>
        <span className="text-xs text-slate-400">
          اضغط على أي كلمة لتعديل نصها أو توقيتها — تتحدث كل الملفات وملف ZIP فوراً
        </span>
      </div>

      {/* Inline Editor Bar when a word is selected */}
      {editing && (
        <div className="px-5 py-3 bg-sky-500/10 border-b border-sky-400/20 flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-sky-300">
            تعديل الكلمة (سطر {editing.lineIdx + 1}):
          </span>
          <input
            type="text"
            value={editing.word}
            onChange={(e) => setEditing({ ...editing, word: e.target.value })}
            dir="auto"
            className="h-9 px-3 rounded-lg bg-slate-950/90 border border-white/15 text-sm text-white min-w-[130px] focus:outline-none focus:border-sky-400"
          />
          <label className="flex items-center gap-1.5 text-xs text-slate-300" dir="ltr">
            <span>Start (s)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={editing.start}
              onChange={(e) => setEditing({ ...editing, start: e.target.value })}
              className="w-24 h-9 px-2.5 rounded-lg bg-slate-950/90 border border-white/15 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-sky-400"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-300" dir="ltr">
            <span>End (s)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={editing.end}
              onChange={(e) => setEditing({ ...editing, end: e.target.value })}
              className="w-24 h-9 px-2.5 rounded-lg bg-slate-950/90 border border-white/15 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-sky-400"
            />
          </label>
          <button
            type="button"
            onClick={commitEdit}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>حفظ التعديل</span>
          </button>
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-slate-200 cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      )}

      {/* Scrollable Aligned Lines */}
      <div className="max-h-[460px] overflow-y-auto divide-y divide-white/[0.06]">
        {lines.map((line, lIdx) => {
          const isRtlLine = getWordScript(line.text) === 'ar';
          return (
            <div key={line.line_idx} className="px-5 py-3.5 flex flex-col gap-2.5 hover:bg-white/[0.02]">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                <div className="flex items-center gap-2 font-mono tabular-nums" dir="ltr">
                  <span className="text-slate-500">#{lIdx + 1}</span>
                  <span>
                    {fmtSec(line.start)} → {fmtSec(line.end)}
                  </span>
                </div>
                {hasAudioPreview && onSeekAudio && (
                  <button
                    type="button"
                    onClick={() => onSeekAudio(line.start)}
                    className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>استماع للسطر</span>
                  </button>
                )}
              </div>

              <div
                className="flex flex-wrap gap-1.5"
                dir={isRtlLine ? 'rtl' : 'ltr'}
              >
                {line.words.map((w, wIdx) => {
                  const isSelected =
                    editing?.lineIdx === lIdx && editing?.wordIdx === wIdx;
                  return (
                    <button
                      key={`${lIdx}-${wIdx}`}
                      type="button"
                      onClick={() => openEditor(lIdx, wIdx)}
                      className={`group inline-flex flex-col items-start px-2.5 py-1.5 rounded-lg border text-right transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-500/25 border-sky-400 text-white'
                          : w.matched
                            ? 'bg-slate-950/75 border-white/10 hover:border-sky-400/50 text-slate-100'
                            : 'bg-amber-500/10 border-amber-400/30 hover:border-amber-300/60 text-amber-100'
                      }`}
                    >
                      <span className="text-sm font-medium leading-tight">{w.word}</span>
                      <span
                        className="text-[10px] font-mono tabular-nums text-slate-400 group-hover:text-sky-300 mt-0.5"
                        dir="ltr"
                      >
                        {w.start.toFixed(2)}–{w.end.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
