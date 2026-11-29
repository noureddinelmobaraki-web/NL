import { describe, expect, it } from 'vitest';
import {
  alignLinesWithWhisperWords,
  cleanLyricsInput,
  dpMatchWords,
  enforceNoOverlap,
  getWordScript,
  healForcedWords,
  normalizeAnyWordForMatch,
  normalizeArWordForMatch,
  transliterateArLatPhonetic,
  wordSimilarityScore,
} from '../alignmentEngine';
import type { WhisperWord } from '../types';

describe('Sub Studio — Bilingual Forced-Alignment Engine', () => {
  it('detects Arabic, Latin, and numeric/symbol scripts accurately', () => {
    expect(getWordScript('مَرْحَباً')).toBe('ar');
    expect(getWordScript('Casablanca')).toBe('en');
    expect(getWordScript('2026!')).toBe('other');
  });

  it('normalizes Arabic diacritics, tatweel, Alef, Teh Marbuta, Alef Maksura, and Hamza', () => {
    expect(normalizeArWordForMatch('أَحْمَدُ')).toBe('احمد');
    expect(normalizeArWordForMatch('مَدِينَةٌ')).toBe('مدينه');
    expect(normalizeArWordForMatch('عَلَىٰ')).toBe('علي');
    expect(normalizeArWordForMatch('مُؤْمِنـون')).toBe('مءمنون');
    expect(normalizeAnyWordForMatch('\u200Fإِبْرَاهِيم')).toBe('ابراهيم');
    expect(normalizeAnyWordForMatch('Café!')).toBe('cafe');
  });

  it('bridges Arabic <-> Latin phonetics for bilingual code-switching', () => {
    expect(transliterateArLatPhonetic('كازابلانكا')).toBe('kazablanka');
    expect(transliterateArLatPhonetic('ميكروفون')).toBe('mykrwfwn');

    const crossScore = wordSimilarityScore('كازابلانكا', 'casablanca', true);
    expect(crossScore).toBeGreaterThanOrEqual(0.65);

    const blockedScore = wordSimilarityScore('كازابلانكا', 'casablanca', false);
    expect(blockedScore).toBe(0);
  });

  it('cleans raw .txt, .lrc, and .srt lyrics inputs cleanly', () => {
    const lrcSample = `
[ti:Test Track]
[00:01.20] سلام يا دنيا
[00:04.50] <00:04.50>Hello <00:05.00>world
`;
    expect(cleanLyricsInput(lrcSample)).toEqual(['سلام يا دنيا', 'Hello world']);

    const srtSample = `1
00:00:01,000 --> 00:00:03,000
السطر الأول

2
00:00:03,500 --> 00:00:05,500
Second line
`;
    expect(cleanLyricsInput(srtSample)).toEqual(['السطر الأول', 'Second line']);
  });

  it('performs banded Needleman-Wunsch DP alignment and proportional gap interpolation with zero overlap', () => {
    const refLyrics = `أهلاً بكم في كازابلانكا
We keep the rhythm alive tonight`;

    const whisperWords: WhisperWord[] = [
      { word: 'اهلا', start: 0.4, end: 0.85, probability: 0.95 },
      // "بكم" intentionally missed by ASR to test proportional interpolation
      { word: 'في', start: 1.35, end: 1.6, probability: 0.92 },
      { word: 'Casablanca', start: 1.65, end: 2.35, probability: 0.91 },
      { word: 'We', start: 3.0, end: 3.25, probability: 0.98 },
      { word: 'keep', start: 3.28, end: 3.6, probability: 0.97 },
      { word: 'the', start: 3.62, end: 3.8, probability: 0.96 },
      { word: 'rhythm', start: 3.85, end: 4.3, probability: 0.94 },
      { word: 'alive', start: 4.35, end: 4.8, probability: 0.95 },
      { word: 'tonight', start: 4.85, end: 5.4, probability: 0.97 },
    ];

    const dpMap = dpMatchWords(
      ['أهلاً', 'بكم', 'في', 'كازابلانكا'],
      ['اهلا', 'في', 'Casablanca'],
      0.45,
      true,
    );
    expect(dpMap[0]).toBe(0);
    expect(dpMap[1]).toBeNull();
    expect(dpMap[2]).toBe(1);
    expect(dpMap[3]).toBe(2);

    const aligned = alignLinesWithWhisperWords({
      lyricsText: refLyrics,
      whisperWords,
      audioDuration: 6.0,
      provider: 'groq',
    });

    expect(aligned.lines).toHaveLength(2);
    expect(aligned.stats.totalWords).toBe(10);
    expect(aligned.stats.matchedWords).toBeGreaterThanOrEqual(8);
    expect(aligned.stats.interpolatedWords).toBeGreaterThanOrEqual(1);
    expect(aligned.stats.matchRatePct).toBeGreaterThanOrEqual(80);

    // Check monotonic words & interpolated word sits strictly inside [left.end, right.start]
    const line0 = aligned.lines[0];
    expect(line0.words[1].matched).toBe(false);
    expect(line0.words[1].start).toBeGreaterThanOrEqual(line0.words[0].end);
    expect(line0.words[1].end).toBeLessThanOrEqual(line0.words[2].start);

    // Check strict zero overlap between consecutive lines and child clamping
    for (let i = 0; i < aligned.lines.length; i++) {
      const l = aligned.lines[i];
      expect(l.end).toBeGreaterThan(l.start);
      if (i > 0) {
        expect(l.start).toBeGreaterThanOrEqual(aligned.lines[i - 1].end + 0.019);
      }
      for (let k = 0; k < l.words.length; k++) {
        const w = l.words[k];
        expect(w.start).toBeGreaterThanOrEqual(l.start);
        expect(w.end).toBeLessThanOrEqual(l.end);
        if (k > 0) {
          expect(w.start).toBeGreaterThanOrEqual(l.words[k - 1].end);
        }
      }
    }
  });

  it('heals out-of-order / overlapping timestamps and clamps within audio duration', () => {
    const brokenWords = healForcedWords(
      [
        { word: 'one', start: 2.0, end: 2.5, confidence: 0.9, matched: true, line_idx: 0, word_idx: 0 },
        { word: 'two', start: 1.5, end: 1.6, confidence: 0.9, matched: true, line_idx: 0, word_idx: 1 },
        { word: 'three', start: 4.9, end: 6.5, confidence: 0.9, matched: true, line_idx: 0, word_idx: 2 },
      ],
      5.0,
    );

    expect(brokenWords[0].start).toBeLessThanOrEqual(brokenWords[0].end);
    expect(brokenWords[1].start).toBeGreaterThanOrEqual(brokenWords[0].end);
    expect(brokenWords[2].end).toBeLessThanOrEqual(5.0);

    const noOverlap = enforceNoOverlap(
      [
        { line_idx: 0, text: 'a', start: 0.0, end: 2.0, words: [brokenWords[0]] },
        { line_idx: 1, text: 'b', start: 1.5, end: 3.0, words: [brokenWords[1]] },
      ],
      0.02,
      0.3,
      5.0,
    );
    expect(noOverlap[1].start).toBeGreaterThanOrEqual(noOverlap[0].end + 0.02);
  });

  it('supports Auto-Transcribe mode when lyrics are empty', () => {
    const words: WhisperWord[] = [
      { word: 'مرحبا', start: 0.1, end: 0.5, probability: 0.95 },
      { word: 'بالجميع', start: 0.55, end: 1.1, probability: 0.94 },
      { word: 'Welcome', start: 2.5, end: 3.0, probability: 0.97 },
      { word: 'home', start: 3.05, end: 3.5, probability: 0.96 },
    ];

    const res = alignLinesWithWhisperWords({
      lyricsText: '',
      whisperWords: words,
      audioDuration: 4.0,
      provider: 'workers_ai',
    });

    expect(res.lines).toHaveLength(2);
    expect(res.lines[0].text).toBe('مرحبا بالجميع');
    expect(res.lines[1].text).toBe('Welcome home');
    expect(res.stats.matchRatePct).toBe(100);
    expect(res.stats.provider).toBe('workers_ai');
  });

  it('supports Bypass Audio Compression (<= 24 MB raw upload and <= 23 MB lossless WAV chunking) & local cache persistence', async () => {
    const {
      BYPASS_DIRECT_UPLOAD_MAX_BYTES,
      BYPASS_WAV_CHUNK_MAX_BYTES,
      canDirectUploadAudioFile,
      planLosslessWavChunkMaxSec,
    } = await import('../audioChunker');
    const {
      clearAllSubLocalCache,
      loadSubDraft,
      saveSubDraft,
    } = await import('../subLocalCache');
    const { DEFAULT_KARAOKE_SETTINGS } = await import('../types');

    // When bypassCompression is false, WAV files or 20 MB files do NOT direct-upload
    const wav20Mb = { name: 'master.wav', type: 'audio/wav', size: 20 * 1024 * 1024 };
    expect(canDirectUploadAudioFile(wav20Mb, 'fast', true, false)).toBe(false);

    // When bypassCompression is true, ANY file <= 24 MB (including WAV) direct-uploads as-is
    expect(canDirectUploadAudioFile(wav20Mb, 'fast', true, true)).toBe(true);
    const exact24Mb = { name: 'master.flac', type: 'audio/flac', size: BYPASS_DIRECT_UPLOAD_MAX_BYTES };
    expect(canDirectUploadAudioFile(exact24Mb, 'accurate', true, true)).toBe(true);

    // Files > 24 MB require lossless WAV chunking
    const over24Mb = { name: 'long_master.wav', type: 'audio/wav', size: BYPASS_DIRECT_UPLOAD_MAX_BYTES + 1024 };
    expect(canDirectUploadAudioFile(over24Mb, 'fast', true, true)).toBe(false);

    // Verify lossless 16-bit WAV chunk duration calculation keeps chunks strictly <= 23 MB
    const maxSec44k = planLosslessWavChunkMaxSec(44100, BYPASS_WAV_CHUNK_MAX_BYTES);
    const maxPossibleBytes = 44 + (maxSec44k + 4) * 44100 * 2;
    expect(maxPossibleBytes).toBeLessThanOrEqual(BYPASS_WAV_CHUNK_MAX_BYTES);

    // Verify subLocalCache persists bypassCompression boolean preference
    clearAllSubLocalCache();
    expect(loadSubDraft()).toBeNull();
    saveSubDraft({
      lyrics: 'تجربة',
      mode: 'align',
      language: 'ar',
      tier: 'accurate',
      bypassCompression: true,
      settings: DEFAULT_KARAOKE_SETTINGS,
      stem: 'test_track',
      lastResult: null,
    });
    const loaded = loadSubDraft();
    expect(loaded?.bypassCompression).toBe(true);
    clearAllSubLocalCache();
  });
});
