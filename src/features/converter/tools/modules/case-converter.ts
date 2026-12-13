import {
  camelCase,
  capitalCase,
  constantCase,
  dotCase,
  kebabCase,
  pascalCase,
  pathCase,
  sentenceCase,
  snakeCase,
} from 'change-case';
import type { TransformToolModule } from '../toolTypes';

function convertSingle(line: string, targetCase: string): string {
  switch (targetCase) {
    case 'camel':
      return camelCase(line);
    case 'pascal':
      return pascalCase(line);
    case 'snake':
      return snakeCase(line);
    case 'kebab':
      return kebabCase(line);
    case 'constant':
      return constantCase(line);
    case 'dot':
      return dotCase(line);
    case 'path':
      return pathCase(line);
    case 'title':
      return capitalCase(line);
    case 'sentence':
      return sentenceCase(line);
    case 'upper':
      return line.toUpperCase();
    case 'lower':
      return line.toLowerCase();
    default:
      return camelCase(line);
  }
}

const caseConverterTool: TransformToolModule = {
  run(input, options) {
    if (!input.trim()) {
      return { output: '', meta: 'Enter identifiers or sentences (one per line).' };
    }
    const targetCase = String(options.targetCase ?? 'camel');
    const perLine = options.perLine !== false;

    if (targetCase === 'all') {
      const sample = input.trim();
      const rows = [
        `camelCase     : ${camelCase(sample)}`,
        `PascalCase    : ${pascalCase(sample)}`,
        `snake_case    : ${snakeCase(sample)}`,
        `kebab-case    : ${kebabCase(sample)}`,
        `CONSTANT_CASE : ${constantCase(sample)}`,
        `dot.case      : ${dotCase(sample)}`,
        `path/case     : ${pathCase(sample)}`,
        `Title Case    : ${capitalCase(sample)}`,
        `Sentence case : ${sentenceCase(sample)}`,
      ];
      return {
        output: rows.join('\n'),
        meta: 'All 9 identifier formats generated',
      };
    }

    if (perLine) {
      const lines = input.split(/\r?\n/);
      const converted = lines.map((line) => (line.trim() ? convertSingle(line, targetCase) : ''));
      return {
        output: converted.join('\n'),
        meta: `Converted ${lines.length} line(s) to ${targetCase}`,
      };
    }

    const out = convertSingle(input, targetCase);
    return {
      output: out,
      meta: `Converted text to ${targetCase}`,
    };
  },
};

export default caseConverterTool;
