import { describe, expect, it } from 'vitest';
import {
  CONVERTER_TOOLS,
  detectBestToolForPastedText,
  getToolById,
  searchConverterTools,
} from '../tools/toolRegistry';

async function runTool(
  toolId: string,
  input: string,
  options: Record<string, string | boolean | number> = {}
) {
  const def = getToolById(toolId);
  expect(def).toBeDefined();
  expect(def?.loadTransform).toBeTypeOf('function');
  const mod = await def!.loadTransform!();
  return mod.run(input, { ...(def?.defaultOptions ?? {}), ...options });
}

describe('Converter Phase 2 Open-Source Utilities Suite', () => {
  it('registers all expected Phase 1 + Phase 2 + Phase 3 tools (26 total)', () => {
    expect(CONVERTER_TOOLS.length).toBe(26);
    expect(searchConverterTools('yaml').some((t) => t.id === 'yaml-json')).toBe(true);
    expect(searchConverterTools('cron').some((t) => t.id === 'cron-explainer')).toBe(true);
    expect(searchConverterTools('qr').some((t) => t.id === 'qr-generator')).toBe(true);
  });

  it('converts YAML <-> JSON cleanly', async () => {
    const toJson = await runTool('yaml-json', 'name: NL-90\ncount: 3', { direction: 'yaml_to_json' });
    expect(toJson.error).toBeUndefined();
    expect(JSON.parse(toJson.output)).toEqual({ name: 'NL-90', count: 3 });

    const toYaml = await runTool('yaml-json', '{"name":"NL-90","count":3}', {
      direction: 'json_to_yaml',
    });
    expect(toYaml.output).toContain('name: NL-90');
  });

  it('converts XML <-> JSON cleanly', async () => {
    const res = await runTool('xml-json', '<deck id="1"><mode>retro</mode></deck>', {
      direction: 'xml_to_json',
    });
    expect(res.error).toBeUndefined();
    const parsed = JSON.parse(res.output);
    expect(parsed.deck.mode).toBe('retro');
  });

  it('converts CSV <-> JSON cleanly', async () => {
    const res = await runTool('csv-json', 'id,title\n1,Walkman\n2,Tape', {
      direction: 'csv_to_json',
    });
    expect(res.error).toBeUndefined();
    const rows = JSON.parse(res.output);
    expect(rows).toEqual([
      { id: 1, title: 'Walkman' },
      { id: 2, title: 'Tape' },
    ]);
  });

  it('formats SQL queries across dialects', async () => {
    const res = await runTool('sql-format', 'select id, name from tapes where active = true;', {
      dialect: 'postgresql',
      keywordCase: 'upper',
    });
    expect(res.error).toBeUndefined();
    expect(res.output).toContain('SELECT');
    expect(res.output).toContain('FROM');
  });

  it('converts Markdown <-> HTML', async () => {
    const html = await runTool('markdown-html', '# Hello **Cassette**', {
      direction: 'md_to_html',
    });
    expect(html.output).toContain('<h1>');
    expect(html.output).toContain('<strong>Cassette</strong>');

    const md = await runTool('markdown-html', '<h2>Deck</h2><p>Ready</p>', {
      direction: 'html_to_md',
    });
    expect(md.output).toContain('## Deck');
  });

  it('generates TypeScript interfaces from JSON', async () => {
    const res = await runTool('json-to-ts', '{"id": 1, "active": true, "tags": ["a"]}', {
      rootName: 'DeckConfig',
    });
    expect(res.error).toBeUndefined();
    expect(res.output).toContain('export interface DeckConfig');
    expect(res.output).toContain('tags: string[];');
  });

  it('generates UUID v4, ULID, and strong passwords', async () => {
    const uuids = await runTool('id-password-gen', '', { mode: 'uuid_v4', count: 3 });
    expect(uuids.output.split('\n')).toHaveLength(3);

    const ulids = await runTool('id-password-gen', '', { mode: 'ulid', count: 2 });
    const lines = ulids.output.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveLength(26);
  });

  it('computes HMAC-SHA256 signatures via Web Crypto', async () => {
    const res = await runTool('hmac-sign', 'hello', {
      secret: 'secret',
      algorithm: 'SHA-256',
      encoding: 'hex',
    });
    expect(res.error).toBeUndefined();
    expect(res.output).toBe('88aab3ede8d3adf94d26ab90d3bafd4a2083070c3bcce9c014ee04a443847c0b');
  });

  it('parses URL query strings into JSON', async () => {
    const res = await runTool('url-codec', 'https://nl.dev/converter?mode=pdf&page=2', {
      mode: 'parse_query_json',
    });
    expect(res.error).toBeUndefined();
    const parsed = JSON.parse(res.output);
    expect(parsed.query).toEqual({ mode: 'pdf', page: '2' });
  });

  it('encodes and decodes HTML entities and Unicode escapes', async () => {
    const enc = await runTool('html-unicode-codec', '<div>A & B</div>', { mode: 'html_encode' });
    expect(enc.output).toBe('&lt;div&gt;A &amp; B&lt;/div&gt;');

    const dec = await runTool('html-unicode-codec', enc.output, { mode: 'html_decode' });
    expect(dec.output).toBe('<div>A & B</div>');
  });

  it('converts identifier cases', async () => {
    const res = await runTool('case-converter', 'cassette_deck_mode', { targetCase: 'camel' });
    expect(res.output).toBe('cassetteDeckMode');
  });

  it('inspects and deduplicates text lines', async () => {
    const dedupe = await runTool('text-lines-inspector', 'a\nb\na\nc', { mode: 'dedupe' });
    expect(dedupe.output).toBe('a\nb\nc');

    const stats = await runTool('text-lines-inspector', 'one two three', { mode: 'stats' });
    expect(stats.output).toContain('WORDS          : 3');
  });

  it('explains Cron expressions in plain English', async () => {
    const res = await runTool('cron-explainer', '*/15 9-17 * * 1-5');
    expect(res.error).toBeUndefined();
    expect(res.output).toContain('Every 15 minutes');
  });

  it('converts Unix timestamps to ISO-8601 UTC', async () => {
    const res = await runTool('timestamp-converter', '1700000000');
    expect(res.error).toBeUndefined();
    expect(res.output).toContain('2023-11-14T22:13:20.000Z');
  });

  it('converts number bases and IEC/SI byte units', async () => {
    const radix = await runTool('number-base-bytes', '0xFF', { mode: 'number_base' });
    expect(radix.output).toContain('DECIMAL (10) : 255');
    expect(radix.output).toContain('BINARY   (2) : 0b11111111');

    const bytes = await runTool('number-base-bytes', '1048576', { mode: 'bytes' });
    expect(bytes.output).toContain('KiB : 1,024 KiB');
    expect(bytes.output).toContain('MiB : 1 MiB');
  });

  it('detects JWT before Base64 on Smart Paste', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    expect(detectBestToolForPastedText(jwt)?.toolId).toBe('jwt-decode');
  });

  it('detects SQL, XML, Cron, and JSON without collisions on Smart Paste', () => {
    expect(detectBestToolForPastedText('{"a": 1}')?.toolId).toBe('json-format');
    expect(detectBestToolForPastedText('SELECT id FROM users WHERE active = 1')?.toolId).toBe(
      'sql-format'
    );
    expect(detectBestToolForPastedText('<root><item>1</item></root>')?.toolId).toBe('xml-json');
    expect(detectBestToolForPastedText('*/15 9-17 * * 1-5')?.toolId).toBe('cron-explainer');
  });

  it('exposes custom Phase 2 interactive tools via lazy loader', () => {
    expect(getToolById('qr-generator')?.kind).toBe('custom');
    expect(getToolById('text-diff')?.kind).toBe('custom');
    expect(getToolById('regex-tester')?.kind).toBe('custom');
  });
});
