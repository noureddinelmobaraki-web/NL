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
    subtitle: 'WebVTT و LRC ومخططات JSON المتوافقة مع Colab و ASS Studio',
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
      {/* Alignment Summary Strip */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/70 backdrop-blur-xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>اكتملت المحاذاة وتوليد حزمة الترجمات بنجاح</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {onSendToEditorialStudio && (
              <button
                type="button"
                onClick={onSendToEditorialStudio}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-violet-400 hover:bg-violet-300 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer shrink-0"
              >
                <Clapperboard className="w-4 h-4" />
                <span>إرسال الصوت والتوقيت إلى الكلمات السينمائية</span>
              </button>
            )}

            {audioReleased ? (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>تم تحرير ذاكرة الصوت المؤقتة — لا يُحفظ أي صوت على السيرفر</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>الصوت جاهز في ذاكرة متصفحك للمراجعة الفورية — صفر تخزين على السيرفر</span>
              </div>
            )}
          </div>
        </div>

        {isDirty && onRebuildExports && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-amber-100">
              قمت بتعديل التوقيت أو الإعدادات — اضغط لإعادة توليد كل الملفات وحزمة ZIP محلياً فوراً دون إعادة تحليل الصوت.
            </span>
            <button
              type="button"
              onClick={onRebuildExports}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة توليد كل ملفات الترجمة و ZIP من التعديلات</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-white/10">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-slate-400">عدد الأسطر</span>
            <span className="text-xl font-semibold text-white font-mono tabular-nums">
              {result.stats.totalLines}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-slate-400">إجمالي الكلمات</span>
            <span className="text-xl font-semibold text-white font-mono tabular-nums">
              {result.stats.totalWords}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-slate-400">كلمات مطابقة صوتياً</span>
            <span className="text-xl font-semibold text-emerald-300 font-mono tabular-nums">
              {result.stats.matchedWords}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-slate-400">كلمات مستكملة تناسبياً</span>
            <span className="text-xl font-semibold text-amber-300 font-mono tabular-nums">
              {result.stats.interpolatedWords}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-slate-400">دقة التطابق</span>
            <span className="text-xl font-semibold text-sky-300 font-mono tabular-nums">
              {result.stats.matchRatePct}%
            </span>
          </div>
        </div>
      </div>

      {/* Prominent ZIP Download Card */}
      <div className="rounded-2xl border border-sky-400/30 bg-gradient-to-l from-sky-500/15 via-slate-900/80 to-slate-900/90 backdrop-blur-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
            <Archive className="w-5 h-5" />
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="text-base font-bold text-white">حزمة الترجمات الكاملة (ZIP)</h3>
            <p className="text-xs text-slate-300">
              تضم جميع الملفات الـ {exportsList.length} بأسماء UTF-8 جاهزة للفك الفوري دون أي خادم
            </p>
            <span className="text-xs font-mono text-sky-300/90" dir="ltr">
              {zipName}
            </span>
          </div>
        </div>
        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2.5">
          {onSendToEditorialStudio && (
            <button
              type="button"
              onClick={onSendToEditorialStudio}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/45 text-violet-100 font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Clapperboard className="w-4 h-4 text-violet-300" />
              <span>إرسال الصوت والتوقيت إلى الكلمات السينمائية</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadZip}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تحميل جميع الملفات مضغوطة (ZIP)</span>
          </button>
        </div>
      </div>

      {/* Categorized Individual Downloads Grid */}
      <div className="flex flex-col gap-6">
        {CATEGORY_META.map((cat) => {
          const items = exportsList.filter((f) => f.category === cat.id);
          if (items.length === 0) return null;
          return (
            <div key={cat.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                <h3 className="text-sm font-bold text-slate-100">{cat.title}</h3>
                <span className="text-xs text-slate-400">{cat.subtitle}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {items.map((file) => {
                  const isCopied = copiedId === file.id;
                  const byteSizeKb = Math.max(
                    0.1,
                    Math.round((new Blob([file.content]).size / 1024) * 10) / 10,
                  );
                  return (
                    <div
                      key={file.id}
                      className="rounded-xl border border-white/10 bg-slate-900/60 backdrop-blur-md p-4 flex flex-col justify-between gap-3 hover:border-white/20 transition-colors"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white truncate">
                            {file.label}
                          </span>
                          <span
                            className="text-xs font-mono tabular-nums text-slate-400 shrink-0"
                            dir="ltr"
                          >
                            {file.extension} · {byteSizeKb} KB
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {file.description}
                        </p>
                        <span
                          className="text-[11px] font-mono text-slate-500 truncate mt-0.5"
                          dir="ltr"
                          title={file.filename}
                        >
                          {file.filename}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(file)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>تحميل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(file)}
                          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-white/10 text-xs text-slate-200 transition-colors cursor-pointer"
                          title="نسخ المحتوى"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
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
          className="fixed inset-0 z-[10120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPreviewFile(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة ${previewFile.filename}`}
        >
          <div
            className="w-full max-w-3xl max-h-[82vh] rounded-2xl border border-white/15 bg-slate-950 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="text-sm font-semibold text-white truncate" dir="ltr">
                  {previewFile.filename}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(previewFile)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
                  aria-label="إغلاق المعاينة"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre
              className="flex-1 overflow-auto p-5 text-xs leading-relaxed text-slate-200 font-mono whitespace-pre-wrap break-words"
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
