import React, { useMemo, useState } from 'react';
import type { CustomToolPanelProps } from '../toolTypes';

interface MatchRecord {
  index: number;
  text: string;
  groups: string[];
}

const RegexTesterTool: React.FC<CustomToolPanelProps> = ({
  initialInput = 'Order #NL-2026-0412 shipped to zone-A\nOrder #NL-2026-0419 pending in zone-B',
}) => {
  const [pattern, setPattern] = useState<string>('#(NL-\\d{4}-\\d{4})');
  const [flags, setFlags] = useState<string>('g');
  const [sample, setSample] = useState<string>(initialInput);

  const analysis = useMemo(() => {
    if (!pattern) {
      return {
        segments: [{ text: sample, matched: false }],
        matches: [] as MatchRecord[],
        error: null as string | null,
      };
    }

    try {
      const normalizedFlags = Array.from(new Set(flags.replace(/[^gimsuyd]/g, '').split(''))).join('');
      const regex = new RegExp(pattern, normalizedFlags);
      const matches: MatchRecord[] = [];
      const segments: Array<{ text: string; matched: boolean }> = [];

      if (normalizedFlags.includes('g')) {
        let lastIndex = 0;
        let guard = 0;
        let m: RegExpExecArray | null = regex.exec(sample);
        while (m !== null && guard < 500) {
          guard += 1;
          const start = m.index;
          const full = m[0];
          if (start > lastIndex) {
            segments.push({ text: sample.slice(lastIndex, start), matched: false });
          }
          segments.push({ text: full, matched: true });
          matches.push({ index: start, text: full, groups: m.slice(1) });
          lastIndex = start + full.length;
          if (full.length === 0) {
            regex.lastIndex += 1;
          }
          m = regex.exec(sample);
        }
        if (lastIndex < sample.length) {
          segments.push({ text: sample.slice(lastIndex), matched: false });
        }
      } else {
        const m = regex.exec(sample);
        if (m) {
          const start = m.index;
          const full = m[0];
          if (start > 0) segments.push({ text: sample.slice(0, start), matched: false });
          segments.push({ text: full, matched: true });
          if (start + full.length < sample.length) {
            segments.push({ text: sample.slice(start + full.length), matched: false });
          }
          matches.push({ index: start, text: full, groups: m.slice(1) });
        } else {
          segments.push({ text: sample, matched: false });
        }
      }

      return { segments, matches, error: null as string | null };
    } catch (err) {
      return {
        segments: [{ text: sample, matched: false }],
        matches: [] as MatchRecord[],
        error: err instanceof Error ? err.message : 'Invalid regular expression.',
      };
    }
  }, [pattern, flags, sample]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px', gap: '10px' }}>
        <div>
          <label className="cf-mono-label" htmlFor="cf-regex-pattern">
            REGULAR EXPRESSION
          </label>
          <input
            id="cf-regex-pattern"
            className="cf-input"
            style={{ marginTop: '4px' }}
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="Enter pattern..."
          />
        </div>
        <div>
          <label className="cf-mono-label" htmlFor="cf-regex-flags">
            FLAGS
          </label>
          <input
            id="cf-regex-flags"
            className="cf-input"
            style={{ marginTop: '4px' }}
            value={flags}
            onChange={(e) => setFlags(e.target.value)}
            placeholder="gim"
          />
        </div>
      </div>

      {analysis.error && <div className="cf-banner cf-banner--error">{analysis.error}</div>}

      <div className="cf-split-grid">
        <div>
          <label className="cf-mono-label" htmlFor="cf-regex-sample">
            TEST INPUT
          </label>
          <textarea
            id="cf-regex-sample"
            className="cf-textarea"
            style={{ minHeight: '170px', marginTop: '6px' }}
            value={sample}
            onChange={(e) => setSample(e.target.value)}
          />
        </div>

        <div>
          <span className="cf-mono-label">LIVE HIGHLIGHT PREVIEW</span>
          <div
            style={{
              marginTop: '6px',
              minHeight: '170px',
              maxHeight: '260px',
              overflowY: 'auto',
              background: '#FBF9F4',
              border: '2px solid #1C1B18',
              padding: '10px 12px',
              fontFamily: "'Share Tech Mono', monospace",
              fontSize: '13px',
              lineHeight: 1.55,
              whiteSpace: 'pre-wrap',
            }}
          >
            {analysis.segments.map((seg, i) =>
              seg.matched ? (
                <mark key={i} className="cf-regex-mark">
                  {seg.text}
                </mark>
              ) : (
                <React.Fragment key={i}>{seg.text}</React.Fragment>
              )
            )}
          </div>
        </div>
      </div>

      {analysis.matches.length > 0 && (
        <div className="cf-queue-list">
          {analysis.matches.slice(0, 20).map((m, idx) => (
            <div key={idx} className="cf-queue-item">
              <span className="cf-queue-name">
                #{idx + 1} @ index {m.index}: &quot;{m.text}&quot;
              </span>
              <span className="cf-queue-sub">
                {m.groups.length > 0
                  ? `Groups: ${m.groups.map((g, gi) => `$${gi + 1}="${g ?? ''}"`).join(', ')}`
                  : 'No capture groups'}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="cf-readout">
        <span>ENGINE: NATIVE JS REGEXP</span>
        <span>{analysis.matches.length} MATCH(ES)</span>
      </div>
    </div>
  );
};

export default RegexTesterTool;
