import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Eraser,
  MousePointer2,
  Pin,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { TimedLine } from '../types/editorial.types';
import {
  buildArabicLigatureSafeGradient,
  ED_CC_QUICK_SWATCHES,
  hasArabicText,
  hexToHsv,
  hsvToHex,
  loadColorStudioMemory,
  normalizeHex,
  paintClusterInLines,
  paintLinesScope,
  paintMatchingTextInScope,
  paintRhymeWordInScope,
  paintWordInLines,
  saveColorStudioMemory,
  splitGraphemes,
  type ColorScopeMode,
  type ColorStudioMemory,
  type ColorToolMode,
} from '../utils/colorStudio';

export interface ColorStudioModalProps {
  open: boolean;
  lines: TimedLine[];
  activeLineIndex: number;
  selectedLineIndices: number[];
  defaultTextColor: string;
  previewFontFamily: string;
  onChangeActiveLineIndex: (index: number) => void;
  onUpdateLines: (nextLines: TimedLine[]) => void;
  onClose: () => void;
}

export const ColorStudioModal: React.FC<ColorStudioModalProps> = ({
  open,
  lines,
  activeLineIndex,
  selectedLineIndices,
  defaultTextColor,
  previewFontFamily,
  onChangeActiveLineIndex,
  onUpdateLines,
  onClose,
}) => {
  const [toolMode, setToolMode] = useState<ColorToolMode>('brush');
  const [scopeMode, setScopeMode] = useState<ColorScopeMode>('current');
  const [activeHex, setActiveHex] = useState<string>('#D4AF37');
  const [hexInput, setHexInput] = useState<string>('#D4AF37');
  const [hsv, setHsv] = useState(() => hexToHsv('#D4AF37'));
  const [memory, setMemory] = useState<ColorStudioMemory>(() => loadColorStudioMemory());
  const [pinLabel, setPinLabel] = useState('');
  const [rhymeTailCount, setRhymeTailCount] = useState<number>(0); // 0 = whole last word
  const [searchQuery, setSearchQuery] = useState('');
  const [ignoreTashkeel, setIgnoreTashkeel] = useState(true);
  const [statusNote, setStatusNote] = useState<string>('');
  const [undoStack, setUndoStack] = useState<TimedLine[][]>([]);
  const [selectedClusters, setSelectedClusters] = useState<Set<string>>(new Set());

  const svBoxRef = useRef<HTMLDivElement | null>(null);
  const draggingSvRef = useRef(false);

  const safeLineIdx = Math.max(0, Math.min(lines.length - 1, activeLineIndex));
  const currentLine = lines[safeLineIdx] ?? null;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const targetIndices = useMemo(() => {
    if (scopeMode === 'all') return lines.map((_, i) => i);
    if (scopeMode === 'selected' && selectedLineIndices.length > 0) {
      return selectedLineIndices.filter((i) => i >= 0 && i < lines.length);
    }
    return currentLine ? [safeLineIdx] : [];
  }, [scopeMode, lines, selectedLineIndices, currentLine, safeLineIdx]);

  const recordRecentColor = (hex: string) => {
    const norm = normalizeHex(hex, '');
    if (!norm) return;
    setMemory((prev) => {
      const next: ColorStudioMemory = {
        ...prev,
        recent: [norm, ...prev.recent.filter((c) => c !== norm)].slice(0, 14),
      };
      saveColorStudioMemory(next);
      return next;
    });
  };

  const selectColorHex = (hex: string) => {
    const norm = normalizeHex(hex, activeHex);
    setActiveHex(norm);
    setHexInput(norm);
    setHsv(hexToHsv(norm));
  };

  const commitLines = (nextLines: TimedLine[], note?: string) => {
    setUndoStack((prev) => [...prev.slice(-24), lines]);
    onUpdateLines(nextLines);
    if (note) setStatusNote(note);
  };

  const handleUndo = () => {
    setUndoStack((prev) => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      onUpdateLines(last);
      setStatusNote('تم التراجع عن آخر تعديل لوني.');
      return prev.slice(0, -1);
    });
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const el = svBoxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / Math.max(1, rect.height)));
    const nextHsv = { h: hsv.h, s, v };
    const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setHsv(nextHsv);
    setActiveHex(nextHex);
    setHexInput(nextHex);
  };

  const handleHueChange = (nextHue: number) => {
    const nextHsv = { ...hsv, h: nextHue };
    const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setHsv(nextHsv);
    setActiveHex(nextHex);
    setHexInput(nextHex);
  };

  const handleClusterClick = (wordIdx: number, graphemeIdx: number) => {
    if (!currentLine) return;
    const key = `${wordIdx}:${graphemeIdx}`;
    if (toolMode === 'select') {
      setSelectedClusters((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      return;
    }

    const paintVal = toolMode === 'erase' ? null : activeHex;
    if (paintVal) recordRecentColor(paintVal);
    const updated = paintClusterInLines(lines, safeLineIdx, wordIdx, graphemeIdx, paintVal);
    commitLines(updated, paintVal ? `تم تلوين الحرف باللون ${paintVal}` : 'تم مسح لون الحرف.');
  };

  const handleWordDoubleClick = (wordIdx: number) => {
    if (!currentLine) return;
    const paintVal = toolMode === 'erase' ? null : activeHex;
    if (paintVal) recordRecentColor(paintVal);
    const updated = paintWordInLines(lines, safeLineIdx, wordIdx, paintVal);
    commitLines(updated, paintVal ? `تم تلوين الكلمة باللون ${paintVal}` : 'تم مسح لون الكلمة.');
  };

  const handleApplyToSelectedClusters = (erase = false) => {
    if (!selectedClusters.size) return;
    const paintVal = erase ? null : activeHex;
    if (paintVal) recordRecentColor(paintVal);
    let working = lines;
    for (const key of selectedClusters) {
      const [wiStr, giStr] = key.split(':');
      working = paintClusterInLines(working, safeLineIdx, Number(wiStr), Number(giStr), paintVal);
    }
    commitLines(
      working,
      erase
        ? `تم مسح ألوان ${selectedClusters.size} حرف محدد.`
        : `تم تطبيق ${paintVal} على ${selectedClusters.size} حرف محدد.`
    );
    setSelectedClusters(new Set());
  };

  const handlePaintScope = (erase = false) => {
    if (!targetIndices.length) return;
    const paintVal = erase ? null : activeHex;
    if (paintVal) recordRecentColor(paintVal);
    const updated = paintLinesScope(lines, targetIndices, paintVal);
    commitLines(
      updated,
      erase
        ? `تم مسح ألوان ${targetIndices.length} سطر.`
        : `تم تلوين ${targetIndices.length} سطر باللون ${paintVal}.`
    );
  };

  const handlePaintRhyme = (erase = false) => {
    if (!targetIndices.length) return;
    const paintVal = erase ? null : activeHex;
    if (paintVal) recordRecentColor(paintVal);
    const updated = paintRhymeWordInScope(
      lines,
      targetIndices,
      paintVal,
      rhymeTailCount > 0 ? rhymeTailCount : undefined
    );
    commitLines(
      updated,
      erase
        ? `تم مسح تلوين القافية من ${targetIndices.length} سطر.`
        : `تم تلوين القافية في ${targetIndices.length} سطر باللون ${paintVal}.`
    );
  };

  const handlePaintSearch = (erase = false) => {
    if (!searchQuery.trim() || !targetIndices.length) return;
    const paintVal = erase ? null : activeHex;
    if (paintVal) recordRecentColor(paintVal);
    const { lines: updated, matchCount } = paintMatchingTextInScope(
      lines,
      targetIndices,
      searchQuery,
      paintVal,
      ignoreTashkeel
    );
    if (matchCount === 0) {
      setStatusNote('لم يتم العثور على مطابقات للنص في النطاق المختار.');
      return;
    }
    commitLines(
      updated,
      erase
        ? `تم مسح اللون من ${matchCount} مطابقة.`
        : `تم تلوين ${matchCount} مطابقة باللون ${paintVal}.`
    );
  };

  const handlePinCurrentColor = () => {
    const label = pinLabel.trim() || `قافية ${memory.pinned.length + 1}`;
    setMemory((prev) => {
      const next: ColorStudioMemory = {
        ...prev,
        pinned: [
          { hex: activeHex, label: label.slice(0, 26) },
          ...prev.pinned.filter((p) => p.hex !== activeHex || p.label !== label),
        ].slice(0, 24),
      };
      saveColorStudioMemory(next);
      return next;
    });
    setPinLabel('');
  };

  const handleRemovePinned = (idx: number) => {
    setMemory((prev) => {
      const next: ColorStudioMemory = {
        ...prev,
        pinned: prev.pinned.filter((_, i) => i !== idx),
      };
      saveColorStudioMemory(next);
      return next;
    });
  };

  if (!open || !currentLine) return null;

  const isLineRtl = currentLine.isRtl ?? hasArabicText(currentLine.text);
  const previewFontCss = `700 28px "${previewFontFamily || 'Cairo'}", "Cairo", sans-serif`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
      role="dialog"
      aria-modal="true"
      aria-label="استوديو تلوين الأحرف والقوافي"
    >
      <div className="w-full max-w-4xl max-h-[calc(100dvh-max(60px,calc(env(safe-area-inset-top,0px)+52px))-max(0.75rem,env(safe-area-inset-bottom,0px))-0.75rem)] lg:max-h-[92dvh] flex flex-col rounded-2xl border border-white/15 bg-[#09090b] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-black">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white">استوديو تلوين الأحرف والقوافي (Color Studio)</h2>
            <p className="text-[11px] text-neutral-400">
              السطر #{safeLineIdx + 1} من {lines.length} · انقر على الحرف لتلوينه أو انقر مرتين لتلوين الكلمة كاملة
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onChangeActiveLineIndex(Math.max(0, safeLineIdx - 1))}
              disabled={safeLineIdx <= 0}
              className="h-8 px-2.5 rounded-lg border border-white/12 bg-[#111113] text-xs text-neutral-200 disabled:opacity-35 cursor-pointer"
            >
              السابق
            </button>
            <button
              type="button"
              onClick={() => onChangeActiveLineIndex(Math.min(lines.length - 1, safeLineIdx + 1))}
              disabled={safeLineIdx >= lines.length - 1}
              className="h-8 px-2.5 rounded-lg border border-white/12 bg-[#111113] text-xs text-neutral-200 disabled:opacity-35 cursor-pointer"
            >
              التالي
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={!undoStack.length}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-white/12 bg-[#111113] text-xs text-neutral-200 disabled:opacity-35 cursor-pointer"
              title="تراجع"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تراجع</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/12 bg-[#111113] text-neutral-300 hover:bg-white hover:text-black transition-colors cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-4">
          {/* Main Column: Preview + Interactive Words/Graphemes + Batch Tools */}
          <div className="space-y-4">
            {/* Arabic Ligature-Safe Live Preview */}
            <div className="rounded-xl border border-white/10 bg-black p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span>المعاينة الحيّة (متصلة الحروف العربية بدون تقطيع)</span>
                <span className="tabular-nums">{currentLine.words.length} كلمة</span>
              </div>
              <div
                dir={isLineRtl ? 'rtl' : 'ltr'}
                className="min-h-[60px] flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 py-2 text-2xl font-bold leading-relaxed"
                style={{ fontFamily: `"${previewFontFamily || 'Cairo'}", "Cairo", sans-serif` }}
              >
                {currentLine.words.map((w, wi) => {
                  const wt = String(w.word || w.text || '');
                  const wordIsRtl = hasArabicText(wt);
                  if (wordIsRtl) {
                    const grad = buildArabicLigatureSafeGradient(
                      wt,
                      w.char_colors,
                      defaultTextColor,
                      previewFontCss
                    );
                    if (grad.gradientCss) {
                      return (
                        <span
                          key={`${wi}_${wt}`}
                          className="bg-clip-text text-transparent"
                          style={{ backgroundImage: grad.gradientCss }}
                        >
                          {wt}
                        </span>
                      );
                    }
                    return (
                      <span
                        key={`${wi}_${wt}`}
                        style={{ color: grad.singleColor || defaultTextColor }}
                      >
                        {wt}
                      </span>
                    );
                  }
                  const clusters = splitGraphemes(wt);
                  return (
                    <span key={`${wi}_${wt}`} className="inline-flex">
                      {clusters.map((cl, gi) => {
                        const col = w.char_colors?.[cl.start] || defaultTextColor;
                        return (
                          <span key={gi} style={{ color: col }}>
                            {cl.label}
                          </span>
                        );
                      })}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Tool Mode & Scope Bar */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex rounded-lg border border-white/12 bg-black p-0.5">
                {(
                  [
                    { id: 'brush', label: 'فرشاة', icon: Brush },
                    { id: 'select', label: 'تحديد', icon: MousePointer2 },
                    { id: 'erase', label: 'ممحاة', icon: Eraser },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = toolMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setToolMode(item.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        active ? 'bg-white text-black' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex rounded-lg border border-white/12 bg-black p-0.5">
                {(
                  [
                    { id: 'current', label: 'السطر الحالي' },
                    {
                      id: 'selected',
                      label: `المحدد (${selectedLineIndices.length})`,
                    },
                    { id: 'all', label: `الكل (${lines.length})` },
                  ] as const
                ).map((sc) => {
                  const active = scopeMode === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setScopeMode(sc.id)}
                      className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        active ? 'bg-white text-black' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      {sc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Grapheme Matrix */}
            <div className="rounded-xl border border-white/10 bg-[#111113] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] text-neutral-400">
                  انقر على حرف لتلوينه · نقر مزدوج لتلوين الكلمة
                </span>
                {selectedClusters.size > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleApplyToSelectedClusters(false)}
                      className="px-2.5 py-1 rounded-md bg-white text-black text-[11px] font-bold cursor-pointer"
                    >
                      تلوين المحدد ({selectedClusters.size})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyToSelectedClusters(true)}
                      className="px-2.5 py-1 rounded-md border border-white/15 bg-black text-[11px] text-neutral-300 cursor-pointer"
                    >
                      مسح المحدد
                    </button>
                  </div>
                )}
              </div>

              <div
                dir={isLineRtl ? 'rtl' : 'ltr'}
                className="flex flex-wrap gap-2.5 items-start"
              >
                {currentLine.words.map((w, wi) => {
                  const wt = String(w.word || w.text || '');
                  const clusters = splitGraphemes(wt);
                  return (
                    <div
                      key={`${wi}_${wt}`}
                      onDoubleClick={() => handleWordDoubleClick(wi)}
                      className="rounded-lg border border-white/10 bg-black/70 p-1.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1 px-1">
                        <span className="text-[10px] text-neutral-500 tabular-nums">#{wi + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleWordDoubleClick(wi)}
                          className="text-[10px] text-neutral-400 hover:text-white cursor-pointer"
                        >
                          الكلمة
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {clusters.map((cl, gi) => {
                          const assigned = w.char_colors?.[cl.start] || null;
                          const isSel = selectedClusters.has(`${wi}:${gi}`);
                          return (
                            <button
                              key={gi}
                              type="button"
                              onClick={() => handleClusterClick(wi, gi)}
                              className={`min-w-[28px] h-8 px-1.5 rounded-md border text-sm font-bold transition-all cursor-pointer ${
                                isSel
                                  ? 'border-white ring-1 ring-white bg-white/15'
                                  : 'border-white/12 bg-[#141418] hover:border-white/40'
                              }`}
                              style={{ color: assigned || defaultTextColor }}
                              title={assigned ? `اللون: ${assigned}` : 'افتراضي'}
                            >
                              {cl.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rhyme & Search Batch Painting */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Rhyme Painting */}
              <div className="rounded-xl border border-white/10 bg-[#111113] p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Sparkles className="w-3.5 h-3.5 text-neutral-300" />
                  <span>تلوين القافية تلقائياً</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400">
                  <span>عدد أحرف القافية (0 = آخر كلمة كاملة)</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={rhymeTailCount}
                    onChange={(e) => setRhymeTailCount(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                    className="w-16 h-7 px-2 rounded-md border border-white/15 bg-black text-white text-center tabular-nums"
                  />
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePaintRhyme(false)}
                    className="flex-1 h-8 rounded-lg bg-white text-black text-xs font-bold hover:bg-neutral-200 cursor-pointer"
                  >
                    تلوين القافية
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePaintRhyme(true)}
                    className="h-8 px-3 rounded-lg border border-white/15 bg-black text-xs text-neutral-300 hover:text-white cursor-pointer"
                  >
                    مسح
                  </button>
                </div>
              </div>

              {/* Search Match Painting */}
              <div className="rounded-xl border border-white/10 bg-[#111113] p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Search className="w-3.5 h-3.5 text-neutral-300" />
                  <span>تلوين بالبحث والمطابقة</span>
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="كلمة أو مقطع لتلوينه..."
                  className="w-full h-8 px-2.5 rounded-lg border border-white/15 bg-black text-base lg:text-xs text-white placeholder:text-neutral-500"
                />
                <label className="flex items-center gap-2 text-[11px] text-neutral-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ignoreTashkeel}
                    onChange={(e) => setIgnoreTashkeel(e.target.checked)}
                    className="accent-white"
                  />
                  <span>تجاهل التشكيل والهمزات عند البحث</span>
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePaintSearch(false)}
                    className="flex-1 h-8 rounded-lg bg-white text-black text-xs font-bold hover:bg-neutral-200 cursor-pointer"
                  >
                    تلوين المطابقات
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePaintSearch(true)}
                    className="h-8 px-3 rounded-lg border border-white/15 bg-black text-xs text-neutral-300 hover:text-white cursor-pointer"
                  >
                    مسح
                  </button>
                </div>
              </div>
            </div>

            {/* Scope Bulk Actions */}
            <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePaintScope(false)}
                  className="h-8 px-3 rounded-lg border border-white/20 bg-white/10 hover:bg-white hover:text-black text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  تلوين النطاق كاملاً ({targetIndices.length} سطر)
                </button>
                <button
                  type="button"
                  onClick={() => handlePaintScope(true)}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-white/12 bg-black hover:border-red-400/50 hover:text-red-400 text-xs text-neutral-300 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>تصفير ألوان النطاق</span>
                </button>
              </div>
              {statusNote && <span className="text-[11px] text-neutral-400">{statusNote}</span>}
            </div>
          </div>

          {/* Side Column: HSV Picker + Swatches + Pinned Memory */}
          <div className="space-y-4 border-t lg:border-t-0 lg:border-r border-white/10 pt-4 lg:pt-0 lg:pr-4">
            {/* HSV Square */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">اللون النشط</span>
                <div className="flex items-center gap-2">
                  <span
                    className="w-5 h-5 rounded-md border border-white/25"
                    style={{ backgroundColor: activeHex }}
                  />
                  <input
                    type="text"
                    value={hexInput}
                    dir="ltr"
                    onChange={(e) => {
                      setHexInput(e.target.value);
                      const norm = normalizeHex(e.target.value, '');
                      if (norm) {
                        setActiveHex(norm);
                        setHsv(hexToHsv(norm));
                      }
                    }}
                    className="w-20 h-7 px-2 rounded-md border border-white/15 bg-black text-[11px] font-mono text-white text-center uppercase"
                  />
                </div>
              </div>

              {/* Saturation / Value canvas box */}
              <div
                ref={svBoxRef}
                onPointerDown={(e) => {
                  draggingSvRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateSvFromPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!draggingSvRef.current) return;
                  updateSvFromPointer(e.clientX, e.clientY);
                }}
                onPointerUp={() => {
                  draggingSvRef.current = false;
                }}
                className="relative w-full h-36 rounded-xl border border-white/15 overflow-hidden cursor-crosshair select-none"
                style={{
                  backgroundColor: hsvToHex(hsv.h, 1, 1),
                  backgroundImage:
                    'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)',
                }}
              >
                <div
                  className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${hsv.s * 100}%`,
                    top: `${(1 - hsv.v) * 100}%`,
                  }}
                />
              </div>

              {/* Hue slider */}
              <input
                type="range"
                min={0}
                max={359}
                value={Math.round(hsv.h)}
                onChange={(e) => handleHueChange(Number(e.target.value))}
                className="w-full h-3 rounded-lg appearance-none cursor-pointer"
                style={{
                  background:
                    'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                }}
                aria-label="درجة اللون (Hue)"
              />
            </div>

            {/* Quick Swatches */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-neutral-300">لوحة ألوان سريعة</div>
              <div className="grid grid-cols-6 gap-1.5">
                {ED_CC_QUICK_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => selectColorHex(sw.hex)}
                    title={`${sw.name} (${sw.hex})`}
                    className={`h-7 rounded-md border transition-transform hover:scale-105 cursor-pointer ${
                      activeHex === sw.hex ? 'border-white ring-1 ring-white' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Recent Colors */}
            {memory.recent.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-neutral-300">الألوان المستخدمة مؤخراً</div>
                <div className="flex flex-wrap gap-1.5">
                  {memory.recent.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => selectColorHex(hex)}
                      title={hex}
                      className={`w-6 h-6 rounded-md border cursor-pointer ${
                        activeHex === hex ? 'border-white ring-1 ring-white' : 'border-white/15'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Pinned Rhyme Palette */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-300">
                <Pin className="w-3 h-3" />
                <span>ألوان القوافي المثبتة</span>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={pinLabel}
                  onChange={(e) => setPinLabel(e.target.value)}
                  placeholder="اسم القافية..."
                  className="flex-1 min-w-0 h-7 px-2 rounded-md border border-white/12 bg-black text-[11px] text-white placeholder:text-neutral-500"
                />
                <button
                  type="button"
                  onClick={handlePinCurrentColor}
                  className="h-7 px-2.5 rounded-md bg-white text-black text-[11px] font-bold cursor-pointer"
                >
                  تثبيت
                </button>
              </div>
              {memory.pinned.length > 0 && (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {memory.pinned.map((p, idx) => (
                    <div
                      key={`${p.hex}_${idx}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/60 px-2 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => selectColorHex(p.hex)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-right cursor-pointer"
                      >
                        <span
                          className="w-4 h-4 rounded border border-white/20 shrink-0"
                          style={{ backgroundColor: p.hex }}
                        />
                        <span className="text-[11px] text-neutral-200 truncate">{p.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePinned(idx)}
                        className="text-neutral-500 hover:text-red-400 cursor-pointer"
                        aria-label="حذف اللون المثبت"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
