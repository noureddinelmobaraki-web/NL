import type { TransformToolModule } from '../toolTypes';

function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const webcryptoHashTool: TransformToolModule = {
  async run(input, options) {
    const algorithm = String(options.algorithm ?? 'SHA-256');
    const uppercase = Boolean(options.uppercase);
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      return {
        output: '',
        error: 'Web Crypto Subtle API is unavailable in this environment.',
      };
    }
    const bytes = new TextEncoder().encode(input);
    const algos = algorithm === 'ALL' ? ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'] : [algorithm];
    const lines: string[] = [];

    for (const alg of algos) {
      const digest = await crypto.subtle.digest(alg, bytes);
      const hex = bufferToHex(digest);
      const formatted = uppercase ? hex.toUpperCase() : hex;
      lines.push(algos.length > 1 ? `${alg.padEnd(8, ' ')}: ${formatted}` : formatted);
    }

    return {
      output: lines.join('\n'),
      meta: `Web Crypto ${algorithm} · ${bytes.byteLength} input bytes`,
      downloadName: `hash-${algorithm.toLowerCase()}.txt`,
      downloadMime: 'text/plain',
    };
  },
};

export default webcryptoHashTool;
