import type { TransformToolModule } from '../toolTypes';

function toPascalCase(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]+/g, ' ').trim();
  if (!cleaned) return 'Item';
  const result = cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
  return /^[0-9]/.test(result) ? `T${result}` : result;
}

function safePropName(key: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

const jsonToTsTool: TransformToolModule = {
  run(input, options) {
    const trimmed = input.trim();
    if (!trimmed) {
      return { output: '', meta: 'Paste sample JSON to generate TypeScript interfaces.' };
    }
    const rootName = toPascalCase(String(options.rootName ?? 'RootPayload'));
    const exportKeyword = options.exportAll !== false ? 'export ' : '';

    try {
      const parsed = JSON.parse(trimmed);
      const declarations: string[] = [];
      const seenNames = new Set<string>();

      const uniqueName = (base: string): string => {
        let candidate = toPascalCase(base);
        let counter = 2;
        while (seenNames.has(candidate)) {
          candidate = `${toPascalCase(base)}${counter}`;
          counter += 1;
        }
        seenNames.add(candidate);
        return candidate;
      };

      const inferType = (value: unknown, hint: string): string => {
        if (value === null) return 'null';
        if (Array.isArray(value)) {
          if (value.length === 0) return 'unknown[]';
          const elementTypes = new Set<string>();
          const objectSamples = value.filter(
            (item): item is Record<string, unknown> =>
              item !== null && typeof item === 'object' && !Array.isArray(item)
          );
          if (objectSamples.length === value.length) {
            const merged: Record<string, unknown> = {};
            const counts: Record<string, number> = {};
            for (const obj of objectSamples) {
              for (const [k, v] of Object.entries(obj)) {
                counts[k] = (counts[k] ?? 0) + 1;
                if (!(k in merged) || merged[k] === null) {
                  merged[k] = v;
                }
              }
            }
            const itemIface = buildInterface(merged, `${hint}Item`, counts, objectSamples.length);
            return `${itemIface}[]`;
          }
          for (const item of value) {
            elementTypes.add(inferType(item, `${hint}Item`));
          }
          const union = Array.from(elementTypes).join(' | ');
          return elementTypes.size > 1 ? `(${union})[]` : `${union}[]`;
        }
        if (typeof value === 'object') {
          return buildInterface(value as Record<string, unknown>, hint);
        }
        return typeof value;
      };

      const buildInterface = (
        obj: Record<string, unknown>,
        hint: string,
        counts?: Record<string, number>,
        totalSamples?: number
      ): string => {
        const name = uniqueName(hint);
        const lines: string[] = [`${exportKeyword}interface ${name} {`];
        for (const [key, val] of Object.entries(obj)) {
          const optional = counts && totalSamples && (counts[key] ?? 0) < totalSamples ? '?' : '';
          const fieldType = inferType(val, key);
          lines.push(`  ${safePropName(key)}${optional}: ${fieldType};`);
        }
        lines.push('}');
        declarations.push(lines.join('\n'));
        return name;
      };

      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        buildInterface(parsed as Record<string, unknown>, rootName);
      } else {
        const rootType = inferType(parsed, rootName);
        declarations.push(`${exportKeyword}type ${rootName} = ${rootType};`);
      }

      const output = declarations.reverse().join('\n\n');
      return {
        output,
        meta: `Generated ${declarations.length} TypeScript declaration(s)`,
        downloadName: `${rootName.toLowerCase()}.d.ts`,
        downloadMime: 'text/typescript',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'JSON parse error.',
      };
    }
  },
};

export default jsonToTsTool;
