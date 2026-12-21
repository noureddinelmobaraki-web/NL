/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zero-XSS Pure React Markdown & Code-Block Renderer for AI Chat Studio (`/chat/`).
 * - Never uses `dangerouslySetInnerHTML` or `innerHTML`.
 * - Enforces `http:` / `https:` URL validation on all Markdown links.
 * - Tactical Editorial Neo-Brutalism styling: crisp `#111111` ink on white cards,
 *   stark `#111111` code blocks with Electric Yellow `#FFE566` Copy button, and bold bordered tables.
 */

import { Fragment, useState, type ReactNode } from 'react';
import { Check, Copy, TerminalWindow } from '@phosphor-icons/react';

function isSafeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const CODE_TOKEN_RE =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|if|else|for|while|switch|case|break|import|export|from|type|interface|class|extends|async|await|try|catch|throw|new|def|print|true|false|null|undefined|None|True|False)\b|\b\d+(?:\.\d+)?\b)/g;

function highlightCodeLine(line: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  CODE_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = CODE_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = 'text-[#FAF9F5]';
    if (token.startsWith('//') || token.startsWith('#') || token.startsWith('/*')) {
      cls = 'text-[#9B9A94] italic';
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
      cls = 'text-[#B8F2E6]';
    } else if (/^\d/.test(token)) {
      cls = 'text-[#D8C7FF]';
    } else {
      cls = 'text-[#FFE566] font-semibold';
    }
    nodes.push(
      <span key={keyIdx++} className={cls}>
        {token}
      </span>,
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes.length > 0 ? nodes : [' '];
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore clipboard error */
    }
  };

  const lines = code.replace(/\n$/, '').split('\n');

  return (
    <div
      dir="ltr"
      className="my-3.5 overflow-hidden rounded-lg border-2 border-[#111111] bg-[#111111] text-left shadow-[4px_4px_0_0_#111111]"
    >
      <div className="flex items-center justify-between border-b-2 border-[#2A2A27] bg-[#1C1C1A] px-3.5 py-2 text-[11px] text-[#FAF9F5]">
        <span className="nl-nb-mono inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#FAF9F5]">
          <TerminalWindow weight="duotone" className="h-4 w-4 text-[#FFE566]" aria-hidden="true" />
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border-2 border-[#111111] bg-[#FFE566] min-h-[44px] min-w-[44px] justify-center px-3 sm:min-h-0 sm:min-w-0 sm:px-2.5 sm:py-1 text-[11px] font-bold text-[#111111] shadow-[2px_2px_0_0_#000000] transition-transform hover:-translate-y-0.5 active:translate-y-0"
        >
          {copied ? (
            <>
              <Check weight="bold" className="h-3 w-3 text-[#111111]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy weight="bold" className="h-3 w-3 text-[#111111]" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="nl-nb-scroll overflow-x-auto px-4 py-3 font-mono text-[13px] leading-6 text-[#FAF9F5]">
        <code>
          {lines.map((ln, idx) => (
            <div key={idx} className="whitespace-pre">
              {highlightCodeLine(ln)}
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}

const INLINE_RE =
  /(`[^`]+`|\[([^\]]+)\]\(((?:[^()\s]+|\([^()\s]*\))+)\)|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*\n]+)\*)/g;

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  INLINE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = INLINE_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const full = match[0];
    if (full.startsWith('`') && full.endsWith('`')) {
      nodes.push(
        <code
          key={k++}
          dir="ltr"
          className="rounded border-[1.5px] border-[#111111] bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[0.86em] font-semibold text-[#111111]"
        >
          {full.slice(1, -1)}
        </code>,
      );
    } else if (match[2] !== undefined && match[3] !== undefined) {
      const safeHref = isSafeExternalUrl(match[3]);
      if (safeHref) {
        nodes.push(
          <a
            key={k++}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#111111] underline decoration-2 decoration-[#111111] underline-offset-4 transition-colors hover:bg-[#FFE566]"
          >
            {match[2]}
          </a>,
        );
      } else {
        nodes.push(match[2]);
      }
    } else if (match[4] !== undefined || match[5] !== undefined) {
      nodes.push(
        <strong key={k++} className="font-bold text-[#111111]">
          {match[4] ?? match[5]}
        </strong>,
      );
    } else if (match[6] !== undefined) {
      nodes.push(
        <del key={k++} className="text-[#4A4A46]">
          {match[6]}
        </del>,
      );
    } else if (match[7] !== undefined) {
      nodes.push(
        <em key={k++} className="italic text-[#111111]">
          {match[7]}
        </em>,
      );
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function splitTableCells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const cells = splitTableCells(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function renderTextBlocks(segment: string, baseKey: string): ReactNode[] {
  const lines = segment.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`${baseKey}_hr_${i}`} className="my-4 border-t-2 border-[#111111]/20" />);
      i++;
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'nl-nb-display mt-4 mb-2 text-xl font-bold text-[#111111]'
          : level === 2
            ? 'nl-nb-display mt-4 mb-2 text-lg font-bold text-[#111111]'
            : 'nl-nb-display mt-3 mb-1.5 text-base font-bold text-[#111111]';
      blocks.push(
        <div key={`${baseKey}_h_${i}`} dir="auto" className={cls}>
          {renderInline(headingMatch[2])}
        </div>,
      );
      i++;
      continue;
    }

    // Markdown Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = splitTableCells(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitTableCells(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={`${baseKey}_tbl_${i}`}
          dir="auto"
          className="nl-nb-scroll my-3.5 overflow-x-auto rounded-lg border-2 border-[#111111] bg-white shadow-[3px_3px_0_0_#111111]"
        >
          <table className="w-full border-collapse text-sm text-[#111111]">
            <thead>
              <tr className="border-b-2 border-[#111111] bg-[#F2EFE9] text-[#111111]">
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="nl-nb-display border-r border-[#111111]/20 px-3.5 py-2.5 text-left font-bold last:border-r-0"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b border-[#111111]/20 bg-white last:border-b-0 odd:bg-[#FAF9F5]/60"
                >
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="border-r border-[#111111]/15 px-3.5 py-2 text-[#111111] last:border-r-0"
                    >
                      {renderInline(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={`${baseKey}_bq_${i}`}
          dir="auto"
          className="my-3 rounded-lg border-2 border-[#111111] border-l-[6px] bg-[#FAF9F5] px-4 py-2.5 text-sm leading-relaxed text-[#111111]"
        >
          {quoteLines.map((ql, qIdx) => (
            <div key={qIdx}>{renderInline(ql)}</div>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul
          key={`${baseKey}_ul_${i}`}
          dir="auto"
          className="my-2 list-disc space-y-1.5 pl-5 text-[15px] leading-[1.7] text-[#111111]"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={`${baseKey}_ol_${i}`}
          dir="auto"
          className="my-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-[1.7] text-[#111111]"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph (consume until blank line or structural block)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const curr = lines[i].trim();
      if (
        !curr ||
        /^(#{1,4})\s+/.test(curr) ||
        /^[-*+]\s+/.test(curr) ||
        /^\d+[.)]\s+/.test(curr) ||
        curr.startsWith('>') ||
        /^(?:-{3,}|\*{3,}|_{3,})$/.test(curr) ||
        (curr.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={`${baseKey}_p_${i}`} dir="auto" className="my-2 text-[15px] leading-[1.7] text-[#111111]">
        {paraLines.map((pl, pIdx) => (
          <Fragment key={pIdx}>
            {pIdx > 0 && <br />}
            {renderInline(pl)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return blocks;
}

export function MarkdownRenderer({ content }: { content: string }) {
  if (!content.trim()) return null;

  const segments: Array<{ kind: 'text' | 'code'; lang?: string; body: string }> = [];
  const fenceRe = /```([^\n`]*)\n([\s\S]*?)(?:```|$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRe.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', body: content.slice(lastIndex, match.index) });
    }
    segments.push({
      kind: 'code',
      lang: (match[1] || '').trim(),
      body: match[2] || '',
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    segments.push({ kind: 'text', body: content.slice(lastIndex) });
  }

  return (
    <div className="min-w-0 break-words text-[#111111]">
      {segments.map((seg, idx) =>
        seg.kind === 'code' ? (
          <CodeBlock key={`code_${idx}`} language={seg.lang || ''} code={seg.body} />
        ) : (
          <Fragment key={`txt_${idx}`}>{renderTextBlocks(seg.body, `seg_${idx}`)}</Fragment>
        ),
      )}
    </div>
  );
}
