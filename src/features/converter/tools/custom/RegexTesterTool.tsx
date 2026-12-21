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
    <div className="flex w-full flex-col gap-3.5">
      <div className="grid grid-cols-[minmax(0,1fr)_88px] sm:grid-cols-[minmax(0,1fr)_120px] gap-2.5">
        <div>
          <label className="cf-mono-label" htmlFor="cf-regex-pattern">
            Pattern
          </label>
          <input
            id="cf-regex-pattern"
            className="cf-input mt-1"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="Enter pattern..."
          />
        </div>
        <div>
          <label className="cf-mono-label" htmlFor="cf-regex-flags">
            Flags
          </label>
          <input
            id="cf-regex-flags"
            className="cf-input mt-1"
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
            Test Input
          </label>
          <textarea
            id="cf-regex-sample"
            className="cf-textarea mt-1.5 !min-h-[170px]"
            value={sample}
            onChange={(e) => setSample(e.target.value)}
          />
        </div>

        <div>
          <span className="cf-mono-label">Matches</span>
          <div className="mt-1.5 min-h-[170px] max-h-[260px] overflow-y-auto overflow-x-auto break-words whitespace-pre-wrap rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3 font-mono text-[13px] leading-relaxed text-[#111111]">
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
                #{idx + 1} @ {m.index}: &quot;{m.text}&quot;
              </span>
              <span className="cf-queue-sub">
                {m.groups.length > 0
                  ? m.groups.map((g, gi) => `$${gi + 1}="${g ?? ''}"`).join(', ')
                  : 'No groups'}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="cf-readout">
        <span>RegExp</span>
        <span>{analysis.matches.length} match(es)</span>
      </div>
    </div>
  );
};

export default RegexTesterTool;
