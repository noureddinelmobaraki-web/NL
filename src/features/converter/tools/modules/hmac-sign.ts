import type { TransformToolModule } from '../toolTypes';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

const hmacSignTool: TransformToolModule = {
  async run(input, options) {
    const secret = String(options.secret ?? '');
    const algorithm = String(options.algorithm ?? 'SHA-256');
    const encoding = String(options.encoding ?? 'hex');

    if (!secret) {
      return {
        output: '',
        error: 'Enter a secret key in the options bar to compute an HMAC signature.',
      };
    }

    if (typeof crypto === 'undefined' || !crypto.subtle) {
      return {
        output: '',
        error: 'Web Crypto Subtle API is unavailable in this environment.',
      };
    }

    try {
      const encoder = new TextEncoder();
      const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: { name: algorithm } },
        false,
        ['sign']
      );
      const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(input));
      const bytes = new Uint8Array(signature);
      const output = encoding === 'base64' ? bytesToBase64(bytes) : bytesToHex(bytes);

      return {
        output,
        meta: `HMAC-${algorithm} (${encoding.toUpperCase()}) · ${bytes.byteLength * 8}-bit MAC`,
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'HMAC signing failed.',
      };
    }
  },
};

export default hmacSignTool;
