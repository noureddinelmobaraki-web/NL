import { format as formatSql, type SqlLanguage } from 'sql-formatter';
import type { TransformToolModule } from '../toolTypes';

const ALLOWED_DIALECTS = new Set<SqlLanguage>([
  'sql',
  'postgresql',
  'mysql',
  'sqlite',
  'tsql',
  'bigquery',
]);

const sqlFormatTool: TransformToolModule = {
  run(input, options) {
    const trimmed = input.trim();
    if (!trimmed) {
      return { output: '', meta: 'Paste SQL to format cleanly.' };
    }
    const rawDialect = String(options.dialect ?? 'postgresql') as SqlLanguage;
    const language: SqlLanguage = ALLOWED_DIALECTS.has(rawDialect) ? rawDialect : 'sql';
    const keywordCase = String(options.keywordCase ?? 'upper') as 'upper' | 'lower' | 'preserve';
    const tabWidth = Math.max(2, Math.min(4, Number(options.indent ?? 2)));

    try {
      const formatted = formatSql(trimmed, {
        language,
        keywordCase,
        tabWidth,
      });
      return {
        output: formatted,
        meta: `SQL Formatted · ${language.toUpperCase()} · keywords ${keywordCase}`,
        downloadName: 'formatted.sql',
        downloadMime: 'application/sql',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'SQL formatting failed.',
      };
    }
  },
};

export default sqlFormatTool;
