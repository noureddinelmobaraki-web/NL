/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 100% pure-TypeScript, zero-WASM, zero-`eval` converters for:
 * - Subtitles: SRT <-> VTT <-> ASS <-> LRC <-> SBV <-> TXT (time shift, FPS sync, strip tags, UTF-8 BOM)
 * - Structured Data: JSON <-> JSONL <-> CSV <-> TSV <-> YAML <-> XML <-> TOML <-> INI <-> MD Table <-> HTML Table
 * - Documents: Markdown (.md) <-> HTML (XSS-safe) <-> Plain Text (.txt) <-> RTF (.rtf) <-> Paginated PDF (.pdf)
 */

import { buildPdfFromPageJpegs, type PdfPageJpegInput } from '../design/designExporter';
import type { SubtitleDataTargetFormat, SubtitleFpsConvert } from './converter.types';
import { getFileExtension } from './converter.types';

export interface SubtitleCueItem {
  startMs: number;
  endMs: number;
  text: string;
}

const MIME_BY_SUB_DATA_EXT: Record<SubtitleDataTargetFormat, string> = {
  srt: 'application/x-subrip;charset=utf-8',
  vtt: 'text/vtt;charset=utf-8',
  ass: 'text/x-ssa;charset=utf-8',
  lrc: 'text/plain;charset=utf-8',
  sbv: 'text/plain;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
  json: 'application/json;charset=utf-8',
  jsonl: 'application/x-ndjson;charset=utf-8',
  csv: 'text/csv;charset=utf-8',
  tsv: 'text/tab-separated-values;charset=utf-8',
  yaml: 'application/yaml;charset=utf-8',
  xml: 'application/xml;charset=utf-8',
  toml: 'application/toml;charset=utf-8',
  ini: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  html: 'text/html;charset=utf-8',
  rtf: 'application/rtf',
  pdf: 'application/pdf',
};

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, '0');
}

export function formatSrtTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3600000);
  const m = Math.floor((clamped % 3600000) / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const rem = clamped % 1000;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(rem)}`;
}

export function formatVttTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3600000);
  const m = Math.floor((clamped % 3600000) / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const rem = clamped % 1000;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}.${pad3(rem)}`;
}

export function formatSbvTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3600000);
  const m = Math.floor((clamped % 3600000) / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const rem = clamped % 1000;
  return `${h}:${pad2(m)}:${pad2(s)}.${pad3(rem)}`;
}

export function formatAssTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3600000);
  const m = Math.floor((clamped % 3600000) / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const cs = Math.floor((clamped % 1000) / 10);
  return `${h}:${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

export function formatLrcTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const totalMin = Math.floor(clamped / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const cs = Math.floor((clamped % 1000) / 10);
  return `[${pad2(totalMin)}:${pad2(s)}.${pad2(cs)}]`;
}

function parseGenericTimestamp(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    const h = Number(parts[0]) || 0;
    const m = Number(parts[1]) || 0;
    const s = Number(parts[2]) || 0;
    return Math.max(0, Math.round((h * 3600 + m * 60 + s) * 1000));
  }
  if (parts.length === 2) {
    const m = Number(parts[0]) || 0;
    const s = Number(parts[1]) || 0;
    return Math.max(0, Math.round((m * 60 + s) * 1000));
  }
  return 0;
}

export function stripSubtitleTags(text: string): string {
  return text
    .replace(/\{[^}]*\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\\N/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .trim();
}

export function parseSubtitleText(
  rawText: string,
  sourceExt?: string,
  stripTags = true,
): SubtitleCueItem[] {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const ext = (sourceExt || '').toLowerCase();

  if (ext === 'ass' || ext === 'ssa' || /^\s*\[Script Info\]/im.test(normalized)) {
    const cues: SubtitleCueItem[] = [];
    for (const line of normalized.split('\n')) {
      if (!/^Dialogue:/i.test(line.trim())) continue;
      const afterPrefix = line.replace(/^Dialogue:\s*/i, '');
      const cols = afterPrefix.split(',');
      if (cols.length < 10) continue;
      const startMs = parseGenericTimestamp(cols[1]);
      const endMs = parseGenericTimestamp(cols[2]);
      const rawBody = cols.slice(9).join(',');
      const body = stripTags ? stripSubtitleTags(rawBody) : rawBody.replace(/\\N/g, '\n').trim();
      if (body) cues.push({ startMs, endMs: Math.max(startMs + 500, endMs), text: body });
    }
    return cues;
  }

  if (ext === 'lrc' || /^\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/m.test(normalized)) {
    const cues: SubtitleCueItem[] = [];
    const lrcLineRe = /^((?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+)(.*)$/;
    const tsRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    for (const rawLine of normalized.split('\n')) {
      const m = lrcLineRe.exec(rawLine.trim());
      if (!m) continue;
      const body = stripTags ? stripSubtitleTags(m[2]) : m[2].trim();
      let tsMatch: RegExpExecArray | null;
      tsRe.lastIndex = 0;
      while ((tsMatch = tsRe.exec(m[1])) !== null) {
        const min = Number(tsMatch[1]) || 0;
        const sec = Number(tsMatch[2]) || 0;
        const fracRaw = tsMatch[3] || '0';
        const ms =
          fracRaw.length === 3
            ? Number(fracRaw)
            : fracRaw.length === 2
              ? Number(fracRaw) * 10
              : Number(fracRaw) * 100;
        const startMs = min * 60000 + sec * 1000 + ms;
        if (body) cues.push({ startMs, endMs: startMs + 3500, text: body });
      }
    }
    cues.sort((a, b) => a.startMs - b.startMs);
    for (let i = 0; i < cues.length - 1; i++) {
      cues[i].endMs = Math.max(cues[i].startMs + 400, cues[i + 1].startMs);
    }
    return cues;
  }

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCueItem[] = [];
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) continue;
    if (/^WEBVTT\b/i.test(lines[0]) || /^(?:NOTE|STYLE|REGION)\b/i.test(lines[0])) continue;

    let timeIdx = lines.findIndex((l) => l.includes('-->'));
    let startMs = 0;
    let endMs = 0;

    if (timeIdx !== -1) {
      const timeLine = lines[timeIdx];
      const [rawStart, rawEndPart] = timeLine.split('-->');
      const rawEnd = (rawEndPart || '').trim().split(/\s+/)[0] || '';
      startMs = parseGenericTimestamp(rawStart);
      endMs = Math.max(startMs + 200, parseGenericTimestamp(rawEnd));
    } else if (/^\d+:\d{2}:\d{2}\.\d+\s*,\s*\d+:\d{2}:\d{2}\.\d+/.test(lines[0])) {
      timeIdx = 0;
      const [rawStart, rawEnd] = lines[0].split(',');
      startMs = parseGenericTimestamp(rawStart);
      endMs = Math.max(startMs + 200, parseGenericTimestamp(rawEnd));
    } else {
      continue;
    }

    const joined = lines.slice(timeIdx + 1).join('\n');
    const body = stripTags ? stripSubtitleTags(joined) : joined.trim();
    if (body) {
      cues.push({ startMs, endMs, text: body });
    }
  }
  return cues;
}

export function scaleSubtitleCuesByFps(
  cues: SubtitleCueItem[],
  fpsConvert: SubtitleFpsConvert = 'none',
): SubtitleCueItem[] {
  let factor = 1;
  if (fpsConvert === '23.976_to_25') factor = 23.976 / 25;
  else if (fpsConvert === '25_to_23.976') factor = 25 / 23.976;
  else if (fpsConvert === '23.976_to_24') factor = 23.976 / 24;
  else if (fpsConvert === '24_to_23.976') factor = 24 / 23.976;
  if (Math.abs(factor - 1) < 1e-6) return cues;

  return cues.map((cue) => {
    const startMs = Math.max(0, Math.round(cue.startMs * factor));
    const endMs = Math.max(startMs + 200, Math.round(cue.endMs * factor));
    return { ...cue, startMs, endMs };
  });
}

export function shiftSubtitleCues(cues: SubtitleCueItem[], offsetMs: number): SubtitleCueItem[] {
  if (!offsetMs) return cues;
  return cues.map((cue) => {
    const startMs = Math.max(0, cue.startMs + offsetMs);
    const endMs = Math.max(startMs + 200, cue.endMs + offsetMs);
    return { ...cue, startMs, endMs };
  });
}

export function serializeSubtitles(cues: SubtitleCueItem[], target: SubtitleDataTargetFormat): string {
  switch (target) {
    case 'srt':
      return (
        cues
          .map(
            (c, idx) =>
              `${idx + 1}\n${formatSrtTimestamp(c.startMs)} --> ${formatSrtTimestamp(c.endMs)}\n${c.text}`,
          )
          .join('\n\n') + '\n'
      );

    case 'vtt':
      return (
        'WEBVTT\n\n' +
        cues
          .map(
            (c) =>
              `${formatVttTimestamp(c.startMs)} --> ${formatVttTimestamp(c.endMs)}\n${c.text}`,
          )
          .join('\n\n') +
        '\n'
      );

    case 'sbv':
      return (
        cues
          .map((c) => `${formatSbvTimestamp(c.startMs)},${formatSbvTimestamp(c.endMs)}\n${c.text}`)
          .join('\n\n') + '\n'
      );

    case 'ass': {
      const header = [
        '[Script Info]',
        'ScriptType: v4.00+',
        'PlayResX: 1920',
        'PlayResY: 1080',
        'WrapStyle: 0',
        '',
        '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
        'Style: Default,Cairo,54,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,40,40,48,1',
        '',
        '[Events]',
        'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      ].join('\n');
      const rows = cues.map(
        (c) =>
          `Dialogue: 0,${formatAssTimestamp(c.startMs)},${formatAssTimestamp(c.endMs)},Default,,0,0,0,,${c.text.replace(/\n/g, '\\N')}`,
      );
      return `${header}\n${rows.join('\n')}\n`;
    }

    case 'lrc':
      return (
        cues
          .map((c) => `${formatLrcTimestamp(c.startMs)} ${c.text.replace(/\n+/g, ' ')}`)
          .join('\n') + '\n'
      );

    case 'txt':
    default:
      return cues.map((c) => c.text).join('\n') + '\n';
  }
}

/* ---------------- Structured Data: JSON/JSONL/CSV/TSV/YAML/XML/TOML/INI ---------------- */

function parseDelimitedText(raw: string, delimiter: ',' | '\t'): Record<string, string>[] {
  const input = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!input) return [];

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(field);
      field = '';
    } else if (ch === '\n') {
      currentRow.push(field);
      rows.push(currentRow);
      currentRow = [];
      field = '';
    } else {
      field += ch;
    }
  }
  currentRow.push(field);
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  if (rows.length === 0) return [];
  const headers = rows[0].map((h, idx) => h.trim() || `col_${idx + 1}`);
  const records: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length === 1 && row[0].trim() === '') continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = row[c] ?? '';
    }
    records.push(obj);
  }
  return records;
}

function escapeDelimitedCell(val: unknown, delimiter: ',' | '\t'): string {
  const str =
    val === null || val === undefined
      ? ''
      : typeof val === 'object'
        ? JSON.stringify(val)
        : String(val);
  if (str.includes('"') || str.includes(delimiter) || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function normalizeRowsForTable(data: unknown): { headers: string[]; rows: Record<string, unknown>[] } {
  const rows: Record<string, unknown>[] = Array.isArray(data)
    ? data.map((item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? (item as Record<string, unknown>)
          : { value: item },
      )
    : data && typeof data === 'object'
      ? [data as Record<string, unknown>]
      : [{ value: data }];

  const headersSet = new Set<string>();
  for (const row of rows) {
    Object.keys(row).forEach((k) => headersSet.add(k));
  }
  return { headers: [...headersSet], rows };
}

function toDelimitedText(data: unknown, delimiter: ',' | '\t'): string {
  const { headers, rows } = normalizeRowsForTable(data);
  if (rows.length === 0 || headers.length === 0) return '';
  const headerLine = headers.map((h) => escapeDelimitedCell(h, delimiter)).join(delimiter);
  const bodyLines = rows.map((row) =>
    headers.map((h) => escapeDelimitedCell(row[h], delimiter)).join(delimiter),
  );
  return [headerLine, ...bodyLines].join('\n') + '\n';
}

function parseScalarLiteral(raw: string): unknown {
  const v = raw.trim();
  if (v === '' || v === 'null' || v === '~') return null;
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v);
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
  }
  if ((v.startsWith('[') && v.endsWith(']')) || (v.startsWith('{') && v.endsWith('}'))) {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}

export function parseSimpleYaml(yamlText: string): unknown {
  const lines = yamlText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => l.trim() !== '' && !l.trim().startsWith('#') && l.trim() !== '---');

  if (lines.length === 0) return {};

  interface StackFrame {
    indent: number;
    container: Record<string, unknown> | unknown[];
  }

  const firstTrimmed = lines[0].trim();
  const root: Record<string, unknown> | unknown[] = firstTrimmed.startsWith('- ') ? [] : {};
  const rootIndent = lines[0].search(/\S/);
  const stack: StackFrame[] = [{ indent: rootIndent, container: root }];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const indent = rawLine.search(/\S/);
    const trimmed = rawLine.trim();

    while (stack.length > 1 && indent < stack[stack.length - 1].indent) {
      stack.pop();
    }

    const top = stack[stack.length - 1];

    if (trimmed.startsWith('- ')) {
      const rest = trimmed.slice(2).trim();
      const targetArr = Array.isArray(top.container) ? top.container : null;
      if (!targetArr) continue;

      const colonIdx = rest.indexOf(':');
      if (colonIdx > 0 && !rest.startsWith('"') && !rest.startsWith("'")) {
        const key = rest.slice(0, colonIdx).trim();
        const valRaw = rest.slice(colonIdx + 1).trim();
        const obj: Record<string, unknown> = {};
        if (valRaw) {
          obj[key] = parseScalarLiteral(valRaw);
        } else {
          const nextLine = lines[i + 1];
          const nextIsArr = Boolean(nextLine && nextLine.trim().startsWith('- '));
          const child: Record<string, unknown> | unknown[] = nextIsArr ? [] : {};
          obj[key] = child;
          targetArr.push(obj);
          stack.push({ indent: indent + 2, container: obj });
          stack.push({ indent: nextLine ? nextLine.search(/\S/) : indent + 4, container: child });
          continue;
        }
        targetArr.push(obj);
        stack.push({ indent: indent + 2, container: obj });
      } else {
        targetArr.push(parseScalarLiteral(rest));
      }
      continue;
    }

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = trimmed.slice(0, colonIdx).trim().replace(/^["']|["']$/g, '');
    const valRaw = trimmed.slice(colonIdx + 1).trim();
    const targetObj = !Array.isArray(top.container) ? top.container : null;
    if (!targetObj) continue;

    if (valRaw === '') {
      const nextLine = lines[i + 1];
      if (nextLine && nextLine.search(/\S/) > indent) {
        const nextIsArr = nextLine.trim().startsWith('- ');
        const child: Record<string, unknown> | unknown[] = nextIsArr ? [] : {};
        targetObj[key] = child;
        stack.push({ indent: nextLine.search(/\S/), container: child });
      } else {
        targetObj[key] = null;
      }
    } else {
      targetObj[key] = parseScalarLiteral(valRaw);
    }
  }

  return root;
}

function serializeYamlScalar(val: unknown): string {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  const str = String(val);
  if (
    str === '' ||
    /[:#\[\]{}&*!|>'"%@`]/.test(str) ||
    /^(?:true|false|null|~|-?\d+(?:\.\d+)?)$/i.test(str) ||
    str !== str.trim()
  ) {
    return JSON.stringify(str);
  }
  return str;
}

export function serializeToYaml(data: unknown, indentLevel = 0): string {
  const pad = '  '.repeat(indentLevel);
  if (Array.isArray(data)) {
    if (data.length === 0) return `${pad}[]`;
    return data
      .map((item) => {
        if (item && typeof item === 'object') {
          const entries = Object.entries(item as Record<string, unknown>);
          if (entries.length === 0) return `${pad}- {}`;
          const [firstKey, firstVal] = entries[0];
          const rest = entries.slice(1);
          const firstStr =
            firstVal && typeof firstVal === 'object'
              ? `${pad}- ${firstKey}:\n${serializeToYaml(firstVal, indentLevel + 2)}`
              : `${pad}- ${firstKey}: ${serializeYamlScalar(firstVal)}`;
          const restStr = rest
            .map(([k, v]) =>
              v && typeof v === 'object'
                ? `${'  '.repeat(indentLevel + 1)}${k}:\n${serializeToYaml(v, indentLevel + 2)}`
                : `${'  '.repeat(indentLevel + 1)}${k}: ${serializeYamlScalar(v)}`,
            )
            .join('\n');
          return restStr ? `${firstStr}\n${restStr}` : firstStr;
        }
        return `${pad}- ${serializeYamlScalar(item)}`;
      })
      .join('\n');
  }
  if (data && typeof data === 'object') {
    const entries = Object.entries(data as Record<string, unknown>);
    if (entries.length === 0) return `${pad}{}`;
    return entries
      .map(([k, v]) => {
        if (v && typeof v === 'object') {
          return `${pad}${k}:\n${serializeToYaml(v, indentLevel + 1)}`;
        }
        return `${pad}${k}: ${serializeYamlScalar(v)}`;
      })
      .join('\n');
  }
  return `${pad}${serializeYamlScalar(data)}`;
}

/* ---- JSONL (NDJSON) ---- */

export function parseJsonl(raw: string): unknown[] {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

export function serializeToJsonl(data: unknown): string {
  const arr = Array.isArray(data) ? data : [data];
  return arr.map((item) => JSON.stringify(item)).join('\n') + '\n';
}

/* ---- INI ---- */

export function parseIni(raw: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  let currentSection: Record<string, unknown> = result;
  for (const rawLine of raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const secMatch = /^\[([^\]]+)\]$/.exec(line);
    if (secMatch) {
      const secName = secMatch[1].trim();
      const obj: Record<string, unknown> = {};
      result[secName] = obj;
      currentSection = obj;
      continue;
    }
    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      const k = line.slice(0, eqIdx).trim();
      const v = line.slice(eqIdx + 1).trim();
      currentSection[k] = parseScalarLiteral(v);
    }
  }
  return result;
}

export function serializeToIni(data: unknown): string {
  const lines: string[] = [];
  if (Array.isArray(data)) {
    data.forEach((item, idx) => {
      lines.push(`[item_${idx + 1}]`);
      if (item && typeof item === 'object') {
        for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
          lines.push(`${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')}`);
        }
      } else {
        lines.push(`value=${String(item ?? '')}`);
      }
      lines.push('');
    });
    return lines.join('\n').trim() + '\n';
  }
  if (data && typeof data === 'object') {
    const sections: Array<[string, Record<string, unknown>]> = [];
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        sections.push([k, v as Record<string, unknown>]);
      } else {
        lines.push(`${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')}`);
      }
    }
    if (lines.length > 0 && sections.length > 0) lines.push('');
    for (const [secName, secObj] of sections) {
      lines.push(`[${secName}]`);
      for (const [sk, sv] of Object.entries(secObj)) {
        lines.push(`${sk}=${typeof sv === 'object' ? JSON.stringify(sv) : String(sv ?? '')}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim() + '\n';
  }
  return `value=${String(data ?? '')}\n`;
}

/* ---- TOML (pure-TS subset covering tables, array-of-tables, scalars, inline arrays) ---- */

export function parseToml(raw: string): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  let current: Record<string, unknown> = root;

  for (const rawLine of raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.replace(/(^|\s)#.*$/, '').trim();
    if (!line) continue;

    const arrTableMatch = /^\[\[([^\]]+)\]\]$/.exec(line);
    if (arrTableMatch) {
      const key = arrTableMatch[1].trim();
      if (!Array.isArray(root[key])) root[key] = [];
      const entry: Record<string, unknown> = {};
      (root[key] as unknown[]).push(entry);
      current = entry;
      continue;
    }

    const tableMatch = /^\[([^\]]+)\]$/.exec(line);
    if (tableMatch) {
      const parts = tableMatch[1].split('.').map((p) => p.trim()).filter(Boolean);
      let cursor = root;
      for (const p of parts) {
        if (!cursor[p] || typeof cursor[p] !== 'object' || Array.isArray(cursor[p])) {
          cursor[p] = {};
        }
        cursor = cursor[p] as Record<string, unknown>;
      }
      current = cursor;
      continue;
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      const k = line.slice(0, eqIdx).trim().replace(/^["']|["']$/g, '');
      const v = line.slice(eqIdx + 1).trim();
      current[k] = parseScalarLiteral(v);
    }
  }
  return root;
}

function serializeTomlValue(val: unknown): string {
  if (val === null || val === undefined) return '""';
  if (typeof val === 'boolean' || typeof val === 'number') return String(val);
  if (Array.isArray(val)) {
    return `[${val.map((x) => serializeTomlValue(x)).join(', ')}]`;
  }
  return JSON.stringify(String(val));
}

export function serializeToToml(data: unknown): string {
  const lines: string[] = [];
  if (Array.isArray(data)) {
    for (const item of data) {
      lines.push('[[items]]');
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
          lines.push(`${k} = ${serializeTomlValue(v)}`);
        }
      } else {
        lines.push(`value = ${serializeTomlValue(item)}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim() + '\n';
  }
  if (data && typeof data === 'object') {
    const tables: Array<[string, Record<string, unknown>]> = [];
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        tables.push([k, v as Record<string, unknown>]);
      } else {
        lines.push(`${k} = ${serializeTomlValue(v)}`);
      }
    }
    if (lines.length > 0 && tables.length > 0) lines.push('');
    for (const [tName, tObj] of tables) {
      lines.push(`[${tName}]`);
      for (const [tk, tv] of Object.entries(tObj)) {
        lines.push(`${tk} = ${serializeTomlValue(tv)}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim() + '\n';
  }
  return `value = ${serializeTomlValue(data)}\n`;
}

/* ---- XML (pure-TS zero-eval parser & safe serializer) ---- */

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function sanitizeXmlTag(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9_.-]/g, '_');
  return /^[a-zA-Z_]/.test(clean) ? clean : `item_${clean || 'node'}`;
}

export function serializeDataToXml(data: unknown, rootTag = 'root', indent = 0): string {
  const pad = '  '.repeat(indent);
  const tag = sanitizeXmlTag(rootTag);
  const prefix = indent === 0 ? '<?xml version="1.0" encoding="UTF-8"?>\n' : '';

  if (Array.isArray(data)) {
    const inner = data
      .map((item) => serializeDataToXml(item, 'item', indent + 1))
      .join('\n');
    return `${prefix}${pad}<${tag}>\n${inner}\n${pad}</${tag}>`;
  }
  if (data && typeof data === 'object') {
    const entries = Object.entries(data as Record<string, unknown>);
    if (entries.length === 0) return `${prefix}${pad}<${tag} />`;
    const inner = entries
      .map(([k, v]) => serializeDataToXml(v, k, indent + 1))
      .join('\n');
    return `${prefix}${pad}<${tag}>\n${inner}\n${pad}</${tag}>`;
  }
  return `${prefix}${pad}<${tag}>${escapeXml(String(data ?? ''))}</${tag}>`;
}

export function parseXmlToData(rawXml: string): unknown {
  const stripped = rawXml
    .replace(/^\uFEFF/, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();

  interface XmlNode {
    tag: string;
    children: XmlNode[];
    text: string;
  }

  const root: XmlNode = { tag: '__doc__', children: [], text: '' };
  const stack: XmlNode[] = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9_.:-]+)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(stripped)) !== null) {
    const [, closing, tagName, attrPart, textChunk] = match;
    if (textChunk !== undefined) {
      const t = textChunk.trim();
      if (t) stack[stack.length - 1].text += decodeXmlEntities(t);
    } else if (closing === '/') {
      if (stack.length > 1) stack.pop();
    } else {
      const selfClosing = /\/\s*$/.test(attrPart || '');
      const node: XmlNode = { tag: tagName, children: [], text: '' };
      stack[stack.length - 1].children.push(node);
      if (!selfClosing) {
        stack.push(node);
      }
    }
  }

  const nodeToJs = (node: XmlNode): unknown => {
    if (node.children.length === 0) {
      return parseScalarLiteral(node.text);
    }
    const allSameTag =
      node.children.length > 1 &&
      node.children.every((c) => c.tag === node.children[0].tag);
    if (allSameTag) {
      return node.children.map((c) => nodeToJs(c));
    }
    const obj: Record<string, unknown> = {};
    for (const child of node.children) {
      const val = nodeToJs(child);
      if (Object.prototype.hasOwnProperty.call(obj, child.tag)) {
        const existing = obj[child.tag];
        obj[child.tag] = Array.isArray(existing) ? [...existing, val] : [existing, val];
      } else {
        obj[child.tag] = val;
      }
    }
    return obj;
  };

  if (root.children.length === 1) {
    return nodeToJs(root.children[0]);
  }
  return root.children.map((c) => ({ [c.tag]: nodeToJs(c) }));
}

/* ---- Markdown Table & XSS-Safe HTML Table ---- */

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function serializeDataToMarkdownTable(data: unknown): string {
  const { headers, rows } = normalizeRowsForTable(data);
  if (headers.length === 0) return '';
  const escCell = (v: unknown) =>
    String(v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : v)
      .replace(/\|/g, '\\|')
      .replace(/\r?\n/g, ' ');
  const head = `| ${headers.map(escCell).join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((r) => `| ${headers.map((h) => escCell(r[h])).join(' | ')} |`);
  return [head, sep, ...body].join('\n') + '\n';
}

export function serializeDataToHtmlTable(data: unknown, title = 'Data Table'): string {
  const { headers, rows } = normalizeRowsForTable(data);
  const thCells = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const trRows = rows
    .map((r) => {
      const tds = headers
        .map((h) => {
          const raw = r[h];
          const str =
            raw === null || raw === undefined
              ? ''
              : typeof raw === 'object'
                ? JSON.stringify(raw)
                : String(raw);
          return `<td>${escapeHtml(str)}</td>`;
        })
        .join('');
      return `      <tr>${tds}</tr>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="ar" dir="auto">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 1080px; padding: 0 1rem; color: #111; background: #fff; }
  table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
  th, td { border: 1px solid #e4e4e7; padding: 0.55rem 0.75rem; text-align: start; }
  th { background: #f4f4f5; font-weight: 700; }
  tr:nth-child(even) td { background: #fafafa; }
</style>
</head>
<body>
  <table>
    <thead><tr>${thCells}</tr></thead>
    <tbody>
${trRows}
    </tbody>
  </table>
</body>
</html>
`;
}

/* ---------------- Documents: Markdown <-> HTML <-> Plain Text <-> RTF <-> PDF ---------------- */

function renderInlineMarkdown(escapedLine: string): string {
  return escapedLine
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" rel="noopener noreferrer">$1</a>',
    );
}

export function markdownToSafeHtml(md: string, title = 'Document'): string {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inCode = false;
  let inList = false;

  const closeList = () => {
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
  };

  for (const raw of lines) {
    if (raw.trim().startsWith('```')) {
      closeList();
      if (!inCode) {
        inCode = true;
        htmlParts.push('<pre><code>');
      } else {
        inCode = false;
        htmlParts.push('</code></pre>');
      }
      continue;
    }

    if (inCode) {
      htmlParts.push(`${escapeHtml(raw)}\n`);
      continue;
    }

    const trimmed = raw.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      closeList();
      const level = headingMatch[1].length;
      htmlParts.push(`<h${level}>${renderInlineMarkdown(escapeHtml(headingMatch[2]))}</h${level}>`);
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      if (!inList) {
        inList = true;
        htmlParts.push('<ul>');
      }
      const itemText = trimmed.replace(/^[-*+]\s+/, '');
      htmlParts.push(`<li>${renderInlineMarkdown(escapeHtml(itemText))}</li>`);
      continue;
    }

    closeList();
    if (trimmed.startsWith('> ')) {
      htmlParts.push(`<blockquote>${renderInlineMarkdown(escapeHtml(trimmed.slice(2)))}</blockquote>`);
    } else {
      htmlParts.push(`<p>${renderInlineMarkdown(escapeHtml(trimmed))}</p>`);
    }
  }

  closeList();
  if (inCode) htmlParts.push('</code></pre>');

  return `<!doctype html>
<html lang="ar" dir="auto">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.7; color: #111; background: #fff; }
  pre { background: #f4f4f5; padding: 1rem; border-radius: 8px; overflow-x: auto; }
  code { font-family: ui-monospace, monospace; font-size: 0.9em; }
  blockquote { border-inline-start: 3px solid #71717a; margin: 1rem 0; padding-inline-start: 1rem; color: #52525b; }
</style>
</head>
<body>
${htmlParts.join('\n')}
</body>
</html>
`;
}

export function htmlToMarkdown(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '');

  const decode = (s: string) =>
    s
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

  let md = withoutScripts
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n\n')
    .replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, '\n#### $1\n\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|blockquote|tr)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  md = decode(md)
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return md + '\n';
}

export function stripToPlainText(raw: string, sourceExt: string): string {
  const ext = sourceExt.toLowerCase();
  if (ext === 'html' || ext === 'htm') {
    return htmlToMarkdown(raw).replace(/^#{1,6}\s+/gm, '').replace(/[*`]/g, '');
  }
  if (ext === 'md' || ext === 'markdown') {
    return (
      raw
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .trim() + '\n'
    );
  }
  if (ext === 'rtf') {
    return raw
      .replace(/\\par\b/g, '\n')
      .replace(/\\u(-?\d+)\??/g, (_, code) => {
        const n = Number(code);
        return String.fromCharCode(n < 0 ? n + 65536 : n);
      })
      .replace(/\\[a-z]+-?\d* ?/gi, '')
      .replace(/[{}]/g, '')
      .trim() + '\n';
  }
  return raw;
}

/**
 * Generates a Word/LibreOffice-compatible RTF 1.6 document with full Unicode (`\uN?`) Arabic support.
 */
export function serializeTextToRtf(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const encodeLine = (line: string) => {
    let out = '';
    for (let i = 0; i < line.length; i++) {
      const code = line.charCodeAt(i);
      if (code === 0x5c || code === 0x7b || code === 0x7d) {
        out += `\\${line[i]}`;
      } else if (code < 128) {
        out += line[i];
      } else {
        const signed = code > 32767 ? code - 65536 : code;
        out += `\\u${signed}?`;
      }
    }
    return out;
  };

  const body = lines.map((l) => `${encodeLine(l)}\\par`).join('\n');
  return `{\\rtf1\\ansi\\ansicpg1256\\deff0\\nouicompat\n{\\fonttbl{\\f0\\fnil\\fcharset178 Arial;}}\n\\viewkind4\\uc1\\pard\\f0\\fs24\n${body}\n}\n`;
}

/**
 * Renders text into a clean multi-page A4 PDF Blob using Canvas + `buildPdfFromPageJpegs`.
 */
export async function renderTextToPaginatedPdfBlob(
  text: string,
  title = 'Document',
): Promise<Blob> {
  const pageW = 1240;
  const pageH = 1754;
  const marginX = 88;
  const marginTop = 96;
  const lineHeight = 34;
  const maxLinesPerPage = Math.floor((pageH - marginTop * 2 - 40) / lineHeight);
  const maxCharsPerLine = 82;

  const isRtl = /[\u0600-\u06FF]/.test(text);
  const wrappedLines: string[] = [];
  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (rawLine.length <= maxCharsPerLine) {
      wrappedLines.push(rawLine);
    } else {
      for (let i = 0; i < rawLine.length; i += maxCharsPerLine) {
        wrappedLines.push(rawLine.slice(i, i + maxCharsPerLine));
      }
    }
  }

  if (wrappedLines.length === 0) wrappedLines.push('');

  const pages: PdfPageJpegInput[] = [];
  const totalPages = Math.max(1, Math.min(40, Math.ceil(wrappedLines.length / maxLinesPerPage)));

  for (let p = 0; p < totalPages; p++) {
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر تهيئة سياق إنشاء ملف PDF.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);

    // Header bar
    ctx.fillStyle = '#71717a';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title.slice(0, 64), marginX, 54);
    ctx.textAlign = 'right';
    ctx.fillText(`${p + 1} / ${totalPages}`, pageW - marginX, 54);

    ctx.fillStyle = '#18181b';
    ctx.font = '400 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.direction = isRtl ? 'rtl' : 'ltr';

    const startIdx = p * maxLinesPerPage;
    const slice = wrappedLines.slice(startIdx, startIdx + maxLinesPerPage);
    slice.forEach((line, idx) => {
      const y = marginTop + (idx + 1) * lineHeight;
      ctx.fillText(line, isRtl ? pageW - marginX : marginX, y);
    });

    const jpgBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('تعذر توليد صفحة PDF.'))),
        'image/jpeg',
        0.9,
      );
    });
    const jpegBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    pages.push({
      widthPx: pageW,
      heightPx: pageH,
      pixelWidth: pageW,
      pixelHeight: pageH,
      jpegBytes,
    });
  }

  return buildPdfFromPageJpegs(pages);
}

const STRUCTURED_SOURCES = new Set(['json', 'jsonl', 'csv', 'tsv', 'yaml', 'xml', 'toml', 'ini']);
const STRUCTURED_TARGETS = new Set<SubtitleDataTargetFormat>([
  'json',
  'jsonl',
  'csv',
  'tsv',
  'yaml',
  'xml',
  'toml',
  'ini',
  'md',
  'html',
  'txt',
]);

function parseStructuredByExt(raw: string, ext: string): unknown {
  switch (ext) {
    case 'json':
      return JSON.parse(raw);
    case 'jsonl':
      return parseJsonl(raw);
    case 'csv':
      return parseDelimitedText(raw, ',');
    case 'tsv':
      return parseDelimitedText(raw, '\t');
    case 'yaml':
      return parseSimpleYaml(raw);
    case 'xml':
      return parseXmlToData(raw);
    case 'toml':
      return parseToml(raw);
    case 'ini':
      return parseIni(raw);
    default:
      return raw;
  }
}

export async function convertSubtitleOrDataFile(
  file: File,
  target: SubtitleDataTargetFormat,
  options: {
    timeShiftMs?: number;
    prettyPrint?: boolean;
    fpsConvert?: SubtitleFpsConvert;
    stripTags?: boolean;
    includeBom?: boolean;
  } = {},
): Promise<{ blob: Blob; ext: SubtitleDataTargetFormat; textPreview: string }> {
  const raw = await file.text();
  const sourceExt = getFileExtension(file.name);
  const shiftMs = Number(options.timeShiftMs) || 0;
  const pretty = options.prettyPrint !== false;
  const fpsConvert = options.fpsConvert || 'none';
  const stripTags = options.stripTags !== false;
  const includeBom = Boolean(options.includeBom);

  const subSources = new Set(['srt', 'vtt', 'ass', 'ssa', 'lrc', 'sbv']);
  const subTargets = new Set<SubtitleDataTargetFormat>(['srt', 'vtt', 'ass', 'lrc', 'sbv']);

  let outText = '';

  // 1. Subtitle conversions
  if (subSources.has(sourceExt) || subTargets.has(target)) {
    const parsedCues = parseSubtitleText(raw, sourceExt, stripTags);
    if (parsedCues.length === 0 && !subSources.has(sourceExt)) {
      throw new Error('تعذر استخراج سطور ترجمة زمنية من هذا الملف.');
    }
    const fpsSynced = scaleSubtitleCuesByFps(parsedCues, fpsConvert);
    const shifted = shiftSubtitleCues(fpsSynced, shiftMs);
    outText = serializeSubtitles(shifted, target);
  } else if (STRUCTURED_SOURCES.has(sourceExt) && STRUCTURED_TARGETS.has(target)) {
    const parsedData = parseStructuredByExt(raw, sourceExt);
    switch (target) {
      case 'json':
        outText = JSON.stringify(parsedData, null, pretty ? 2 : 0) + '\n';
        break;
      case 'jsonl':
        outText = serializeToJsonl(parsedData);
        break;
      case 'csv':
        outText = toDelimitedText(parsedData, ',');
        break;
      case 'tsv':
        outText = toDelimitedText(parsedData, '\t');
        break;
      case 'yaml':
        outText = serializeToYaml(parsedData) + '\n';
        break;
      case 'xml':
        outText = serializeDataToXml(parsedData, 'root') + '\n';
        break;
      case 'toml':
        outText = serializeToToml(parsedData);
        break;
      case 'ini':
        outText = serializeToIni(parsedData);
        break;
      case 'md':
        outText = serializeDataToMarkdownTable(parsedData);
        break;
      case 'html':
        outText = serializeDataToHtmlTable(parsedData, file.name);
        break;
      default:
        outText = JSON.stringify(parsedData, null, 2) + '\n';
        break;
    }
  } else if (target === 'pdf') {
    const plain = stripToPlainText(raw, sourceExt);
    const pdfBlob = await renderTextToPaginatedPdfBlob(plain, file.name);
    return { blob: pdfBlob, ext: 'pdf', textPreview: plain.slice(0, 600) };
  } else if (target === 'rtf') {
    const plain = stripToPlainText(raw, sourceExt);
    outText = serializeTextToRtf(plain);
  } else if (target === 'html') {
    outText = sourceExt === 'html' ? raw : markdownToSafeHtml(raw, file.name);
  } else if (target === 'md') {
    outText = sourceExt === 'html' ? htmlToMarkdown(raw) : raw;
  } else if (target === 'txt') {
    outText = stripToPlainText(raw, sourceExt);
  } else if (target === 'json') {
    const lines = raw.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
    outText = JSON.stringify(lines, null, pretty ? 2 : 0) + '\n';
  } else if (target === 'jsonl') {
    const lines = raw.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
    outText = serializeToJsonl(lines.map((text, idx) => ({ line: idx + 1, text })));
  } else if (target === 'csv' || target === 'tsv') {
    const delim = target === 'tsv' ? '\t' : ',';
    const lines = raw.replace(/\r\n?/g, '\n').split('\n').filter(Boolean);
    outText = toDelimitedText(lines.map((line, i) => ({ line: i + 1, text: line })), delim);
  } else if (target === 'xml') {
    const lines = raw.replace(/\r\n?/g, '\n').split('\n').filter(Boolean);
    outText = serializeDataToXml(lines.map((line, i) => ({ line: i + 1, text: line })), 'document') + '\n';
  } else if (target === 'toml') {
    const lines = raw.replace(/\r\n?/g, '\n').split('\n').filter(Boolean);
    outText = serializeToToml(lines.map((line, i) => ({ line: i + 1, text: line })));
  } else if (target === 'ini') {
    const lines = raw.replace(/\r\n?/g, '\n').split('\n').filter(Boolean);
    outText = serializeToIni(lines.map((line, i) => ({ line: i + 1, text: line })));
  } else {
    outText = raw;
  }

  const finalPayload = includeBom && target !== 'rtf' ? `\uFEFF${outText}` : outText;
  const blob = new Blob([finalPayload], {
    type: MIME_BY_SUB_DATA_EXT[target] || 'text/plain;charset=utf-8',
  });
  return { blob, ext: target, textPreview: outText };
}
