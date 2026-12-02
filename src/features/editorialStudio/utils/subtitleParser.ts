import type { LineMode, TimedLine, WordTiming } from '../types/editorial.types';
import { clampNum, hasArabicText, normalizeHex, sanitizeCharColors } from './colorStudio';

export const DEMO_WORD_JSON = JSON.stringify(
  [
    {
      line_id: 1,
      mode: 'roll',
      words: [
        { text: 'SILENCE', start: 2.4, end: 3.15 },
        { text: 'HOLDS', start: 3.18, end: 3.72 },
        { text: 'THE', start: 3.74, end: 4.02 },
        { text: 'MIDNIGHT', start: 4.05, end: 4.88 },
        { text: 'FRAME', start: 4.9, end: 5.55 },
      ],
    },
    {
      line_id: 2,
      mode: 'roll',
      words: [
        { text: 'في', start: 5.75, end: 6.12 },
        { text: 'سكون', start: 6.15, end: 6.85 },
        { text: 'الليل', start: 6.88, end: 7.55 },
        { text: 'تتوهّج', start: 7.58, end: 8.38 },
        { text: 'الحروف', start: 8.4, end: 9.15 },
      ],
    },
    {
      line_id: 3,
      mode: 'interrupt',
      words: [{ text: 'BREATHE', start: 9.35, end: 10.45 }],
    },
    {
      line_id: 4,
      mode: 'roll',
      words: [
        { text: 'LIQUID', start: 10.65, end: 11.35 },
        { text: 'GLASS', start: 11.38, end: 12.05 },
        { text: 'ACROSS', start: 12.08, end: 12.75 },
        { text: 'EVERY', start: 12.78, end: 13.3 },
        { text: 'WORD', start: 13.32, end: 14.05 },
      ],
    },
    {
      line_id: 5,
      mode: 'roll',
      words: [
        { text: 'كعدسة', start: 14.25, end: 15.0 },
        { text: 'زجاجية', start: 15.04, end: 15.88 },
        { text: 'تمرّ', start: 15.92, end: 16.52 },
        { text: 'بنعومة', start: 16.56, end: 17.45 },
      ],
    },
  ],
  null,
  2
);

export function detectRtlText(txt: string): boolean {
  return hasArabicText(txt);
}

export function parseTimeSec(ts: unknown): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  const parts = String(ts ?? '')
    .trim()
    .replace(',', '.')
    .split(':')
    .map(Number);
  if (parts.some(Number.isNaN)) return NaN;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts.length === 1 ? parts[0] : NaN;
}

export function buildUniformWords(text: string, s: number, e: number): WordTiming[] {
  const ws = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!ws.length) return [];
  const dur = Math.max(0.12, e - s);
  const totalW = ws.reduce((acc, w) => acc + Math.max(2, w.length), 0) || ws.length;
  let cur = s;
  return ws.map((w, idx) => {
    const frac = Math.max(2, w.length) / totalW;
    const wEnd = idx === ws.length - 1 ? e : Math.min(e, cur + dur * frac);
    const obj: WordTiming = {
      word: w,
      text: w,
      start: Number(cur.toFixed(3)),
      end: Number(Math.max(cur + 0.04, wEnd).toFixed(3)),
    };
    cur = wEnd;
    return obj;
  });
}

export function extractInterruptTag(text: string): { text: string; mode: LineMode } {
  let t = String(text || '').trim();
  let mode: LineMode = 'roll';
  if (/^\[interrupt\]/i.test(t) || /\[interrupt\]$/i.test(t)) {
    mode = 'interrupt';
    t = t.replace(/\[interrupt\]/gi, '').trim();
  } else if (/^\*{3,}\s*.+?\s*\*{3,}$/.test(t)) {
    mode = 'interrupt';
    t = t.replace(/^\*+\s*/, '').replace(/\s*\*+$/, '').trim();
  }
  return { text: t, mode };
}

export function parseWordLevelJson(raw: string): TimedLine[] {
  try {
    const obj = JSON.parse(raw) as unknown;
    let arr: unknown[] = [];
    if (Array.isArray(obj)) {
      arr = obj;
    } else if (obj && typeof obj === 'object') {
      const rec = obj as Record<string, unknown>;
      if (Array.isArray(rec.lines)) arr = rec.lines;
      else if (Array.isArray(rec.items)) arr = rec.items;
      else if (Array.isArray(rec.segments)) arr = rec.segments;
      else if (Array.isArray(rec.subtitles)) arr = rec.subtitles;
      else if (Array.isArray(rec.words)) arr = [rec];
    }

    const res: TimedLine[] = [];
    for (let i = 0; i < arr.length; i++) {
      const it = arr[i];
      if (!it || typeof it !== 'object') continue;
      const rec = it as Record<string, unknown>;
      const rawWs = Array.isArray(rec.words) ? rec.words : [];
      const lineFallbackCol =
        typeof rec.color === 'string' && rec.color.trim() ? normalizeHex(rec.color, '') : '';
      let normWs: WordTiming[] = [];

      for (const wRaw of rawWs) {
        if (!wRaw || typeof wRaw !== 'object') continue;
        const w = wRaw as Record<string, unknown>;
        const wt = String(w.text ?? w.word ?? '').trim();
        const ws = parseTimeSec(w.start);
        const we = parseTimeSec(w.end);
        if (wt && !Number.isNaN(ws)) {
          const wObj: WordTiming = {
            word: wt,
            text: wt,
            start: ws,
            end: Math.max(ws + 0.05, Number.isNaN(we) ? ws + 0.35 : we),
            confidence: typeof w.confidence === 'number' ? w.confidence : undefined,
          };
          let wcc = Array.isArray(w.char_colors) ? sanitizeCharColors(w.char_colors, wt.length, '') : null;
          if (!wcc) {
            const wc =
              typeof w.color === 'string' && w.color.trim() ? normalizeHex(w.color, '') : lineFallbackCol;
            if (wc) wcc = new Array(wt.length).fill(wc);
          }
          if (wcc) wObj.char_colors = wcc;
          normWs.push(wObj);
        }
      }

      let s = parseTimeSec(rec.start);
      let e = parseTimeSec(rec.end);
      if (Number.isNaN(s) && normWs.length) s = normWs[0].start;
      if (Number.isNaN(e) && normWs.length) e = normWs[normWs.length - 1].end;
      const rawLineTxt = String(rec.text || rec.line || normWs.map((w) => w.word).join(' ')).trim();
      const tag = extractInterruptTag(rawLineTxt);
      const mode: LineMode = String(rec.mode || tag.mode || 'roll').toLowerCase() === 'interrupt' ? 'interrupt' : 'roll';

      if (!Number.isNaN(s) && (tag.text || normWs.length)) {
        const effEnd = Math.max(s + 0.25, Number.isNaN(e) ? s + 2.0 : e);
        if (!normWs.length) {
          normWs = buildUniformWords(tag.text, s, effEnd);
          if (lineFallbackCol) {
            for (const nw of normWs) nw.char_colors = new Array(nw.word.length).fill(lineFallbackCol);
          }
        }
        const cueText = tag.text || normWs.map((w) => w.word).join(' ');
        const cueObj: TimedLine = {
          line_id: Number(rec.line_id ?? i + 1),
          idx: res.length,
          mode,
          start: s,
          end: effEnd,
          text: cueText,
          words: normWs,
          isRtl: detectRtlText(cueText),
        };
        if (Array.isArray(rec.char_colors)) {
          const cueCc = sanitizeCharColors(rec.char_colors, cueText.length, '');
          if (cueCc) cueObj.char_colors = cueCc;
        }
        res.push(cueObj);
      }
    }
    return res.sort((a, b) => a.start - b.start).map((c, idx) => ({ ...c, idx }));
  } catch {
    return [];
  }
}

export function parseAss(txt: string): TimedLine[] {
  if (!txt.includes('Dialogue:')) return [];
  const lines = txt.split('\n');
  const out: TimedLine[] = [];
  const seen = new Set<string>();

  for (const ln of lines) {
    if (!ln.startsWith('Dialogue:')) continue;
    const parts = ln.slice(9).split(',');
    if (parts.length < 10) continue;
    const s = parseTimeSec(parts[1]);
    const e = parseTimeSec(parts[2]);
    const rawField = parts.slice(9).join(',').replace(/\\N|\\n/g, ' ');
    if (/\{\\p[1-9]/.test(rawField)) continue;
    const cleanRaw = rawField.replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
    const tag = extractInterruptTag(cleanRaw);
    if (!Number.isNaN(s) && !Number.isNaN(e) && tag.text) {
      const dk = `${s.toFixed(2)}_${e.toFixed(2)}_${tag.text}`;
      if (seen.has(dk)) continue;
      seen.add(dk);
      const kWords: WordTiming[] = [];
      const kRe = /\{[^}]*\\k[fo]?(\d+)[^}]*\}([^{]*)/gi;
      let km: RegExpExecArray | null;
      let tCur = s;
      while ((km = kRe.exec(rawField)) !== null) {
        const durSec = Math.max(0.01, parseInt(km[1], 10) / 100.0);
        const wt = (km[2] || '').replace(/\{[^}]*\}/g, '').trim();
        if (wt) {
          kWords.push({
            word: wt,
            text: wt,
            start: Number(tCur.toFixed(3)),
            end: Number((tCur + durSec).toFixed(3)),
          });
        }
        tCur += durSec;
      }
      const effEnd = Math.max(s + 0.25, e);
      out.push({
        line_id: out.length + 1,
        idx: out.length,
        mode: tag.mode,
        start: s,
        end: effEnd,
        text: tag.text,
        words: kWords.length ? kWords : buildUniformWords(tag.text, s, effEnd),
        isRtl: detectRtlText(tag.text),
      });
    }
  }
  return out.sort((a, b) => a.start - b.start).map((c, idx) => ({ ...c, idx }));
}

export function parseSrtVtt(txt: string): TimedLine[] {
  const lines = txt.split('\n');
  const out: TimedLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i].trim();
    const m = ln.match(
      /^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?)\]?\s*(.*)$/
    );
    if (m) {
      const s = parseTimeSec(m[1]);
      const e = Math.max(s + 0.25, parseTimeSec(m[2]));
      const buf = m[3] ? [m[3]] : [];
      let j = i + 1;
      while (j < lines.length && lines[j].trim() && !/^\d+$/.test(lines[j].trim()) && !lines[j].includes('-->')) {
        buf.push(lines[j].trim());
        j++;
      }
      const clean = buf.join(' ').replace(/<[^>]+>/g, '').trim();
      const tag = extractInterruptTag(clean);
      if (!Number.isNaN(s) && tag.text) {
        out.push({
          line_id: out.length + 1,
          idx: out.length,
          mode: tag.mode,
          start: s,
          end: e,
          text: tag.text,
          words: buildUniformWords(tag.text, s, e),
          isRtl: detectRtlText(tag.text),
        });
      }
      i = j - 1;
    }
  }
  return out.sort((a, b) => a.start - b.start).map((c, idx) => ({ ...c, idx }));
}

export function parseLrc(txt: string): TimedLine[] {
  const lines = txt.split('\n');
  const lrcRows: Array<{ s: number; raw: string }> = [];
  for (const ln of lines) {
    const m = ln.trim().match(/^\[(\d{1,2}:\d{2}(?:\.\d+)?)\]\s*(.+)$/);
    if (m) {
      const s = parseTimeSec(m[1]);
      if (!Number.isNaN(s)) lrcRows.push({ s, raw: m[2].trim() });
    }
  }
  if (!lrcRows.length) return [];
  return lrcRows.map((row, idx) => {
    const e = idx + 1 < lrcRows.length ? Math.max(row.s + 0.35, lrcRows[idx + 1].s - 0.08) : row.s + 2.8;
    const tag = extractInterruptTag(row.raw);
    return {
      line_id: idx + 1,
      idx,
      mode: tag.mode,
      start: row.s,
      end: e,
      text: tag.text,
      words: buildUniformWords(tag.text, row.s, e),
      isRtl: detectRtlText(tag.text),
    };
  });
}

export function parseSubtitleInput(raw: string, filenameHint = ''): TimedLine[] {
  const txt = String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/^\uFEFF/, '')
    .trim();
  if (!txt) return [];
  const low = String(filenameHint || '').toLowerCase();

  if (low.endsWith('.json') || txt.startsWith('{') || txt.startsWith('[')) {
    const parsedJson = parseWordLevelJson(txt);
    if (parsedJson.length) return parsedJson;
  }

  const parsedAss = parseAss(txt);
  if (parsedAss.length) return parsedAss;

  const parsedSrt = parseSrtVtt(txt);
  if (parsedSrt.length) return parsedSrt;

  const parsedLrc = parseLrc(txt);
  if (parsedLrc.length) return parsedLrc;

  // Plain text fallback (starts after 2.4s intro)
  let cur = 2.4;
  return txt
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((lt, idx) => {
      const tag = extractInterruptTag(lt);
      const dur = Math.max(1.8, tag.text.split(/\s+/).length * 0.48);
      const item: TimedLine = {
        line_id: idx + 1,
        idx,
        mode: tag.mode,
        start: cur,
        end: cur + dur,
        text: tag.text,
        words: buildUniformWords(tag.text, cur, cur + dur),
        isRtl: detectRtlText(tag.text),
      };
      cur += dur + 0.25;
      return item;
    });
}

export function serializeToTimedJson(lines: TimedLine[]): string {
  const clean = lines.map((line, i) => ({
    line_id: line.line_id ?? i + 1,
    mode: line.mode,
    start: Number(line.start.toFixed(3)),
    end: Number(line.end.toFixed(3)),
    text: line.text,
    ...(line.char_colors?.some(Boolean) ? { char_colors: line.char_colors } : {}),
    words: (line.words || []).map((w) => ({
      text: w.word || w.text || '',
      word: w.word || w.text || '',
      start: Number(w.start.toFixed(3)),
      end: Number(w.end.toFixed(3)),
      ...(w.char_colors?.some(Boolean) ? { char_colors: w.char_colors } : {}),
    })),
  }));
  return JSON.stringify(clean, null, 2);
}

export function computeSmartFadeDurations(
  lines: TimedLine[],
  totalDur: number
): { fadeInSec: number; fadeOutSec: number } {
  const dur = Math.max(2.0, Number(totalDur) || 18.0);
  let fadeIn = 3.0;
  let fadeOut = 3.0;
  const words: Array<{ start: number; end: number }> = [];

  for (const c of lines || []) {
    if (Array.isArray(c.words) && c.words.length) {
      for (const w of c.words) {
        const ws = Number(w.start);
        const we = Number(w.end);
        if (Number.isFinite(ws) && Number.isFinite(we)) {
          words.push({ start: ws, end: Math.max(ws + 0.05, we) });
        }
      }
    } else if (Number.isFinite(Number(c.start))) {
      const cs = Number(c.start);
      const ce = Math.max(cs + 0.25, Number(c.end) || cs + 2.0);
      words.push({ start: cs, end: ce });
    }
  }
  words.sort((a, b) => a.start - b.start);

  if (words.length) {
    const firstStart = Math.max(0.0, words[0].start);
    const earlyWords = words.filter((w) => w.start < 5.0);
    let candEarly = 3.0;
    if (firstStart < 2.2) {
      candEarly = clampNum(firstStart * 0.75 + 0.85, 0.8, 2.5);
    }
    let candSpeed = 3.0;
    if (earlyWords.length >= 2) {
      const sumDur = earlyWords.reduce((acc, w) => acc + Math.max(0.05, w.end - w.start), 0);
      const avgDur = sumDur / earlyWords.length;
      const lastEarlyEnd = Math.min(5.2, Math.max(firstStart + 0.3, earlyWords[earlyWords.length - 1].end));
      const span = Math.max(0.3, lastEarlyEnd - firstStart);
      const wps = earlyWords.length / span;
      if (avgDur < 0.48 || wps > 2.15 || earlyWords.length >= 6) {
        const speedRatio = clampNum((0.5 - avgDur) / 0.3, 0.0, 1.0);
        const wpsRatio = clampNum((wps - 2.0) / 2.5, 0.0, 1.0);
        const cntRatio = clampNum((earlyWords.length - 5) / 5.0, 0.0, 1.0);
        const fastFactor = Math.max(speedRatio, wpsRatio, cntRatio);
        candSpeed = 3.0 + (1.2 - 3.0) * fastFactor;
      }
    }
    fadeIn = Math.min(3.0, candEarly, candSpeed);
  }

  if (dur < 8.0) {
    const cap = clampNum(dur * 0.38, 0.8, 3.0);
    fadeIn = Math.min(fadeIn, cap);
    fadeOut = Math.min(fadeOut, cap);
  }
  return {
    fadeInSec: Number(clampNum(fadeIn, 0.5, 15.0).toFixed(2)),
    fadeOutSec: Number(clampNum(fadeOut, 0.5, 15.0).toFixed(2)),
  };
}
