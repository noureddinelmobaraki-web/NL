/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Collapsible AI Edit Agent Dock ("المخرج الذكي") inside VidEditPage.
 * Accepts natural-language Arabic/English editing commands and dispatches real operations.
 */

import { useRef, useState } from 'react';
import { Bot, Loader2, Send, X } from 'lucide-react';
import { executeAiAgentOperations } from '../editAgentExecutor';
import { runAiEditAgent } from '../vidAiClient';
import type { MediaAssetItem, VidEditOperation, VidProjectState } from '../vidEdit.types';

interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  opsCount?: number;
}

const QUICK_SUGGESTIONS = [
  'أزل الصمت وولّد ترجمة كاريوكي متزامنة',
  'طبّق طابع فيلم نوار سينمائي داكن',
  'أضف عنواناً حركياً عند المؤشر',
  'سرّع المقطع المحدد إلى 1.25x',
];

export interface AiEditAgentPanelProps {
  project: VidProjectState;
  selectedClipId: string | null;
  playheadSec: number;
  onApplyOps: (ops: VidEditOperation[], recordHistory?: boolean) => void;
  onAddAssets: (assets: MediaAssetItem[]) => void;
  onClose: () => void;
}

export function AiEditAgentPanel({
  project,
  selectedClipId,
  playheadSec,
  onApplyOps,
  onAddAssets,
  onClose,
}: AiEditAgentPanelProps) {
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'أهلاً بك. صف التعديل الذي تريده (قص صمت، ترجمة كاريوكي، فلتر لوني، تعليق صوتي، مشهد B-Roll، انتقالات...) وسأنفذه مباشرة على المسار.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const handleSend = async (rawCommand?: string) => {
    const cmd = (rawCommand ?? input).trim();
    if (!cmd || busy) return;

    const userMsg: AgentMessage = { id: `u_${Date.now()}`, role: 'user', text: cmd };
    setMessages((prev) => [...prev, userMsg]);
    if (!rawCommand) setInput('');
    setBusy(true);

    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const res = await runAiEditAgent(cmd, project, selectedClipId, playheadSec, ac.signal);
      const execResult = await executeAiAgentOperations({
        agentOps: res.operations,
        project,
        selectedClipId,
        playheadSec,
        onApplyOps,
        onAddAssets,
        signal: ac.signal,
      });

      const extraNote = execResult.notes.length > 0 ? ` (${execResult.notes.join(' · ')})` : '';
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: `${res.replyArabic}${extraNote}`,
          opsCount: execResult.appliedCount,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'تم إيقاف الأمر.'
          : err instanceof Error
            ? err.message
            : 'تعذّر تنفيذ الأمر الآن.';
      setMessages((prev) => [...prev, { id: `e_${Date.now()}`, role: 'assistant', text: msg }]);
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  return (
    <aside className="w-72 lg:w-80 shrink-0 border-r border-white/10 bg-[#09090b] flex flex-col min-h-0">
      <div className="shrink-0 px-3.5 py-2.5 border-b border-white/10 bg-[#0d0d10] flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Bot size={15} />
          <span>المخرج الذكي</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-white/50 hover:text-white hover:bg-white/10"
          title="إغلاق المخرج الذكي"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-xl px-3 py-2 leading-relaxed ${
              m.role === 'user'
                ? 'bg-white text-black mr-4 font-medium'
                : 'bg-[#111113] border border-white/10 text-white/90 ml-2'
            }`}
          >
            <div>{m.text}</div>
            {typeof m.opsCount === 'number' && m.opsCount > 0 && (
              <div className="mt-1 text-[10px] font-mono tabular-nums text-white/50">
                {m.opsCount} عمليات منفّذة · Ctrl+Z للتراجع
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="rounded-xl px-3 py-2 bg-[#111113] border border-white/10 text-white/75 flex items-center gap-2 text-[11px]">
            <Loader2 size={13} className="animate-spin" />
            <span>جاري التحليل والتنفيذ على المسار...</span>
          </div>
        )}
      </div>

      <div className="shrink-0 p-2.5 border-t border-white/10 space-y-2 bg-[#0d0d10]">
        <div className="flex flex-wrap gap-1">
          {QUICK_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              onClick={() => void handleSend(s)}
              className="px-2 py-1 rounded bg-[#111113] border border-white/10 hover:border-white/30 text-[10px] text-white/75 hover:text-white truncate max-w-full disabled:opacity-40"
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5">
          <input
            type="text"
            dir="auto"
            disabled={busy}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSend();
            }}
            placeholder="اطلب تعديلاً بالذكاء الاصطناعي..."
            className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-black border border-white/15 text-white text-xs focus:outline-none focus:border-white/40"
          />
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="px-3 py-2 rounded-lg bg-[#111113] border border-white/20 text-white text-[11px]"
            >
              إيقاف
            </button>
          ) : (
            <button
              type="button"
              disabled={!input.trim()}
              onClick={() => void handleSend()}
              className="px-3 py-2 rounded-lg bg-white text-black font-semibold hover:bg-white/90 disabled:opacity-40"
              title="إرسال"
            >
              <Send size={14} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
