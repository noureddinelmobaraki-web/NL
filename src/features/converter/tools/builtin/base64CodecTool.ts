import type { TransformToolModule } from '../toolTypes';

function utf8ToBase64(text: string, urlSafe: boolean): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  let encoded = btoa(binary);
  if (urlSafe) {
    encoded = encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
  return encoded;
}

function base64ToUtf8(raw: string): string {
  let normalized = raw.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  if (pad === 2) normalized += '==';
  else if (pad === 3) normalized += '=';
  else if (pad === 1) throw new Error('Invalid Base64 length.');

  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

const base64CodecTool: TransformToolModule = {
  run(input, options) {
    if (!input) {
      return { output: '', meta: 'Enter text or Base64 data.' };
    }
    const mode = String(options.mode ?? 'encode');
    const urlSafe = Boolean(options.urlSafe);
    try {
      if (mode === 'decode') {
        const decoded = base64ToUtf8(input);
        return {
          output: decoded,
          meta: `Decoded UTF-8 · ${decoded.length.toLocaleString()} chars`,
          downloadName: 'decoded.txt',
          downloadMime: 'text/plain',
        };
      }
      const encoded = utf8ToBase64(input, urlSafe);
      return {
        output: encoded,
        meta: `${urlSafe ? 'Base64URL' : 'Base64'} encoded · ${encoded.length.toLocaleString()} chars`,
        downloadName: 'encoded.b64.txt',
        downloadMime: 'text/plain',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'Base64 conversion failed.',
      };
    }
  },
};

export default base64CodecTool;
