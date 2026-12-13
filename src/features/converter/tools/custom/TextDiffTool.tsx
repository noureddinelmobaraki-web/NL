import React, { useMemo, useState } from 'react';
import { diffJson, diffLines, diffWords, type Change } from 'diff';
import { ArrowsLeftRight, GitDiff } from '@phosphor-icons/react';
import type { CustomToolPanelProps } from '../toolTypes';

type DiffMode = 'lines' | 'words' | 'json';

const TextDiffTool: React.FC<CustomToolPanelProps> = ({
  initialInput = '{\n  "deck": "NL-90",\n  "mode": "local",\n  "speed": 1\n}',
}) => {
  const [leftText, setLeftText] = useState<string>(initialInput);
  const [rightText, setRightText] = useState<string>(
    '{\n  "deck": "NL-90",\n  "mode": "cassette",\n  "speed": 2,\n  "vfd": true\n}'
  );
  const [mode, setMode] = useState<DiffMode>('lines');

  const diffResult = useMemo<{ changes: Change[]; error: string | null }>(() => {
    try {
      if (mode === 'words') {
        return { changes: diffWords(leftText, rightText), error: null };
      }
      if (mode === 'json') {
        const a = JSON.parse(leftText || '{}');
        const b = JSON.parse(rightText || '{}');
        return { changes: diffJson(a, b), error: null };
      }
      return { changes: diffLines(leftText, rightText), error: null };
    } catch (err) {
      return {
        changes: [],
        error: err instanceof Error ? err.message : 'Diff comparison failed.',
      };
    }
  }, [leftText, rightText, mode]);

  const stats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const part of diffResult.changes) {
      if (part.added) added += part.count ?? 1;
      if (part.removed) removed += part.count ?? 1;
    }
    return { added, removed };
  }, [diffResult.changes]);

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="cf-segmented">
          {(['lines', 'words', 'json'] as DiffMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`cf-keycap cf-keycap--sm ${mode === m ? 'is-active' : ''}`}
              onClick={() => setMode(m)}
            >
              <GitDiff size={14} weight="duotone" />
              <span>{m === 'json' ? 'JSON' : m.charAt(0).toUpperCase() + m.slice(1)}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          className="cf-keycap cf-keycap--sm"
          onClick={() => {
            setLeftText(rightText);
            setRightText(leftText);
          }}
        >
          <ArrowsLeftRight size={14} weight="bold" />
          <span>Swap</span>
        </button>
      </div>

      <div className="cf-split-grid">
        <div>
          <label className="cf-mono-label" htmlFor="cf-diff-left">
            Original (A)
          </label>
          <textarea
            id="cf-diff-left"
            className="cf-textarea mt-1.5 !min-h-[170px]"
            value={leftText}
            onChange={(e) => setLeftText(e.target.value)}
          />
        </div>
        <div>
          <label className="cf-mono-label" htmlFor="cf-diff-right">
            Modified (B)
          </label>
          <textarea
            id="cf-diff-right"
            className="cf-textarea mt-1.5 !min-h-[170px]"
            value={rightText}
            onChange={(e) => setRightText(e.target.value)}
          />
        </div>
      </div>

      {diffResult.error ? (
        <div className="cf-banner cf-banner--error">{diffResult.error}</div>
      ) : (
        <div className="max-h-[300px] overflow-auto whitespace-pre-wrap rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3 font-mono text-[13px] leading-relaxed text-[#111111]">
          {diffResult.changes.map((part, idx) => (
            <span
              key={idx}
              className={
                part.added ? 'cf-diff-added' : part.removed ? 'cf-diff-removed' : undefined
              }
            >
              {part.value}
            </span>
          ))}
        </div>
      )}

      <div className="cf-readout">
        <span>{mode.toUpperCase()}</span>
        <span>
          +{stats.added} / -{stats.removed}
        </span>
      </div>
    </div>
  );
};

export default TextDiffTool;
