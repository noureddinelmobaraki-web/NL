import type { TransformToolModule } from '../toolTypes';

const HTML_ENCODE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const HTML_DECODE_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

function encodeHtmlEntities(str: string): string {
  return str.replace(/[&<>"']/g, (ch) => HTML_ENCODE_MAP[ch] ?? ch);
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (match) => HTML_DECODE_MAP[match.toLowerCase()] ?? match)
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

function escapeUnicode(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    out += code > 127 ? `\\u${code.toString(16).padStart(4, '0')}` : str[i];
  }
  return out;
}

function unescapeUnicode(str: string): string {
  return str
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

const htmlUnicodeCodecTool: TransformToolModule = {
  run(input, options) {
    if (!input) {
      return { output: '', meta: 'Enter HTML entities or Unicode text.' };
    }
    const mode = String(options.mode ?? 'html_encode');

    try {
      let output = '';
      if (mode === 'html_decode') {
        output = decodeHtmlEntities(input);
      } else if (mode === 'unicode_escape') {
        output = escapeUnicode(input);
      } else if (mode === 'unicode_unescape') {
        output = unescapeUnicode(input);
      } else {
        output = encodeHtmlEntities(input);
      }

      return {
        output,
        meta: `${mode.replace(/_/g, ' ').toUpperCase()} · ${output.length} chars`,
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'Entity/Unicode conversion failed.',
      };
    }
  },
};

export default htmlUnicodeCodecTool;
