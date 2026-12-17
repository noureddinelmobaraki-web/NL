/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Clean Standard, Karaoke, YouTube & Timing Manifest Subtitle Exporters
 * (No heavy 3D/cinematic animation styles — clean industry-standard outputs only)
 */

import { applyTimingOffsetToLines, getWordScript } from './alignmentEngine';
import type {
  AlignedLine,
  AlignedResult,
  KaraokeExportSettings,
  SubtitleExportFile,
} from './types';
import { buildZipBlob } from './zipBuilder';

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, '0');
}

export function formatAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const totalCs = Math.round(safe * 100);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  return `${h}:${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

export function formatSrtTime(sec: number): string {
  const safe = Math.max(0, sec);
  const totalMs = Math.round(safe * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(ms)}`;
}

export function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(',', '.');
}

export function formatLrcTime(sec: number): string {
  const safe = Math.max(0, sec);
  const totalCs = Math.round(safe * 100);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60);
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

/**
 * Converts #RRGGBB hex to ASS `&H00BBGGRR` format.
 */
export function hexToAssColor(hex: string, alphaHex = '00'): string {
  const clean = (hex || '#ffffff').replace('#', '').trim();
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, 'f').slice(0, 6);
  const r = normalized.slice(0, 2).toUpperCase();
  const g = normalized.slice(2, 4).toUpperCase();
  const b = normalized.slice(4, 6).toUpperCase();
  return `&H${alphaHex.toUpperCase()}${b}${g}${r}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}');
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function detectDominantDirection(lines: AlignedLine[]): 'rtl' | 'ltr' {
  let arCount = 0;
  let enCount = 0;
  for (const l of lines) {
    for (const w of l.words) {
      const s = getWordScript(w.word);
      if (s === 'ar') arCount++;
      else if (s === 'en') enCount++;
    }
  }
  return arCount >= enCount && arCount > 0 ? 'rtl' : 'ltr';
}

export function sanitizeStem(rawName: string): string {
  const noExt = (rawName || 'subtitles').replace(/\.[^./\\]+$/, '').trim();
  const cleaned = noExt
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned || 'subtitles';
}

function buildKaraokeWordSequence(
  line: AlignedLine,
  tag: 'kf' | 'k',
): string {
  if (line.words.length === 0) return escapeAssText(line.text);
  const parts: string[] = [];
  let cursor = line.start;

  for (let i = 0; i < line.words.length; i++) {
    const w = line.words[i];
    const leadGapCs = Math.round(Math.max(0, w.start - cursor) * 100);
    if (leadGapCs > 0) {
      parts.push(`{\\k${leadGapCs}}`);
    }
    const durCs = Math.max(1, Math.round(Math.max(0.01, w.end - w.start) * 100));
    const suffix = i < line.words.length - 1 ? ' ' : '';
    parts.push(`{\\${tag}${durCs}}${escapeAssText(w.word)}${suffix}`);
    cursor = Math.max(cursor, w.end);
  }
  return parts.join('');
}

/**
 * 1. Standard ASS v4.00+ (1920x1080) with customizable Karaoke fill (\kf or \k).
 */
export function exportKaraokeAss(
  lines: AlignedLine[],
  settings: KaraokeExportSettings,
  title = 'NL Sub Studio Karaoke',
): string {
  const alignmentNum =
    settings.position === 'top' ? 8 : settings.position === 'middle' ? 5 : 2;
  const marginV = settings.position === 'middle' ? 0 : 72;

  // In ASS karaoke: SecondaryColour is shown BEFORE fill, PrimaryColour is the filled highlight color.
  const primaryAss = hexToAssColor(settings.highlightColor, '00');
  const secondaryAss = hexToAssColor(settings.primaryColor, '00');
  const outlineAss = hexToAssColor(settings.outlineColor, '00');
  const backAss = '&H80000000';
  const fontName = (settings.fontName || 'Cairo').replace(/,/g, ' ').trim();
  const fontSize = Math.max(24, Math.min(140, Math.round(settings.fontSize || 64)));

  const header = [
    '[Script Info]',
    '; Script generated by NL Sub Studio',
    `Title: ${title}`,
    'ScriptType: v4.00+',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Karaoke,${fontName},${fontSize},${primaryAss},${secondaryAss},${outlineAss},${backAss},-1,0,0,0,100,100,0,0,1,3.2,1.6,${alignmentNum},80,80,${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = lines.map((line) => {
    const start = formatAssTime(line.start);
    const end = formatAssTime(line.end);
    const body = buildKaraokeWordSequence(line, settings.tagStyle);
    return `Dialogue: 0,${start},${end},Karaoke,,0,0,0,,${body}`;
  });

  return [...header, ...events, ''].join('\n');
}

/**
 * 2. Exact Style 134 (`WinRetroClean`, `Title: ASS_Studio_Win_Retro_Word_Timed_134`)
 * single-layer clean word-timed `{\k<cs>}` file (zero color/motion overrides).
 */
export function exportWinRetroWordTimedAss(lines: AlignedLine[]): string {
  const header = [
    '[Script Info]',
    'Title: ASS_Studio_Win_Retro_Word_Timed_134',
    'ScriptType: v4.00+',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: WinRetroClean,Cairo,62,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,2.5,1,2,60,60,64,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = lines.map((line) => {
    const start = formatAssTime(line.start);
    const end = formatAssTime(line.end);
    const body = buildKaraokeWordSequence(line, 'k');
    return `Dialogue: 0,${start},${end},WinRetroClean,,0,0,0,,${body}`;
  });

  return [...header, ...events, ''].join('\n');
}

/**
 * 2b. Exact Style 109 — YouTube 2-Line Roll-Up Box (`PlayResX: 1920`, `PlayResY: 1080`,
 * `BorderStyle: 3`, translucent dark box `#080808` (`&H40080808`), pure white `#FFFFFF`,
 * `Alignment: 2`, `MarginV: 54`). Renders a clean 2-line rolling window (previous line
 * stacked above current active line) with crisp word-level highlighting and zero jitter.
 */
export function exportYouTubeRollUp109Ass(
  lines: AlignedLine[],
  fontName = 'Cairo',
): string {
  const cleanFont = (fontName || 'Cairo').replace(/,/g, ' ').trim();
  const header = [
    '[Script Info]',
    '; Style 109 — YouTube 2-Line Roll-Up Box (NL Sub Studio)',
    'Title: ASS_Studio_YouTube_RollUp_109',
    'ScriptType: v4.00+',
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: YouTubeRollUp109,${cleanFont},50,&H00FFFFFF,&H00B8B8B8,&H40080808,&H40080808,-1,0,0,0,100,100,0,0,3,14,0,2,80,80,54,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = lines.map((line, idx) => {
    const start = formatAssTime(line.start);
    const end = formatAssTime(line.end);
    const activeBody = buildKaraokeWordSequence(line, 'k');
    const prevLine = idx > 0 ? lines[idx - 1] : null;
    // Stack previous line subtly above current line when gap <= 4.5s for smooth YouTube 2-line roll-up
    const showPrev = prevLine && line.start - prevLine.end <= 4.5;
    const text = showPrev
      ? `{\\c&H00C8C8C8&}${escapeAssText(prevLine.text)}\\N{\\r}${activeBody}`
      : activeBody;
    return `Dialogue: 0,${start},${end},YouTubeRollUp109,,0,0,0,,${text}`;
  });

  return [...header, ...events, ''].join('\n');
}

/**
 * 3. Native YouTube Timed Text v3 XML (.srv3) with styled pen and per-word `<s t="offset_ms" p="1">`.
 */
export function exportYouTubeSrv3(lines: AlignedLine[]): string {
  const bodyLines = lines.map((line) => {
    const lineStartMs = Math.max(0, Math.round(line.start * 1000));
    const lineDurMs = Math.max(100, Math.round((line.end - line.start) * 1000));

    if (line.words.length === 0) {
      return `    <p t="${lineStartMs}" d="${lineDurMs}" wp="1" ws="1"><s t="0" p="1">${escapeXml(line.text)}</s></p>`;
    }

    const segments = line.words
      .map((w, idx) => {
        const offsetMs = Math.max(0, Math.round(w.start * 1000) - lineStartMs);
        const prefix = idx > 0 ? ' ' : '';
        return `<s t="${offsetMs}" p="1">${escapeXml(prefix + w.word)}</s>`;
      })
      .join('');

    return `    <p t="${lineStartMs}" d="${lineDurMs}" wp="1" ws="1">${segments}</p>`;
  });

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<timedtext format="3">',
    '  <head>',
    '    <pen id="1" fc="#FFFFFF" fo="254" bc="#080808" bo="191" />',
    '    <ws id="1" ju="2" />',
    '    <wp id="1" ap="7" ah="50" av="95" />',
    '  </head>',
    '  <body>',
    ...bodyLines,
    '  </body>',
    '</timedtext>',
    '',
  ].join('\n');
}

/**
 * 4. WebVTT with inline word-level `<HH:MM:SS.mmm><c>word</c>` karaoke cues.
 */
export function exportYouTubeWordTimedVtt(lines: AlignedLine[]): string {
  const blocks = ['WEBVTT', ''];
  for (const line of lines) {
    blocks.push(`${formatVttTime(line.start)} --> ${formatVttTime(line.end)}`);
    if (line.words.length === 0) {
      blocks.push(line.text);
    } else {
      const cueText = line.words
        .map((w, idx) => {
          const ts = `<${formatVttTime(w.start)}>`;
          return idx === 0 ? `${ts}<c>${w.word}</c>` : ` ${ts}<c>${w.word}</c>`;
        })
        .join('');
      blocks.push(cueText);
    }
    blocks.push('');
  }
  return blocks.join('\n');
}

/**
 * 5. Standard line-level SubRip (.srt).
 */
export function exportStandardSrt(lines: AlignedLine[]): string {
  const blocks: string[] = [];
  lines.forEach((line, idx) => {
    blocks.push(
      `${idx + 1}\n${formatSrtTime(line.start)} --> ${formatSrtTime(line.end)}\n${line.text}\n`,
    );
  });
  return blocks.join('\n');
}

/**
 * 6. Word-by-word SubRip (_word_by_word.srt).
 */
export function exportWordByWordSrt(lines: AlignedLine[]): string {
  const blocks: string[] = [];
  let cueNum = 1;
  for (const line of lines) {
    for (const w of line.words) {
      blocks.push(
        `${cueNum++}\n${formatSrtTime(w.start)} --> ${formatSrtTime(w.end)}\n${w.word}\n`,
      );
    }
  }
  return blocks.join('\n');
}

/**
 * 7. Standard line-level WebVTT (.vtt).
 */
export function exportStandardVtt(lines: AlignedLine[]): string {
  const blocks = ['WEBVTT', ''];
  for (const line of lines) {
    blocks.push(`${formatVttTime(line.start)} --> ${formatVttTime(line.end)}`);
    blocks.push(line.text);
    blocks.push('');
  }
  return blocks.join('\n');
}

/**
 * 8a. Enhanced word-by-word karaoke LRC (`[mm:ss.xx] <mm:ss.xx>word ...`).
 */
export function exportKaraokeLrc(lines: AlignedLine[]): string {
  return (
    lines
      .map((line) => {
        const lineTag = `[${formatLrcTime(line.start)}]`;
        if (line.words.length === 0) return `${lineTag} ${line.text}`;
        const body = line.words.map((w) => `<${formatLrcTime(w.start)}>${w.word}`).join(' ');
        return `${lineTag} ${body}`;
      })
      .join('\n') + '\n'
  );
}

/**
 * 8b. Standard line-level LRC (`[mm:ss.xx] line text`).
 */
export function exportStandardLrc(lines: AlignedLine[]): string {
  return (
    lines.map((line) => `[${formatLrcTime(line.start)}] ${line.text}`).join('\n') + '\n'
  );
}

/**
 * 9. Exact `ASS_Studio_Timed_Words_v1` JSON schema (drop-in compatible with Colab editorial_liquid.py).
 */
export function exportTimedWordsJson(
  result: AlignedResult,
  lines: AlignedLine[],
  audioFilename: string,
  language: string,
): string {
  const totalWords = lines.reduce((sum, l) => sum + l.words.length, 0);
  const payload = {
    version: 'ASS_Studio_Timed_Words_v1',
    created_at: new Date().toISOString(),
    audio: {
      file: audioFilename,
      duration: result.stats.audioDuration,
    },
    stats: {
      total_lines: lines.length,
      total_words: totalWords,
    },
    metadata: {
      generator: 'NL Sub Studio',
      provider: result.stats.provider,
      language,
      match_rate_pct: result.stats.matchRatePct,
    },
    lines: lines.map((line, lineIdx) => ({
      line_idx: lineIdx,
      text: line.text,
      start: line.start,
      end: line.end,
      words: line.words.map((w, wordIdx) => ({
        word: w.word,
        start: w.start,
        end: w.end,
        confidence: w.confidence,
        line_idx: lineIdx,
        word_idx: wordIdx,
      })),
    })),
  };
  return JSON.stringify(payload, null, 2) + '\n';
}

/**
 * 10. Exact `ASS_Studio_Win_Retro_Word_Timed_134` JSON schema with `direction: "rtl" | "ltr"`.
 */
export function exportWinRetroWordTimedJson(
  result: AlignedResult,
  lines: AlignedLine[],
  audioFilename: string,
): string {
  const direction = detectDominantDirection(lines);
  const payload = {
    schema: 'ASS_Studio_Win_Retro_Word_Timed_134',
    style_id: 134,
    style_name: 'WinRetroClean',
    direction,
    created_at: new Date().toISOString(),
    audio: {
      file: audioFilename,
      duration: result.stats.audioDuration,
    },
    lines: lines.map((line, lineIdx) => ({
      line_idx: lineIdx,
      text: line.text,
      start: line.start,
      end: line.end,
      direction: getWordScript(line.text) === 'ar' ? 'rtl' : direction,
      words: line.words.map((w, wordIdx) => ({
        word: w.word,
        start: w.start,
        end: w.end,
        dur_cs: Math.max(1, Math.round((w.end - w.start) * 100)),
        word_idx: wordIdx,
      })),
    })),
  };
  return JSON.stringify(payload, null, 2) + '\n';
}

/**
 * 11. Timestamped plain-text transcript (`[mm:ss.xx] line text`).
 */
export function exportAlignedTxt(lines: AlignedLine[]): string {
  return (
    lines.map((line) => `[${formatLrcTime(line.start)}] ${line.text}`).join('\n') + '\n'
  );
}

function stripTimestampsAndTags(raw: string): string {
  return (raw || '')
    .replace(/^(?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{1,3}\s*-->\s*(?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{1,3}.*$/gm, '')
    .replace(/\[(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,:]\d{1,3})?\]/g, '')
    .replace(/<(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,:]\d{1,3})?>/g, '')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<\/?(?:c|b|i|u|v|font|s|p)[^>]*>/gi, '')
    .replace(/^(?:\[?\s*(?:speaker\s*\d+|متحدث\s*\d+)?\s*(?:\(?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\)?)\s*\]?\s*[:\-–—]?\s*)/i, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * 12. Clean plain-text transcript with zero timestamps and automatic blank-line
 * paragraph breaks on >= 4.0s pause gaps.
 */
export function exportCleanTxt(lines: AlignedLine[]): string {
  const cleaned: Array<{ text: string; start: number; end: number }> = [];
  for (const line of lines) {
    const raw = line.text || line.words.map((w) => w.word).join(' ');
    const text = stripTimestampsAndTags(raw);
    if (!text) continue;
    cleaned.push({ text, start: line.start, end: line.end });
  }
  if (cleaned.length === 0) return '';

  const parts: string[] = [cleaned[0].text];
  for (let i = 1; i < cleaned.length; i++) {
    const gap = cleaned[i].start - cleaned[i - 1].end;
    parts.push(gap >= 4.0 ? '\n\n' : '\n');
    parts.push(cleaned[i].text);
  }
  return parts.join('') + '\n';
}

/**
 * 13. Clean Markdown document with optional H1 header and paragraph grouping
 * on >= 4.0s pause gaps (zero timestamps).
 */
export function exportCleanMarkdown(lines: AlignedLine[], title?: string): string {
  const cleaned: Array<{ text: string; start: number; end: number }> = [];
  for (const line of lines) {
    const raw = line.text || line.words.map((w) => w.word).join(' ');
    const text = stripTimestampsAndTags(raw);
    if (!text) continue;
    cleaned.push({ text, start: line.start, end: line.end });
  }

  const cleanTitle = (title || '').replace(/_/g, ' ').trim();
  const paragraphs: string[][] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const item = cleaned[i];
    if (i === 0 || item.start - cleaned[i - 1].end >= 4.0) {
      paragraphs.push([item.text]);
    } else {
      paragraphs[paragraphs.length - 1].push(item.text);
    }
  }

  const sections: string[] = [];
  if (cleanTitle) {
    sections.push(`# ${cleanTitle}`);
  }
  for (const para of paragraphs) {
    sections.push(para.join('  \n'));
  }

  if (sections.length === 0) return '';
  return sections.join('\n\n') + '\n';
}

/**
 * Generates all 15 organized subtitle/timing files with offset applied.
 */
export function buildAllSubtitleExports(
  result: AlignedResult,
  stemRaw: string,
  settings: KaraokeExportSettings,
  language: string,
  audioFilename?: string,
): SubtitleExportFile[] {
  const stem = sanitizeStem(stemRaw);
  const effectiveLines = applyTimingOffsetToLines(
    result.lines,
    settings.offsetMs,
    result.stats.audioDuration,
  );
  const sourceAudioName = audioFilename || `${stem}.wav`;

  return [
    // YouTube category
    {
      id: 'youtube_srv3',
      filename: `${stem}_YouTube.srv3`,
      label: 'YouTube Word-Timed XML',
      description: 'صيغة YouTube الرسمية بتوقيت كل كلمة وصندوق داكن شفاف (SRV3)',
      category: 'youtube',
      mimeType: 'application/xml; charset=utf-8',
      extension: '.srv3',
      content: exportYouTubeSrv3(effectiveLines),
    },
    {
      id: 'youtube_rollup_109_ass',
      filename: `${stem}_Style_109_YouTube_RollUp.ass`,
      label: 'Style 109 — YouTube 2-Line Roll-Up',
      description: 'صندوق يوتيوب سطرين متدحرج (BorderStyle 3 · 1080p) بتوقيت كل كلمة',
      category: 'youtube',
      mimeType: 'text/plain; charset=utf-8',
      extension: '.ass',
      content: exportYouTubeRollUp109Ass(effectiveLines, settings.fontName),
    },
    {
      id: 'youtube_vtt',
      filename: `${stem}_YouTube_WordTimed.vtt`,
      label: 'YouTube Word-Timed VTT',
      description: 'WebVTT بكلمات متزامنة داخلية لليوتيوب والويب',
      category: 'youtube',
      mimeType: 'text/vtt; charset=utf-8',
      extension: '.vtt',
      content: exportYouTubeWordTimedVtt(effectiveLines),
    },
    {
      id: 'standard_srt',
      filename: `${stem}.srt`,
      label: 'Standard SRT',
      description: 'لليوتيوب و Premiere و CapCut و DaVinci و VLC',
      category: 'youtube',
      mimeType: 'application/x-subrip; charset=utf-8',
      extension: '.srt',
      content: exportStandardSrt(effectiveLines),
    },

    // Karaoke Word-by-Word category
    {
      id: 'win_retro_ass',
      filename: `${stem}_Style_134_Win_Retro_Word_Timed.ass`,
      label: 'Style 134 — Win Retro Word-Timed',
      description: 'طبقة واحدة نظيفة WinRetroClean متوافقة 100% مع ASS Studio / Colab',
      category: 'karaoke',
      mimeType: 'text/plain; charset=utf-8',
      extension: '.ass',
      content: exportWinRetroWordTimedAss(effectiveLines),
    },
    {
      id: 'karaoke_ass',
      filename: `${stem}_Style_Classic_kf_Karaoke.ass`,
      label: 'Classic \\kf Karaoke ASS',
      description: `مسح كاريوكي كلاسيكي بوسوم \\${settings.tagStyle} وخطك وألوانك المخصصة`,
      category: 'karaoke',
      mimeType: 'text/plain; charset=utf-8',
      extension: '.ass',
      content: exportKaraokeAss(effectiveLines, settings, stem),
    },
    {
      id: 'karaoke_lrc',
      filename: `${stem}_karaoke.lrc`,
      label: 'Enhanced Karaoke LRC',
      description: 'كلمات متزامنة كلمة بكلمة لمشغلات الموسيقى الحديثة',
      category: 'karaoke',
      mimeType: 'text/plain; charset=utf-8',
      extension: '.lrc',
      content: exportKaraokeLrc(effectiveLines),
    },
    {
      id: 'word_srt',
      filename: `${stem}_word_by_word.srt`,
      label: 'Word-by-Word SRT',
      description: 'بطاقة SRT مستقلة لكل كلمة للتحريك السريع في المونتاج',
      category: 'karaoke',
      mimeType: 'application/x-subrip; charset=utf-8',
      extension: '.srt',
      content: exportWordByWordSrt(effectiveLines),
    },

    // Standard & Timing Data category
    {
      id: 'standard_vtt',
      filename: `${stem}.vtt`,
      label: 'Standard WebVTT',
      description: 'ملف WebVTT نظيف على مستوى السطر لمشغلات HTML5',
      category: 'standard',
      mimeType: 'text/vtt; charset=utf-8',
      extension: '.vtt',
      content: exportStandardVtt(effectiveLines),
    },
    {
      id: 'standard_lrc',
      filename: `${stem}.lrc`,
      label: 'Standard LRC',
      description: 'ملف LRC قياسي على مستوى السطر متوافق مع NL Music',
      category: 'standard',
      mimeType: 'text/plain; charset=utf-8',
      extension: '.lrc',
      content: exportStandardLrc(effectiveLines),
    },
    {
      id: 'timed_words_json',
      filename: `${stem}.timed_words.json`,
      label: 'Timed Words JSON (v1)',
      description: 'مخطط ASS_Studio_Timed_Words_v1 المتوافق 100% مع Colab',
      category: 'standard',
      mimeType: 'application/json; charset=utf-8',
      extension: '.json',
      content: exportTimedWordsJson(result, effectiveLines, sourceAudioName, language),
    },
    {
      id: 'win_retro_json',
      filename: `${stem}_win_retro_word_timed.json`,
      label: 'Win Retro 134 JSON',
      description: 'مخطط ASS_Studio_Win_Retro_Word_Timed_134 مع اتجاه RTL/LTR',
      category: 'standard',
      mimeType: 'application/json; charset=utf-8',
      extension: '.json',
      content: exportWinRetroWordTimedJson(result, effectiveLines, sourceAudioName),
    },
    {
      id: 'aligned_txt',
      filename: `${stem}_aligned.txt`,
      label: 'Timestamped Transcript',
      description: 'نص عادي مؤقت [mm:ss.xx] للنسخ والأرشفة السريعة',
      category: 'standard',
      mimeType: 'text/plain; charset=utf-8',
      extension: '.txt',
      content: exportAlignedTxt(effectiveLines),
    },
    {
      id: 'clean_txt',
      filename: `${stem}_clean.txt`,
      label: 'Clean Plain Text',
      description: 'نص نظيف بالكامل بدون أي توقيت أو رموز زمنية جاهز للقراءة والنسخ',
      category: 'standard',
      mimeType: 'text/plain; charset=utf-8',
      extension: '.txt',
      content: exportCleanTxt(effectiveLines),
    },
    {
      id: 'clean_md',
      filename: `${stem}_clean.md`,
      label: 'Clean Markdown',
      description: 'ملف Markdown منسّق بدون توقيت جاهز للنشر والملاحظات والأرشفة',
      category: 'standard',
      mimeType: 'text/markdown; charset=utf-8',
      extension: '.md',
      content: exportCleanMarkdown(effectiveLines, stem),
    },
  ];
}

/**
 * Packages all exported files into `<stem>_subtitles_bundle.zip` in-browser.
 */
export function buildSubtitlesZipBlob(files: SubtitleExportFile[]): Blob {
  return buildZipBlob(
    files.map((f) => ({
      filename: f.filename,
      content: f.content,
    })),
  );
}
