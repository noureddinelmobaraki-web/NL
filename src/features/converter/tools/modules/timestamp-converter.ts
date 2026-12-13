import type { TransformToolModule } from '../toolTypes';

function formatRelative(dateMs: number): string {
  const diffSec = Math.round((dateMs - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const suffix = diffSec >= 0 ? 'from now' : 'ago';
  if (abs < 60) return `${abs}s ${suffix}`;
  if (abs < 3600) return `${Math.round(abs / 60)}m ${suffix}`;
  if (abs < 86400) return `${Math.round(abs / 3600)}h ${suffix}`;
  return `${Math.round(abs / 86400)}d ${suffix}`;
}

const timestampConverterTool: TransformToolModule = {
  run(input, options) {
    const raw = input.trim();
    const tz = String(options.timezone ?? 'UTC');

    let date: Date;
    if (!raw || raw.toLowerCase() === 'now') {
      date = new Date();
    } else if (/^-?\d+(\.\d+)?$/.test(raw)) {
      const num = Number(raw);
      // Treat 13+ digits (or abs >= 1e11) as milliseconds, otherwise seconds
      const ms = Math.abs(num) >= 1e11 ? num : num * 1000;
      date = new Date(ms);
    } else {
      date = new Date(raw);
    }

    if (Number.isNaN(date.getTime())) {
      return {
        output: '',
        error: 'Unrecognized timestamp. Try Unix seconds (1710000000), ms, ISO-8601, or "now".',
      };
    }

    let formattedTz = date.toUTCString();
    try {
      formattedTz = new Intl.DateTimeFormat('en-US', {
        timeZone: tz === 'local' ? undefined : tz,
        dateStyle: 'full',
        timeStyle: 'long',
      }).format(date);
    } catch {
      formattedTz = date.toUTCString();
    }

    const unixSec = Math.floor(date.getTime() / 1000);
    const unixMs = date.getTime();
    const output = [
      `UNIX SECONDS : ${unixSec}`,
      `UNIX MILLIS  : ${unixMs}`,
      `ISO 8601 UTC : ${date.toISOString()}`,
      `RFC 2822 UTC : ${date.toUTCString()}`,
      `ZONE (${tz.toUpperCase()}) : ${formattedTz}`,
      `RELATIVE     : ${formatRelative(unixMs)}`,
    ].join('\n');

    return {
      output,
      meta: `Parsed ${date.toISOString()}`,
    };
  },
};

export default timestampConverterTool;
