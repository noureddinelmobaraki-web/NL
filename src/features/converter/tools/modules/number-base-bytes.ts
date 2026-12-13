import type { TransformToolModule } from '../toolTypes';

const DECIMAL_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
const BINARY_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];

function formatUnits(bytes: number, base: 1000 | 1024, units: string[]): string[] {
  return units.map((unit, idx) => {
    const val = bytes / Math.pow(base, idx);
    const formatted =
      val >= 1000
        ? val.toLocaleString('en-US', { maximumFractionDigits: 2 })
        : val.toLocaleString('en-US', { maximumFractionDigits: 4 });
    return `${unit.padEnd(4, ' ')}: ${formatted} ${unit}`;
  });
}

function parseByteInput(raw: string): number | null {
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]{0,3})$/);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] || 'B').toLowerCase();
  const multipliers: Record<string, number> = {
    b: 1,
    kb: 1e3,
    mb: 1e6,
    gb: 1e9,
    tb: 1e12,
    pb: 1e15,
    kib: 1024,
    mib: 1024 ** 2,
    gib: 1024 ** 3,
    tib: 1024 ** 4,
    pib: 1024 ** 5,
  };
  const factor = multipliers[unit];
  return factor ? value * factor : null;
}

const numberBaseBytesTool: TransformToolModule = {
  run(input, options) {
    const raw = input.trim();
    if (!raw) {
      return { output: '', meta: 'Enter an integer (e.g. 255, 0xFF, 0b1010) or byte size (e.g. 1024 MiB).' };
    }
    const mode = String(options.mode ?? 'number_base');

    if (mode === 'bytes') {
      const bytes = parseByteInput(raw);
      if (bytes === null || !Number.isFinite(bytes)) {
        return {
          output: '',
          error: 'Invalid byte value. Try formats like "1048576", "256 MB", or "2 GiB".',
        };
      }
      const lines = [
        `RAW BYTES : ${Math.round(bytes).toLocaleString('en-US')} B`,
        `BITS      : ${Math.round(bytes * 8).toLocaleString('en-US')} b`,
        '',
        '--- BINARY (IEC 1024) ---',
        ...formatUnits(bytes, 1024, BINARY_UNITS),
        '',
        '--- DECIMAL (SI 1000) ---',
        ...formatUnits(bytes, 1000, DECIMAL_UNITS),
      ];
      return {
        output: lines.join('\n'),
        meta: `Converted ${raw} (${Math.round(bytes).toLocaleString('en-US')} bytes)`,
      };
    }

    // Number base conversion using BigInt
    const fromBase = String(options.fromBase ?? 'auto');
    try {
      let value: bigint;
      const cleaned = raw.replace(/[_\s,]/g, '');
      if (fromBase === 'auto') {
        if (/^-?0x[0-9a-f]+$/i.test(cleaned)) {
          value = BigInt(cleaned);
        } else if (/^-?0b[01]+$/i.test(cleaned)) {
          value = BigInt(cleaned);
        } else if (/^-?0o[0-7]+$/i.test(cleaned)) {
          value = BigInt(cleaned);
        } else if (/^-?\d+$/.test(cleaned)) {
          value = BigInt(cleaned);
        } else if (/^[0-9a-f]+$/i.test(cleaned)) {
          value = BigInt(`0x${cleaned}`);
        } else {
          throw new Error('Could not detect numeric base.');
        }
      } else {
        const neg = cleaned.startsWith('-');
        const body = neg ? cleaned.slice(1) : cleaned;
        const prefix = fromBase === '16' ? '0x' : fromBase === '8' ? '0o' : fromBase === '2' ? '0b' : '';
        const parsed = BigInt(`${prefix}${body}`);
        value = neg ? -parsed : parsed;
      }

      const absSign = value < 0n ? '-' : '';
      const mag = value < 0n ? -value : value;
      const output = [
        `DECIMAL (10) : ${value.toString(10)}`,
        `HEX     (16) : ${absSign}0x${mag.toString(16).toUpperCase()}`,
        `BINARY   (2) : ${absSign}0b${mag.toString(2)}`,
        `OCTAL    (8) : ${absSign}0o${mag.toString(8)}`,
        `BASE36  (36) : ${absSign}${mag.toString(36).toUpperCase()}`,
      ].join('\n');

      return {
        output,
        meta: `Radix conversion complete (${mag.toString(2).length} bits)`,
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'Invalid number for selected radix.',
      };
    }
  },
};

export default numberBaseBytesTool;
