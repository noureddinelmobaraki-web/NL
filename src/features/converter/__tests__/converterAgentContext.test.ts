import { describe, expect, it } from 'vitest';
import {
  buildFullConverterAgentPrompt,
  CONVERTER_AGENT_TOOL_DOCS,
  parseAndValidateAgentAction,
} from '../agent/converterAgentContext';
import { CONVERTER_TOOLS } from '../tools/toolRegistry';

describe('Converter Phase 4 AI Agent Context Manifest & Validator', () => {
  it('documents every single tool from the live tool registry', () => {
    expect(CONVERTER_AGENT_TOOL_DOCS.length).toBe(CONVERTER_TOOLS.length);
    const { systemPrompt, userMessage } = buildFullConverterAgentPrompt('merge loaded PDFs', {
      activeView: 'dropzone',
      activeToolId: null,
      executionMode: 'local',
      queuedFiles: [
        { name: 'a.pdf', extension: 'pdf', sizeKb: 120, category: 'pdf' },
        { name: 'b.pdf', extension: 'pdf', sizeKb: 95, category: 'pdf' },
      ],
    });
    expect(systemPrompt).toContain('pdf-studio');
    expect(systemPrompt).toContain('zip-archive');
    expect(systemPrompt).toContain('cron-explainer');
    expect(userMessage).toContain('a.pdf');
    expect(userMessage).toContain('b.pdf');
  });

  it('parses and validates structured JSON actions including fenced output', () => {
    const pdfAction = parseAndValidateAgentAction(
      '```json\n{"action":"run_pdf_action","subMode":"split","pageRange":"1-3","autoStart":true,"reply":"Extracting pages 1-3."}\n```'
    );
    expect(pdfAction).toEqual({
      action: 'run_pdf_action',
      subMode: 'split',
      pageRange: '1-3',
      degrees: undefined,
      watermarkText: undefined,
      opacity: undefined,
      title: undefined,
      author: undefined,
      stripMetadata: undefined,
      pageSize: undefined,
      autoStart: true,
      reply: 'Extracting pages 1-3.',
    });

    const mediaAction = parseAndValidateAgentAction(
      '{"action":"convert_file","targetFormat":".WEBP","quality":85,"engine":"local","reply":"Converting to WebP."}'
    );
    expect(mediaAction.action).toBe('convert_file');
    if (mediaAction.action === 'convert_file') {
      expect(mediaAction.targetFormat).toBe('webp');
      expect(mediaAction.quality).toBe(85);
    }
  });

  it('safely falls back when an AI hallucinates an unknown toolId or emits plain text', () => {
    const unknownTool = parseAndValidateAgentAction(
      '{"action":"open_and_run_tool","toolId":"non-existent-tool","reply":"Opening..."}'
    );
    expect(unknownTool.action).toBe('open_browse_tools');

    const plain = parseAndValidateAgentAction('Just drop any media or PDF file into the bay.');
    expect(plain.action).toBe('explain');
    expect(plain.reply).toContain('drop any media');
  });
});
