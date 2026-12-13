import MiniSearch from 'minisearch';
import type { ConverterToolCategory, ConverterToolDefinition } from './toolTypes';

const FAVORITES_KEY = 'nl_converter_fav_tools_v1';
const RECENTS_KEY = 'nl_converter_recent_tools_v1';

export const CONVERTER_TOOL_CATEGORIES: Array<{
  id: ConverterToolCategory | 'all';
  label: string;
}> = [
  { id: 'all', label: 'ALL (26)' },
  { id: 'pdf', label: 'PDF' },
  { id: 'media', label: 'ARCHIVE & QR' },
  { id: 'data', label: 'DATA' },
  { id: 'code', label: 'CODE' },
  { id: 'security', label: 'SECURITY' },
  { id: 'text', label: 'TEXT' },
  { id: 'time', label: 'TIME & UNITS' },
  { id: 'color', label: 'COLOR' },
  { id: 'finance', label: 'FINANCE' },
];

export const CONVERTER_TOOLS: ConverterToolDefinition[] = [
  // ── Phase 3 Studios (PDF & ZIP) ───────────────────────────────────────────
  {
    id: 'pdf-studio',
    name: 'PDF Studio (Merge, Split, Rotate, Watermark)',
    shortName: 'PDF Studio',
    category: 'pdf',
    kind: 'custom',
    description:
      '100% local PDF workbench: merge multiple PDFs, split/extract page ranges, rotate pages, stamp watermarks, strip metadata, and pack images into PDF.',
    keywords: [
      'pdf', 'merge', 'combine', 'split', 'extract', 'rotate', 'watermark',
      'metadata', 'images to pdf', 'pack pdf', 'دمج', 'تقسيم', 'تدوير',
    ],
    iconName: 'FilePdf',
    badge: 'LOCAL PDF-LIB',
    fileExtensions: ['pdf'],
    loadCustomComponent: () => import('./custom/PdfStudioTool'),
  },
  {
    id: 'zip-archive',
    name: 'ZIP Archive Inspector & Packager',
    shortName: 'ZIP Archive',
    category: 'media',
    kind: 'custom',
    description:
      'Inspect .zip archives locally, search files, preview UTF-8 text files under 200 KB, extract individual entries, or create compressed ZIP archives.',
    keywords: [
      'zip', 'archive', 'unzip', 'extract', 'compress', 'package', 'inspect',
      'ضغط', 'فك ضغط', 'ارشيف',
    ],
    iconName: 'FileArchive',
    badge: 'LOCAL JSZIP',
    fileExtensions: ['zip'],
    loadCustomComponent: () => import('./custom/ZipArchiveTool'),
  },

  // ── Phase 1 Builtin Core Tools ────────────────────────────────────────────
  {
    id: 'json-format',
    name: 'JSON Formatter & Validator',
    shortName: 'JSON Format',
    category: 'data',
    kind: 'transform',
    description: 'Validate, pretty-print, minify, and recursively sort JSON keys locally.',
    keywords: ['json', 'format', 'pretty', 'minify', 'validate', 'lint', 'sort keys'],
    iconName: 'BracketsCurly',
    badge: 'DATA',
    fileExtensions: ['json'],
    inputPlaceholder: '{\n  "deck": "NL-90",\n  "status": "ready"\n}',
    sampleInput: '{"deck":"NL-90","speed":1,"channels":["left","right"],"active":true}',
    defaultOptions: { mode: 'pretty', indent: 2, sortKeys: false },
    optionFields: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        defaultValue: 'pretty',
        options: [
          { value: 'pretty', label: 'Pretty Print' },
          { value: 'minify', label: 'Minify' },
        ],
      },
      {
        key: 'indent',
        label: 'Indent',
        type: 'select',
        defaultValue: 2,
        options: [
          { value: '2', label: '2 spaces' },
          { value: '4', label: '4 spaces' },
        ],
      },
      { key: 'sortKeys', label: 'Sort Keys A-Z', type: 'boolean', defaultValue: false },
    ],
    loadTransform: () => import('./builtin/jsonFormatTool').then((m) => m.default),
  },
  {
    id: 'base64-codec',
    name: 'Base64 & Base64URL Encoder / Decoder',
    shortName: 'Base64 Codec',
    category: 'code',
    kind: 'transform',
    description: 'UTF-8 safe Base64 and Base64URL encoding and decoding in browser.',
    keywords: ['base64', 'encode', 'decode', 'base64url', 'utf8', 'binary'],
    iconName: 'Code',
    badge: 'CODEC',
    inputPlaceholder: 'Enter UTF-8 text or Base64 string...',
    sampleInput: 'NL Converter Cassette Deck 1984',
    defaultOptions: { mode: 'encode', urlSafe: false },
    swapOptionKey: 'mode',
    swapMap: { encode: 'decode', decode: 'encode' },
    optionFields: [
      {
        key: 'mode',
        label: 'Direction',
        type: 'select',
        defaultValue: 'encode',
        options: [
          { value: 'encode', label: 'Encode -> Base64' },
          { value: 'decode', label: 'Decode -> Text' },
        ],
      },
      { key: 'urlSafe', label: 'URL-Safe (- / _)', type: 'boolean', defaultValue: false },
    ],
    loadTransform: () => import('./builtin/base64CodecTool').then((m) => m.default),
  },
  {
    id: 'jwt-decode',
    name: 'JWT Token Inspector',
    shortName: 'JWT Decode',
    category: 'security',
    kind: 'transform',
    description: 'Decode JWT header, payload claims, and iat/exp timestamps 100% offline.',
    keywords: ['jwt', 'token', 'auth', 'bearer', 'decode', 'claims', 'json web token'],
    iconName: 'Key',
    badge: 'AUTH',
    inputPlaceholder: 'Paste eyJhbGciOi... JWT token',
    sampleInput:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJubC05MCIsIm5hbWUiOiJDYXNzZXR0ZSBEZWNrIiwiaWF0IjoxNzE2MjM5MDIyfQ.signature',
    defaultOptions: {},
    loadTransform: () => import('./builtin/jwtDecodeTool').then((m) => m.default),
  },
  {
    id: 'webcrypto-hash',
    name: 'Web Crypto Hasher (SHA-256 / 384 / 512)',
    shortName: 'SHA Hash',
    category: 'security',
    kind: 'transform',
    description: 'Compute cryptographic SHA digests locally with SubtleCrypto.',
    keywords: ['hash', 'sha256', 'sha512', 'sha384', 'sha1', 'checksum', 'digest', 'crypto'],
    iconName: 'Fingerprint',
    badge: 'CRYPTO',
    inputPlaceholder: 'Enter text to hash...',
    sampleInput: 'NL Converter Deck',
    defaultOptions: { algorithm: 'SHA-256', uppercase: false },
    optionFields: [
      {
        key: 'algorithm',
        label: 'Algorithm',
        type: 'select',
        defaultValue: 'SHA-256',
        options: [
          { value: 'SHA-256', label: 'SHA-256' },
          { value: 'SHA-384', label: 'SHA-384' },
          { value: 'SHA-512', label: 'SHA-512' },
          { value: 'SHA-1', label: 'SHA-1' },
          { value: 'ALL', label: 'All SHA Digests' },
        ],
      },
      { key: 'uppercase', label: 'Uppercase Hex', type: 'boolean', defaultValue: false },
    ],
    loadTransform: () => import('./builtin/webcryptoHashTool').then((m) => m.default),
  },
  {
    id: 'color-convert',
    name: 'Color Converter & WCAG Contrast',
    shortName: 'Color & WCAG',
    category: 'color',
    kind: 'transform',
    description: 'Convert HEX, RGB, and HSL colors with live swatch and WCAG AA contrast ratios.',
    keywords: ['color', 'hex', 'rgb', 'hsl', 'wcag', 'contrast', 'palette', 'swatch'],
    iconName: 'Palette',
    badge: 'DESIGN',
    inputPlaceholder: '#B53508 or rgb(181, 53, 8) or hsl(16, 91%, 37%)',
    sampleInput: '#B53508',
    defaultOptions: {},
    loadTransform: () => import('./builtin/colorConvertTool').then((m) => m.default),
  },
  {
    id: 'currency-live',
    name: 'Live Currency Converter (150+ Rates)',
    shortName: 'Currency Live',
    category: 'finance',
    kind: 'custom',
    description: 'Real-time exchange rates for USD, EUR, MAD, SAR, GBP, AED, and 150+ currencies.',
    keywords: ['currency', 'money', 'fx', 'exchange', 'rate', 'usd', 'eur', 'mad', 'عملات'],
    iconName: 'CurrencyDollar',
    badge: 'LIVE FX',
    loadCustomComponent: () =>
      import('../components/LiveCurrencyConverterPanel').then((m) => ({
        default: m.LiveCurrencyConverterPanel,
      })),
  },

  // ── Phase 2 Data & Code Utilities ─────────────────────────────────────────
  {
    id: 'yaml-json',
    name: 'YAML <-> JSON Converter',
    shortName: 'YAML / JSON',
    category: 'data',
    kind: 'transform',
    description: 'Bi-directional YAML and JSON conversion powered by js-yaml.',
    keywords: ['yaml', 'yml', 'json', 'config', 'docker', 'kubernetes', 'convert'],
    iconName: 'BracketsCurly',
    badge: 'JS-YAML',
    fileExtensions: ['yaml', 'yml'],
    inputPlaceholder: 'service: nl-deck\nport: 3000',
    sampleInput: 'service: nl-converter\nmode: cassette\nfeatures:\n  - pdf\n  - zip',
    defaultOptions: { direction: 'yaml_to_json', indent: 2, sortKeys: false },
    swapOptionKey: 'direction',
    swapMap: { yaml_to_json: 'json_to_yaml', json_to_yaml: 'yaml_to_json' },
    optionFields: [
      {
        key: 'direction',
        label: 'Direction',
        type: 'select',
        defaultValue: 'yaml_to_json',
        options: [
          { value: 'yaml_to_json', label: 'YAML -> JSON' },
          { value: 'json_to_yaml', label: 'JSON -> YAML' },
        ],
      },
      {
        key: 'indent',
        label: 'Indent',
        type: 'select',
        defaultValue: 2,
        options: [
          { value: '2', label: '2 spaces' },
          { value: '4', label: '4 spaces' },
        ],
      },
      { key: 'sortKeys', label: 'Sort Keys', type: 'boolean', defaultValue: false },
    ],
    loadTransform: () => import('./modules/yaml-json').then((m) => m.default),
  },
  {
    id: 'xml-json',
    name: 'XML <-> JSON Converter',
    shortName: 'XML / JSON',
    category: 'data',
    kind: 'transform',
    description: 'Fast XML parsing and JSON-to-XML serialization with attribute preservation.',
    keywords: ['xml', 'json', 'rss', 'svg', 'soap', 'parse', 'build'],
    iconName: 'BracketsAngle',
    badge: 'XML',
    fileExtensions: ['xml'],
    inputPlaceholder: '<deck id="90"><status>ready</status></deck>',
    sampleInput: '<deck id="NL-90"><channel>Stereo</channel><bias>Chrome</bias></deck>',
    defaultOptions: { direction: 'xml_to_json', ignoreAttributes: false, indent: 2 },
    swapOptionKey: 'direction',
    swapMap: { xml_to_json: 'json_to_xml', json_to_xml: 'xml_to_json' },
    optionFields: [
      {
        key: 'direction',
        label: 'Direction',
        type: 'select',
        defaultValue: 'xml_to_json',
        options: [
          { value: 'xml_to_json', label: 'XML -> JSON' },
          { value: 'json_to_xml', label: 'JSON -> XML' },
        ],
      },
      { key: 'ignoreAttributes', label: 'Ignore Attributes', type: 'boolean', defaultValue: false },
    ],
    loadTransform: () => import('./modules/xml-json').then((m) => m.default),
  },
  {
    id: 'csv-json',
    name: 'CSV / TSV <-> JSON Converter',
    shortName: 'CSV / JSON',
    category: 'data',
    kind: 'transform',
    description: 'Parse CSV/TSV tables into JSON arrays or export JSON records back to CSV.',
    keywords: ['csv', 'tsv', 'json', 'table', 'spreadsheet', 'excel', 'papaparse'],
    iconName: 'FileCsv',
    badge: 'CSV',
    fileExtensions: ['csv', 'tsv'],
    inputPlaceholder: 'id,name,role\n1,Deck,Hardware',
    sampleInput: 'id,model,year\n1,Walkman,1979\n2,OP-1,2011',
    defaultOptions: { direction: 'csv_to_json', delimiter: 'auto', header: true },
    swapOptionKey: 'direction',
    swapMap: { csv_to_json: 'json_to_csv', json_to_csv: 'csv_to_json' },
    optionFields: [
      {
        key: 'direction',
        label: 'Direction',
        type: 'select',
        defaultValue: 'csv_to_json',
        options: [
          { value: 'csv_to_json', label: 'CSV -> JSON' },
          { value: 'json_to_csv', label: 'JSON -> CSV' },
        ],
      },
      {
        key: 'delimiter',
        label: 'Delimiter',
        type: 'select',
        defaultValue: 'auto',
        options: [
          { value: 'auto', label: 'Auto Detect' },
          { value: ',', label: 'Comma (,)' },
          { value: ';', label: 'Semicolon (;)' },
          { value: 'tab', label: 'Tab (TSV)' },
        ],
      },
      { key: 'header', label: 'First Row Header', type: 'boolean', defaultValue: true },
    ],
    loadTransform: () => import('./modules/csv-json').then((m) => m.default),
  },
  {
    id: 'sql-format',
    name: 'SQL Query Formatter',
    shortName: 'SQL Format',
    category: 'code',
    kind: 'transform',
    description: 'Beautify SQL queries across PostgreSQL, MySQL, SQLite, T-SQL, and BigQuery.',
    keywords: ['sql', 'format', 'postgres', 'mysql', 'sqlite', 'query', 'beautify'],
    iconName: 'FileSql',
    badge: 'SQL',
    fileExtensions: ['sql'],
    inputPlaceholder: 'select id, name from users where active = true order by created_at desc;',
    sampleInput:
      'select u.id, u.email, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = true group by u.id order by orders desc;',
    defaultOptions: { dialect: 'postgresql', keywordCase: 'upper', indent: 2 },
    optionFields: [
      {
        key: 'dialect',
        label: 'Dialect',
        type: 'select',
        defaultValue: 'postgresql',
        options: [
          { value: 'postgresql', label: 'PostgreSQL' },
          { value: 'mysql', label: 'MySQL' },
          { value: 'sqlite', label: 'SQLite' },
          { value: 'tsql', label: 'T-SQL' },
          { value: 'bigquery', label: 'BigQuery' },
          { value: 'sql', label: 'Standard SQL' },
        ],
      },
      {
        key: 'keywordCase',
        label: 'Keywords',
        type: 'select',
        defaultValue: 'upper',
        options: [
          { value: 'upper', label: 'UPPERCASE' },
          { value: 'lower', label: 'lowercase' },
          { value: 'preserve', label: 'Preserve' },
        ],
      },
    ],
    loadTransform: () => import('./modules/sql-format').then((m) => m.default),
  },
  {
    id: 'markdown-html',
    name: 'Markdown <-> HTML Converter',
    shortName: 'MD / HTML',
    category: 'code',
    kind: 'transform',
    description: 'Convert GitHub-Flavored Markdown to clean HTML or turn HTML back into Markdown.',
    keywords: ['markdown', 'md', 'html', 'gfm', 'turndown', 'marked', 'docs'],
    iconName: 'FileMd',
    badge: 'GFM',
    fileExtensions: ['md', 'markdown'],
    inputPlaceholder: '# Cassette Deck\n\n- **Local** processing\n- Zero uploads',
    sampleInput: '# NL Converter\n\nBuilt for **fast** local transforms.\n\n- PDF Studio\n- ZIP Inspector',
    defaultOptions: { direction: 'md_to_html', gfm: true },
    swapOptionKey: 'direction',
    swapMap: { md_to_html: 'html_to_md', html_to_md: 'md_to_html' },
    optionFields: [
      {
        key: 'direction',
        label: 'Direction',
        type: 'select',
        defaultValue: 'md_to_html',
        options: [
          { value: 'md_to_html', label: 'Markdown -> HTML' },
          { value: 'html_to_md', label: 'HTML -> Markdown' },
        ],
      },
      { key: 'gfm', label: 'GFM Tables & Lists', type: 'boolean', defaultValue: true },
    ],
    loadTransform: () => import('./modules/markdown-html').then((m) => m.default),
  },
  {
    id: 'json-to-ts',
    name: 'JSON to TypeScript Interfaces',
    shortName: 'JSON -> TS',
    category: 'code',
    kind: 'transform',
    description: 'Infer clean TypeScript interfaces and optional properties from sample JSON.',
    keywords: ['json', 'typescript', 'ts', 'interface', 'types', 'codegen', 'schema'],
    iconName: 'Code',
    badge: 'TS GEN',
    inputPlaceholder: '{"id": 1, "name": "Deck", "tags": ["retro"]}',
    sampleInput: '{"id":42,"title":"Cassette Deck","active":true,"items":[{"sku":"NL-1","qty":2},{"sku":"NL-2"}]}',
    defaultOptions: { rootName: 'RootPayload', exportAll: true },
    optionFields: [
      { key: 'rootName', label: 'Root Interface', type: 'text', defaultValue: 'RootPayload' },
      { key: 'exportAll', label: 'Export Keyword', type: 'boolean', defaultValue: true },
    ],
    loadTransform: () => import('./modules/json-to-ts').then((m) => m.default),
  },

  // ── Phase 2 Security, QR & Encoding ───────────────────────────────────────
  {
    id: 'id-password-gen',
    name: 'UUID v4 / ULID / Password Generator',
    shortName: 'ID & Passwords',
    category: 'security',
    kind: 'transform',
    description: 'Generate cryptographically secure UUID v4, sortable ULIDs, passwords, and hex tokens.',
    keywords: ['uuid', 'ulid', 'password', 'token', 'secret', 'random', 'keygen', 'csprng'],
    iconName: 'ShieldCheck',
    badge: 'CSPRNG',
    allowEmptyInput: true,
    defaultOptions: { mode: 'uuid_v4', count: 5, length: 24, includeSymbols: true },
    optionFields: [
      {
        key: 'mode',
        label: 'Generator',
        type: 'select',
        defaultValue: 'uuid_v4',
        options: [
          { value: 'uuid_v4', label: 'UUID v4' },
          { value: 'ulid', label: 'ULID (Sortable)' },
          { value: 'password', label: 'Strong Password' },
          { value: 'hex_token', label: 'Hex Secret Token' },
        ],
      },
      { key: 'count', label: 'Count', type: 'number', defaultValue: 5, min: 1, max: 50 },
      { key: 'length', label: 'Length', type: 'number', defaultValue: 24, min: 8, max: 128 },
      { key: 'includeSymbols', label: 'Include Symbols', type: 'boolean', defaultValue: true },
    ],
    loadTransform: () => import('./modules/id-password-gen').then((m) => m.default),
  },
  {
    id: 'hmac-sign',
    name: 'HMAC Signature Generator',
    shortName: 'HMAC Sign',
    category: 'security',
    kind: 'transform',
    description: 'Sign payloads with HMAC-SHA256/384/512 in Hex or Base64 via Web Crypto.',
    keywords: ['hmac', 'sign', 'signature', 'webhook', 'sha256', 'secret', 'mac'],
    iconName: 'LockKey',
    badge: 'HMAC',
    inputPlaceholder: 'Enter message payload to sign...',
    sampleInput: '{"event":"deck.ready","timestamp":1710000000}',
    defaultOptions: { secret: 'nl-demo-secret', algorithm: 'SHA-256', encoding: 'hex' },
    optionFields: [
      { key: 'secret', label: 'Secret Key', type: 'text', defaultValue: 'nl-demo-secret' },
      {
        key: 'algorithm',
        label: 'Hash',
        type: 'select',
        defaultValue: 'SHA-256',
        options: [
          { value: 'SHA-256', label: 'SHA-256' },
          { value: 'SHA-384', label: 'SHA-384' },
          { value: 'SHA-512', label: 'SHA-512' },
        ],
      },
      {
        key: 'encoding',
        label: 'Output',
        type: 'select',
        defaultValue: 'hex',
        options: [
          { value: 'hex', label: 'Hex' },
          { value: 'base64', label: 'Base64' },
        ],
      },
    ],
    loadTransform: () => import('./modules/hmac-sign').then((m) => m.default),
  },
  {
    id: 'qr-generator',
    name: 'QR Code & Wi-Fi Matrix Generator',
    shortName: 'QR Generator',
    category: 'media',
    kind: 'custom',
    description: 'Create crisp SVG & 512px PNG QR codes for URLs, text, or Wi-Fi credentials offline.',
    keywords: ['qr', 'qrcode', 'barcode', 'wifi', 'svg', 'png', 'scan'],
    iconName: 'QrCode',
    badge: 'SVG / PNG',
    loadCustomComponent: () => import('./custom/QrGeneratorTool'),
  },
  {
    id: 'url-codec',
    name: 'URL Encoder, Decoder & Query Parser',
    shortName: 'URL Parser',
    category: 'code',
    kind: 'transform',
    description: 'Parse URLs and query parameters into JSON or run encodeURIComponent / decodeURIComponent.',
    keywords: ['url', 'uri', 'query', 'params', 'encode', 'decode', 'percent', 'link'],
    iconName: 'Globe',
    badge: 'URL',
    inputPlaceholder: 'https://example.com/search?q=cassette+deck&page=2',
    sampleInput: 'https://nl-platform.local/converter?tool=pdf-studio&mode=merge&lang=en',
    defaultOptions: { mode: 'parse_query_json' },
    swapOptionKey: 'mode',
    swapMap: {
      encode_component: 'decode_component',
      decode_component: 'encode_component',
    },
    optionFields: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        defaultValue: 'parse_query_json',
        options: [
          { value: 'parse_query_json', label: 'Parse URL & Query -> JSON' },
          { value: 'encode_component', label: 'Encode URI Component' },
          { value: 'decode_component', label: 'Decode URI Component' },
        ],
      },
    ],
    loadTransform: () => import('./modules/url-codec').then((m) => m.default),
  },
  {
    id: 'html-unicode-codec',
    name: 'HTML Entities & Unicode Escape Codec',
    shortName: 'HTML & Unicode',
    category: 'text',
    kind: 'transform',
    description: 'Escape or unescape HTML entities (&amp;, &lt;) and \\uXXXX Unicode codepoints.',
    keywords: ['html', 'entities', 'unicode', 'escape', 'unescape', 'utf16', 'sanitize'],
    iconName: 'Code',
    badge: 'ENTITIES',
    inputPlaceholder: '<div class="deck">Hello & Welcome</div>',
    sampleInput: '<button title="NL & Co">Tape #1</button>',
    defaultOptions: { mode: 'html_encode' },
    swapOptionKey: 'mode',
    swapMap: {
      html_encode: 'html_decode',
      html_decode: 'html_encode',
      unicode_escape: 'unicode_unescape',
      unicode_unescape: 'unicode_escape',
    },
    optionFields: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        defaultValue: 'html_encode',
        options: [
          { value: 'html_encode', label: 'HTML Encode' },
          { value: 'html_decode', label: 'HTML Decode' },
          { value: 'unicode_escape', label: 'Unicode Escape (\\uXXXX)' },
          { value: 'unicode_unescape', label: 'Unicode Unescape' },
        ],
      },
    ],
    loadTransform: () => import('./modules/html-unicode-codec').then((m) => m.default),
  },

  // ── Phase 2 Text, Diff, Regex, Time & Units ───────────────────────────────
  {
    id: 'text-diff',
    name: 'Side-by-Side Text & JSON Diff',
    shortName: 'Text Diff',
    category: 'text',
    kind: 'custom',
    description: 'Compare lines, words, or structured JSON documents with instant +/- highlights.',
    keywords: ['diff', 'compare', 'patch', 'changes', 'json diff', 'merge'],
    iconName: 'GitDiff',
    badge: 'DIFF',
    loadCustomComponent: () => import('./custom/TextDiffTool'),
  },
  {
    id: 'regex-tester',
    name: 'Live Regular Expression Tester',
    shortName: 'Regex Tester',
    category: 'code',
    kind: 'custom',
    description: 'Test JavaScript RegExp patterns with live match highlighting and capture group readout.',
    keywords: ['regex', 'regexp', 'pattern', 'match', 'groups', 'test', 'expression'],
    iconName: 'TerminalWindow',
    badge: 'REGEX',
    loadCustomComponent: () => import('./custom/RegexTesterTool'),
  },
  {
    id: 'case-converter',
    name: 'Identifier Case Converter',
    shortName: 'Case Convert',
    category: 'text',
    kind: 'transform',
    description: 'Switch between camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, and more.',
    keywords: ['case', 'camel', 'snake', 'kebab', 'pascal', 'constant', 'title', 'slug'],
    iconName: 'TextAa',
    badge: 'CASE',
    inputPlaceholder: 'cassette deck converter\nuser_profile_id',
    sampleInput: 'cassette_futurism_workbench\nuserProfileSettings',
    defaultOptions: { targetCase: 'camel', perLine: true },
    optionFields: [
      {
        key: 'targetCase',
        label: 'Target Case',
        type: 'select',
        defaultValue: 'camel',
        options: [
          { value: 'camel', label: 'camelCase' },
          { value: 'pascal', label: 'PascalCase' },
          { value: 'snake', label: 'snake_case' },
          { value: 'kebab', label: 'kebab-case' },
          { value: 'constant', label: 'CONSTANT_CASE' },
          { value: 'dot', label: 'dot.case' },
          { value: 'path', label: 'path/case' },
          { value: 'title', label: 'Title Case' },
          { value: 'sentence', label: 'Sentence case' },
          { value: 'all', label: 'Show All Formats' },
        ],
      },
      { key: 'perLine', label: 'Convert Per Line', type: 'boolean', defaultValue: true },
    ],
    loadTransform: () => import('./modules/case-converter').then((m) => m.default),
  },
  {
    id: 'text-lines-inspector',
    name: 'Text & Line Inspector (Stats, Dedupe, Sort)',
    shortName: 'Lines & Stats',
    category: 'text',
    kind: 'transform',
    description: 'Count words/bytes/read-time, deduplicate lists, sort lines, or strip blank rows.',
    keywords: ['text', 'lines', 'dedupe', 'unique', 'sort', 'word count', 'stats', 'trim'],
    iconName: 'TextAa',
    badge: 'LINES',
    inputPlaceholder: 'Paste lines or prose...',
    sampleInput: 'gamma\nalpha\nbeta\nalpha\ndelta',
    defaultOptions: { mode: 'stats' },
    optionFields: [
      {
        key: 'mode',
        label: 'Action',
        type: 'select',
        defaultValue: 'stats',
        options: [
          { value: 'stats', label: 'Count Stats & Read Time' },
          { value: 'dedupe', label: 'Remove Duplicate Lines' },
          { value: 'sort_asc', label: 'Sort Lines A-Z' },
          { value: 'sort_desc', label: 'Sort Lines Z-A' },
          { value: 'trim_empty', label: 'Trim & Drop Blank Lines' },
          { value: 'number_lines', label: 'Add Line Numbers' },
        ],
      },
    ],
    loadTransform: () => import('./modules/text-lines-inspector').then((m) => m.default),
  },
  {
    id: 'cron-explainer',
    name: 'Cron Expression Explainer',
    shortName: 'Cron Explain',
    category: 'time',
    kind: 'transform',
    description: 'Translate 5-part and 6-part Cron schedules into clear human-readable English.',
    keywords: ['cron', 'schedule', 'crontab', 'job', 'timer', 'interval', 'explain'],
    iconName: 'Clock',
    badge: 'CRON',
    inputPlaceholder: '*/15 9-17 * * 1-5',
    sampleInput: '*/15 9-17 * * 1-5',
    defaultOptions: { use24Hour: true, verbose: false },
    optionFields: [
      { key: 'use24Hour', label: '24-Hour Clock', type: 'boolean', defaultValue: true },
      { key: 'verbose', label: 'Verbose Output', type: 'boolean', defaultValue: false },
    ],
    loadTransform: () => import('./modules/cron-explainer').then((m) => m.default),
  },
  {
    id: 'timestamp-converter',
    name: 'Unix Timestamp & ISO-8601 Converter',
    shortName: 'Timestamps',
    category: 'time',
    kind: 'transform',
    description: 'Convert Unix seconds/milliseconds, ISO-8601 dates, and timezones with relative offsets.',
    keywords: ['timestamp', 'unix', 'epoch', 'iso', 'date', 'time', 'utc', 'timezone'],
    iconName: 'Clock',
    badge: 'EPOCH',
    allowEmptyInput: true,
    inputPlaceholder: '1710000000 or 2026-05-01T12:00:00Z or "now"',
    sampleInput: '1710000000',
    defaultOptions: { timezone: 'UTC' },
    optionFields: [
      {
        key: 'timezone',
        label: 'Timezone',
        type: 'select',
        defaultValue: 'UTC',
        options: [
          { value: 'UTC', label: 'UTC' },
          { value: 'local', label: 'Browser Local' },
          { value: 'America/New_York', label: 'America/New_York' },
          { value: 'Europe/London', label: 'Europe/London' },
          { value: 'Africa/Casablanca', label: 'Africa/Casablanca' },
          { value: 'Asia/Riyadh', label: 'Asia/Riyadh' },
          { value: 'Asia/Tokyo', label: 'Asia/Tokyo' },
        ],
      },
    ],
    loadTransform: () => import('./modules/timestamp-converter').then((m) => m.default),
  },
  {
    id: 'number-base-bytes',
    name: 'Number Base (HEX/BIN/DEC) & Byte Units',
    shortName: 'Radix & Bytes',
    category: 'time',
    kind: 'transform',
    description: 'Convert arbitrary-precision integers between Decimal, Hex, Binary, Octal, or IEC/SI byte sizes.',
    keywords: ['hex', 'binary', 'decimal', 'octal', 'radix', 'bytes', 'kb', 'mb', 'gib', 'mib'],
    iconName: 'Hash',
    badge: 'MATH',
    inputPlaceholder: '255, 0xFF, 0b11111111, or 1024 MiB',
    sampleInput: '0xFF',
    defaultOptions: { mode: 'number_base', fromBase: 'auto' },
    optionFields: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        defaultValue: 'number_base',
        options: [
          { value: 'number_base', label: 'Number Radix (HEX/BIN/DEC)' },
          { value: 'bytes', label: 'Byte Storage Units (IEC/SI)' },
        ],
      },
      {
        key: 'fromBase',
        label: 'Input Radix',
        type: 'select',
        defaultValue: 'auto',
        options: [
          { value: 'auto', label: 'Auto Detect' },
          { value: '10', label: 'Decimal (10)' },
          { value: '16', label: 'Hex (16)' },
          { value: '2', label: 'Binary (2)' },
          { value: '8', label: 'Octal (8)' },
        ],
      },
    ],
    loadTransform: () => import('./modules/number-base-bytes').then((m) => m.default),
  },
];

const TOOL_MAP = new Map<string, ConverterToolDefinition>(
  CONVERTER_TOOLS.map((tool) => [tool.id, tool])
);

const searchIndex = new MiniSearch<{
  id: string;
  name: string;
  shortName: string;
  description: string;
  category: string;
  keywords: string;
}>({
  fields: ['name', 'shortName', 'description', 'category', 'keywords'],
  storeFields: ['id'],
  searchOptions: {
    boost: { name: 3, shortName: 2.5, keywords: 2 },
    prefix: true,
    fuzzy: 0.2,
  },
});

searchIndex.addAll(
  CONVERTER_TOOLS.map((t) => ({
    id: t.id,
    name: t.name,
    shortName: t.shortName,
    description: t.description,
    category: t.category,
    keywords: t.keywords.join(' '),
  }))
);

export function getToolById(id: string): ConverterToolDefinition | undefined {
  return TOOL_MAP.get(id);
}

export function searchConverterTools(
  query: string,
  category: ConverterToolCategory | 'all' = 'all'
): ConverterToolDefinition[] {
  const base =
    category === 'all'
      ? CONVERTER_TOOLS
      : CONVERTER_TOOLS.filter((tool) => tool.category === category);

  const trimmed = query.trim();
  if (!trimmed) return base;

  const hits = searchIndex.search(trimmed);
  const rank = new Map<string, number>();
  hits.forEach((h, idx) => rank.set(String(h.id), idx));

  const matched = base.filter((t) => rank.has(t.id));
  matched.sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
  return matched;
}

export function getToolsForFileExtension(filename: string): ConverterToolDefinition[] {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (!ext) return [];
  return CONVERTER_TOOLS.filter((t) => t.fileExtensions?.includes(ext));
}

export interface SmartPasteMatch {
  toolId: string;
  toolName: string;
  reason: string;
  suggestedOptions?: Record<string, string | boolean | number>;
}

/**
 * Collision-free Smart Paste detector. Priority order prevents false positives
 * (e.g. JWT before Base64, JSON before YAML, SQL before plain text, Cron before numbers).
 */
export function detectBestToolForPastedText(raw: string): SmartPasteMatch | null {
  const text = raw.trim();
  if (!text || text.length < 3) return null;

  // 1. JWT
  if (/^(?:Bearer\s+)?eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*$/.test(text)) {
    return { toolId: 'jwt-decode', toolName: 'JWT Token Inspector', reason: 'Detected JWT token' };
  }

  // 2. JSON object/array
  if ((text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'))) {
    try {
      JSON.parse(text);
      return { toolId: 'json-format', toolName: 'JSON Formatter & Validator', reason: 'Detected valid JSON' };
    } catch {
      // fall through
    }
  }

  // 3. URL with query params or percent-encoding
  if (/^https?:\/\/\S+/i.test(text) && (text.includes('?') || /%[0-9a-f]{2}/i.test(text))) {
    return { toolId: 'url-codec', toolName: 'URL Encoder & Query Parser', reason: 'Detected URL with query/encoding' };
  }

  // 4. SQL
  if (/^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|WITH)\b[\s\S]+(FROM|INTO|SET|TABLE|VALUES)\b/i.test(text)) {
    return { toolId: 'sql-format', toolName: 'SQL Query Formatter', reason: 'Detected SQL statement' };
  }

  // 5. XML
  if (/^<\?xml\b/i.test(text) || /^<([a-zA-Z][\w:-]*)(\s[^>]*)?>[\s\S]*<\/\1>$/.test(text)) {
    return { toolId: 'xml-json', toolName: 'XML <-> JSON Converter', reason: 'Detected XML document' };
  }

  // 6. Cron expression (5 or 6 fields)
  const cronTokens = text.split(/\s+/);
  if (
    (cronTokens.length === 5 || cronTokens.length === 6) &&
    cronTokens.every((tok) => /^[\d*/,-]+$/.test(tok) || /^[A-Z]{3}(-[A-Z]{3})?$/i.test(tok)) &&
    cronTokens.some((tok) => /[*/,-]/.test(tok))
  ) {
    return { toolId: 'cron-explainer', toolName: 'Cron Expression Explainer', reason: 'Detected Cron schedule' };
  }

  // 7. Color
  if (
    /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(text) ||
    /^rgba?\(\s*\d{1,3}\s*[,\s]\s*\d{1,3}\s*[,\s]\s*\d{1,3}/i.test(text) ||
    /^hsla?\(\s*-?\d+(?:\.\d+)?\s*[,\s]\s*\d+(?:\.\d+)?%\s*[,\s]\s*\d+(?:\.\d+)?%/i.test(text)
  ) {
    return { toolId: 'color-convert', toolName: 'Color Converter & WCAG', reason: 'Detected color value' };
  }

  // 8. CSV (2+ lines with consistent commas)
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length >= 2 && lines[0].includes(',')) {
    const firstCols = lines[0].split(',').length;
    if (firstCols >= 2 && lines.slice(1, 4).every((l) => l.split(',').length === firstCols)) {
      return { toolId: 'csv-json', toolName: 'CSV / TSV <-> JSON', reason: 'Detected tabular CSV data' };
    }
  }

  // 9. YAML (2+ lines of key: value)
  if (lines.length >= 2 && lines.filter((l) => /^[a-zA-Z0-9_-]+:\s+\S+/.test(l.trim())).length >= 2) {
    return { toolId: 'yaml-json', toolName: 'YAML <-> JSON Converter', reason: 'Detected YAML mapping' };
  }

  // 10. Unix timestamp (10 or 13 digits)
  if (/^1[4-9]\d{8}(\d{3})?$/.test(text)) {
    return { toolId: 'timestamp-converter', toolName: 'Unix Timestamp Converter', reason: 'Detected Unix epoch timestamp' };
  }

  // 11. Base64
  if (
    text.length >= 16 &&
    text.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(text) &&
    (/[+/=]/.test(text) || (/[a-z]/.test(text) && /[A-Z]/.test(text) && /\d/.test(text)))
  ) {
    return {
      toolId: 'base64-codec',
      toolName: 'Base64 Codec',
      reason: 'Detected Base64 string',
      suggestedOptions: { mode: 'decode' },
    };
  }

  return null;
}

export function loadFavoriteToolIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return ['pdf-studio', 'zip-archive', 'json-format', 'yaml-json', 'qr-generator', 'currency-live'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return ['pdf-studio', 'zip-archive', 'json-format', 'yaml-json'];
  }
}

export function toggleFavoriteToolId(toolId: string): string[] {
  const current = loadFavoriteToolIds();
  const next = current.includes(toolId)
    ? current.filter((id) => id !== toolId)
    : [toolId, ...current].slice(0, 12);
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function loadRecentToolIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function recordRecentToolId(toolId: string): string[] {
  const current = loadRecentToolIds();
  const next = [toolId, ...current.filter((id) => id !== toolId)].slice(0, 8);
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}
