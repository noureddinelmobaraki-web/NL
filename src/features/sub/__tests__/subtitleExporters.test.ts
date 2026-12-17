import { describe, expect, it } from 'vitest';
import {
  buildAllSubtitleExports,
  exportCleanMarkdown,
  exportCleanTxt,
  exportKaraokeAss,
  exportKaraokeLrc,
  exportStandardSrt,
  exportStandardVtt,
  exportTimedWordsJson,
  exportWinRetroWordTimedAss,
  exportWinRetroWordTimedJson,
  exportYouTubeRollUp109Ass,
  exportYouTubeSrv3,
  exportYouTubeWordTimedVtt,
} from '../subtitleExporters';
import { buildZipUint8Array } from '../zipBuilder';
import { DEFAULT_KARAOKE_SETTINGS, type AlignedResult } from '../types';

const SAMPLE_RESULT: AlignedResult = {
  lines: [
    {
      line_idx: 0,
      text: 'سلام يا عالم',
      start: 0.5,
      end: 2.4,
      words: [
        { word: 'سلام', start: 0.5, end: 1.0, confidence: 0.95, matched: true, line_idx: 0, word_idx: 0 },
        { word: 'يا', start: 1.05, end: 1.35, confidence: 0.92, matched: true, line_idx: 0, word_idx: 1 },
        { word: 'عالم', start: 1.4, end: 2.4, confidence: 0.96, matched: true, line_idx: 0, word_idx: 2 },
      ],
    },
    {
      line_idx: 1,
      text: 'Hello & <World>',
      start: 2.6,
      end: 4.2,
      words: [
        { word: 'Hello', start: 2.6, end: 3.1, confidence: 0.98, matched: true, line_idx: 1, word_idx: 0 },
        { word: '&', start: 3.15, end: 3.35, confidence: 0.9, matched: true, line_idx: 1, word_idx: 1 },
        { word: '<World>', start: 3.4, end: 4.2, confidence: 0.97, matched: true, line_idx: 1, word_idx: 2 },
      ],
    },
  ],
  stats: {
    totalLines: 2,
    totalWords: 6,
    matchedWords: 6,
    interpolatedWords: 0,
    matchRatePct: 100,
    audioDuration: 5.0,
    provider: 'groq',
  },
};

describe('Sub Studio — Subtitle Exporters & PKZIP Builder', () => {
  it('generates valid Classic Karaoke ASS (\\kf), Style 134 WinRetroClean ASS, and Style 109 YouTube Roll-Up ASS', () => {
    const karaokeAss = exportKaraokeAss(SAMPLE_RESULT.lines, DEFAULT_KARAOKE_SETTINGS, 'Test');
    expect(karaokeAss).toContain('ScriptType: v4.00+');
    expect(karaokeAss).toContain('PlayResX: 1920');
    expect(karaokeAss).toContain('PlayResY: 1080');
    expect(karaokeAss).toContain('{\\kf50}سلام');
    expect(karaokeAss).toContain('Style: Karaoke,Cairo,64');

    const retroAss = exportWinRetroWordTimedAss(SAMPLE_RESULT.lines);
    expect(retroAss).toContain('Title: ASS_Studio_Win_Retro_Word_Timed_134');
    expect(retroAss).toContain('Style: WinRetroClean,Cairo,62');
    expect(retroAss).toContain('Dialogue: 0,0:00:00.50,0:00:02.40,WinRetroClean,,0,0,0,,{\\k50}سلام');
    expect(retroAss).not.toContain('\\move(');
    expect(retroAss).not.toContain('\\pos(');
    expect(retroAss).not.toContain('\\c&H');

    const rollupAss = exportYouTubeRollUp109Ass(SAMPLE_RESULT.lines, 'Cairo');
    expect(rollupAss).toContain('Title: ASS_Studio_YouTube_RollUp_109');
    expect(rollupAss).toContain('PlayResX: 1920');
    expect(rollupAss).toContain('PlayResY: 1080');
    expect(rollupAss).toContain('&H40080808');
    expect(rollupAss).toContain(',3,14,0,2,80,80,54,1');
    // Second line stacks previous line above via \N
    expect(rollupAss).toContain('سلام يا عالم\\N{\\r}');
  });

  it('generates valid XML-escaped YouTube SRV3 with styled pen and Word-Timed VTT', () => {
    const srv3 = exportYouTubeSrv3(SAMPLE_RESULT.lines);
    expect(srv3).toContain('<?xml version="1.0" encoding="utf-8"?>');
    expect(srv3).toContain('<timedtext format="3">');
    expect(srv3).toContain('<pen id="1" fc="#FFFFFF" fo="254" bc="#080808" bo="191" />');
    expect(srv3).toContain('<ws id="1" ju="2" />');
    expect(srv3).toContain('<wp id="1" ap="7" ah="50" av="95" />');
    expect(srv3).toContain('<p t="500" d="1900" wp="1" ws="1">');
    expect(srv3).toContain('<s t="0" p="1">سلام</s>');
    expect(srv3).toContain('&amp;');
    expect(srv3).toContain('&lt;World&gt;');

    const ytVtt = exportYouTubeWordTimedVtt(SAMPLE_RESULT.lines);
    expect(ytVtt).toContain('WEBVTT');
    expect(ytVtt).toContain('<00:00:00.500><c>سلام</c>');
  });

  it('generates clean SRT, VTT, and enhanced Karaoke LRC', () => {
    const srt = exportStandardSrt(SAMPLE_RESULT.lines);
    expect(srt).toContain('1\n00:00:00,500 --> 00:00:02,400\nسلام يا عالم');

    const vtt = exportStandardVtt(SAMPLE_RESULT.lines);
    expect(vtt).toContain('WEBVTT');
    expect(vtt).toContain('00:00:00.500 --> 00:00:02.400\nسلام يا عالم');

    const kLrc = exportKaraokeLrc(SAMPLE_RESULT.lines);
    expect(kLrc).toContain('[00:00.50] <00:00.50>سلام <00:01.05>يا <00:01.40>عالم');
  });

  it('generates exact ASS_Studio_Timed_Words_v1 and Win_Retro_134 JSON schemas', () => {
    const timedJson = JSON.parse(
      exportTimedWordsJson(SAMPLE_RESULT, SAMPLE_RESULT.lines, 'demo.wav', 'auto'),
    );
    expect(timedJson.version).toBe('ASS_Studio_Timed_Words_v1');
    expect(timedJson.audio).toEqual({ file: 'demo.wav', duration: 5.0 });
    expect(timedJson.stats).toEqual({ total_lines: 2, total_words: 6 });
    expect(timedJson.lines[0].words[0]).toMatchObject({
      word: 'سلام',
      start: 0.5,
      end: 1.0,
      line_idx: 0,
      word_idx: 0,
    });

    const retroJson = JSON.parse(
      exportWinRetroWordTimedJson(SAMPLE_RESULT, SAMPLE_RESULT.lines, 'demo.wav'),
    );
    expect(retroJson.schema).toBe('ASS_Studio_Win_Retro_Word_Timed_134');
    expect(retroJson.direction).toBe('rtl');
    expect(retroJson.lines).toHaveLength(2);
  });

  it('builds all 15 files with exact filenames and packages a valid PKZIP archive with UTF-8 Arabic filename support', () => {
    const files = buildAllSubtitleExports(
      SAMPLE_RESULT,
      'أغنية_تجريبية',
      DEFAULT_KARAOKE_SETTINGS,
      'auto',
      'أغنية_تجريبية.mp3',
    );
    expect(files).toHaveLength(15);

    const names = files.map((f) => f.filename);
    expect(names).toContain('أغنية_تجريبية_Style_134_Win_Retro_Word_Timed.ass');
    expect(names).toContain('أغنية_تجريبية_Style_109_YouTube_RollUp.ass');
    expect(names).toContain('أغنية_تجريبية_Style_Classic_kf_Karaoke.ass');
    expect(names).toContain('أغنية_تجريبية_YouTube.srv3');
    expect(names).toContain('أغنية_تجريبية_win_retro_word_timed.json');
    expect(names).toContain('أغنية_تجريبية_clean.txt');
    expect(names).toContain('أغنية_تجريبية_clean.md');

    const zipBytes = buildZipUint8Array(
      files.map((f) => ({ filename: f.filename, content: f.content })),
    );

    // Local File Header signature: PK\x03\x04
    expect(zipBytes[0]).toBe(0x50);
    expect(zipBytes[1]).toBe(0x4b);
    expect(zipBytes[2]).toBe(0x03);
    expect(zipBytes[3]).toBe(0x04);

    // General Purpose Bit Flag at offset 6 must include 0x0800 (UTF-8 filename encoding)
    const view = new DataView(zipBytes.buffer);
    const gpbf = view.getUint16(6, true);
    expect(gpbf & 0x0800).toBe(0x0800);

    // Verify UTF-8 encoded Arabic filenames are embedded in the archive bytes
    const decodedStr = new TextDecoder('utf-8', { fatal: false }).decode(zipBytes);
    expect(decodedStr).toContain('أغنية_تجريبية_YouTube.srv3');
    expect(decodedStr).toContain('أغنية_تجريبية_Style_134_Win_Retro_Word_Timed.ass');
    expect(decodedStr).toContain('أغنية_تجريبية_Style_109_YouTube_RollUp.ass');
    expect(decodedStr).toContain('أغنية_تجريبية_clean.txt');
    expect(decodedStr).toContain('أغنية_تجريبية_clean.md');

    // End of Central Directory signature: PK\x05\x06 at zipBytes.length - 22
    const eocdOffset = zipBytes.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(15);
  });

  it('strips timestamps, cue ranges, ASS overrides, and VTT/HTML tags in exportCleanTxt and exportCleanMarkdown', () => {
    const noisyLines = [
      {
        line_idx: 0,
        text: '[00:01.20] <00:01.20>{\\kf50}<c>سلام</c> يا عالم',
        start: 1.2,
        end: 3.0,
        words: [],
      },
      {
        line_idx: 1,
        text: '00:00:01,000 --> 00:00:02,000',
        start: 3.1,
        end: 3.5,
        words: [],
      },
      {
        line_idx: 2,
        text: 'Speaker 1 00:03.60: <c>word</c> in English',
        start: 3.6,
        end: 5.0,
        words: [],
      },
      {
        line_idx: 3,
        text: '[00:10.50] {\\kf40}مقطع جديد بعد توقف طويل',
        start: 10.5,
        end: 12.0,
        words: [],
      },
    ];

    const cleanTxt = exportCleanTxt(noisyLines);
    expect(cleanTxt).not.toContain('[00:01.20]');
    expect(cleanTxt).not.toContain('<00:01.20>');
    expect(cleanTxt).not.toContain('00:00:01,000 --> 00:00:02,000');
    expect(cleanTxt).not.toContain('{\\kf50}');
    expect(cleanTxt).not.toContain('<c>');
    expect(cleanTxt).toContain('سلام يا عالم');
    expect(cleanTxt).toContain('word in English');
    expect(cleanTxt).toContain('مقطع جديد بعد توقف طويل');
    expect(cleanTxt).toBe('سلام يا عالم\nword in English\n\nمقطع جديد بعد توقف طويل\n');

    const cleanMd = exportCleanMarkdown(noisyLines, 'أغنية_تجريبية');
    expect(cleanMd).toContain('# أغنية تجريبية');
    expect(cleanMd).not.toContain('[00:01.20]');
    expect(cleanMd).not.toContain('<00:01.20>');
    expect(cleanMd).not.toContain('00:00:01,000 --> 00:00:02,000');
    expect(cleanMd).not.toContain('{\\kf50}');
    expect(cleanMd).not.toContain('<c>');
    expect(cleanMd).toBe('# أغنية تجريبية\n\nسلام يا عالم  \nword in English\n\nمقطع جديد بعد توقف طويل\n');
  });
});
