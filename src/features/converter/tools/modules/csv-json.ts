import Papa from 'papaparse';
import type { TransformToolModule } from '../toolTypes';

const csvJsonTool: TransformToolModule = {
  run(input, options) {
    const trimmed = input.trim();
    if (!trimmed) {
      return { output: '', meta: 'Paste CSV/TSV or a JSON array of objects.' };
    }
    const direction = String(options.direction ?? 'csv_to_json');
    const delimiterOpt = String(options.delimiter ?? 'auto');
    const header = options.header !== false;
    const delimiter =
      delimiterOpt === 'tab' ? '\t' : delimiterOpt === 'auto' ? '' : delimiterOpt;

    try {
      if (direction === 'json_to_csv') {
        const parsed = JSON.parse(trimmed);
        const rows = Array.isArray(parsed) ? parsed : [parsed];
        const csvOut = Papa.unparse(rows, {
          delimiter: delimiter || ',',
          header,
        });
        return {
          output: csvOut,
          meta: `JSON -> CSV · ${rows.length} rows`,
          downloadName: 'converted.csv',
          downloadMime: 'text/csv',
        };
      }

      const result = Papa.parse(trimmed, {
        header,
        skipEmptyLines: true,
        dynamicTyping: true,
        delimiter: delimiter || undefined,
      });

      if (result.errors.length > 0 && result.data.length === 0) {
        return {
          output: '',
          error: result.errors[0]?.message || 'CSV parsing error.',
        };
      }

      return {
        output: JSON.stringify(result.data, null, 2),
        meta: `CSV -> JSON · ${result.data.length} rows · delimiter "${result.meta.delimiter || ','}"`,
        downloadName: 'converted.json',
        downloadMime: 'application/json',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'CSV/JSON conversion failed.',
      };
    }
  },
};

export default csvJsonTool;
