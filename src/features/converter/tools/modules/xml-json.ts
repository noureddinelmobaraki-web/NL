import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import type { TransformToolModule } from '../toolTypes';

const xmlJsonTool: TransformToolModule = {
  run(input, options) {
    const trimmed = input.trim();
    if (!trimmed) {
      return { output: '', meta: 'Paste XML or JSON to convert.' };
    }
    const direction = String(options.direction ?? 'xml_to_json');
    const ignoreAttributes = Boolean(options.ignoreAttributes);
    const indent = Math.max(2, Math.min(4, Number(options.indent ?? 2)));

    try {
      if (direction === 'json_to_xml') {
        const parsed = JSON.parse(trimmed);
        const builder = new XMLBuilder({
          ignoreAttributes,
          format: true,
          indentBy: ' '.repeat(indent),
          suppressEmptyNode: false,
        });
        const xmlOut = builder.build(parsed);
        return {
          output: xmlOut,
          meta: `JSON -> XML · ${ignoreAttributes ? 'no attrs' : 'with attrs'}`,
          downloadName: 'converted.xml',
          downloadMime: 'application/xml',
        };
      }

      const parser = new XMLParser({
        ignoreAttributes,
        attributeNamePrefix: '@_',
        parseTagValue: true,
        trimValues: true,
      });
      const parsed = parser.parse(trimmed);
      return {
        output: JSON.stringify(parsed, null, indent),
        meta: `XML -> JSON · ${ignoreAttributes ? 'no attrs' : 'with attrs'}`,
        downloadName: 'converted.json',
        downloadMime: 'application/json',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'XML/JSON conversion failed.',
      };
    }
  },
};

export default xmlJsonTool;
