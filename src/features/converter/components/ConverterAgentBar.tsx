import React, { useState } from 'react';
import { Play, Sparkle, Stop, TerminalWindow } from '@phosphor-icons/react';

interface ConverterAgentBarProps {
  busy: boolean;
  statusMessage: string;
  suggestions: string[];
  onSubmitCommand: (command: string) => void;
  onCancel?: () => void;
}

export const ConverterAgentBar: React.FC<ConverterAgentBarProps> = ({
  busy,
  statusMessage,
  suggestions,
  onSubmitCommand,
  onCancel,
}) => {
  const [command, setCommand] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed || busy) return;
    onSubmitCommand(trimmed);
    setCommand('');
  };

  return (
    <section className="cf-crt-panel" aria-label="AI Agent Command Console">
      <div className="cf-crt-window">
        <form className="cf-crt-row" onSubmit={handleSubmit}>
          <span className="cf-vfd-tag">
            <span className={`cf-vfd-dot ${busy ? 'is-busy' : ''}`} />
            <TerminalWindow size={14} weight="bold" />
            AI DECK CTRL
          </span>

          <input
            type="text"
            className="cf-crt-input"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder='Command deck in English or Arabic (e.g. "merge PDFs", "convert to webp 85", "explain cron */15 * * * *")'
            disabled={busy}
            aria-label="AI deck command input"
          />

          {busy && onCancel ? (
            <button
              type="button"
              className="cf-keycap cf-keycap--orange cf-keycap--sm"
              onClick={onCancel}
            >
              <Stop size={13} weight="fill" />
              ABORT
            </button>
          ) : (
            <button
              type="submit"
              className="cf-keycap cf-keycap--orange cf-keycap--sm"
              disabled={busy || !command.trim()}
            >
              <Play size={13} weight="fill" />
              EXEC
            </button>
          )}
        </form>

        <div className="cf-crt-status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Sparkle size={12} weight="fill" />
            {statusMessage}
          </span>
          <span>NEMOTRON 3 ULTRA 550B · ZERO FILE UPLOAD</span>
        </div>

        {suggestions.length > 0 && (
          <div className="cf-crt-chips">
            {suggestions.map((chip) => (
              <button
                key={chip}
                type="button"
                className="cf-crt-chip"
                disabled={busy}
                onClick={() => onSubmitCommand(chip)}
              >
                &gt; {chip}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
