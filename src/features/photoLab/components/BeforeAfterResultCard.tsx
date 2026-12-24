/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Swiss-grid AI result card featuring interactive Before/After split compare
 * and 4 one-click actions: Copy PNG, Download (+ .attribution.txt),
 * Chain to Next Tool, and Save to NL Vault.
 */

import React, { useState } from 'react';
import {
  ArrowRightCircle,
  Check,
  Columns2,
  Copy,
  Download,
  FolderArchive,
  FileText,
} from 'lucide-react';
import type { PhotoLabAssetItem, PhotoLabLocale } from '../photoLabTypes';
import { downloadBlobSafe } from '../../converter/utils/downloadBlobSafe';
import { SendToToolMenu } from '../../sendTo/SendToToolMenu';

export interface BeforeAfterResultCardProps {
  result: PhotoLabAssetItem;
  sourceAsset: PhotoLabAssetItem | null;
  locale: PhotoLabLocale;
  savingToVault: boolean;
  vaultSaved: boolean;
  onChainResult: (asset: PhotoLabAssetItem) => void;
  onSaveToVault: (asset: PhotoLabAssetItem) => void;
}

export const BeforeAfterResultCard: React.FC<BeforeAfterResultCardProps> = ({
  result,
  sourceAsset,
  locale,
  savingToVault,
  vaultSaved,
  onChainResult,
  onSaveToVault,
}) => {
  const isAr = locale === 'ar';
  const [compareMode, setCompareMode] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [copied, setCopied] = useState(false);

  const canCompare = Boolean(
    sourceAsset &&
      sourceAsset.dataUrl &&
      sourceAsset.id !== result.id &&
      result.sourceTool !== 'ai_generate' &&
      result.sourceTool !== 'web_search',
  );

  const handleCopyClipboard = async () => {
    try {
      let blob = result.blob;
      if (!blob) {
        const res = await fetch(result.dataUrl);
        blob = await res.blob();
      }

      if (blob.type === 'image/svg+xml') {
        const svgText = await blob.text();
        await navigator.clipboard.writeText(svgText);
      } else {
        // Ensure PNG for broadest ClipboardItem browser compatibility
        let pngBlob = blob;
        if (blob.type !== 'image/png') {
          const bmp = await createImageBitmap(blob);
          const canvas = document.createElement('canvas');
          canvas.width = bmp.width;
          canvas.height = bmp.height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(bmp, 0, 0);
          bmp.close();
          pngBlob = await new Promise<Blob>((resolve) => {
            canvas.toBlob((b) => resolve(b || blob!), 'image/png');
          });
        }
        if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        } else {
          await navigator.clipboard.writeText(result.dataUrl);
        }
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard denial */
    }
  };

  const triggerDownloadBlob = (blob: Blob, filename: string) => {
    downloadBlobSafe(blob, filename);
  };

  const handleDownload = async () => {
    let blob = result.blob;
    if (!blob) {
      const res = await fetch(result.dataUrl);
      blob = await res.blob();
    }
    const ext =
      result.mimeType === 'image/svg+xml'
        ? 'svg'
        : result.mimeType === 'image/jpeg'
          ? 'jpg'
          : result.mimeType === 'image/webp'
            ? 'webp'
            : 'png';
    const safeBase = (result.label || 'nl-photolab-output')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'nl-photolab-output';

    triggerDownloadBlob(blob, `${safeBase}.${ext}`);
  };

  const handleDownloadAttribution = () => {
    if (!result.attributionText) return;
    const txtBlob = new Blob([`${result.attributionText}\n`], {
      type: 'text/plain;charset=utf-8',
    });
    const safeBase = (result.label || 'asset')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .slice(0, 40) || 'asset';
    triggerDownloadBlob(txtBlob, `${safeBase}.attribution.txt`);
  };

  return (
    <section
      aria-label={isAr ? 'نتيجة المعالجة' : 'Processed Output'}
      className="pl-surface-card p-3 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="pl-grid-label">{isAr ? 'المخرج الجاهز' : 'OUTPUT RESULT'}</p>
          <p className="text-xs font-semibold truncate text-[#111111] mt-0.5">{result.label}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="pl-badge">
            {result.width}x{result.height}
          </span>
          {canCompare && (
            <button
              type="button"
              onClick={() => setCompareMode((prev) => !prev)}
              className={
                compareMode
                  ? 'pl-btn-primary !min-h-[32px] max-lg:!min-h-[44px] !px-2 !text-[11px]'
                  : 'pl-btn-secondary !min-h-[32px] max-lg:!min-h-[44px] !px-2 !text-[11px]'
              }
              title={isAr ? 'مقارنة قبل وبعد' : 'Toggle Before/After compare'}
            >
              <Columns2 size={13} />
              <span>{isAr ? 'مقارنة' : 'Split'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Preview Stage */}
      <div className="relative w-full overflow-hidden border border-[rgba(17,17,17,0.18)] pl-checkerboard">
        {compareMode && canCompare && sourceAsset ? (
          <div className="relative w-full max-h-64 overflow-hidden select-none">
            <img
              src={result.dataUrl}
              alt={isAr ? 'بعد المعالجة' : 'After'}
              className="block w-full max-h-64 object-contain"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <img
                src={sourceAsset.dataUrl}
                alt={isAr ? 'قبل المعالجة' : 'Before'}
                className="block w-full h-full max-h-64 object-contain"
              />
            </div>
            <div
              className="absolute inset-y-0 w-[2px] bg-[#B38B6D] pointer-events-none"
              style={{ left: `${splitPct}%` }}
            />
            <span className="pl-mono absolute top-1.5 start-1.5 bg-white/90 px-1.5 py-0.5 text-[10px] border border-[rgba(17,17,17,0.18)]">
              {isAr ? 'قبل' : 'BEFORE'}
            </span>
            <span className="pl-mono absolute top-1.5 end-1.5 bg-[#111111] text-white px-1.5 py-0.5 text-[10px]">
              {isAr ? 'بعد' : 'AFTER'}
            </span>
          </div>
        ) : (
          <img
            src={result.dataUrl}
            alt={result.label}
            className="block w-full max-h-64 object-contain"
          />
        )}
      </div>

      {compareMode && canCompare && (
        <div className="flex items-center gap-2">
          <span className="pl-mono text-[10px] text-[#595959]">0%</span>
          <input
            type="range"
            min={5}
            max={95}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            className="pl-range"
            aria-label={isAr ? 'مؤشر المقارنة' : 'Before and after split slider'}
          />
          <span className="pl-mono text-[10px] text-[#595959]">{splitPct}%</span>
        </div>
      )}

      {/* 4 One-Click Output Actions */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={handleCopyClipboard}
          className="pl-btn-secondary !min-h-[38px] max-lg:!min-h-[44px] !px-2.5 !text-xs"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ للحافظة' : 'Copy PNG'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="pl-btn-secondary !min-h-[38px] max-lg:!min-h-[44px] !px-2.5 !text-xs"
        >
          <Download size={14} />
          <span>
            {result.mimeType === 'image/svg+xml'
              ? isAr
                ? 'تحميل SVG'
                : 'Download SVG'
              : isAr
                ? 'تحميل PNG'
                : 'Download PNG'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChainResult(result)}
          className="pl-btn-primary !min-h-[38px] max-lg:!min-h-[44px] !px-2.5 !text-xs"
        >
          <ArrowRightCircle size={14} />
          <span>{isAr ? 'استخدم كمدخل' : 'Chain to Tool'}</span>
        </button>

        <button
          type="button"
          onClick={() => onSaveToVault(result)}
          disabled={savingToVault || result.mimeType === 'image/svg+xml'}
          className="pl-btn-secondary !min-h-[38px] max-lg:!min-h-[44px] !px-2.5 !text-xs"
        >
          {vaultSaved ? <Check size={14} /> : <FolderArchive size={14} />}
          <span>
            {savingToVault
              ? isAr
                ? 'جارٍ الحفظ...'
                : 'Saving...'
              : vaultSaved
                ? isAr
                  ? 'تم الحفظ'
                  : 'In Vault'
                : isAr
                  ? 'حفظ في الخزنة'
                  : 'Save to Vault'}
          </span>
        </button>

        <SendToToolMenu
          payload={{
            kind: result.mimeType === 'image/svg+xml' ? 'vector' : 'image',
            blob: result.blob,
            url: result.dataUrl,
            filename: result.label,
            mimeType: result.mimeType,
            title: result.label,
          }}
          isRtl={isAr}
          excludePages={['photoLab']}
          className="col-span-2 w-full"
          buttonClassName="pl-btn-secondary !min-h-[38px] max-lg:!min-h-[44px] !px-2.5 !text-xs w-full justify-center"
        />
      </div>

      {result.attributionText && (
        <div className="pt-2 pl-hairline-t flex items-center justify-between gap-2">
          <span className="pl-mono text-[10px] text-[#595959] truncate">
            {isAr ? 'يتطلب إسناد الترخيص' : 'Attribution file available'}
          </span>
          <button
            type="button"
            onClick={handleDownloadAttribution}
            className="pl-btn-ghost !min-h-[32px] max-lg:!min-h-[44px] !px-2 !text-[11px]"
          >
            <FileText size={13} />
            <span>.attribution.txt</span>
          </button>
        </div>
      )}
    </section>
  );
};
