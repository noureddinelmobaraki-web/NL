/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Rich grouped Model Switcher Dropdown for NL `Chat`.
 */

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Cpu, Eye, Sparkles, Zap } from 'lucide-react';
import {
  CHAT_MODEL_GROUPS,
  CHAT_MODELS,
  normalizeChatModelId,
  type ChatModelGroupId,
  type ChatModelId,
  type UnifiedChatModelId,
} from '../chatTypes';

interface ModelPickerDropdownProps {
  value: ChatModelId;
  onChange: (modelId: UnifiedChatModelId) => void;
  disabled?: boolean;
}

function GroupIcon({ groupId }: { groupId: ChatModelGroupId }) {
  if (groupId === 'auto') return <Sparkles className="h-3.5 w-3.5 text-white" aria-hidden="true" />;
  if (groupId === 'vision') return <Eye className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />;
  if (groupId === 'speed') return <Zap className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />;
  return <Cpu className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />;
}

export function ModelPickerDropdown({ value, onChange, disabled }: ModelPickerDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const normalizedValue = normalizeChatModelId(value);
  const selected = CHAT_MODELS.find((m) => m.id === normalizedValue) ?? CHAT_MODELS[0];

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
        className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#111113] px-3 py-1.5 text-sm font-medium text-white transition-colors hover:border-white/25 hover:bg-[#18181b] disabled:opacity-50"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="max-w-[175px] truncate sm:max-w-[240px]">{selected.name}</span>
        <ChevronDown
          className={`h-4 w-4 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="fixed inset-x-3 top-14 z-50 max-h-[72vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#111113] p-2 shadow-[0_24px_60px_rgba(0,0,0,0.92)] sm:absolute sm:inset-x-auto sm:start-0 sm:top-full sm:mt-2 sm:w-[370px]"
        >
          {CHAT_MODEL_GROUPS.map((group) => {
            const items = CHAT_MODELS.filter((m) => m.group === group.id);
            return (
              <div key={group.id} className="mb-2 last:mb-0">
                <div className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400">
                  <GroupIcon groupId={group.id} />
                  <span>{group.titleAr}</span>
                </div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const active = item.id === normalizedValue;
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
                        className={`flex w-full items-start justify-between gap-2.5 rounded-xl px-2.5 py-2 text-start transition-colors ${
                          active
                            ? 'bg-white text-black'
                            : 'text-zinc-200 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-semibold">{item.name}</span>
                            <span
                              className={`text-[10px] ${
                                active ? 'text-zinc-700' : 'text-zinc-500'
                              }`}
                            >
                              · {item.badgeText}
                            </span>
                          </div>
                          <p
                            className={`mt-0.5 text-[11px] leading-snug ${
                              active ? 'text-zinc-700' : 'text-zinc-400'
                            }`}
                          >
                            {item.subtitleAr}
                          </p>
                        </div>
                        {active && <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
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
