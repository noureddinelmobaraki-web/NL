import { marked } from 'marked';
import TurndownService from 'turndown';
import type { TransformToolModule } from '../toolTypes';

const markdownHtmlTool: TransformToolModule = {
  async run(input, options) {
    if (!input.trim()) {
      return { output: '', meta: 'Paste Markdown or HTML to convert.' };
    }
    const direction = String(options.direction ?? 'md_to_html');
    const gfm = options.gfm !== false;

    try {
      if (direction === 'html_to_md') {
        const turndown = new TurndownService({
          headingStyle: 'atx',
          codeBlockStyle: 'fenced',
        });
        const md = turndown.turndown(input);
        return {
          output: md,
          meta: `HTML -> Markdown · ${md.length.toLocaleString()} chars`,
          downloadName: 'converted.md',
          downloadMime: 'text/markdown',
        };
      }

      const html = await marked.parse(input, { gfm, breaks: false });
      return {
        output: html.trim(),
        meta: `Markdown -> HTML (${gfm ? 'GFM' : 'Standard'}) · ${html.length.toLocaleString()} chars`,
        downloadName: 'converted.html',
        downloadMime: 'text/html',
      };
    } catch (err) {
      return {
        output: '',
        error: err instanceof Error ? err.message : 'Markdown/HTML conversion failed.',
      };
    }
  },
};

export default markdownHtmlTool;
