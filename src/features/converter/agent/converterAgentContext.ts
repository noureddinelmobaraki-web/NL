/**
 * Authoritative AI Agent Context Manifest & Execution Schema for /converter.
 * Drives `nemotron-3-ultra-550b` with full bilingual (Arabic + English) structured control
 * over media conversions, PDF Studio, ZIP Archive, all 26 registry tools, and page controls.
 */

import { CONVERTER_TOOLS, getToolById } from '../tools/toolRegistry';
import type { PdfStudioSubMode } from '../tools/toolTypes';

export type ConverterAgentAction =
  | {
      action: 'convert_file';
      targetFormat: string;
      engine?: 'local' | 'cloud' | 'auto';
      quality?: number;
      width?: number;
      height?: number;
      fps?: number;
      audioBitrate?: string;
      trimStartSec?: number;
      trimEndSec?: number;
      useAiFfmpegPlan?: boolean;
      autoStart?: boolean;
      reply: string;
    }
  | {
      action: 'run_pdf_action';
      subMode: PdfStudioSubMode;
      pageRange?: string;
      degrees?: 90 | 180 | 270;
      watermarkText?: string;
      opacity?: number;
      title?: string;
      author?: string;
      stripMetadata?: boolean;
      pageSize?: 'auto' | 'a4' | 'letter';
      autoStart?: boolean;
      reply: string;
    }
  | {
      action: 'run_zip_action';
      subMode: 'inspect' | 'create';
      compressionLevel?: 1 | 6 | 9;
      archiveName?: string;
      autoStart?: boolean;
      reply: string;
    }
  | {
      action: 'open_and_run_tool';
      toolId: string;
      input?: string;
      options?: Record<string, string | boolean | number>;
      autoRun?: boolean;
      reply: string;
    }
  | {
      action: 'open_browse_tools';
      query?: string;
      category?: string;
      reply: string;
    }
  | {
      action: 'page_control';
      command:
        | 'clear_queue'
        | 'download_all'
        | 'open_history'
        | 'close_tool'
        | 'switch_engine_local'
        | 'switch_engine_cloud';
      reply: string;
    }
  | {
      action: 'explain';
      reply: string;
    };

export interface ConverterAgentRuntimeState {
  activeView: 'dropzone' | 'media_queue' | 'tool';
  activeToolId: string | null;
  executionMode: 'local' | 'cloud';
  queuedFiles: Array<{
    name: string;
    extension: string;
    sizeKb: number;
    category: 'image' | 'audio' | 'video' | 'pdf' | 'zip' | 'data' | 'other';
  }>;
  pastedTextPreview?: string;
}

export const CONVERTER_AGENT_ACTION_SCHEMA = {
  actions: [
    'convert_file',
    'run_pdf_action',
    'run_zip_action',
    'open_and_run_tool',
    'open_browse_tools',
    'page_control',
    'explain',
  ],
  pdfSubModes: ['merge', 'split', 'rotate', 'watermark', 'images-to-pdf'],
  zipSubModes: ['inspect', 'create'],
  pageCommands: [
    'clear_queue',
    'download_all',
    'open_history',
    'close_tool',
    'switch_engine_local',
    'switch_engine_cloud',
  ],
} as const;

export const CONVERTER_AGENT_TOOL_DOCS: string[] = CONVERTER_TOOLS.map((tool) => {
  const opts = (tool.optionFields ?? [])
    .map((f) => {
      const vals = f.options ? `[${f.options.map((o) => o.value).join('|')}]` : f.type;
      return `${f.key}:${vals}`;
    })
    .join(', ');
  return `- ${tool.id} (${tool.category}/${tool.kind}): ${tool.shortName} — ${tool.description}${opts ? ` | options: { ${opts} }` : ''}`;
});

export const CONVERTER_AGENT_FEW_SHOT_EXAMPLES: Array<{
  user: string;
  assistantJson: ConverterAgentAction;
}> = [
  {
    user: 'Convert these images to WebP quality 85 and start now',
    assistantJson: {
      action: 'convert_file',
      targetFormat: 'webp',
      engine: 'local',
      quality: 85,
      autoStart: true,
      reply: 'Converting queued images to WebP at 85% quality locally.',
    },
  },
  {
    user: 'حول الفيديو إلى MP3 صوت فقط',
    assistantJson: {
      action: 'convert_file',
      targetFormat: 'mp3',
      engine: 'auto',
      autoStart: true,
      reply: 'Extracting MP3 audio from the loaded video.',
    },
  },
  {
    user: 'Merge all loaded PDFs',
    assistantJson: {
      action: 'run_pdf_action',
      subMode: 'merge',
      autoStart: true,
      reply: 'Merging all loaded PDF files locally with PDF Studio.',
    },
  },
  {
    user: 'استخرج الصفحات 1-3 من ملف PDF',
    assistantJson: {
      action: 'run_pdf_action',
      subMode: 'split',
      pageRange: '1-3',
      autoStart: true,
      reply: 'Extracting pages 1-3 locally in PDF Studio.',
    },
  },
  {
    user: 'Rotate PDF 90 degrees clockwise and stamp DRAFT',
    assistantJson: {
      action: 'run_pdf_action',
      subMode: 'rotate',
      degrees: 90,
      pageRange: 'all',
      autoStart: true,
      reply: 'Rotating all PDF pages 90 degrees clockwise.',
    },
  },
  {
    user: 'افحص محتويات ملف ZIP هذا',
    assistantJson: {
      action: 'run_zip_action',
      subMode: 'inspect',
      autoStart: true,
      reply: 'Opening ZIP Archive Inspector for the loaded archive.',
    },
  },
  {
    user: 'Explain cron */15 9-17 * * 1-5',
    assistantJson: {
      action: 'open_and_run_tool',
      toolId: 'cron-explainer',
      input: '*/15 9-17 * * 1-5',
      autoRun: true,
      reply: 'Explaining your Cron schedule in Cron Explainer.',
    },
  },
  {
    user: 'Generate 5 ULIDs',
    assistantJson: {
      action: 'open_and_run_tool',
      toolId: 'id-password-gen',
      options: { mode: 'ulid', count: 5 },
      autoRun: true,
      reply: 'Generating 5 sortable ULIDs with Web Crypto.',
    },
  },
];

export function buildFullConverterAgentPrompt(
  userCommand: string,
  state: ConverterAgentRuntimeState
): { systemPrompt: string; userMessage: string } {
  const filesSummary =
    state.queuedFiles.length > 0
      ? state.queuedFiles
          .map((f, i) => `${i + 1}. ${f.name} (.${f.extension}, ${f.sizeKb} KB, ${f.category})`)
          .join('\n')
      : 'None (cassette bay is empty)';

  const fewShots = CONVERTER_AGENT_FEW_SHOT_EXAMPLES.map(
    (ex) => `USER: ${ex.user}\nJSON: ${JSON.stringify(ex.assistantJson)}`
  ).join('\n\n');

  const systemPrompt = [
    'You are the NL Converter Deck hardware controller. Respond ONLY with a single valid JSON object (no markdown fences, no commentary outside JSON).',
    'Understand both English and Arabic user commands. Keep `reply` concise (1 short sentence).',
    'NEVER invent tool IDs or option keys outside the authoritative manifest below.',
    '',
    'ALLOWED ACTION SCHEMAS:',
    '1. {"action":"convert_file","targetFormat":"webp|png|jpg|avif|mp3|wav|ogg|m4a|mp4|webm|gif|srt|vtt|json|csv","engine":"local|cloud|auto","quality":1-100,"width":number,"height":number,"fps":number,"audioBitrate":"192k","trimStartSec":number,"trimEndSec":number,"useAiFfmpegPlan":boolean,"autoStart":boolean,"reply":"..."}',
    '2. {"action":"run_pdf_action","subMode":"merge|split|rotate|watermark|images-to-pdf","pageRange":"1-3|all","degrees":90|180|270,"watermarkText":"...","opacity":0.25,"title":"...","author":"...","stripMetadata":boolean,"pageSize":"auto|a4|letter","autoStart":boolean,"reply":"..."}',
    '3. {"action":"run_zip_action","subMode":"inspect|create","compressionLevel":1|6|9,"archiveName":"archive.zip","autoStart":boolean,"reply":"..."}',
    '4. {"action":"open_and_run_tool","toolId":"<exact id from registry>","input":"optional string","options":{},"autoRun":true,"reply":"..."}',
    '5. {"action":"open_browse_tools","query":"...","category":"all|pdf|media|data|code|security|text|time|color|finance","reply":"..."}',
    '6. {"action":"page_control","command":"clear_queue|download_all|open_history|close_tool|switch_engine_local|switch_engine_cloud","reply":"..."}',
    '7. {"action":"explain","reply":"..."}',
    '',
    'LIVE TOOL REGISTRY (26 TOOLS):',
    ...CONVERTER_AGENT_TOOL_DOCS,
    '',
    'FEW-SHOT EXAMPLES:',
    fewShots,
  ].join('\n');

  const userMessage = [
    'CURRENT WORKBENCH STATE:',
    `- activeView: ${state.activeView}`,
    `- activeToolId: ${state.activeToolId ?? 'none'}`,
    `- executionMode: ${state.executionMode}`,
    `- loadedFiles:\n${filesSummary}`,
    state.pastedTextPreview
      ? `- pastedTextPreview: ${JSON.stringify(state.pastedTextPreview.slice(0, 220))}`
      : '',
    '',
    `USER COMMAND: ${userCommand.trim()}`,
  ]
    .filter(Boolean)
    .join('\n');

  return { systemPrompt, userMessage };
}

function extractFirstJsonObject(raw: string): string | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = cleaned.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) return cleaned.slice(start, i + 1);
      }
    }
  }
  return null;
}

const VALID_PDF_MODES = new Set<PdfStudioSubMode>([
  'merge',
  'split',
  'rotate',
  'watermark',
  'images-to-pdf',
]);

const VALID_PAGE_COMMANDS = new Set([
  'clear_queue',
  'download_all',
  'open_history',
  'close_tool',
  'switch_engine_local',
  'switch_engine_cloud',
]);

export function parseAndValidateAgentAction(rawText: string): ConverterAgentAction {
  const jsonSlice = extractFirstJsonObject(rawText);
  if (!jsonSlice) {
    return {
      action: 'explain',
      reply: rawText.trim().slice(0, 240) || 'Command received. Try specifying a format, PDF action, or tool name.',
    };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonSlice) as Record<string, unknown>;
  } catch {
    return {
      action: 'explain',
      reply: 'Could not parse structured command response. Please rephrase your request.',
    };
  }

  const reply =
    typeof parsed.reply === 'string' && parsed.reply.trim()
      ? parsed.reply.trim().slice(0, 260)
      : 'Executing converter command.';

  const action = String(parsed.action ?? '');

  if (action === 'convert_file') {
    const targetFormat = String(parsed.targetFormat ?? '').trim().toLowerCase().replace(/^\./, '');
    if (!targetFormat) {
      return { action: 'explain', reply: 'Specify a target format (e.g. webp, mp3, mp4, png).' };
    }
    const engine =
      parsed.engine === 'local' || parsed.engine === 'cloud' || parsed.engine === 'auto'
        ? parsed.engine
        : 'auto';
    return {
      action: 'convert_file',
      targetFormat,
      engine,
      quality: typeof parsed.quality === 'number' ? Math.max(1, Math.min(100, parsed.quality)) : undefined,
      width: typeof parsed.width === 'number' && parsed.width > 0 ? Math.round(parsed.width) : undefined,
      height: typeof parsed.height === 'number' && parsed.height > 0 ? Math.round(parsed.height) : undefined,
      fps: typeof parsed.fps === 'number' && parsed.fps > 0 ? Math.round(parsed.fps) : undefined,
      audioBitrate: typeof parsed.audioBitrate === 'string' ? parsed.audioBitrate : undefined,
      trimStartSec: typeof parsed.trimStartSec === 'number' ? Math.max(0, parsed.trimStartSec) : undefined,
      trimEndSec: typeof parsed.trimEndSec === 'number' ? Math.max(0, parsed.trimEndSec) : undefined,
      useAiFfmpegPlan: Boolean(parsed.useAiFfmpegPlan),
      autoStart: parsed.autoStart !== false,
      reply,
    };
  }

  if (action === 'run_pdf_action') {
    const subMode = String(parsed.subMode ?? 'merge') as PdfStudioSubMode;
    const safeSubMode: PdfStudioSubMode = VALID_PDF_MODES.has(subMode) ? subMode : 'merge';
    const deg = parsed.degrees === 180 || parsed.degrees === 270 ? parsed.degrees : parsed.degrees === 90 ? 90 : undefined;
    const pageSize =
      parsed.pageSize === 'auto' || parsed.pageSize === 'a4' || parsed.pageSize === 'letter'
        ? parsed.pageSize
        : undefined;
    return {
      action: 'run_pdf_action',
      subMode: safeSubMode,
      pageRange: typeof parsed.pageRange === 'string' ? parsed.pageRange : undefined,
      degrees: deg,
      watermarkText: typeof parsed.watermarkText === 'string' ? parsed.watermarkText : undefined,
      opacity: typeof parsed.opacity === 'number' ? Math.max(0.05, Math.min(0.85, parsed.opacity)) : undefined,
      title: typeof parsed.title === 'string' ? parsed.title : undefined,
      author: typeof parsed.author === 'string' ? parsed.author : undefined,
      stripMetadata: typeof parsed.stripMetadata === 'boolean' ? parsed.stripMetadata : undefined,
      pageSize,
      autoStart: parsed.autoStart !== false,
      reply,
    };
  }

  if (action === 'run_zip_action') {
    const subMode = parsed.subMode === 'create' ? 'create' : 'inspect';
    const level = parsed.compressionLevel === 1 || parsed.compressionLevel === 9 ? parsed.compressionLevel : 6;
    return {
      action: 'run_zip_action',
      subMode,
      compressionLevel: level,
      archiveName: typeof parsed.archiveName === 'string' ? parsed.archiveName : undefined,
      autoStart: parsed.autoStart !== false,
      reply,
    };
  }

  if (action === 'open_and_run_tool') {
    const toolId = String(parsed.toolId ?? '').trim();
    if (!getToolById(toolId)) {
      return {
        action: 'open_browse_tools',
        query: toolId,
        reply: `Opening tool browser to locate "${toolId || 'requested tool'}".`,
      };
    }
    const rawOpts = parsed.options;
    const safeOpts: Record<string, string | boolean | number> = {};
    if (rawOpts && typeof rawOpts === 'object' && !Array.isArray(rawOpts)) {
      for (const [k, v] of Object.entries(rawOpts as Record<string, unknown>)) {
        if (typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number') {
          safeOpts[k] = v;
        }
      }
    }
    return {
      action: 'open_and_run_tool',
      toolId,
      input: typeof parsed.input === 'string' ? parsed.input : undefined,
      options: Object.keys(safeOpts).length > 0 ? safeOpts : undefined,
      autoRun: parsed.autoRun !== false,
      reply,
    };
  }

  if (action === 'open_browse_tools') {
    return {
      action: 'open_browse_tools',
      query: typeof parsed.query === 'string' ? parsed.query : '',
      category: typeof parsed.category === 'string' ? parsed.category : 'all',
      reply,
    };
  }

  if (action === 'page_control') {
    const cmd = String(parsed.command ?? '');
    if (VALID_PAGE_COMMANDS.has(cmd)) {
      return {
        action: 'page_control',
        command: cmd as Extract<ConverterAgentAction, { action: 'page_control' }>['command'],
        reply,
      };
    }
  }

  return { action: 'explain', reply };
}
