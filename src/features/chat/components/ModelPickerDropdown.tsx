/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Tactical Editorial Neo-Brutalism Model Switcher Dropdown for AI Chat Studio (`/chat/`).
 */

import { useEffect, useRef, useState } from 'react';
import {
  CaretDown,
  Check,
  Cpu,
  Eye,
  Lightning,
  Sparkle,
} from '@phosphor-icons/react';
import {
  CHAT_MODEL_GROUPS,
  CHAT_MODELS,
  normalizeChatModelId,
  type ChatModelGroupId,
  type ChatModelId,
  type UnifiedChatModelId,
} from '../chatTypes';
import { getModelDisplayMeta, MODEL_GROUP_LABELS_EN } from './chatUiLabels';

interface ModelPickerDropdownProps {
  value: ChatModelId;
  onChange: (modelId: UnifiedChatModelId) => void;
  disabled?: boolean;
}

function GroupIcon({ groupId }: { groupId: ChatModelGroupId }) {
  if (groupId === 'auto') return <Sparkle weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />;
  if (groupId === 'vision') return <Eye weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />;
  if (groupId === 'speed') return <Lightning weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />;
  return <Cpu weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />;
}

export function ModelPickerDropdown({ value, onChange, disabled }: ModelPickerDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const normalizedValue = normalizeChatModelId(value);
  const selected = CHAT_MODELS.find((m) => m.id === normalizedValue) ?? CHAT_MODELS[0];
  const selectedMeta = getModelDisplayMeta(selected);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="nl-nb-btn nl-nb-btn-mint h-10 px-3 text-xs sm:text-sm"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Select AI model (current: ${selectedMeta.name})`}
      >
        <Sparkle weight="duotone" className="h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
        <span className="nl-nb-display max-w-[100px] truncate font-bold sm:max-w-[210px]">
          {selectedMeta.name}
        </span>
        <CaretDown
          weight="bold"
          className={`h-3.5 w-3.5 shrink-0 text-[#111111] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="AI Models"
          className="nl-nb-popover nl-nb-scroll fixed inset-x-3 top-[calc(max(60px,calc(env(safe-area-inset-top,0px)+52px))+3.5rem)] z-50 max-h-[calc(100dvh-max(60px,calc(env(safe-area-inset-top,0px)+52px))-4.5rem-env(safe-area-inset-bottom,0px))] sm:max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain p-2 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[376px]"
        >
          {CHAT_MODEL_GROUPS.map((group) => {
            const items = CHAT_MODELS.filter((m) => m.group === group.id);
            return (
              <div key={group.id} className="mb-2.5 last:mb-0">
                <div className="mb-1 flex items-center gap-1.5 border-b-2 border-[#111111]/15 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#4A4A46]">
                  <GroupIcon groupId={group.id} />
                  <span className="nl-nb-mono">{MODEL_GROUP_LABELS_EN[group.id]}</span>
                </div>
                <div className="space-y-1">
                  {items.map((item) => {
                    const active = item.id === normalizedValue;
                    const meta = getModelDisplayMeta(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          onChange(item.id);
                          setOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-lg border-2 px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'border-[#111111] bg-[#FFE566] text-[#111111] shadow-[2px_2px_0_0_#111111]'
                            : 'border-transparent bg-white text-[#111111] hover:border-[#111111] hover:bg-[#FAF9F5]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="nl-nb-display truncate text-xs font-bold text-[#111111]">
                              {meta.name}
                            </span>
                            <span
                              className={`nl-nb-mono rounded border border-[#111111] px-1.5 py-0.5 text-[9px] font-bold ${
                                active ? 'bg-white text-[#111111]' : 'bg-[#F2EFE9] text-[#111111]'
                              }`}
                            >
                              {meta.badge}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#4A4A46]">
                            {meta.subtitle}
                          </p>
                        </div>
                        {active && (
                          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 border-[#111111] bg-[#B8F2E6]">
                            <Check weight="bold" className="h-3 w-3 text-[#111111]" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
