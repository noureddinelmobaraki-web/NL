import { describe, expect, it } from 'vitest';
import {
  applyAutoInlineBreathTags,
  buildWavBlobFromPcm,
  chunkTtsScript,
  encodeWavBlobToMp3Blob,
  parseWavPcm,
  stitchWavBlobs,
  stripInlineAcousticTags,
} from '../ttsAudioUtils';
import { canDirectUploadAudioFile, encodeMonoMp3Blob } from '../../sub/audioChunker';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import { ROOTS } from '../../../components/launcher/graph.config';
import { LAUNCHER } from '../../../components/launcher/launcher.config';
import { buildNotchDestinations } from '../../../components/notch/notch.constants';
import { OFFICIAL_TTS_VOICES, TTS_STYLE_PRESETS, TTS_TEST_SCRIPTS } from '../ttsConstants';

function makeSinePcm16(sampleRate: number, durationSec: number): Uint8Array {
  const numSamples = Math.round(sampleRate * durationSec);
  const out = new Uint8Array(numSamples * 2);
  const view = new DataView(out.buffer);
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 12000);
    view.setInt16(i * 2, sample, true);
  }
  return out;
}

describe('Txt to Audio Studio — Audio Utils, MP3 Encoding, Routing & Launcher', () => {
  it('includes all 31 studio voices (including Gulf Arabic Special), 7 general-purpose style presets, and 5 multilingual test scripts', () => {
    expect(OFFICIAL_TTS_VOICES).toHaveLength(31);
    const gulfVoice = OFFICIAL_TTS_VOICES.find((v) => v.name === 'gulf_arabic_special');
    expect(gulfVoice?.displayLabel).toBe('صوت عربي خليجي خاص');
    expect(TTS_STYLE_PRESETS).toHaveLength(7);
    expect(TTS_STYLE_PRESETS.map((p) => p.label)).toEqual([
      'مذيع راديو كلاسيكي',
      'شخص متحمس وحيوي',
      'مذيع أخبار رسمي',
      'بودكاست عفوي',
      'راوي وثائقي سينمائي',
      'همس درامي غامض',
      'غناء لحني (XD)',
    ]);
    const xdPreset = TTS_STYLE_PRESETS.find((p) => p.id === 'xd');
    expect(xdPreset).toBeDefined();
    expect(xdPreset?.stylePrompt).toContain('Pure melodic singing, never rapping or speaking');

    expect(TTS_TEST_SCRIPTS).toHaveLength(5);
    expect(TTS_TEST_SCRIPTS.map((s) => s.label)).toEqual([
      'العربية (مشكّلة)',
      'الدارجة المغربية',
      'العامية المصرية',
      'English',
      'Français',
    ]);
  });

  it('strips inline acoustic tags cleanly for Sub handoff and auto-weaves breath/pause cues', () => {
    const raw = 'السطر الأول <short pause> هنا\n<breath> السطر الثاني <sigh>';
    expect(stripInlineAcousticTags(raw)).toBe('السطر الأول هنا\nالسطر الثاني');

    const woven = applyAutoInlineBreathTags('السطر الأول\nالسطر الثاني\nالسطر الثالث');
    const lines = woven.split('\n');
    expect(lines[0]).toBe('السطر الأول');
    expect(lines[1]).toMatch(/^<short pause>/);
    expect(lines[2]).toMatch(/^<breath>/);
  });

  it('chunks long scripts without splitting inside inline <...> acoustic tags', () => {
    const unit = 'سلام يا عالم <short pause> هذه جملة اختبار طويلة نسبياً.\n';
    const longScript = unit.repeat(20);
    const chunks = chunkTtsScript(longScript, 180);
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(200);
      // Verify balanced `<` and `>` counts (never severed an acoustic tag)
      const opens = (chunk.match(/</g) || []).length;
      const closes = (chunk.match(/>/g) || []).length;
      expect(opens).toBe(closes);
    }
  });

  it('losslessly stitches multiple WAV blobs, encodes 128kbps MP3 in-browser, and validates direct upload pass-through', async () => {
    const pcmA = makeSinePcm16(24000, 0.25);
    const pcmB = makeSinePcm16(24000, 0.25);
    const wavA = buildWavBlobFromPcm([pcmA], 24000, 1, 16);
    const wavB = buildWavBlobFromPcm([pcmB], 24000, 1, 16);

    const stitched = await stitchWavBlobs([wavA, wavB]);
    expect(stitched.type).toBe('audio/wav');
    const parsed = parseWavPcm(await stitched.arrayBuffer());
    expect(parsed.sampleRate).toBe(24000);
    expect(parsed.channels).toBe(1);
    expect(parsed.pcmBytes.byteLength).toBeGreaterThan(pcmA.byteLength + pcmB.byteLength);

    const mp3FromWav = await encodeWavBlobToMp3Blob(stitched, 128);
    expect(mp3FromWav.type).toBe('audio/mpeg');
    expect(mp3FromWav.size).toBeGreaterThan(1000);

    const floatSamples = new Float32Array(16000 * 0.4);
    for (let i = 0; i < floatSamples.length; i++) {
      floatSamples[i] = Math.sin((2 * Math.PI * 330 * i) / 16000) * 0.4;
    }
    const subChunkMp3 = encodeMonoMp3Blob(floatSamples, 16000, 128);
    expect(subChunkMp3.type).toBe('audio/mpeg');
    expect(subChunkMp3.size).toBeGreaterThan(1000);
    expect(subChunkMp3.size).toBeLessThan(floatSamples.length * 2);

    const smallMp3 = new File([new Uint8Array(1024)], 'song.mp3', { type: 'audio/mpeg' });
    const smallWav = new File([new Uint8Array(1024)], 'song.wav', { type: 'audio/wav' });
    expect(canDirectUploadAudioFile(smallMp3, 'fast')).toBe(true);
    expect(canDirectUploadAudioFile(smallMp3, 'accurate')).toBe(true);
    expect(canDirectUploadAudioFile(smallMp3, 'alt')).toBe(false);
    expect(canDirectUploadAudioFile(smallWav, 'fast')).toBe(false);
  });

  it('routes /NL/txt-to-audio and legacy query params cleanly alongside /NL/sub', () => {
    const ttsUrl = buildNlUrl({ page: 'txtToAudio' });
    const subUrl = buildNlUrl({ page: 'sub' });
    expect(ttsUrl).toMatch(/\/txt-to-audio$/);
    expect(subUrl).toMatch(/\/sub$/);

    expect(parseNlLocation({ pathname: ttsUrl, search: '', hash: '' }).page).toBe('txtToAudio');
    expect(parseNlLocation({ pathname: subUrl, search: '', hash: '' }).page).toBe('sub');
    expect(parseNlLocation({ pathname: '/', search: '?view=tts', hash: '' }).page).toBe('txtToAudio');
    expect(parseNlLocation({ pathname: '/', search: '?view=txt-to-audio', hash: '' }).page).toBe('txtToAudio');
    expect(parseNlLocation({ pathname: '/', search: '?view=txttoaudio', hash: '' }).page).toBe('txtToAudio');
  });

  it('registers Sub, Txt to Audio, BG RE, and AI Images in Launcher Tools and Dynamic Island', () => {
    const entGraph = ROOTS.find((r) => r.id === 'ent');
    const toolsGraph = entGraph?.children?.find((b) => b.id === 'tools');
    expect(toolsGraph?.children?.map((c) => c.id)).toEqual([
      'sub',
      'txt-to-audio',
      'bg-re',
      'ai-images',
    ]);

    const entConfig = LAUNCHER.find((c) => c.id === 'ent');
    const toolsConfig =
      entConfig && entConfig.kind === 'two-level'
        ? entConfig.branches.find((b) => b.id === 'tools')
        : undefined;
    expect(toolsConfig?.items.map((i) => i.id)).toEqual([
      'sub',
      'txt-to-audio',
      'bg-re',
      'ai-images',
    ]);

    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'txtToAudio',
      goHome: noop,
      goto: () => noop,
      isGamesOpen: false,
      openGames: noop,
      closeGames: noop,
      isMoviesOpen: false,
      openMovies: noop,
      closeMovies: noop,
      isTvOpen: false,
      openTv: noop,
      closeTv: noop,
      isRetroOpen: false,
      openRetro: noop,
      closeRetro: noop,
      isXpOpen: false,
      openXp: noop,
      closeXp: noop,
      isMusicOpen: false,
      openMusic: noop,
      closeMusic: noop,
      isAccountsOpen: false,
      openAccounts: noop,
      closeAccounts: noop,
      isLiquidGlassOpen: false,
      liquidGlassMode: 'orbs',
      openLiquidGlass: noop,
      closeLiquidGlass: noop,
      isSubOpen: false,
      openSub: noop,
      closeSub: noop,
      isTxtToAudioOpen: true,
      openTxtToAudio: noop,
      closeTxtToAudio: noop,
    });
    const subDest = dests.find((d) => d.id === 'sub');
    const ttsDest = dests.find((d) => d.id === 'txt-to-audio');
    expect(subDest?.href).toMatch(/\/sub$/);
    expect(ttsDest?.href).toMatch(/\/txt-to-audio$/);
    expect(ttsDest?.isActive).toBe(true);
  });
});
