import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { sanitizePoemVersesForDisplay } from '../services/poetryApiClient';

interface WorkerPoetryHelpers {
  decodeHtmlEntitiesForTts: (raw: string) => string;
  extractWikisourcePoemText: (html: string, expectedTitle?: string, expectedPoet?: string) => string;
  buildGeminiTtsRequestPayload: (params: {
    model: string;
    transcript: string;
    voiceName: string;
    voiceStylePrompt: string;
  }) => Record<string, unknown>;
  extractAudioBytesFromGeminiResponse: (json: unknown) => Uint8Array | null;
  resolvePoemVoiceConfig: (params: {
    preset?: string;
    poetName?: string;
    eraName?: string;
    customStyle?: string;
  }) => { resolvedPreset: string; voiceName: string; voiceStylePrompt: string };
  formatArabicPoemForTts: (params: {
    title?: string;
    poetName?: string;
    rawBody: string;
    layout?: string;
    resolvedPreset?: string;
  }) => { transcript: string; truncated: boolean; verseCount: number };
  buildStudioTtsRequestPayload: (params: {
    model: string;
    mode: 'single' | 'multi';
    voice?: string;
    style?: string;
    text?: string;
    speakers?: Array<{ name: string; voice: string }>;
    turns?: Array<{ speaker: string; text: string }>;
  }) => Record<string, unknown>;
}

let worker: WorkerPoetryHelpers;

beforeAll(async () => {
  const workerFilePath = path.resolve(process.cwd(), 'cloudflare/worker.js');
  const rawSource = await readFile(workerFilePath, 'utf8');
  const runnableSource = rawSource.replace(
    /import\s*\{\s*connect\s*\}\s*from\s*["']cloudflare:sockets["'];?/,
    'const connect = () => { throw new Error("cloudflare:sockets stub"); };',
  );
  const dataUrl = `data:text/javascript;base64,${Buffer.from(runnableSource, 'utf8').toString('base64')}`;
  worker = (await import(/* @vite-ignore */ dataUrl)) as WorkerPoetryHelpers;
});

function makeValidWavBase64(payloadBytes = 1200): string {
  const totalLength = 44 + payloadBytes;
  const bytes = new Uint8Array(totalLength);
  bytes[0] = 0x52; // R
  bytes[1] = 0x49; // I
  bytes[2] = 0x46; // F
  bytes[3] = 0x46; // F
  bytes[8] = 0x57; // W
  bytes[9] = 0x41; // A
  bytes[10] = 0x56; // V
  bytes[11] = 0x45; // E
  for (let i = 44; i < totalLength; i += 1) {
    bytes[i] = i & 0xff;
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

describe('Cloudflare Worker — Arabic Poetry Hub Upgrades', () => {
  describe('decodeHtmlEntitiesForTts', () => {
    it('strips &#8203; / hex zero-width entities and decodes &#160; to a regular space', () => {
      const dirty = '&#8203;قِفَا&#x200b; نَبْكِ&#160;المؤلف&#160;امرؤ\u200B\uFEFF\u200F القيس&nbsp;&laquo;شعر&raquo;';
      const cleaned = worker.decodeHtmlEntitiesForTts(dirty);

      expect(cleaned).not.toContain('&#8203;');
      expect(cleaned).not.toContain('&#160;');
      expect(cleaned).not.toContain('\u200B');
      expect(cleaned).not.toContain('\uFEFF');
      expect(cleaned).not.toContain('\u200F');
      expect(cleaned).not.toContain('\u00A0');
      expect(cleaned).toBe('قِفَا نَبْكِ المؤلف امرؤ القيس «شعر»');
    });

    it('decodes named and decimal/hex entities while ignoring out-of-range numeric codes', () => {
      const sample = 'أهلاً &mdash; &quot;الشعر&quot; &#x0642;&#1601; &#99999999; &amp; &hellip;';
      const cleaned = worker.decodeHtmlEntitiesForTts(sample);

      expect(cleaned).toContain('—');
      expect(cleaned).toContain('"الشعر"');
      expect(cleaned).toContain('ق');
      expect(cleaned).toContain('&');
      expect(cleaned).toContain('…');
      expect(cleaned).not.toContain('&#99999999;');
    });
  });

  describe('sanitizePoemVersesForDisplay (client self-healing cache sanitizer)', () => {
    it('cleans stale cached Wikisource entities and banner lines while preserving vocalized verses', () => {
      const stale = [
        '&#8203;قفا نبك من ذكرى حبيب ومنزل',
        '&#160;المؤلف&#160;امرؤ القيس',
        'قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ',
        'بِسِقْطِ اللِّوَى بَيْنَ الدَّخُولِ فَحَوْمَلِ',
      ].join('\n');

      const cleaned = sanitizePoemVersesForDisplay(
        stale,
        'قفا نبك من ذكرى حبيب ومنزل',
        'امرؤ القيس',
      );
      const lines = cleaned.split('\n');
      expect(cleaned).not.toContain('&#8203;');
      expect(cleaned).not.toContain('&#160;');
      expect(cleaned).not.toContain('المؤلف');
      expect(lines).toEqual([
        'قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ',
        'بِسِقْطِ اللِّوَى بَيْنَ الدَّخُولِ فَحَوْمَلِ',
      ]);
    });
  });

  describe('XD melodic singing preset', () => {
    it('resolves exact verbatim XD style prompt and Charon voice', () => {
      const cfg = worker.resolvePoemVoiceConfig({
        preset: 'xd',
        poetName: 'امرؤ القيس',
        eraName: 'الجاهلي',
      });
      expect(cfg.resolvedPreset).toBe('xd');
      expect(cfg.voiceName).toBe('Charon');
      expect(cfg.voiceStylePrompt).toContain(
        'A mature male vocalist sings slowly and calmly with rich, deeply melodic, Auto-Tuned vocals',
      );
      expect(cfg.voiceStylePrompt).toContain(
        'Pure melodic singing, never rapping or speaking',
      );
    });

    it('formats Arabic verses for XD with pure inline vocal cues and zero spoken prose intro', () => {
      const formatted = worker.formatArabicPoemForTts({
        title: 'قفا نبك',
        poetName: 'امرؤ القيس',
        rawBody: [
          'قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ',
          'بِسِقْطِ اللِّوَى بَيْنَ الدَّخُولِ فَحَوْمَلِ',
          'فَتُوضِحَ فالمِقْراةِ لمْ يَعْفُ رَسْمُها',
          'لِمَا نَسَجَتْهَا مِنْ جَنُوبٍ وشَمْألِ',
        ].join('\n'),
        layout: 'hemistichs',
        resolvedPreset: 'xd',
      });
      expect(formatted.transcript).toContain('<short pause>');
      expect(formatted.transcript).toContain('<breath>');
      expect(formatted.transcript).not.toContain('للشاعر');
      expect(formatted.transcript).not.toContain('قصيدة');
      expect(formatted.transcript).toContain('قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ');
    });
  });

  describe('extractWikisourcePoemText', () => {
    it('strips Wikisource header tables/divs, &#8203; title/author banners, and preserves vocalized verses', () => {
      const wikisourceHtml = `
        <div class="ws-header">
          <table id="headerContainer" class="headertemplate">
            <tr><td>&#8203;قفا نبك من ذكرى حبيب ومنزل</td></tr>
            <tr><td>&#160;المؤلف&#160;امرؤ القيس</td></tr>
          </table>
        </div>
        <div class="poem">
          <p>&#8203;قفا نبك من ذكرى حبيب ومنزل<br />
          &#160;المؤلف&#160;امرؤ القيس<br />
          معلقة<br />
          قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ<br />
          بِسِقْطِ اللِّوَى بَيْنَ الدَّخُولِ فَحَوْمَلِ<br />
          فَتُوضِحَ فالمِقْراةِ لمْ يَعْفُ رَسْمُها<br />
          لِمَا نَسَجَتْهَا مِنْ جَنُوبٍ وشَمْألِ</p>
        </div>
        <div class="catlinks">تصنيف:المعلقات</div>
        <div class="navbox">الصفحة السابقة | الصفحة التالية</div>
      `;

      const extracted = worker.extractWikisourcePoemText(
        wikisourceHtml,
        'قفا نبك من ذكرى حبيب ومنزل',
        'امرؤ القيس',
      );
      const lines = extracted.split('\n');

      expect(extracted).not.toContain('&#8203;');
      expect(extracted).not.toContain('&#160;');
      expect(extracted).not.toContain('المؤلف');
      expect(extracted).not.toContain('تصنيف:');
      expect(extracted).not.toContain('الصفحة السابقة');
      expect(lines[0]).toBe('قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ');
      expect(lines[1]).toBe('بِسِقْطِ اللِّوَى بَيْنَ الدَّخُولِ فَحَوْمَلِ');
      expect(lines[2]).toBe('فَتُوضِحَ فالمِقْراةِ لمْ يَعْفُ رَسْمُها');
      expect(lines[3]).toBe('لِمَا نَسَجَتْهَا مِنْ جَنُوبٍ وشَمْألِ');
      expect(lines).toHaveLength(4);
    });

    it('preserves a vocalized opening verse when no duplicate header precedes it', () => {
      const cleanHtml = `
        <div class="poem">
          <p>قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ<br />
          بِسِقْطِ اللِّوَى بَيْنَ الدَّخُولِ فَحَوْمَلِ<br />
          فَتُوضِحَ فالمِقْراةِ لمْ يَعْفُ رَسْمُها<br />
          لِمَا نَسَجَتْهَا مِنْ جَنُوبٍ وشَمْألِ</p>
        </div>
      `;

      const extracted = worker.extractWikisourcePoemText(
        cleanHtml,
        'قفا نبك من ذكرى حبيب ومنزل',
        'امرؤ القيس',
      );
      const lines = extracted.split('\n');

      expect(lines[0]).toBe('قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ');
      expect(lines).toHaveLength(4);
    });
  });

  describe('buildGeminiTtsRequestPayload & buildStudioTtsRequestPayload', () => {
    it('omits store and uses response_format: { type: "audio" } matching v1beta/interactions unary schema', () => {
      const payload = worker.buildGeminiTtsRequestPayload({
        model: 'gemini-3.8-flash-tts',
        transcript: 'قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ',
        voiceName: 'Charon',
        voiceStylePrompt: 'إلقاء شعري عربي فصيح رزِين',
      });

      expect('store' in payload).toBe(false);
      expect(payload.model).toBe('gemini-3.8-flash-tts');
      expect(payload.response_format).toEqual({ type: 'audio' });
      expect(payload.generation_config).toEqual({
        speech_config: [{ voice: 'Charon' }],
      });

      const input = payload.input as Array<{
        type: string;
        content: Array<{
          type: string;
          text: string;
          annotations: Array<{ type: string; style: string }>;
        }>;
      }>;
      expect(input).toHaveLength(1);
      expect(input[0].type).toBe('user_input');
      expect(input[0].content[0].type).toBe('text');
      expect(input[0].content[0].text).toBe('قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ ومَنْزِلِ');
      expect(input[0].content[0].annotations).toEqual([
        {
          type: 'speech_metadata',
          style: 'إلقاء شعري عربي فصيح رزِين',
        },
      ]);
    });

    it('builds valid single-speaker and multi-speaker payloads for stateless /studio/tts', () => {
      const single = worker.buildStudioTtsRequestPayload({
        model: 'gemini-3.8-flash-tts',
        mode: 'single',
        voice: 'Charon',
        style: 'Calm documentary narrator',
        text: 'مرحباً <short pause> بكم في الاستوديو.',
      });
      expect(single.response_format).toEqual({ type: 'audio' });
      expect(single.generation_config).toEqual({ speech_config: [{ voice: 'Charon' }] });

      const multi = worker.buildStudioTtsRequestPayload({
        model: 'gemini-3.8-flash-lite-tts',
        mode: 'multi',
        style: 'Warm Arabic podcast conversation',
        speakers: [
          { name: 'المذيع', voice: 'Charon' },
          { name: 'الضيفة', voice: 'Aoede' },
        ],
        turns: [
          { speaker: 'المذيع', text: 'أهلاً بك في الحلقة.' },
          { speaker: 'الضيفة', text: '<short pause> سعيدة بوجودي هنا.' },
        ],
      });
      expect(multi.generation_config).toEqual({
        speech_config: [
          { speaker: 'المذيع', voice: 'Charon' },
          { speaker: 'الضيفة', voice: 'Aoede' },
        ],
      });
      const input = multi.input as Array<{
        content: Array<{ text: string; annotations?: Array<{ speaker?: string }> }>;
      }>;
      expect(input[0].content).toHaveLength(2);
      expect(input[0].content[0].annotations?.[0]?.speaker).toBe('المذيع');
      expect(input[0].content[1].annotations?.[0]?.speaker).toBe('الضيفة');
    });
  });

  describe('extractAudioBytesFromGeminiResponse', () => {
    it('extracts valid RIFF WAV payloads from steps, outputs, and output_audio shapes', () => {
      const validWavB64 = makeValidWavBase64(1200);

      const fromSteps = worker.extractAudioBytesFromGeminiResponse({
        steps: [
          {
            type: 'model_output',
            content: [{ type: 'audio', data: validWavB64 }],
          },
        ],
      });
      expect(fromSteps).toBeInstanceOf(Uint8Array);
      expect(fromSteps!.byteLength).toBe(1244);

      const fromOutputs = worker.extractAudioBytesFromGeminiResponse({
        outputs: [{ type: 'audio', data: validWavB64 }],
      });
      expect(fromOutputs).toBeInstanceOf(Uint8Array);
      expect(fromOutputs!.byteLength).toBe(1244);

      const fromOutputAudio = worker.extractAudioBytesFromGeminiResponse({
        output_audio: { data: validWavB64 },
      });
      expect(fromOutputAudio).toBeInstanceOf(Uint8Array);
      expect(fromOutputAudio!.byteLength).toBe(1244);

      const tooSmall = worker.extractAudioBytesFromGeminiResponse({
        outputs: [{ type: 'audio', data: btoa('RIFFtiny') }],
      });
      expect(tooSmall).toBeNull();
    });
  });
});
