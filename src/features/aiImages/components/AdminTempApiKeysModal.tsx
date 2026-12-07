/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * AdminTempApiKeysModal — Ephemeral Admin-Only Multi-Provider API Keys Vault
 * - Keys stay strictly in browser session memory + sessionStorage (wiped on tab close).
 * - Never persisted to Supabase or logged on the server.
 * - Zero Unicode emojis (uses crisp Lucide icons only).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AdminTempApiKeysMap,
  AdminTempProviderKind,
} from '../aiImagesTypes';

export interface AdminTempProviderMeta {
  id: AdminTempProviderKind;
  label: string;
  hint: string;
  placeholder: string;
}

export const ADMIN_TEMP_PROVIDERS_META: readonly AdminTempProviderMeta[] = [
  {
    id: 'pollinations',
    label: 'Pollinations.ai',
    hint: 'FLUX.1 / FLUX.3 / Kontext / Z-Image / Seedream / GPT Image / Grok / Recraft',
    placeholder: 'sk_... أو pk_...',
  },
  {
    id: 'wavespeed',
    label: 'WaveSpeedAI',
    hint: 'MiniMax H3 / Seedream 5.5 / FLUX.1 / Kontext Edit',
    placeholder: 'WaveSpeed API Key',
  },
  {
    id: 'hf_space',
    label: 'Hugging Face (HF Token)',
    hint: 'Qwen 2.1 / MiniMax H3 / Ming 0.2 / ERNIE / HiDream',
    placeholder: 'hf_...',
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    hint: 'FLUX.1 Schnell / SD 3.5 Large / Z-Image / Qwen Edit',
    placeholder: 'sk-...',
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    hint: 'FLUX.1 Dev / SD 3.5 Large',
    placeholder: 'nvapi-...',
  },
  {
    id: 'zhipu',
    label: 'Zhipu BigModel',
    hint: 'CogView-3-Flash',
    placeholder: 'Zhipu API Key',
  },
  {
    id: 'deapi',
    label: 'DeAPI',
    hint: 'FLUX.1 Schnell / FLUX.1 Dev / Z-Image Turbo',
    placeholder: 'DeAPI Bearer Key',
  },
  {
    id: 'ai_horde',
    label: 'AI Horde',
    hint: 'SDXL / Juggernaut XL / Prefect Pony / FLUX.1',
    placeholder: 'Horde Client API Key',
  },
];

export interface AdminTempApiKeysModalProps {
  open: boolean;
  keys: AdminTempApiKeysMap;
  multiOutputWithDefault: boolean;
  activeModelName: string;
  activeModelSupportedProviders: ReadonlySet<AdminTempProviderKind>;
  onSave: (next: {
    keys: AdminTempApiKeysMap;
    multiOutputWithDefault: boolean;
  }) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export const AdminTempApiKeysModal: React.FC<AdminTempApiKeysModalProps> = ({
  open,
  keys,
  multiOutputWithDefault,
  activeModelName,
  activeModelSupportedProviders,
  onSave,
  onClearAll,
  onClose,
}) => {
  const [draftKeys, setDraftKeys] = useState<AdminTempApiKeysMap>({});
  const [draftMultiOutput, setDraftMultiOutput] = useState<boolean>(true);
  const [visibleMap, setVisibleMap] = useState<Partial<Record<AdminTempProviderKind, boolean>>>({});

  useEffect(() => {
    if (open) {
      setDraftKeys({ ...keys });
      setDraftMultiOutput(multiOutputWithDefault);
      setVisibleMap({});
    }
  }, [open, keys, multiOutputWithDefault]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeDraftCount = useMemo(
    () =>
      ADMIN_TEMP_PROVIDERS_META.filter(
        (p) => typeof draftKeys[p.id] === 'string' && draftKeys[p.id]!.trim().length > 0,
      ).length,
    [draftKeys],
  );

  if (!open || typeof document === 'undefined') return null;

  const handleCommit = () => {
    const cleaned: AdminTempApiKeysMap = {};
    for (const meta of ADMIN_TEMP_PROVIDERS_META) {
      const val = (draftKeys[meta.id] || '').trim();
      if (val) {
        cleaned[meta.id] = val;
      }
    }
    onSave({
      keys: cleaned,
      multiOutputWithDefault: draftMultiOutput,
    });
    onClose();
  };

  const handleClearAll = () => {
    setDraftKeys({});
    setVisibleMap({});
    onClearAll();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مفاتيح التجربة المؤقتة للمزودين (للأدمن فقط)"
      dir="rtl"
      className="fixed inset-0 z-[10600] flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-xl"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-zinc-950/90 text-white shadow-[0_32px_90px_rgba(0,0,0,0.92)] backdrop-blur-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/[0.08]">
              <KeyRound className="h-4 w-4 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-white sm:text-base">
                  مفاتيح التجربة المؤقتة للمزودين (للأدمن فقط)
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                  <Shield className="h-3 w-3" />
                  <span>{activeDraftCount} مفعل</span>
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                تُخزن مؤقتاً في ذاكرة المتصفح لهذه الجلسة فقط، وتُمسح تلقائياً عند إغلاق التبويب. لن تُحفظ في Supabase أو سجلات الخادم أبداً.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة المفاتيح المؤقتة"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/70 text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Execution Strategy Toggle */}
          <div className="rounded-xl border border-white/15 bg-white/[0.03] p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Layers className="h-4 w-4 text-zinc-200" />
                <span>استراتيجية التشغيل عند التوليد</span>
              </div>
              <span className="text-[10px] text-zinc-400">
                الموديل النشط:{' '}
                <span dir="auto" className="font-semibold text-zinc-200">
                  {activeModelName}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDraftMultiOutput(true)}
                className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-right transition ${
                  draftMultiOutput
                    ? 'border-white/50 bg-white/12 text-white shadow-[0_0_20px_rgba(255,255,255,0.08)]'
                    : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                }`}
              >
                <span className="text-xs font-bold">
                  إخراج متعدد (المفاتيح + المسار المجاني معاً)
                </span>
                <span className="text-[10px] leading-relaxed text-zinc-400">
                  يُولّد صورة من كل مزود مدعوم لديه مفتاح مؤقت + صورة من المسار المجاني بالتوازي للمقارنة الفورية.
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDraftMultiOutput(false)}
                className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-right transition ${
                  !draftMultiOutput
                    ? 'border-white/50 bg-white/12 text-white shadow-[0_0_20px_rgba(255,255,255,0.08)]'
                    : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                }`}
              >
                <span className="text-xs font-bold">المفاتيح المؤقتة فقط</span>
                <span className="text-[10px] leading-relaxed text-zinc-400">
                  يشغّل فقط المزودين الذين أدخلت مفاتيحهم المؤقتة ويدعمهم الموديل (أو المسار المجاني إن لم يتوفر مفتاح مطابق).
                </span>
              </button>
            </div>
          </div>

          {/* 8 Provider Rows */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {ADMIN_TEMP_PROVIDERS_META.map((provider) => {
              const value = draftKeys[provider.id] ?? '';
              const hasValue = value.trim().length > 0;
              const isVisible = Boolean(visibleMap[provider.id]);
              const supportsActiveModel = activeModelSupportedProviders.has(provider.id);

              return (
                <div
                  key={provider.id}
                  className={`flex flex-col justify-between gap-2 rounded-xl border p-3 transition ${
                    supportsActiveModel
                      ? 'border-emerald-400/40 bg-emerald-500/[0.06]'
                      : 'border-white/12 bg-white/[0.025]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span dir="ltr" className="text-xs font-bold text-white">
                        {provider.label}
                      </span>
                      {supportsActiveModel && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold text-emerald-200">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>متاح للموديل النشط</span>
                        </span>
                      )}
                    </div>
                    <p dir="ltr" className="text-[10px] text-zinc-400">
                      {provider.hint}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/75 px-2.5 py-1.5 focus-within:border-white/45">
                    <input
                      type={isVisible ? 'text' : 'password'}
                      name={`nl-admin-temp-key-${provider.id}`}
                      autoComplete="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-form-type="other"
                      dir="ltr"
                      value={value}
                      onChange={(e) =>
                        setDraftKeys((prev) => ({
                          ...prev,
                          [provider.id]: e.target.value,
                        }))
                      }
                      placeholder={provider.placeholder}
                      aria-label={`مفتاح ${provider.label} المؤقت`}
                      className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-white placeholder:text-zinc-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleMap((prev) => ({
                          ...prev,
                          [provider.id]: !prev[provider.id],
                        }))
                      }
                      aria-label={isVisible ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                      title={isVisible ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/10 hover:text-white"
                    >
                      {isVisible ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {hasValue && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftKeys((prev) => {
                            const next = { ...prev };
                            delete next[provider.id];
                            return next;
                          })
                        }
                        aria-label={`مسح مفتاح ${provider.label}`}
                        title="مسح"
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 bg-white/[0.03] px-5 py-3.5">
          <button
            type="button"
            onClick={handleClearAll}
            disabled={activeDraftCount === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/70 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-rose-400/50 hover:bg-rose-950/40 hover:text-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>مسح جميع الرموز</span>
          </button>

          <button
            type="button"
            onClick={handleCommit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-black transition hover:bg-zinc-200"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>حفظ للجلسة وإغلاق</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default AdminTempApiKeysModal;
