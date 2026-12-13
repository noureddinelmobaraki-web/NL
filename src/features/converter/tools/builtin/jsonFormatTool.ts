import type { TransformToolModule } from '../toolTypes';

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      sorted[key] = sortKeysDeep(record[key]);
    }
    return sorted;
  }
  return value;
}

const jsonFormatTool: TransformToolModule = {
  run(input, options) {
    const trimmed = input.trim();
    if (!trimmed) {
      return { output: '', meta: 'Paste JSON to validate or format.' };
    }
    try {
      const parsed = JSON.parse(trimmed);
      const mode = String(options.mode ?? 'pretty');
      const indent = Math.max(0, Math.min(8, Number(options.indent ?? 2)));
      const sortKeys = Boolean(options.sortKeys);
      const target = sortKeys ? sortKeysDeep(parsed) : parsed;

      const output =
        mode === 'minify' ? JSON.stringify(target) : JSON.stringify(target, null, indent);
      const rootType = Array.isArray(parsed)
        ? `Array (${parsed.length} items)`
        : parsed !== null && typeof parsed === 'object'
          ? `Object (${Object.keys(parsed as Record<string, unknown>).length} keys)`
          : typeof parsed;

      return {
        output,
        meta: `Valid JSON · ${rootType} · ${output.length.toLocaleString()} chars`,
        downloadName: mode === 'minify' ? 'formatted.min.json' : 'formatted.json',
        downloadMime: 'application/json',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON payload.',
      };
    }
  },
};

export default jsonFormatTool;
