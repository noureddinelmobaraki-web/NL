/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Credits, Open-Source Licensing, and Architecture Info Modal for NL PhotoLab.
 */

import React, { useEffect } from 'react';
import { ExternalLink, Layers, ShieldCheck, X } from 'lucide-react';
import type { PhotoLabLocale } from '../photoLabTypes';

export interface PhotoLabInfoModalProps {
  open: boolean;
  locale: PhotoLabLocale;
  onClose: () => void;
}

export const PhotoLabInfoModal: React.FC<PhotoLabInfoModalProps> = ({
  open,
  locale,
  onClose,
}) => {
  const isAr = locale === 'ar';

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(17,17,17,0.52)] p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))] overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photolab-info-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pl-modal-panel w-full max-w-xl max-h-full overflow-y-auto overscroll-contain p-4 lg:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-4 pl-hairline-b">
          <div className="space-y-1">
            <p className="pl-grid-label">01 / PHOTOLAB ARCHITECTURE</p>
            <h2 id="photolab-info-title" className="pl-headline text-xl">
              {isAr ? 'عن NL PhotoLab والتراخيص' : 'About NL PhotoLab & Licenses'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pl-btn-secondary !min-h-[36px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5"
            aria-label={isAr ? 'إغلاق' : 'Close info dialog'}
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-[#111111]">
          <div className="pl-surface-paper p-4 border border-[rgba(17,17,17,0.14)] space-y-2">
            <div className="flex items-center gap-2">
              <Layers size={16} />
              <span className="font-semibold">
                {isAr ? 'محرك التحرير الاحترافي PhotoCraft (WASM / WebGPU)' : 'PhotoCraft Editor Engine (WASM / WebGPU)'}
              </span>
            </div>
            <p className="text-xs text-[#595959]">
              {isAr
                ? 'يعمل محرر الطبقات والفرش في PhotoLab عبر المشروع مفتوح المصدر PhotoCraft (storytold/photocraft) المرخص بموجب MIT / Apache-2.0، والمبني إلى WebAssembly ليعمل بالكامل داخل متصفحك.'
                : 'The multi-layer raster editor stage is powered by the open-source PhotoCraft engine (storytold/photocraft), dual-licensed under MIT / Apache-2.0 and compiled to WebAssembly + WebGPU for local browser execution.'}
            </p>
            <a
              href="https://github.com/storytold/photocraft"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 pl-mono text-xs underline underline-offset-4 text-[#111111]"
            >
              <span>github.com/storytold/photocraft</span>
              <ExternalLink size={12} />
            </a>
          </div>

          <div className="pl-surface-card p-4 space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} />
              <span className="font-semibold">
                {isAr ? 'أدوات NL AI Studio المجانية بالكامل' : 'Zero-Cost NL AI Studio Engines'}
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#595959] list-disc ps-4">
              <li>
                {isAr
                  ? 'إزالة الخلفية وقناع العنصر التلقائي: تعمل محلياً داخل المتصفح عبر محرك WebGPU / ONNX في NL.'
                  : 'Background Remove & Auto Subject Mask: local browser inference via NL WebGPU / ONNX engine.'}
              </li>
              <li>
                {isAr
                  ? 'التعديل بالذكاء، التوسيع التوليدي، التكبير 2x/4x، وتوليد الصور: عبر بوابات NL Cloudflare Worker المجانية.'
                  : 'AI Inpaint, Generative Expand, 2x/4x Upscale & Text-to-Image: routed through NL free ZeroGPU Worker endpoints.'}
              </li>
              <li>
                {isAr
                  ? 'بحث الصور والأيقونات: عبر Openverse (تراخيص Creative Commons) و Iconify SVG مع حفظ ملف الإسناد .attribution.txt.'
                  : 'Web Asset Search: Openverse Creative Commons photography and Iconify open-source SVG icons with license attribution export.'}
              </li>
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 pl-hairline-t">
          <span className="pl-mono text-[11px] text-[#595959]">
            MIT / Apache-2.0 • NL Platform
          </span>
          <button type="button" onClick={onClose} className="pl-btn-primary">
            {isAr ? 'إغلاق' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
