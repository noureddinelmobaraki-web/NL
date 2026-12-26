import { afterEach, describe, expect, it, vi } from 'vitest';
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
import {
  EXTENDED_VOICE_ID_RE,
  OFFICIAL_TTS_VOICES,
  TTS_FAVORITE_VOICES_STORAGE_KEY,
  TTS_STYLE_PRESETS,
  TTS_TEST_SCRIPTS,
  featuredVoiceToCatalogEntry,
  loadFavoriteVoices,
  saveFavoriteVoices,
} from '../ttsConstants';
import {
  fetchExtendedVoiceCatalog,
  fetchVoicePreviewSampleBlob,
  synthesizeStudioTts,
} from '../ttsClient';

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

describe('Txt to Audio Studio — Extended Voice Library, Audio Utils, MP3 Encoding & Routing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.removeItem(TTS_FAVORITE_VOICES_STORAGE_KEY);
  });

  it('includes all 35 studio voices (including Gulf Arabic Special & 4 Neural Presets), 7 general-purpose style presets, and 5 multilingual test scripts', () => {
    expect(OFFICIAL_TTS_VOICES).toHaveLength(35);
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

  it('persists and reloads favorite voices in localStorage (nl_tts_favorite_voices_v1) and converts featured voices to catalog entries', () => {
    expect(loadFavoriteVoices()).toEqual([]);
    const sampleFav = featuredVoiceToCatalogEntry(OFFICIAL_TTS_VOICES[0]);
    expect(sampleFav.id).toBe(OFFICIAL_TTS_VOICES[0].name);

    const extendedFav = {
      id: 'ar-XA-Wavenet-B',
      name: 'راوٍ عربي فصيح — جهوري',
      languageCode: 'ar-XA',
      accent: 'العربية الفصحى',
      gender: 'male' as const,
      pitch: 'low' as const,
      description: 'صوت عربي فصيح عميق مناسب للوثائقيات والكتب الصوتية.',
      contexts: ['Audiobook', 'News'],
    };

    saveFavoriteVoices([sampleFav, extendedFav]);
    const reloaded = loadFavoriteVoices();
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0].id).toBe(sampleFav.id);
    expect(reloaded[1].id).toBe('ar-XA-Wavenet-B');
    expect(reloaded[1].languageCode).toBe('ar-XA');
  });

  it('queries GET /studio/tts/voices with filter parameters and parses normalized voices + nextPageToken', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockClear();
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          voices: [
            {
              id: 'ar-EG-Standard-A',
              name: 'متحدثة مصرية — دافئة',
              languageCode: 'ar-EG',
              accent: 'عربي مصري',
              gender: 'female',
              pitch: 'medium',
              description: 'صوت عربي مصري طبيعي وواضح للسرد والحوار.',
              contexts: ['Conversational', 'Audiobook'],
            },
          ],
          nextPageToken: 'page_2_token',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    const result = await fetchExtendedVoiceCatalog({
      languageCode: 'ar-EG',
      gender: 'female',
      pitch: 'medium',
      context: 'Conversational',
      search: 'مصرية',
      pageSize: 60,
      pageToken: 'page_1_token',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchSpy.mock.calls[0][0]);
    expect(calledUrl).toContain('/studio/tts/voices?');
    expect(calledUrl).toContain('language_code=ar-EG');
    expect(calledUrl).toContain('gender=female');
    expect(calledUrl).toContain('pitch=medium');
    expect(calledUrl).toContain('context=Conversational');
    expect(calledUrl).toContain('page_size=60');
    expect(calledUrl).toContain('page_token=page_1_token');

    expect(result.voices).toHaveLength(1);
    expect(result.voices[0].id).toBe('ar-EG-Standard-A');
    expect(result.nextPageToken).toBe('page_2_token');
  });

  it('accepts any valid Extended Voice Library ID in /studio/tts/sample and POST /studio/tts (Single & Multi-Speaker)', async () => {
    expect(EXTENDED_VOICE_ID_RE.test('Charon')).toBe(true);
    expect(EXTENDED_VOICE_ID_RE.test('ar-XA-Wavenet-B')).toBe(true);
    expect(EXTENDED_VOICE_ID_RE.test('en-US-Journey-D')).toBe(true);
    expect(EXTENDED_VOICE_ID_RE.test('voice_custom_123')).toBe(true);

    const sampleWav = buildWavBlobFromPcm([makeSinePcm16(24000, 0.1)], 24000, 1, 16);
    const sampleBuf = await sampleWav.arrayBuffer();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockClear();
    fetchSpy
      .mockResolvedValueOnce(
        new Response(sampleBuf, {
          status: 200,
          headers: { 'Content-Type': 'audio/wav' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(sampleBuf, {
          status: 200,
          headers: { 'Content-Type': 'audio/wav' },
        }),
      );

    const previewBlob = await fetchVoicePreviewSampleBlob('ar-XA-Wavenet-B', undefined, 'ar-XA');
    expect(previewBlob.size).toBeGreaterThan(44);
    expect(String(fetchSpy.mock.calls[0][0])).toContain(
      '/studio/tts/sample?voice=ar-XA-Wavenet-B&lang=ar-XA',
    );

    const synthRes = await synthesizeStudioTts({
      mode: 'single',
      model: 'gemini-3.8-flash-tts',
      voice: 'ar-XA-Wavenet-B',
      customVoiceId: '',
      stylePrompt: 'Warm documentary narrator',
      script: 'مرحباً بكم في المكتبة الصوتية الموسعة.',
      autoInsertTags: false,
      speakers: [],
      turns: [],
    });

    expect(synthRes.wavBlob.size).toBeGreaterThan(44);
    const bodySent = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body || '{}'));
    expect(bodySent.voice).toBe('ar-XA-Wavenet-B');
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
    const subChunkMp3 = await encodeMonoMp3Blob(floatSamples, 16000, 128);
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

  it('registers Sub, Txt to Audio, BG RE, AI Images, Chat, and Vid Edit in Launcher Tools and Dynamic Island', () => {
    const entGraph = ROOTS.find((r) => r.id === 'ent');
    const toolsGraph = entGraph?.children?.find((b) => b.id === 'tools');
    expect(toolsGraph?.children?.map((c) => c.id)).toEqual([
      'sub',
      'txt-to-audio',
      'bg-re',
      'ai-images',
      'chat',
      'vid-edit',
      'audio-edit',
      'design',
      'converter',
      'call',
      'ai-video',
      'voice-cloning',
      'ai-music',
      'ai-style-lab',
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
      'chat',
      'vid-edit',
      'audio-edit',
      'design',
      'converter',
      'call',
      'ai-video',
      'voice-cloning',
      'ai-music',
      'ai-style-lab',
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
