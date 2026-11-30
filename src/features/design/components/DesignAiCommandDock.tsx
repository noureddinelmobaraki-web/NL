/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Inline Natural-Language AI Design Editor Dock anchored at the bottom of the canvas workspace.
 * Translates plain Arabic/English instructions into undoable `DesignOperation[]` batches.
 */

import { useState } from 'react';
import { ChevronDown, Loader2, Send, Sparkles, Undo2 } from 'lucide-react';
import type { DesignPage, DesignProject } from '../design.types';
import { executeDesignAiEditCommand } from '../designAiClient';
import { useDesignStore } from '../useDesignStore';

const QUICK_AI_COMMANDS = [
  'رتّب محاذاة العناصر',
  'اجعل الخلفية داكنة فاخرة',
  'كبّر العنوان الرئيسي',
  'أضف ستيكر نجمة ذهبية',
];

export function DesignAiCommandDock({
  project,
  page,
}: {
  project: DesignProject;
  page: DesignPage;
}) {
  const { applyDesignOperations, undo, past } = useDesignStore();
  const [expanded, setExpanded] = useState(false);
  const [command, setCommand] = useState('');
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const runCommand = async (rawCmd: string) => {
    const clean = rawCmd.trim();
    if (!clean || busyMsg) return;
    setErrorText(null);
    setReplyText(null);
    try {
      const res = await executeDesignAiEditCommand({
        project,
        page,
        command: clean,
        applyDesignOperations,
        onStatus: (m) => setBusyMsg(m),
      });
      setReplyText(
        res.appliedCount > 0
          ? `${res.replyArabic} (تم تنفيذ ${res.appliedCount} تعديل)`
          : res.replyArabic,
      );
      setCommand('');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'تعذر تنفيذ أمر التعديل.');
    } finally {
      setBusyMsg(null);
    }
  };

  if (!expanded) {
    return (
      <div className="pointer-events-none flex justify-center px-3 pb-2 shrink-0 bg-[#000000]">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="pointer-events-auto h-8 px-3.5 rounded-lg bg-[#09090b] border border-white/15 hover:border-white/40 text-xs font-medium text-white shadow-2xl flex items-center gap-2 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span dir="rtl">محرر التصميم بالذكاء الاصطناعي</span>
        </button>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="px-3 pb-2 bg-[#000000] flex justify-center shrink-0"
    >
      <div className="w-full max-w-2xl rounded-xl bg-[#09090b] border border-white/15 shadow-2xl p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Sparkles className="w-3.5 h-3.5" />
            <span>عدّل التصميم بالأمر النصي</span>
          </div>
          <div className="flex items-center gap-1.5">
            {past.length > 0 && (
              <button
                type="button"
                onClick={undo}
                title="تراجع عن آخر تعديل"
                className="h-6 px-2 rounded border border-white/15 hover:border-white/40 text-[11px] text-zinc-300 hover:text-white flex items-center gap-1"
              >
                <Undo2 className="w-3 h-3" />
                <span>تراجع</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded(false)}
              title="تصغير الشريط"
              className="w-6 h-6 rounded hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCommand(command);
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            disabled={busyMsg !== null}
            placeholder="مثال: غيّر الخلفية لأزرق ليلي، كبّر العنوان، أو أضف ستيكر قهوة..."
            className="flex-1 h-9 px-3 rounded-lg bg-black border border-white/15 focus:border-white/45 text-xs text-white placeholder:text-zinc-600 outline-none"
          />
          <button
            type="submit"
            disabled={busyMsg !== null || !command.trim()}
            className="h-9 px-3.5 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5 shrink-0"
          >
            {busyMsg ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>تطبيق</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_AI_COMMANDS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={busyMsg !== null}
              onClick={() => void runCommand(preset)}
              className="px-2 py-1 rounded bg-black border border-white/10 hover:border-white/35 text-[11px] text-zinc-300 hover:text-white disabled:opacity-40 transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>

        {(busyMsg || replyText || errorText) && (
          <div
            className={`text-[11px] px-2.5 py-1.5 rounded-md border ${
              errorText
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-black border-white/10 text-zinc-200'
            }`}
          >
            {busyMsg || errorText || replyText}
          </div>
        )}
      </div>
    </div>
  );
}
