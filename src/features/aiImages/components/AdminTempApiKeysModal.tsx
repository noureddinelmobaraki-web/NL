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
    placeholder: 'sk_... or pk_...',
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
      data-nl-skin="prism-crystal-light"
      role="dialog"
      aria-modal="true"
      aria-label="Temporary Provider API Keys (Admin Only)"
      dir="ltr"
      className="fixed inset-0 z-[10600] flex items-center justify-center bg-slate-900/50 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:p-5 sm:backdrop-blur-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="nl-prism-surface flex max-h-full sm:max-h-[calc(100dvh-5.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl text-slate-900"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-900/10 bg-white/55 px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                  Temporary Provider Keys (Admin)
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                  <Shield className="h-3 w-3" />
                  <span>{activeDraftCount} active</span>
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                Stored strictly in browser session memory and cleared automatically when this tab closes. Never persisted to the database or server logs.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close temporary keys dialog"
            className="nl-prism-btn flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="nl-prism-scroll flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {/* Execution Strategy Toggle */}
          <div className="nl-prism-well rounded-xl p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Layers className="h-4 w-4 text-sky-700" />
                <span>Execution Strategy</span>
              </div>
              <span className="text-[10px] text-slate-600">
                Active Model:{' '}
                <span className="font-semibold text-slate-900">
                  {activeModelName}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                data-selected={draftMultiOutput ? 'true' : undefined}
                onClick={() => setDraftMultiOutput(true)}
                className="nl-prism-card flex flex-col items-start gap-1 rounded-xl p-3 pl-4 text-left cursor-pointer"
              >
                <span className="nl-prism-spine" aria-hidden="true" />
                <span className="text-xs font-bold text-slate-900">
                  Multi-Output (Temp Keys + Default Route)
                </span>
                <span className="text-[10px] leading-relaxed text-slate-600">
                  Runs every supported temporary key alongside the default free route in parallel for direct comparison.
                </span>
              </button>

              <button
                type="button"
                data-selected={!draftMultiOutput ? 'true' : undefined}
                onClick={() => setDraftMultiOutput(false)}
                className="nl-prism-card flex flex-col items-start gap-1 rounded-xl p-3 pl-4 text-left cursor-pointer"
              >
                <span className="nl-prism-spine" aria-hidden="true" />
                <span className="text-xs font-bold text-slate-900">Temp Keys Only</span>
                <span className="text-[10px] leading-relaxed text-slate-600">
                  Runs only configured providers supported by the active model (falls back to default if none match).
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
                      ? 'border-emerald-300 bg-emerald-50/55 shadow-sm'
                      : 'nl-prism-well'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-slate-900">
                        {provider.label}
                      </span>
                      {supportsActiveModel && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100/80 px-2 py-0.5 text-[9px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Supports Active Model</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-600">
                      {provider.hint}
                    </p>
                  </div>

                  <div className="nl-prism-input flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 focus-within:border-sky-500">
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
                      aria-label={`Temporary key for ${provider.label}`}
                      className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleMap((prev) => ({
                          ...prev,
                          [provider.id]: !prev[provider.id],
                        }))
                      }
                      aria-label={isVisible ? 'Hide key' : 'Show key'}
                      title={isVisible ? 'Hide key' : 'Show key'}
                      className="flex h-11 w-11 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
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
                        aria-label={`Clear ${provider.label} key`}
                        title="Clear"
                        className="flex h-11 w-11 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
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
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-900/10 bg-white/55 px-5 py-3.5">
          <button
            type="button"
            onClick={handleClearAll}
            disabled={activeDraftCount === 0}
            className="nl-prism-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-rose-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear All Keys</span>
          </button>

          <button
            type="button"
            onClick={handleCommit}
            className="nl-prism-cta inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Save for Session</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default AdminTempApiKeysModal;
