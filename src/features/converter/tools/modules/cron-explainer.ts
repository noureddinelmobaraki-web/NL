import cronstrue from 'cronstrue';
import type { TransformToolModule } from '../toolTypes';

const cronExplainerTool: TransformToolModule = {
  run(input, options) {
    const expr = input.trim();
    if (!expr) {
      return { output: '', meta: 'Enter a 5-part or 6-part Cron expression (e.g. */15 9-17 * * 1-5).' };
    }
    const use24HourTimeFormat = options.use24Hour !== false;
    const verbose = Boolean(options.verbose);

    try {
      const description = cronstrue.toString(expr, {
        use24HourTimeFormat,
        verbose,
        throwExceptionOnParseError: true,
      });

      const parts = expr.split(/\s+/);
      const labels =
        parts.length === 6
          ? ['SECOND', 'MINUTE', 'HOUR', 'DAY OF MONTH', 'MONTH', 'DAY OF WEEK']
          : ['MINUTE', 'HOUR', 'DAY OF MONTH', 'MONTH', 'DAY OF WEEK'];

      const breakdown = parts
        .map((part, i) => `${(labels[i] ?? `FIELD ${i + 1}`).padEnd(13, ' ')}: ${part}`)
        .join('\n');

      const output = `SCHEDULE\n${description}\n\nFIELDS (${parts.length}-PART)\n${breakdown}`;
      return {
        output,
        meta: `Valid Cron · ${parts.length} fields`,
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? `Invalid Cron: ${err.message}` : 'Invalid Cron expression.',
      };
    }
  },
};

export default cronExplainerTool;
