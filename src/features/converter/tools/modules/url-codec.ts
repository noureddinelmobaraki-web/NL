import type { TransformToolModule } from '../toolTypes';

const urlCodecTool: TransformToolModule = {
  run(input, options) {
    const trimmed = input.trim();
    if (!trimmed) {
      return { output: '', meta: 'Paste a URL, query string, or text to encode/decode.' };
    }
    const mode = String(options.mode ?? 'parse_query_json');

    try {
      if (mode === 'encode_component') {
        const out = encodeURIComponent(input);
        return { output: out, meta: `encodeURIComponent · ${out.length} chars` };
      }
      if (mode === 'decode_component') {
        const out = decodeURIComponent(input);
        return { output: out, meta: `decodeURIComponent · ${out.length} chars` };
      }

      const normalizedUrl = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://example.local/${trimmed.startsWith('?') ? trimmed : `?${trimmed}`}`;
      const url = new URL(normalizedUrl);
      const query: Record<string, string | string[]> = {};
      url.searchParams.forEach((value, key) => {
        if (key in query) {
          const existing = query[key];
          query[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
        } else {
          query[key] = value;
        }
      });

      const parsed = {
        href: /^https?:\/\//i.test(trimmed) ? url.href : trimmed,
        protocol: /^https?:\/\//i.test(trimmed) ? url.protocol : '',
        host: /^https?:\/\//i.test(trimmed) ? url.host : '',
        pathname: /^https?:\/\//i.test(trimmed) ? url.pathname : '',
        hash: url.hash,
        query,
      };

      return {
        output: JSON.stringify(parsed, null, 2),
        meta: `Parsed URL · ${Object.keys(query).length} query param(s)`,
        downloadName: 'url-parsed.json',
        downloadMime: 'application/json',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'URL processing failed.',
      };
    }
  },
};

export default urlCodecTool;
