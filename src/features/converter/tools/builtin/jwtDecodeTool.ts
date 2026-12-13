import type { TransformToolModule } from '../toolTypes';

function decodeBase64UrlSegment(segment: string): unknown {
  let normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  if (pad === 2) normalized += '==';
  else if (pad === 3) normalized += '=';
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  return JSON.parse(text);
}

const jwtDecodeTool: TransformToolModule = {
  run(input) {
    const token = input.trim().replace(/^Bearer\s+/i, '');
    if (!token) {
      return { output: '', meta: 'Paste a JWT token (header.payload.signature) to inspect locally.' };
    }
    const parts = token.split('.');
    if (parts.length < 2 || parts.length > 3) {
      return {
        output: '',
        error: 'Invalid JWT structure. Expected 2 or 3 dot-separated Base64URL segments.',
      };
    }
    try {
      const header = decodeBase64UrlSegment(parts[0]);
      const payload = decodeBase64UrlSegment(parts[1]) as Record<string, unknown>;
      const timing: Record<string, string> = {};
      if (typeof payload.iat === 'number') {
        timing.issuedAt = new Date(payload.iat * 1000).toISOString();
      }
      if (typeof payload.nbf === 'number') {
        timing.notBefore = new Date(payload.nbf * 1000).toISOString();
      }
      let expiryMeta = 'No exp claim';
      if (typeof payload.exp === 'number') {
        const expMs = payload.exp * 1000;
        timing.expiresAt = new Date(expMs).toISOString();
        expiryMeta = expMs < Date.now() ? 'EXPIRED' : 'ACTIVE (unverified signature)';
      }

      const inspected = {
        header,
        payload,
        timing,
        signaturePresent: Boolean(parts[2]),
        note: 'Decoded 100% locally in browser. Cryptographic signature is not verified.',
      };

      return {
        output: JSON.stringify(inspected, null, 2),
        meta: `JWT Decoded · ${expiryMeta}`,
        downloadName: 'jwt-decoded.json',
        downloadMime: 'application/json',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? `JWT decode error: ${err.message}` : 'Failed to decode JWT.',
      };
    }
  },
};

export default jwtDecodeTool;
