/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Left-hand 70% PhotoCraft WASM/WebGPU Main Stage.
 * Probes `${WORKER_STUDIO_BASE}/photocraft-assets/index.html` cleanly,
 * renders a Swiss shimmer skeleton while loading, embeds the full PhotoCraft
 * engine when available, and falls back to an architectural setup card +
 * Quick Local Canvas Preview when the WASM bundle is not yet built.
 */

import React, { useState } from 'react';
import {
  ExternalLink,
  Layers,
  Maximize2,
  Monitor,
  RefreshCw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import { useIsFinePointer } from '../../../hooks/useMediaQuery';
import type {
  PhotoCraftEngineStatus,
  PhotoLabAssetItem,
  PhotoLabLocale,
} from '../photoLabTypes';

export interface PhotoLabCanvasStageProps {
  status: PhotoCraftEngineStatus;
  activeAsset: PhotoLabAssetItem | null;
  locale: PhotoLabLocale;
  isCompactViewport: boolean;
  onRetryProbe: () => void;
  onUploadFile: (file: File) => void;
  onFocusAiDock: () => void;
}

export const PhotoLabCanvasStage: React.FC<PhotoLabCanvasStageProps> = ({
  status,
  activeAsset,
  locale,
  isCompactViewport,
  onRetryProbe,
  onUploadFile,
  onFocusAiDock,
}) => {
  const isAr = locale === 'ar';
  const isFinePointer = useIsFinePointer();
  const [forceMobileCanvas, setForceMobileCanvas] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);
  const [checkerBg, setCheckerBg] = useState(true);

  const iframeSrc = `${WORKER_STUDIO_BASE}/photocraft-assets/index.html`;

  if (status === 'probing') {
    return (
      <div className="flex flex-col h-full min-h-[420px] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 pl-hairline-b">
          <div className="space-y-1.5">
            <div className="pl-shimmer h-3 w-28" />
            <div className="pl-shimmer h-5 w-52" />
          </div>
          <div className="pl-shimmer h-8 w-24" />
        </div>
        <div className="pl-shimmer flex-1 min-h-[300px] border border-[rgba(17,17,17,0.14)]" />
        <div className="grid grid-cols-3 gap-3">
          <div className="pl-shimmer h-10" />
          <div className="pl-shimmer h-10" />
          <div className="pl-shimmer h-10" />
        </div>
      </div>
    );
  }

  // Ready WASM engine — on mobile <768px show helpful notice with 1-tap launch option
  if (status === 'ready') {
    if (isCompactViewport && !forceMobileCanvas) {
      return (
        <div className="flex flex-col items-center justify-center p-6 min-h-[360px] text-center space-y-4">
          <div className="pl-surface-card p-6 max-w-md w-full space-y-4 text-start">
            <div className="flex items-center justify-between">
              <span className="pl-grid-label">01 / PHOTOCRAFT WASM</span>
              <span className="pl-badge pl-badge-taupe">WEBGPU READY</span>
            </div>
            <h2 className="pl-headline text-lg">
              {isAr
                ? 'المحرر الكامل مُصمم للشاشات الأوسع'
                : 'Full PhotoCraft Canvas is Desktop-Optimized'}
            </h2>
            <p className="text-xs leading-relaxed text-[#595959]">
              {isAr
                ? 'يمكنك استخدام جميع أدوات NL AI Studio السبع الآن مباشرة من هاتفك، أو فتح محرر الطبقات الكامل بنقرة واحدة.'
                : 'All 7 NL AI Studio tools are ready in full mobile resolution. You can also launch the WebAssembly multi-layer editor below.'}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onFocusAiDock}
                className="pl-btn-primary flex-1"
              >
                <SlidersHorizontal size={15} />
                <span>{isAr ? 'فتح أدوات الذكاء' : 'Open AI Tools'}</span>
              </button>
              <button
                type="button"
                onClick={() => setForceMobileCanvas(true)}
                className="pl-btn-secondary flex-1"
              >
                <Maximize2 size={15} />
                <span>{isAr ? 'فتح المحرر على أي حال' : 'Launch Canvas Anyway'}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative flex flex-col h-full min-h-[540px] bg-white">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 pl-hairline-b bg-[#F5F1E8]">
          <div className="flex items-center gap-2">
            <Layers size={14} />
            <span className="pl-grid-label">PHOTOCRAFT WASM / WEBGPU</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="pl-badge">MIT / APACHE-2.0</span>
            <button
              type="button"
              onClick={onRetryProbe}
              className="pl-btn-ghost !min-h-[30px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2 !text-xs"
              title={isAr ? 'إعادة تحميل المحرك' : 'Reload engine'}
            >
              <RefreshCw size={13} />
            </button>
          </div>
        </div>
        <iframe
          src={iframeSrc}
          title="PhotoCraft WebAssembly Photo Editor"
          className="w-full flex-1 min-h-[500px] border-0 bg-white"
          allow="clipboard-read; clipboard-write; fullscreen"
          sandbox="allow-scripts allow-same-origin allow-downloads allow-popups"
          referrerPolicy="no-referrer"
        />
      </div>
    );
  }

  // Fallback when PhotoCraft WASM bundle is not yet built in HF Dataset (or offline)
  return (
    <div className="flex flex-col h-full min-h-[480px] p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:pb-6 gap-4">
      {/* Quick Local Canvas Preview Stage */}
      <div className="pl-surface-card flex-1 flex flex-col min-h-[320px]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 pl-hairline-b bg-[#F5F1E8]">
          <div className="flex items-center gap-2">
            <Monitor size={15} />
            <span className="pl-grid-label">
              {isAr ? 'معاينة اللوحة المحلية الفورية' : 'LOCAL CANVAS STAGE'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeAsset && (
              <>
                <span className="pl-badge">
                  {activeAsset.width}x{activeAsset.height}
                </span>
                <span className="pl-mono text-xs text-[#595959]">{zoomPct}%</span>
                <input
                  type="range"
                  min={40}
                  max={200}
                  step={10}
                  value={zoomPct}
                  onChange={(e) => setZoomPct(Number(e.target.value))}
                  className="pl-range !w-20"
                  aria-label={isAr ? 'تكبير المعاينة' : 'Canvas zoom'}
                />
                <button
                  type="button"
                  onClick={() => setCheckerBg((v) => !v)}
                  className="pl-btn-secondary !min-h-[32px] max-lg:!min-h-[44px] !px-2 !text-[11px]"
                >
                  {checkerBg
                    ? isAr
                      ? 'شفاف'
                      : 'Grid'
                    : isAr
                      ? 'ورق'
                      : 'Paper'}
                </button>
              </>
            )}
          </div>
        </div>

        <div
          className={`flex-1 flex items-center justify-center p-4 overflow-auto ${
            checkerBg ? 'pl-checkerboard' : 'bg-[#F5F1E8]'
          }`}
        >
          {activeAsset ? (
            <img
              src={activeAsset.dataUrl}
              alt={activeAsset.label}
              style={{
                transform: `scale(${zoomPct / 100})`,
                transformOrigin: 'center center',
                transition: 'transform 200ms ease-out',
              }}
              className="max-w-full max-h-[58dvh] lg:max-h-[58vh] object-contain border border-[rgba(17,17,17,0.18)]"
            />
          ) : (
            <label className="flex flex-col items-center justify-center gap-3 p-8 border border-dashed border-[rgba(17,17,17,0.28)] bg-white/90 cursor-pointer max-w-md w-full text-center">
              <Upload size={22} />
              <div className="space-y-1">
                <p className="pl-headline text-sm">
                  {isAr
                    ? isFinePointer
                      ? 'أسقط صورة هنا أو الصق بـ Ctrl+V'
                      : 'اختر صورة للبدء'
                    : isFinePointer
                      ? 'Drop an image here or paste with Ctrl+V'
                      : 'Choose an image to start'}
                </p>
                <p className="text-xs text-[#595959]">
                  {isAr
                    ? 'PNG, JPG, WebP — جاهزة فوراً لأدوات NL AI السبع'
                    : 'PNG, JPG, WebP — ready immediately for all 7 NL AI tools'}
                </p>
              </div>
              <span className="pl-btn-primary !min-h-[36px] max-lg:!min-h-[44px] !px-4 !text-xs">
                {isAr ? 'اختر ملف صورة' : 'Choose Image File'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadFile(file);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
      </div>

      {/* Crisp Swiss Status Card for 1-Click PhotoCraft WASM Build */}
      <div className="pl-surface-card p-4 bg-[#F5F1E8]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="pl-grid-label">PHOTOCRAFT WASM ENGINE</span>
              <span className="pl-badge pl-badge-taupe">
                {status === 'not_built'
                  ? isAr
                    ? 'بانتظار البناء الأول'
                    : 'AWAITING FIRST BUILD'
                  : isAr
                    ? 'تعذر الاتصال'
                    : 'OFFLINE'}
              </span>
            </div>
            <p className="text-xs text-[#595959] leading-relaxed">
              {isAr
                ? 'شغّل سير العمل "Build PhotoCraft Web" مرة واحدة من GitHub Actions لنشر حزمة WebAssembly تلقائياً على Hugging Face. جميع أدوات الذكاء الاصطناعي السبع في الشريط الجانبي تعمل الآن 100%.'
                : 'Run the "Build PhotoCraft Web" workflow once in GitHub Actions to publish the WebAssembly bundle to Hugging Face. All 7 AI tools in the dock work right now.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRetryProbe}
              className="pl-btn-secondary !min-h-[38px] max-lg:!min-h-[44px] !px-3 !text-xs"
            >
              <RefreshCw size={14} />
              <span>{isAr ? 'إعادة الفحص' : 'Recheck'}</span>
            </button>
            <a
              href="https://github.com/storytold/photocraft"
              target="_blank"
              rel="noopener noreferrer"
              className="pl-btn-ghost !min-h-[38px] max-lg:!min-h-[44px] !px-2.5 !text-xs"
            >
              <span>PhotoCraft</span>
              <ExternalLink size={13} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
