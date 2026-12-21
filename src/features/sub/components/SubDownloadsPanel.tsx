/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  Eye,
  FileText,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AlignedResult, ExportCategory, SubtitleExportFile } from '../types';
import { buildSubtitlesZipBlob, sanitizeStem } from '../subtitleExporters';

interface SubDownloadsPanelProps {
  result: AlignedResult;
  stem: string;
  exportsList: SubtitleExportFile[];
  audioReleased: boolean;
  isDirty?: boolean;
  onRebuildExports?: () => void;
  onSendToEditorialStudio?: () => void;
}

const CLEAN_TEXT_IDS = new Set(['clean_txt', 'clean_md']);

const CATEGORY_META: Array<{ id: ExportCategory; title: string; subtitle: string }> = [
  {
    id: 'youtube',
    title: 'YouTube والمنصات القياسية',
    subtitle: 'ملفات جاهزة للرفع المباشر على YouTube وبرامج المونتاج',
  },
  {
    id: 'karaoke',
    title: 'الكاريوكي (كلمة بكلمة)',
    subtitle: 'توقيت دقيق لكل كلمة بوسوم ASS و Style 134 و LRC المتطور',
  },
  {
    id: 'standard',
    title: 'القياسية وبيانات التوقيت',
    subtitle: 'WebVTT و LRC و Clean TXT / Markdown ومخططات JSON المتوافقة مع Colab و ASS Studio',
  },
];

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

function computeSizeKb(content: string): number {
  return Math.max(0.1, Math.round((new Blob([content]).size / 1024) * 10) / 10);
}

function getAsymmetricColSpan(idx: number, total: number): string {
  if (idx === total - 1 && total % 2 === 1) {
    return 'lg:col-span-12';
  }
  const pairIdx = Math.floor(idx / 2);
  const isFirstInPair = idx % 2 === 0;
  if (pairIdx % 2 === 0) {
    return isFirstInPair ? 'lg:col-span-7' : 'lg:col-span-5';
  }
  return isFirstInPair ? 'lg:col-span-5' : 'lg:col-span-7';
}

export function SubDownloadsPanel({
  result,
  stem,
  exportsList,
  audioReleased,
  isDirty = false,
  onRebuildExports,
  onSendToEditorialStudio,
}: SubDownloadsPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<SubtitleExportFile | null>(null);
  const cleanStem = sanitizeStem(stem);
  const zipName = `${cleanStem}_subtitles_bundle.zip`;

  const cleanTextFiles = exportsList.filter((f) => CLEAN_TEXT_IDS.has(f.id));

  const handleDownloadSingle = (file: SubtitleExportFile) => {
    const blob = new Blob([file.content], { type: file.mimeType });
    triggerBlobDownload(blob, file.filename);
  };

  const handleDownloadZip = () => {
    const zipBlob = buildSubtitlesZipBlob(exportsList);
    triggerBlobDownload(zipBlob, zipName);
  };

  const handleCopy = async (file: SubtitleExportFile) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedId(file.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === file.id ? null : curr)), 1800);
    } catch {
      /* ignore clipboard restrictions */
    }
  };

  return (
    <section className="flex flex-col gap-6" aria-label="نتائج المحاذاة والتحميلات">
      {/* Asymmetric Synthwave Hero Row: Master ZIP + KPIs (1.35fr) | Featured Clean Text Pod (0.65fr) */}
      <div className="sw-downloads-hero">
        {/* Left/Start: Master ZIP Bundle Card + 5-KPI Telemetry Strip */}
        <div className="sw-card sw-card--static sw-card--magenta p-5 flex flex-col justify-between gap-5 min-w-0">
          {/* Status + Privacy Header */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                <CheckCircle2 className="w-4 h-4 text-[#00FFFF] shrink-0" />
                <span>اكتملت المحاذاة وتوليد حزمة الترجمات بنجاح</span>
              </div>

              {audioReleased ? (
                <div className="flex items-center gap-1.5 text-xs text-[#C0C0C0]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00FFFF] shrink-0" />
                  <span>تم تحرير ذاكرة الصوت المؤقتة — لا يُحفظ أي صوت على السيرفر</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-[#C0C0C0]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00FFFF] shrink-0" />
                  <span>الصوت جاهز في ذاكرة متصفحك للمراجعة الفورية — صفر تخزين على السيرفر</span>
                </div>
              )}
            </div>

            {isDirty && onRebuildExports && (
              <div className="rounded-lg border border-[#FF1493]/45 bg-[#1B1464]/55 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-100">
                  قمت بتعديل التوقيت أو الإعدادات — اضغط لإعادة توليد كل الملفات وحزمة ZIP محلياً فوراً دون إعادة تحليل الصوت.
                </span>
                <button
                  type="button"
                  onClick={onRebuildExports}
                  className="sw-btn-primary inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[36px] px-3.5 text-xs cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>إعادة توليد كل ملفات الترجمة و ZIP من التعديلات</span>
                </button>
              </div>
            )}
          </div>

          {/* Master ZIP Bundle Identity + Actions */}
          <div className="flex flex-col gap-4 pt-3 border-t border-[#00FFFF]/15">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-lg bg-[#1B1464]/80 border border-[#FF1493]/45 flex items-center justify-center text-[#00FFFF] shrink-0">
                <Archive className="w-5 h-5" />
              </div>
              <div className="flex flex-col gap-1 min-w-0">
                <h3 className="text-base font-bold sw-chrome-text">حزمة الترجمات الكاملة (ZIP)</h3>
                <p className="text-xs text-[#C0C0C0]">
                  تضم جميع الملفات الـ {exportsList.length} بأسماء UTF-8 جاهزة للفك الفوري دون أي خادم
                </p>
                <span className="text-xs sw-font-mono font-mono text-[#00FFFF] truncate" dir="ltr">
                  {zipName}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadZip}
                className="sw-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm sm:whitespace-nowrap text-center shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>تحميل جميع الملفات مضغوطة (ZIP)</span>
              </button>

              {onSendToEditorialStudio && (
                <button
                  type="button"
                  onClick={onSendToEditorialStudio}
                  className="sw-btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm sm:whitespace-nowrap text-center shrink-0 cursor-pointer"
                >
                  <Clapperboard className="w-4 h-4 text-[#00FFFF]" />
                  <span>إرسال الصوت والتوقيت إلى الكلمات السينمائية</span>
                </button>
              )}
            </div>
          </div>

          {/* 5-KPI Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-[#00FFFF]/15">
            <div className="flex flex-col gap-0.5 rounded-lg bg-[#080824]/80 border border-[#00FFFF]/15 px-3 py-2">
              <span className="text-[11px] text-[#C0C0C0]">عدد الأسطر</span>
              <span className="text-lg font-bold text-white sw-font-mono font-mono tabular-nums">
                {result.stats.totalLines}
              </span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-lg bg-[#080824]/80 border border-[#00FFFF]/15 px-3 py-2">
              <span className="text-[11px] text-[#C0C0C0]">إجمالي الكلمات</span>
              <span className="text-lg font-bold text-white sw-font-mono font-mono tabular-nums">
                {result.stats.totalWords}
              </span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-lg bg-[#080824]/80 border border-[#00FFFF]/15 px-3 py-2">
              <span className="text-[11px] text-[#C0C0C0]">كلمات مطابقة صوتياً</span>
              <span className="text-lg font-bold text-[#00FFFF] sw-font-mono font-mono tabular-nums">
                {result.stats.matchedWords}
              </span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-lg bg-[#080824]/80 border border-[#00FFFF]/15 px-3 py-2">
              <span className="text-[11px] text-[#C0C0C0]">كلمات مستكملة تناسبياً</span>
              <span className="text-lg font-bold text-[#C0C0C0] sw-font-mono font-mono tabular-nums">
                {result.stats.interpolatedWords}
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1 flex flex-col gap-0.5 rounded-lg bg-[#080824]/80 border border-[#FF1493]/30 px-3 py-2">
              <span className="text-[11px] text-[#C0C0C0]">دقة التطابق</span>
              <span className="text-lg font-bold text-[#FF6B35] sw-font-mono font-mono tabular-nums">
                {result.stats.matchRatePct}%
              </span>
            </div>
          </div>
        </div>

        {/* Right/End: Featured Clean Text Pod (clean_txt & clean_md) */}
        <div className="sw-card sw-card--static sw-card--cyan p-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#00FFFF] shrink-0" />
                <h3 className="text-sm font-bold text-white truncate">النص الصافي الجاهز للنشر</h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#00FFFF]/15 border border-[#00FFFF]/45 text-[#00FFFF] shrink-0">
                بدون توقيت
              </span>
            </div>
            <p className="text-xs text-[#C0C0C0] leading-relaxed">
              ملفات نصية نقية بدون رموز زمنية للوصف، المقالات، والنسخ السريع بصيغتي TXT و Markdown
            </p>
          </div>

          {cleanTextFiles.length > 0 ? (
            <div className="flex flex-col gap-3">
              {cleanTextFiles.map((file) => {
                const isCopied = copiedId === file.id;
                const byteSizeKb = computeSizeKb(file.content);
                return (
                  <div
                    key={file.id}
                    className="rounded-lg border border-[#00FFFF]/25 bg-[#080824]/90 p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{file.label}</span>
                      <span
                        className="text-[11px] sw-font-mono font-mono tabular-nums text-[#00FFFF] shrink-0"
                        dir="ltr"
                      >
                        {file.extension} · {byteSizeKb} KB
                      </span>
                    </div>
                    <span
                      className="text-[11px] sw-font-mono font-mono text-[#C0C0C0] truncate"
                      dir="ltr"
                      title={file.filename}
                    >
                      {file.filename}
                    </span>
                    <div className="flex items-center gap-2 pt-1.5 border-t border-[#00FFFF]/15">
                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(file)}
                        className="sw-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[36px] px-3 text-xs cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>تحميل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(file)}
                        className="sw-btn-secondary inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[36px] px-3 text-xs cursor-pointer"
                        title="نسخ المحتوى"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="sw-btn-ghost inline-flex items-center justify-center min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] cursor-pointer"
                        aria-label={`معاينة ${file.filename}`}
                        title="معاينة سريعة"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-[#00FFFF]/20 bg-[#080824]/70 p-4 text-xs text-[#C0C0C0] leading-relaxed">
              تتوفر ملفات النص الصافي (.txt و .md) مباشرة هنا عند توليد الحزمة الكاملة.
            </div>
          )}
        </div>
      </div>

      {/* Categorized Individual Downloads — 12-Column Alternating Asymmetric Pairs */}
      <div className="flex flex-col gap-6">
        {CATEGORY_META.map((cat) => {
          const items = exportsList.filter(
            (f) => f.category === cat.id && !CLEAN_TEXT_IDS.has(f.id),
          );
          if (items.length === 0) return null;
          return (
            <div key={cat.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                <h3 className="text-sm font-bold text-white">{cat.title}</h3>
                <span className="text-xs text-[#C0C0C0]">{cat.subtitle}</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {items.map((file, idx) => {
                  const isCopied = copiedId === file.id;
                  const byteSizeKb = computeSizeKb(file.content);
                  const colSpanClass = getAsymmetricColSpan(idx, items.length);
                  const accentClass =
                    cat.id === 'karaoke' ? 'sw-card--magenta' : '';

                  return (
                    <div
                      key={file.id}
                      className={`sw-card ${accentClass} ${colSpanClass} p-4 flex flex-col justify-between gap-3`}
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white truncate">
                            {file.label}
                          </span>
                          <span
                            className="text-xs sw-font-mono font-mono tabular-nums text-[#00FFFF] shrink-0"
                            dir="ltr"
                          >
                            {file.extension} · {byteSizeKb} KB
                          </span>
                        </div>
                        <p className="text-xs text-[#C0C0C0] leading-relaxed">
                          {file.description}
                        </p>
                        <span
                          className="text-[11px] sw-font-mono font-mono text-slate-400 truncate mt-0.5"
                          dir="ltr"
                          title={file.filename}
                        >
                          {file.filename}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-2.5 border-t border-[#00FFFF]/15">
                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(file)}
                          className="sw-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[36px] px-3 text-xs cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>تحميل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(file)}
                          className="sw-btn-secondary inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[36px] px-3 text-xs cursor-pointer"
                          title="نسخ المحتوى"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="sw-btn-ghost inline-flex items-center justify-center min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] cursor-pointer"
                          aria-label={`معاينة ${file.filename}`}
                          title="معاينة سريعة"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Preview Modal */}
      {previewFile && (
        <div
          className="fixed inset-0 z-[300] bg-[#0A0A2E]/90 backdrop-blur-md flex items-center justify-center p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
          onClick={() => setPreviewFile(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة ${previewFile.filename}`}
        >
          <div
            className="sw-card sw-card--static sw-card--cyan w-full max-w-3xl max-h-[calc(100dvh-max(60px,calc(env(safe-area-inset-top,0px)+52px))-max(1rem,env(safe-area-inset-bottom,0px))-1rem)] lg:max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#00FFFF]/20 bg-[#0A0A2E]">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-[#00FFFF] shrink-0" />
                <span className="text-sm font-semibold text-white truncate sw-font-mono font-mono" dir="ltr">
                  {previewFile.filename}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(previewFile)}
                  className="sw-btn-primary inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[34px] px-3 text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="sw-btn-secondary inline-flex items-center justify-center min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-[34px] cursor-pointer"
                  aria-label="إغلاق المعاينة"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre
              className="flex-1 p-5 text-xs leading-relaxed text-slate-100 bg-[#080824] sw-font-mono font-mono whitespace-pre-wrap break-words"
              dir="ltr"
            >
              {previewFile.content}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
