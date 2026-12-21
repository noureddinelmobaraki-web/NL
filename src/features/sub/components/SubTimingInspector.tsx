/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Full Synchronized Audio + Interactive Word-Timing Editor for Sub Studio:
 * - requestAnimationFrame playhead tracking with live active-word & active-line illumination
 * - Auto-scroll to active line + Play/Loop selected line
 * - Global timing shift (-200ms/-50ms/+50ms/+200ms/custom ms) + Undo stack + Re-normalize overlaps
 * - Inline word editor with text, start/end nudges (-50ms/+50ms), Snap Start/End to Playhead,
 *   Add word after, and Delete word
 * - Instant in-browser regeneration of all subtitle formats & ZIP without re-running Whisper
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crosshair,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type { AlignedLine } from '../types';
import {
  applyTimingOffsetToLines,
  enforceNoOverlap,
  getWordScript,
} from '../alignmentEngine';
import { SubSyncedPlayerBar } from './SubSyncedPlayerBar';

export interface SubTimingInspectorProps {
  lines: AlignedLine[];
  audioDuration: number;
  audioElRef: React.RefObject<HTMLAudioElement | null>;
  hasAudioPreview: boolean;
  isPlaying: boolean;
  isDirty: boolean;
  onUpdateLines: (nextLines: AlignedLine[]) => void;
  onRebuildExports: () => void;
}

interface SelectedWordEdit {
  lineIdx: number;
  wordIdx: number;
  word: string;
  start: string;
  end: string;
}

function fmtSec(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = (Math.max(0, sec) % 60).toFixed(2).padStart(5, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

function roundTime(v: number): number {
  return Math.round(Math.max(0, v) * 1000) / 1000;
}

function findActivePos(
  lines: AlignedLine[],
  t: number,
  hasAudioPreview: boolean,
): { lineIdx: number; wordIdx: number } {
  if (!hasAudioPreview) return { lineIdx: -1, wordIdx: -1 };
  for (let l = 0; l < lines.length; l++) {
    const line = lines[l];
    if (t >= line.start - 0.02 && t <= line.end + 0.03) {
      for (let w = 0; w < line.words.length; w++) {
        const word = line.words[w];
        if (t >= word.start - 0.015 && t <= word.end + 0.015) {
          return { lineIdx: l, wordIdx: w };
        }
      }
      return { lineIdx: l, wordIdx: -1 };
    }
  }
  return { lineIdx: -1, wordIdx: -1 };
}

export function SubTimingInspector({
  lines,
  audioDuration,
  audioElRef,
  hasAudioPreview,
  isPlaying,
  isDirty,
  onUpdateLines,
  onRebuildExports,
}: SubTimingInspectorProps) {
  const [editing, setEditing] = useState<SelectedWordEdit | null>(null);
  const [undoStack, setUndoStack] = useState<AlignedLine[][]>([]);
  const [activePos, setActivePos] = useState<{ lineIdx: number; wordIdx: number }>({
    lineIdx: -1,
    wordIdx: -1,
  });
  const [seekVersion, setSeekVersion] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [loopSelectedLine, setLoopSelectedLine] = useState<boolean>(false);

  const playheadRef = useRef<number>(0);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const lastScrolledLineRef = useRef<number>(-1);

  const effectiveDuration = useMemo(() => {
    const elDur = audioElRef.current?.duration;
    if (elDur && Number.isFinite(elDur) && elDur > 0) return elDur;
    if (audioDuration > 0) return audioDuration;
    const last = lines[lines.length - 1];
    return last ? last.end : 1;
  }, [audioDuration, audioElRef, lines]);

  // Keep playbackRate synced to the shared <audio> element
  useEffect(() => {
    const el = audioElRef.current;
    if (el) {
      el.playbackRate = playbackRate;
    }
  }, [playbackRate, audioElRef, hasAudioPreview]);

  // Smooth 60fps requestAnimationFrame loop for -0.015s loopSelectedLine precision;
  // only triggers React re-renders when active lineIdx or wordIdx actually changes.
  useEffect(() => {
    const el = audioElRef.current;
    if (!el || !hasAudioPreview) {
      setActivePos((prev) =>
        prev.lineIdx === -1 && prev.wordIdx === -1 ? prev : { lineIdx: -1, wordIdx: -1 },
      );
      return;
    }

    const syncNow = () => {
      let t = el.currentTime;
      if (loopSelectedLine && editing) {
        const selLine = lines[editing.lineIdx];
        if (selLine && t >= selLine.end - 0.015) {
          el.currentTime = selLine.start;
          t = selLine.start;
        }
      }
      playheadRef.current = t;
      const next = findActivePos(lines, t, hasAudioPreview);
      setActivePos((prev) =>
        prev.lineIdx === next.lineIdx && prev.wordIdx === next.wordIdx ? prev : next,
      );
    };

    if (!isPlaying) {
      syncNow();
      return;
    }

    let rafId = 0;
    const tick = () => {
      syncNow();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, hasAudioPreview, audioElRef, loopSelectedLine, editing, lines]);

  // Auto-scroll active line inside the inspector container
  useEffect(() => {
    if (!autoScroll || !isPlaying || activePos.lineIdx < 0) return;
    if (lastScrolledLineRef.current === activePos.lineIdx) return;
    lastScrolledLineRef.current = activePos.lineIdx;
    const rowEl = lineRefs.current.get(activePos.lineIdx);
    const container = listContainerRef.current;
    if (rowEl && container) {
      const targetTop =
        rowEl.offsetTop - container.offsetTop - container.clientHeight * 0.35;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [autoScroll, isPlaying, activePos.lineIdx]);

  const pushUndoAndUpdate = useCallback(
    (nextLines: AlignedLine[]) => {
      setUndoStack((prev) => [...prev.slice(-24), lines]);
      onUpdateLines(nextLines);
    },
    [lines, onUpdateLines],
  );

  const seekAudioTo = useCallback(
    (sec: number, playImmediately = false) => {
      const el = audioElRef.current;
      const clamped = Math.max(0, Math.min(effectiveDuration, sec));
      playheadRef.current = clamped;
      const next = findActivePos(lines, clamped, hasAudioPreview);
      setActivePos((prev) =>
        prev.lineIdx === next.lineIdx && prev.wordIdx === next.wordIdx ? prev : next,
      );
      setSeekVersion((v) => v + 1);
      if (!el || !hasAudioPreview) return;
      el.currentTime = clamped;
      if (playImmediately) {
        void el.play().catch(() => {});
      }
    },
    [audioElRef, effectiveDuration, hasAudioPreview, lines],
  );

  const handleTogglePlay = useCallback(() => {
    const el = audioElRef.current;
    if (!el || !hasAudioPreview) return;
    if (el.paused) {
      el.playbackRate = playbackRate;
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [audioElRef, hasAudioPreview, playbackRate]);

  const openEditor = useCallback(
    (lineIdx: number, wordIdx: number, seekOnSelect = true) => {
      const target = lines[lineIdx]?.words[wordIdx];
      if (!target) return;
      setEditing({
        lineIdx,
        wordIdx,
        word: target.word,
        start: target.start.toFixed(2),
        end: target.end.toFixed(2),
      });
      if (seekOnSelect && hasAudioPreview) {
        seekAudioTo(target.start, false);
      }
    },
    [lines, hasAudioPreview, seekAudioTo],
  );

  const applyEditedWordValues = useCallback(
    (draft: SelectedWordEdit, keepOpen = true) => {
      const parsedStart = Number.parseFloat(draft.start);
      const parsedEnd = Number.parseFloat(draft.end);
      const trimmedWord = draft.word.trim();
      if (!trimmedWord || !Number.isFinite(parsedStart) || !Number.isFinite(parsedEnd)) {
        return;
      }

      const safeStart = roundTime(Math.max(0, parsedStart));
      const safeEnd = roundTime(Math.max(safeStart + 0.04, parsedEnd));

      const cloned: AlignedLine[] = lines.map((line, lIdx) => {
        if (lIdx !== draft.lineIdx) return line;
        const nextWords = line.words.map((w, wIdx) =>
          wIdx === draft.wordIdx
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
          start: Math.min(safeStart, nextWords[0]?.start ?? line.start),
          end: Math.max(safeEnd, nextWords[nextWords.length - 1]?.end ?? line.end),
          words: nextWords,
        };
      });

      const healed = enforceNoOverlap(cloned, 0.02, 0.2, effectiveDuration);
      pushUndoAndUpdate(healed);

      if (keepOpen) {
        const refreshed = healed[draft.lineIdx]?.words[draft.wordIdx];
        if (refreshed) {
          setEditing({
            lineIdx: draft.lineIdx,
            wordIdx: draft.wordIdx,
            word: refreshed.word,
            start: refreshed.start.toFixed(2),
            end: refreshed.end.toFixed(2),
          });
        }
      } else {
        setEditing(null);
      }
    },
    [lines, effectiveDuration, pushUndoAndUpdate],
  );

  const nudgeSelectedTime = (field: 'start' | 'end', deltaSec: number) => {
    if (!editing) return;
    const currentVal = Number.parseFloat(editing[field]);
    if (!Number.isFinite(currentVal)) return;
    const nextVal = Math.max(0, Math.min(effectiveDuration, currentVal + deltaSec));
    const nextDraft: SelectedWordEdit = {
      ...editing,
      [field]: nextVal.toFixed(2),
    };
    if (field === 'start' && nextVal >= Number.parseFloat(nextDraft.end)) {
      nextDraft.end = Math.min(effectiveDuration, nextVal + 0.08).toFixed(2);
    }
    if (field === 'end' && nextVal <= Number.parseFloat(nextDraft.start)) {
      nextDraft.start = Math.max(0, nextVal - 0.08).toFixed(2);
    }
    setEditing(nextDraft);
    applyEditedWordValues(nextDraft, true);
  };

  const snapSelectedToPlayhead = (field: 'start' | 'end') => {
    if (!editing) return;
    const liveTime = audioElRef.current ? audioElRef.current.currentTime : playheadRef.current;
    const clamped = Math.max(0, Math.min(effectiveDuration, liveTime));
    const nextDraft: SelectedWordEdit = {
      ...editing,
      [field]: clamped.toFixed(2),
    };
    if (field === 'start' && clamped >= Number.parseFloat(nextDraft.end)) {
      nextDraft.end = Math.min(effectiveDuration, clamped + 0.15).toFixed(2);
    }
    if (field === 'end' && clamped <= Number.parseFloat(nextDraft.start)) {
      nextDraft.start = Math.max(0, clamped - 0.15).toFixed(2);
    }
    setEditing(nextDraft);
    applyEditedWordValues(nextDraft, true);
  };

  const handleDeleteSelectedWord = () => {
    if (!editing) return;
    const cloned: AlignedLine[] = [];
    for (let lIdx = 0; lIdx < lines.length; lIdx++) {
      const line = lines[lIdx];
      if (lIdx !== editing.lineIdx) {
        cloned.push(line);
        continue;
      }
      const remaining = line.words.filter((_, idx) => idx !== editing.wordIdx);
      if (remaining.length === 0) continue;
      cloned.push({
        ...line,
        text: remaining.map((w) => w.word).join(' '),
        start: remaining[0].start,
        end: remaining[remaining.length - 1].end,
        words: remaining,
      });
    }
    const healed = enforceNoOverlap(cloned, 0.02, 0.2, effectiveDuration);
    pushUndoAndUpdate(healed);
    setEditing(null);
  };

  const handleAddWordAfterSelected = () => {
    if (!editing) return;
    const targetLine = lines[editing.lineIdx];
    const targetWord = targetLine?.words[editing.wordIdx];
    if (!targetLine || !targetWord) return;

    const newStart = roundTime(targetWord.end);
    const newEnd = roundTime(Math.min(effectiveDuration, newStart + 0.25));
    const insertedWord = {
      word: 'كلمة',
      start: newStart,
      end: Math.max(newStart + 0.05, newEnd),
      confidence: 1,
      matched: true,
      line_idx: editing.lineIdx,
      word_idx: editing.wordIdx + 1,
    };

    const cloned = lines.map((line, lIdx) => {
      if (lIdx !== editing.lineIdx) return line;
      const nextWords = [
        ...line.words.slice(0, editing.wordIdx + 1),
        insertedWord,
        ...line.words.slice(editing.wordIdx + 1),
      ];
      return {
        ...line,
        text: nextWords.map((w) => w.word).join(' '),
        end: Math.max(line.end, insertedWord.end),
        words: nextWords,
      };
    });

    const healed = enforceNoOverlap(cloned, 0.02, 0.2, effectiveDuration);
    pushUndoAndUpdate(healed);
    const added = healed[editing.lineIdx]?.words[editing.wordIdx + 1];
    if (added) {
      setEditing({
        lineIdx: editing.lineIdx,
        wordIdx: editing.wordIdx + 1,
        word: added.word,
        start: added.start.toFixed(2),
        end: added.end.toFixed(2),
      });
    }
  };

  const handleGlobalShift = (offsetMs: number) => {
    const shifted = applyTimingOffsetToLines(lines, offsetMs, effectiveDuration);
    pushUndoAndUpdate(shifted);
    if (editing) {
      const refreshed = shifted[editing.lineIdx]?.words[editing.wordIdx];
      if (refreshed) {
        setEditing({
          ...editing,
          start: refreshed.start.toFixed(2),
          end: refreshed.end.toFixed(2),
        });
      }
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevLines = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    onUpdateLines(prevLines);
    setEditing(null);
  };

  const handleRenormalize = () => {
    const healed = enforceNoOverlap(lines, 0.02, 0.25, effectiveDuration);
    pushUndoAndUpdate(healed);
  };

  const handlePlaySelectedLine = () => {
    if (!editing) return;
    const selLine = lines[editing.lineIdx];
    if (!selLine) return;
    seekAudioTo(selLine.start, true);
  };

  if (lines.length === 0) return null;

  return (
    <section
      className="sw-card sw-card--static overflow-x-clip"
      aria-label="فاحص وتعديل توقيت الكلمات المتزامن"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#00FFFF]/20 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#00FFFF] shrink-0" />
          <h3 className="text-sm font-bold text-white">
            المحرر التفاعلي المتزامن لتوقيت الكلمات
          </h3>
          {isDirty && (
            <span className="text-xs font-semibold text-[#FF6B35]">
              · توجد تعديلات غير مُصدّرة بعد
            </span>
          )}
        </div>
        <span className="text-xs text-[#C0C0C0]">
          اضغط على أي كلمة للانتقال الفوري وتعديل النص أو البداية والنهاية محلياً في المتصفح
        </span>
      </div>

      {/* Sticky Synchronized Audio Player + Global Timing Shift + Rebuild CTA */}
      <SubSyncedPlayerBar
        hasAudio={hasAudioPreview}
        isPlaying={isPlaying}
        audioElRef={audioElRef}
        playheadRef={playheadRef}
        seekVersion={seekVersion}
        duration={effectiveDuration}
        playbackRate={playbackRate}
        autoScroll={autoScroll}
        loopSelectedLine={loopSelectedLine}
        hasSelectedLine={Boolean(editing)}
        canUndo={undoStack.length > 0}
        isDirty={isDirty}
        onTogglePlay={handleTogglePlay}
        onSeek={(sec) => seekAudioTo(sec, false)}
        onChangeSpeed={setPlaybackRate}
        onToggleAutoScroll={() => setAutoScroll((v) => !v)}
        onPlaySelectedLine={handlePlaySelectedLine}
        onToggleLoopSelectedLine={() => setLoopSelectedLine((v) => !v)}
        onGlobalShift={handleGlobalShift}
        onUndo={handleUndo}
        onRenormalize={handleRenormalize}
        onRebuildExports={onRebuildExports}
      />

      {/* Selected Word Inline Editor Bar */}
      {editing && (
        <div className="px-4 sm:px-5 py-3.5 bg-[#1B1464]/45 border-b border-[#FF1493]/35 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-[#00FFFF] shrink-0">
              تعديل الكلمة (سطر {editing.lineIdx + 1}):
            </span>

            <input
              type="text"
              value={editing.word}
              onChange={(e) => setEditing({ ...editing, word: e.target.value })}
              dir="auto"
              aria-label="نص الكلمة"
              className="sw-input min-h-[44px] md:min-h-[34px] px-3 text-base lg:text-sm min-w-[120px]"
            />

            {/* Start Time + Nudge */}
            <div className="inline-flex items-center gap-1" dir="ltr">
              <span className="text-[11px] text-[#C0C0C0] sw-font-mono font-mono">Start</span>
              <button
                type="button"
                onClick={() => nudgeSelectedTime('start', -0.05)}
                className="sw-btn-secondary min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-0 px-2 text-[11px] sw-font-mono font-mono cursor-pointer"
                title="-50ms"
              >
                -50
              </button>
              <input
                type="number"
                step="0.01"
                min="0"
                value={editing.start}
                onChange={(e) => setEditing({ ...editing, start: e.target.value })}
                aria-label="بداية الكلمة بالثواني"
                className="sw-input w-20 min-h-[44px] md:min-h-[34px] px-2 text-base lg:text-xs sw-font-mono font-mono tabular-nums"
              />
              <button
                type="button"
                onClick={() => nudgeSelectedTime('start', 0.05)}
                className="sw-btn-secondary min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-0 px-2 text-[11px] sw-font-mono font-mono cursor-pointer"
                title="+50ms"
              >
                +50
              </button>
            </div>

            {/* End Time + Nudge */}
            <div className="inline-flex items-center gap-1" dir="ltr">
              <span className="text-[11px] text-[#C0C0C0] sw-font-mono font-mono">End</span>
              <button
                type="button"
                onClick={() => nudgeSelectedTime('end', -0.05)}
                className="sw-btn-secondary min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-0 px-2 text-[11px] sw-font-mono font-mono cursor-pointer"
                title="-50ms"
              >
                -50
              </button>
              <input
                type="number"
                step="0.01"
                min="0"
                value={editing.end}
                onChange={(e) => setEditing({ ...editing, end: e.target.value })}
                aria-label="نهاية الكلمة بالثواني"
                className="sw-input w-20 min-h-[44px] md:min-h-[34px] px-2 text-base lg:text-xs sw-font-mono font-mono tabular-nums"
              />
              <button
                type="button"
                onClick={() => nudgeSelectedTime('end', 0.05)}
                className="sw-btn-secondary min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-0 px-2 text-[11px] sw-font-mono font-mono cursor-pointer"
                title="+50ms"
              >
                +50
              </button>
            </div>

            <button
              type="button"
              onClick={() => applyEditedWordValues(editing, true)}
              className="sw-btn-primary inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[34px] px-3.5 text-xs cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>حفظ</span>
            </button>
          </div>

          {/* Second sub-row: Snap to Playhead + Add/Delete Word */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {hasAudioPreview && (
              <>
                <button
                  type="button"
                  onClick={() => snapSelectedToPlayhead('start')}
                  className="sw-btn-secondary inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[30px] px-2.5 text-xs cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#00FFFF]" />
                  <span>تعيين البداية للوقت الحالي</span>
                </button>
                <button
                  type="button"
                  onClick={() => snapSelectedToPlayhead('end')}
                  className="sw-btn-secondary inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[30px] px-2.5 text-xs cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#00FFFF]" />
                  <span>تعيين النهاية للوقت الحالي</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleAddWordAfterSelected}
              className="sw-btn-secondary inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[30px] px-2.5 text-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#00FFFF]" />
              <span>إضافة كلمة بعدها</span>
            </button>

            <button
              type="button"
              onClick={handleDeleteSelectedWord}
              className="sw-btn-ghost inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[30px] px-2.5 text-xs text-[#FF1493] hover:text-white cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف الكلمة</span>
            </button>

            <button
              type="button"
              onClick={() => setEditing(null)}
              className="sw-btn-ghost min-h-[44px] md:min-h-[30px] px-2.5 text-xs cursor-pointer mr-auto"
            >
              إغلاق المحرر
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Aligned Lines */}
      <div
        ref={listContainerRef}
        className="max-h-[520px] overflow-y-auto divide-y divide-[#00FFFF]/10"
      >
        {lines.map((line, lIdx) => {
          const isRtlLine = getWordScript(line.text) === 'ar';
          const isLineActive = activePos.lineIdx === lIdx;
          const isLineSelected = editing?.lineIdx === lIdx;

          return (
            <div
              key={`${line.line_idx}-${lIdx}`}
              ref={(node) => {
                if (node) lineRefs.current.set(lIdx, node);
                else lineRefs.current.delete(lIdx);
              }}
              className={`px-4 sm:px-5 py-3.5 flex flex-col gap-2.5 transition-colors ${
                isLineActive
                  ? 'bg-[#00FFFF]/[0.09]'
                  : isLineSelected
                    ? 'bg-[#FF1493]/[0.08]'
                    : 'hover:bg-[#1B1464]/35'
              }`}
            >
              <div className="flex items-center justify-between gap-3 text-xs text-[#C0C0C0]">
                <button
                  type="button"
                  onClick={() => {
                    if (line.words.length > 0) openEditor(lIdx, 0, false);
                    seekAudioTo(line.start, true);
                  }}
                  className="inline-flex items-center gap-2 min-h-[44px] md:min-h-0 px-1.5 sw-font-mono font-mono tabular-nums hover:text-[#00FFFF] transition-colors cursor-pointer"
                  dir="ltr"
                  title="اضغط للاستماع من بداية هذا السطر"
                >
                  <span className={isLineActive ? 'text-[#00FFFF] font-bold' : 'text-[#FF1493]'}>
                    #{lIdx + 1}
                  </span>
                  <span>
                    {fmtSec(line.start)} → {fmtSec(line.end)}
                  </span>
                </button>

                {hasAudioPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      if (line.words.length > 0) openEditor(lIdx, 0, false);
                      seekAudioTo(line.start, true);
                    }}
                    className="sw-btn-ghost inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[28px] px-2.5 text-xs cursor-pointer"
                  >
                    <Play className="w-3 h-3 text-[#00FFFF]" />
                    <span>تشغيل السطر</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5" dir={isRtlLine ? 'rtl' : 'ltr'}>
                {line.words.map((w, wIdx) => {
                  const isSelected = editing?.lineIdx === lIdx && editing?.wordIdx === wIdx;
                  const isActiveWord = isLineActive && activePos.wordIdx === wIdx;

                  return (
                    <button
                      key={`${lIdx}-${wIdx}`}
                      type="button"
                      onClick={() => openEditor(lIdx, wIdx, true)}
                      className={`group inline-flex flex-col items-start justify-center min-h-[44px] px-2.5 py-1.5 rounded-lg border text-right transition-colors cursor-pointer ${
                        isActiveWord
                          ? 'bg-[#00FFFF] border-[#00FFFF] text-[#0A0A2E] font-bold'
                          : isSelected
                            ? 'bg-[#FF1493]/25 border-[#FF1493] text-white'
                            : w.matched
                              ? 'bg-[#080824] border-[#00FFFF]/20 hover:border-[#00FFFF]/60 text-slate-100'
                              : 'bg-[#1B1464]/50 border-[#FF6B35]/50 border-dashed hover:border-[#FF6B35] text-slate-200'
                      }`}
                    >
                      <span className="text-sm font-medium leading-tight">{w.word}</span>
                      <span
                        className={`text-[10px] sw-font-mono font-mono tabular-nums mt-0.5 ${
                          isActiveWord
                            ? 'text-[#0A0A2E] font-bold'
                            : 'text-[#C0C0C0] group-hover:text-[#00FFFF]'
                        }`}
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
