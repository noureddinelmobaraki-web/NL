import { ulid } from 'ulid';
import type { TransformToolModule } from '../toolTypes';

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{}';

function randomInt(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

function generatePassword(length: number, includeSymbols: boolean): string {
  const pool = LOWER + UPPER + DIGITS + (includeSymbols ? SYMBOLS : '');
  const out: string[] = [];
  for (let i = 0; i < length; i += 1) {
    out.push(pool[randomInt(pool.length)]);
  }
  return out.join('');
}

function generateHexToken(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const idPasswordGenTool: TransformToolModule = {
  run(_input, options) {
    const mode = String(options.mode ?? 'uuid_v4');
    const count = Math.max(1, Math.min(50, Number(options.count ?? 5)));
    const length = Math.max(8, Math.min(128, Number(options.length ?? 24)));
    const includeSymbols = options.includeSymbols !== false;

    const results: string[] = [];
    for (let i = 0; i < count; i += 1) {
      if (mode === 'ulid') {
        results.push(ulid());
      } else if (mode === 'password') {
        results.push(generatePassword(length, includeSymbols));
      } else if (mode === 'hex_token') {
        results.push(generateHexToken(Math.max(8, Math.floor(length / 2))));
      } else {
        results.push(crypto.randomUUID());
      }
    }

    return {
      output: results.join('\n'),
      meta: `Generated ${count} ${mode.toUpperCase()} item(s) via Web Crypto CSPRNG`,
      downloadName: `generated-${mode}.txt`,
      downloadMime: 'text/plain',
    };
  },
};

export default idPasswordGenTool;
