import { dump as dumpYaml, load as loadYaml } from 'js-yaml';
import type { TransformToolModule } from '../toolTypes';

const yamlJsonTool: TransformToolModule = {
  run(input, options) {
    const trimmed = input.trim();
    if (!trimmed) {
      return { output: '', meta: 'Paste YAML or JSON to convert.' };
    }
    const direction = String(options.direction ?? 'yaml_to_json');
    const indent = Math.max(2, Math.min(4, Number(options.indent ?? 2)));
    const sortKeys = Boolean(options.sortKeys);

    try {
      if (direction === 'json_to_yaml') {
        const parsed = JSON.parse(trimmed);
        const yamlOut = dumpYaml(parsed, {
          indent,
          sortKeys,
          lineWidth: 100,
          noRefs: true,
        });
        return {
          output: yamlOut,
          meta: `JSON -> YAML · indent ${indent}`,
          downloadName: 'converted.yaml',
          downloadMime: 'text/yaml',
        };
      }

      const parsed = loadYaml(trimmed);
      const jsonOut = JSON.stringify(parsed, null, indent);
      return {
        output: jsonOut ?? 'null',
        meta: `YAML -> JSON · indent ${indent}`,
        downloadName: 'converted.json',
        downloadMime: 'application/json',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'YAML/JSON conversion failed.',
      };
    }
  },
};

export default yamlJsonTool;
