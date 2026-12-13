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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <div className="cf-segmented">
          {(['lines', 'words', 'json'] as DiffMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`cf-keycap cf-keycap--sm ${mode === m ? 'is-active' : ''}`}
              onClick={() => setMode(m)}
            >
              <GitDiff size={14} weight="duotone" />
              {m.toUpperCase()} DIFF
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
          SWAP SIDES
        </button>
      </div>

      <div className="cf-split-grid">
        <div>
          <label className="cf-mono-label" htmlFor="cf-diff-left">
            ORIGINAL (A)
          </label>
          <textarea
            id="cf-diff-left"
            className="cf-textarea"
            style={{ minHeight: '170px', marginTop: '6px' }}
            value={leftText}
            onChange={(e) => setLeftText(e.target.value)}
          />
        </div>
        <div>
          <label className="cf-mono-label" htmlFor="cf-diff-right">
            MODIFIED (B)
          </label>
          <textarea
            id="cf-diff-right"
            className="cf-textarea"
            style={{ minHeight: '170px', marginTop: '6px' }}
            value={rightText}
            onChange={(e) => setRightText(e.target.value)}
          />
        </div>
      </div>

      {diffResult.error ? (
        <div className="cf-banner cf-banner--error">{diffResult.error}</div>
      ) : (
        <div
          style={{
            background: '#FBF9F4',
            border: '2px solid #1C1B18',
            padding: '12px',
            fontFamily: "'Share Tech Mono', monospace",
            fontSize: '13px',
            lineHeight: 1.55,
            whiteSpace: 'pre-wrap',
            overflowX: 'auto',
            maxHeight: '300px',
            overflowY: 'auto',
          }}
        >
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
        <span>MODE: {mode.toUpperCase()}</span>
        <span>
          +{stats.added} ADDED / -{stats.removed} REMOVED
        </span>
      </div>
    </div>
  );
};

export default TextDiffTool;
