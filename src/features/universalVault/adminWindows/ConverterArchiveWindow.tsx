/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for Converter (`/admin/archive/converter`).
 * - Conversion jobs table + source/output format details + uploaded files.
 */

import React from 'react';
import { ArrowLeft, Download, FileCode, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import {
  AdminArchiveWindowShell,
  formatArchiveBytes,
  formatArchiveDateTime,
} from './AdminArchiveWindowShell';

export interface ConverterArchiveWindowProps {
  onClose: () => void;
}

export const ConverterArchiveWindow: React.FC<ConverterArchiveWindowProps> = ({ onClose }) => {
  return (
    <AdminArchiveWindowShell slug="converter" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل جدول مهام التحويل...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد مهام تحويل أو ملفات مرفوعة مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/[0.02]">
            <table className="w-full min-w-[780px] border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.03] text-[11px] font-semibold text-white/60">
                  <th className="px-3.5 py-2.5">الملف / المهمة</th>
                  <th className="px-3.5 py-2.5">الصيغ (المصدر ← الوجهة)</th>
                  <th className="px-3.5 py-2.5">المستخدم</th>
                  <th className="px-3.5 py-2.5">الحجم</th>
                  <th className="px-3.5 py-2.5">التوقيت</th>
                  <th className="px-3.5 py-2.5">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {items.map((item) => {
                  const payload = (item.payload || {}) as Record<string, unknown>;
                  const srcFmt = String(payload.sourceFormat || payload.inputFormat || payload.from || '');
                  const outFmt = String(payload.targetFormat || payload.outputFormat || payload.to || '');
                  const isBusy = busyId === `restore:${item.id}` || busyId === `purge:${item.id}`;
                  return (
                    <tr
                      key={`${item.userKey}:${item.id}`}
                      className={
                        item.deletedByUser
                          ? 'bg-red-950/15 hover:bg-red-950/25'
                          : 'hover:bg-white/[0.03]'
                      }
                    >
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-2">
                          <FileCode className="h-4 w-4 shrink-0 text-white/45" />
                          <div className="min-w-0">
                            <div className="font-medium text-white truncate max-w-[240px]">
                              {item.title || 'ملف تحويل'}
                            </div>
                            {item.summary && (
                              <div className="text-[11px] text-white/50 truncate max-w-[240px]">
                                {item.summary}
                              </div>
                            )}
                            {item.deletedByUser && (
                              <span className="mt-1 inline-block rounded border border-red-500/40 bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-200">
                                تم حذفه من قبل المستخدم
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[11px] text-white/75" dir="ltr">
                        {srcFmt || outFmt ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span>{srcFmt || 'auto'}</span>
                            <ArrowLeft className="h-3 w-3 rotate-180 text-white/40" />
                            <span className="text-emerald-300">{outFmt || 'output'}</span>
                          </span>
                        ) : (
                          <span>{item.mimeType || (item.category === 'uploads' ? 'Upload' : 'Job')}</span>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-medium text-white/85">
                          {item.isGuest ? 'زائر بدون حساب' : item.authorName}
                        </div>
                        {item.authorEmail && (
                          <div className="text-[10px] text-white/45" dir="ltr">
                            {item.authorEmail}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums text-white/65">
                        {formatArchiveBytes(item.fileSizeBytes || Number(payload.originalSizeBytes) || 0)}
                      </td>
                      <td className="px-3.5 py-3 tabular-nums text-white/60 whitespace-nowrap">
                        {formatArchiveDateTime(item.createdAt)}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-1.5">
                          {item.fileUrl && (
                            <a
                              href={item.fileUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/6 px-2 py-1 text-[11px] text-white/85 hover:bg-white/14 whitespace-nowrap"
                            >
                              <Download className="h-3 w-3" />
                              <span>تنزيل</span>
                            </a>
                          )}
                          {item.deletedByUser && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void onRestore(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>استعادة</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRequestPurge(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-600/20 px-2 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-600/35 whitespace-nowrap disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>حذف نهائي</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      }}
    </AdminArchiveWindowShell>
  );
};
