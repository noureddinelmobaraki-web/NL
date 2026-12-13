import type { TransformToolModule } from '../toolTypes';

const textLinesInspectorTool: TransformToolModule = {
  run(input, options) {
    if (!input) {
      return { output: '', meta: 'Paste text or list lines to clean, sort, or inspect.' };
    }
    const mode = String(options.mode ?? 'stats');
    const lines = input.split(/\r?\n/);

    if (mode === 'stats') {
      const chars = input.length;
      const bytes = new TextEncoder().encode(input).byteLength;
      const words = input.trim() ? input.trim().split(/\s+/).length : 0;
      const nonEmptyLines = lines.filter((l) => l.trim().length > 0).length;
      const uniqueLines = new Set(lines).size;
      const readMinutes = Math.max(1, Math.ceil(words / 200));

      const report = [
        `CHARACTERS     : ${chars.toLocaleString()}`,
        `UTF-8 BYTES    : ${bytes.toLocaleString()} B`,
        `WORDS          : ${words.toLocaleString()}`,
        `TOTAL LINES    : ${lines.length.toLocaleString()}`,
        `NON-EMPTY LINES: ${nonEmptyLines.toLocaleString()}`,
        `UNIQUE LINES   : ${uniqueLines.toLocaleString()}`,
        `EST. READ TIME : ~${readMinutes} min`,
      ].join('\n');

      return {
        output: report,
        meta: `${words} words · ${lines.length} lines · ${bytes} bytes`,
      };
    }

    let processed = [...lines];
    if (mode === 'dedupe') {
      const seen = new Set<string>();
      processed = processed.filter((line) => {
        if (seen.has(line)) return false;
        seen.add(line);
        return true;
      });
    } else if (mode === 'sort_asc') {
      processed.sort((a, b) => a.localeCompare(b));
    } else if (mode === 'sort_desc') {
      processed.sort((a, b) => b.localeCompare(a));
    } else if (mode === 'trim_empty') {
      processed = processed.map((l) => l.trim()).filter((l) => l.length > 0);
    } else if (mode === 'number_lines') {
      const width = String(processed.length).length;
      processed = processed.map((l, idx) => `${String(idx + 1).padStart(width, '0')}. ${l}`);
    }

    return {
      output: processed.join('\n'),
      meta: `${mode.replace(/_/g, ' ').toUpperCase()} · ${lines.length} -> ${processed.length} lines`,
    };
  },
};

export default textLinesInspectorTool;
