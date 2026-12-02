/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for AI Images (`/admin/archive/ai-images`).
 * - High-res image lightbox grid + full prompt text
 * - Saved Prompts tab (`category === 'prompts'`)
 * - Public / Private Explore toggle
 * - User & Guest grouping via AdminArchiveWindowShell
 */

import React, { useState } from 'react';
import {
  Bookmark,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  X,
} from 'lucide-react';
import { updateVaultImageItem } from '../../aiImages/aiImagesVaultClient';
import type { UniversalVaultRecord } from '../universalVaultTypes';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveDateTime,
} from './AdminArchiveWindowShell';

export interface AiImagesArchiveWindowProps {
  onClose: () => void;
}

type AiImagesSubTab = 'images' | 'prompts' | 'uploads';

export const AiImagesArchiveWindow: React.FC<AiImagesArchiveWindowProps> = ({ onClose }) => {
  const [subTab, setSubTab] = useState<AiImagesSubTab>('images');
  const [lightboxItem, setLightboxItem] = useState<UniversalVaultRecord | null>(null);
  const [publicOverrides, setPublicOverrides] = useState<Record<string, boolean>>({});
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const extraTabs = (
    <div className="inline-flex rounded-lg border border-white/12 bg-black/35 p-0.5 text-xs">
      {(
        [
          ['images', 'الصور المولّدة'],
          ['prompts', 'البرومبتات المحفوظة'],
          ['uploads', 'الصور المرجعية'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => setSubTab(id)}
          className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
            subTab === id ? 'bg-amber-500/20 text-amber-200' : 'text-white/55 hover:text-white'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <AdminArchiveWindowShell
      slug="ai-images"
      onClose={onClose}
      categoryFilter={subTab}
      extraHeaderControls={extraTabs}
    >
      {({ items, loading, adminEmail, busyId, onRestore, onRequestPurge }) => {
        const handleTogglePublic = async (item: UniversalVaultRecord, currentPublic: boolean) => {
          setTogglingId(item.id);
          try {
            await updateVaultImageItem({
              id: item.id,
              adminEmail,
              isPublic: !currentPublic,
            });
            setPublicOverrides((prev) => ({ ...prev, [item.id]: !currentPublic }));
          } catch {
            /* ignore toggle errors for non-explore items */
          } finally {
            setTogglingId(null);
          }
        };

        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف صور الذكاء الاصطناعي...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              {subTab === 'prompts'
                ? 'لا توجد برومبتات محفوظة مطابقة للفلاتر الحالية.'
                : 'لا توجد صور مطابقة للفلاتر الحالية.'}
            </div>
          );
        }

        if (subTab === 'prompts') {
          return (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {items.map((item) => {
                const payload = (item.payload || {}) as Record<string, unknown>;
                const promptText = String(payload.prompt || item.summary || '');
                const negText = String(payload.negativePrompt || '');
                const modelId = String(payload.modelId || '');
                return (
                  <article
                    key={`${item.userKey}:${item.id}`}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                      item.deletedByUser
                        ? 'border-red-500/30 bg-red-950/15'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Bookmark className="h-4 w-4 shrink-0 text-amber-300" />
                          <h3 className="text-sm font-semibold text-white truncate">
                            {item.title || 'برومبت محفوظ'}
                          </h3>
                        </div>
                        {modelId && (
                          <span className="font-mono text-[11px] text-white/50 shrink-0" dir="ltr">
                            {modelId}
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-white/80 whitespace-pre-wrap break-words">
                        {promptText}
                      </p>
                      {negText && (
                        <p className="rounded-lg border border-white/8 bg-black/35 px-2.5 py-1.5 text-[11px] text-white/55">
                          <span className="text-white/75 font-medium">الاستبعاد: </span>
                          {negText}
                        </p>
                      )}
                    </div>

                    <AdminArchiveItemFooter
                      item={item}
                      busyId={busyId}
                      onRestore={onRestore}
                      onRequestPurge={onRequestPurge}
                      compact
                    />
                  </article>
                );
              })}
            </div>
          );
        }

        return (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => {
                const payload = (item.payload || {}) as Record<string, unknown>;
                const isPublic =
                  item.id in publicOverrides
                    ? publicOverrides[item.id]
                    : Boolean(payload.isPublic);
                const modelName = String(payload.tier || payload.modelId || payload.usedModelName || '');
                const seedVal = payload.seed != null ? String(payload.seed) : '';

                return (
                  <article
                    key={`${item.userKey}:${item.id}`}
                    className={`flex flex-col overflow-hidden rounded-xl border ${
                      item.deletedByUser
                        ? 'border-red-500/35 bg-red-950/15'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    {/* Preview Image */}
                    <div className="relative aspect-[4/3] w-full bg-black/60 overflow-hidden group">
                      {item.fileUrl ? (
                        <>
                          <img
                            src={item.fileUrl}
                            alt={item.title || 'AI Image'}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                          />
                          <button
                            type="button"
                            onClick={() => setLightboxItem(item)}
                            title="عرض بالحجم الكامل"
                            className="absolute left-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/70 text-white opacity-90 transition hover:bg-black"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white/30">
                          <ImageIcon className="h-8 w-8" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                      <div className="space-y-1.5">
                        <p className="line-clamp-3 text-xs leading-relaxed text-white/85">
                          {item.title || item.summary || 'بدون وصف'}
                        </p>
                        {(modelName || seedVal) && (
                          <div className="flex items-center gap-2 text-[11px] font-mono text-white/45 tabular-nums" dir="ltr">
                            {modelName && <span>{modelName}</span>}
                            {modelName && seedVal && <span>·</span>}
                            {seedVal && <span>seed:{seedVal}</span>}
                          </div>
                        )}
                      </div>

                      <AdminArchiveItemFooter
                        item={item}
                        busyId={busyId}
                        onRestore={onRestore}
                        onRequestPurge={onRequestPurge}
                        compact
                        extraActions={
                          subTab === 'images' ? (
                            <button
                              type="button"
                              disabled={togglingId === item.id}
                              onClick={() => void handleTogglePublic(item, isPublic)}
                              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                isPublic
                                  ? 'border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                                  : 'border-white/12 bg-white/6 text-white/75 hover:bg-white/14'
                              }`}
                            >
                              {isPublic ? (
                                <Globe className="h-3 w-3 shrink-0" />
                              ) : (
                                <Lock className="h-3 w-3 shrink-0" />
                              )}
                              <span>{isPublic ? 'عام' : 'خاص'}</span>
                            </button>
                          ) : null
                        }
                      />
                    </div>
                  </article>
                );
              })}
            </div>

            {/* High-Res Lightbox */}
            {lightboxItem && lightboxItem.fileUrl && (
              <div
                className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
                onClick={() => setLightboxItem(null)}
              >
                <div
                  className="relative flex max-h-[92dvh] max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b0d14]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-xs">
                    <span className="truncate font-medium text-white/85">
                      {lightboxItem.authorName} · {formatArchiveDateTime(lightboxItem.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLightboxItem(null)}
                      className="rounded-lg border border-white/12 bg-white/8 p-1.5 text-white/80 hover:bg-white/15"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-auto bg-black flex items-center justify-center p-2">
                    <img
                      src={lightboxItem.fileUrl}
                      alt={lightboxItem.title}
                      referrerPolicy="no-referrer"
                      className="max-h-[72dvh] w-auto object-contain"
                    />
                  </div>
                  <div className="border-t border-white/10 px-4 py-3 text-xs leading-relaxed text-white/80">
                    {lightboxItem.title}
                  </div>
                </div>
              </div>
            )}
          </>
        );
      }}
    </AdminArchiveWindowShell>
  );
};
