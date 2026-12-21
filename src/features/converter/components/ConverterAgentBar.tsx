import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CircleNotch, Sparkle, Stop } from '@phosphor-icons/react';
import {
  useBilingualTypewriter,
  type BilingualPhrase,
} from '../hooks/useBilingualTypewriter';

const HELP_PROMPT_PHRASES: readonly [BilingualPhrase, BilingualPhrase] = [
  { text: 'اكتب أي صيغة تريد التحويل لها أو ماذا تريد...', dir: 'rtl' },
  { text: 'Type any format to convert to or what you need...', dir: 'ltr' },
];

export interface ConverterAgentBarProps {
  busy: boolean;
  statusMessage?: string;
  suggestions?: string[];
  onSubmitCommand: (command: string) => void;
  onCancel?: () => void;
}

export const ConverterAgentBar: React.FC<ConverterAgentBarProps> = ({
  busy,
  statusMessage,
  onSubmitCommand,
  onCancel,
}) => {
  const [open, setOpen] = useState<boolean>(false);
  const [command, setCommand] = useState<string>('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const animatedPrompt = useBilingualTypewriter({
    phrases: HELP_PROMPT_PHRASES,
    typeSpeedMs: 42,
    eraseSpeedMs: 24,
    pauseMs: 1800,
    enabled: open && command.length === 0,
  });

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => inputRef.current?.focus(), 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed || busy) return;
    onSubmitCommand(trimmed);
    setCommand('');
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        className={`nlc-icon-btn ${open ? 'is-active' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Open converter help"
      >
        <Sparkle size={15} weight={open ? 'fill' : 'regular'} />
        <span>Help</span>
      </button>

      {open && (
        <div
          className="nlc-help-popover"
          role="dialog"
          aria-label="Converter Help"
        >
          {!command && (
            <div
              dir={animatedPrompt.dir}
              className="mb-2 min-h-[18px] truncate text-xs text-[#6B7280]"
            >
              {animatedPrompt.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              dir="auto"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder={animatedPrompt.text}
              disabled={busy}
              aria-label="Converter command"
              className="min-w-0 flex-1 rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-base sm:text-[13px] text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#111111] focus:outline-none disabled:opacity-50"
            />

            {busy && onCancel ? (
              <button
                type="button"
                onClick={onCancel}
                aria-label="Cancel request"
                className="inline-flex h-11 w-11 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-md bg-[#111111] text-white transition hover:bg-[#27272A]"
              >
                <Stop size={15} weight="fill" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={busy || !command.trim()}
                aria-label="Run command"
                className="inline-flex h-11 w-11 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-md bg-[#111111] text-white transition hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-35"
              >
                {busy ? (
                  <CircleNotch size={16} className="animate-spin" />
                ) : (
                  <ArrowRight size={16} weight="bold" />
                )}
              </button>
            )}
          </form>

          {statusMessage && (
            <p className="mt-2 truncate text-xs text-[#52525B]" role="status">
              {statusMessage}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
